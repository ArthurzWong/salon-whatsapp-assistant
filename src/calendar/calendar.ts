import { google } from 'googleapis'
import { loadSalonConfig, type SalonConfig } from '../config/loader'
import { DateTime, Duration } from 'luxon'

// Types
export interface CalendarEvent {
  id: string
  summary: string
  start: string
  end: string
  phone?: string
  serviceId?: string
}

export interface FreeBusyResponse {
  busyPeriods: { start: string; end: string }[]
}

export interface SlotInfo {
  start: string
  end: string
  serviceMinutes: number
  serviceId?: string
}

// Calendar service
export class CalendarService {
  private auth: any
  private calendar: any
  private config: SalonConfig

  constructor() {
    const config = loadSalonConfig()
    this.config = config

    // Initialize Google Calendar client with service account
    const keyPath = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH
    if (!keyPath) {
      throw new Error('GOOGLE_SERVICE_ACCOUNT_KEY_PATH environment variable not set')
    }

    this.auth = new google.auth.GoogleAuth({
      keyFile: keyPath,
      scopes: ['https://www.googleapis.com/auth/calendar']
    })

    this.calendar = google.calendar({ version: 'v3', auth: this.auth })
  }

  /**
   * Get free/busy periods for a given date range
   */
  async getFreeBusy(
    startTime: string,
    endTime: string
  ): Promise<FreeBusyResponse> {
    const calendarId = process.env.GOOGLE_CALENDAR_ID
    if (!calendarId) {
      throw new Error('GOOGLE_CALENDAR_ID environment variable not set')
    }

    const response = await this.calendar.freebusy.query({
      requestBody: {
        timeMin: startTime,
        timeMax: endTime,
        items: [{ id: calendarId }]
      }
    })

    const busyPeriods = response.data.calendars?.[calendarId]?.busy || []

    return {
      busyPeriods: busyPeriods.map((p: any) => ({
        start: p.start!,
        end: p.end!
      }))
    }
  }

  /**
   * Check if a time slot is available (not overlapping with existing events)
   */
  async isSlotAvailable(
    startDateTime: DateTime,
    endDateTime: DateTime
  ): Promise<boolean> {
    const calendarId = process.env.GOOGLE_CALENDAR_ID
    if (!calendarId) {
      throw new Error('GOOGLE_CALENDAR_ID environment variable not set')
    }

    const oneHourBefore = startDateTime.minus({ hours: 1 })
    const oneHourAfter = endDateTime.plus({ hours: 1 })

    const freeBusy = await this.getFreeBusy(
      oneHourBefore.toISO()!,
      oneHourAfter.toISO()!
    )

    // Check if the slot overlaps with any busy period
    for (const period of freeBusy.busyPeriods) {
      const busyStart = DateTime.fromISO(period.start, { zone: 'Asia/Kuala_Lumpur' })
      const busyEnd = DateTime.fromISO(period.end, { zone: 'Asia/Kuala_Lumpur' })

      if (startDateTime < busyEnd && endDateTime > busyStart) {
        return false
      }
    }

    return true
  }

  /**
   * Create a calendar event for a booking
   * Returns null if the slot is already booked (overlap detected)
   */
  async createBooking(
    serviceId: string,
    startTime: DateTime,
    customerName: string,
    customerPhone: string
  ): Promise<CalendarEvent | null> {
    const calendarId = process.env.GOOGLE_CALENDAR_ID
    if (!calendarId) {
      throw new Error('GOOGLE_CALENDAR_ID environment variable not set')
    }

    const service = this.config.services.find(s => s.id === serviceId)
    if (!service) {
      throw new Error(`Service not found: ${serviceId}`)
    }

    const endDateTime = startTime.plus({ minutes: service.minutes })

    // Check if the slot is available before creating the event
    const isAvailable = await this.isSlotAvailable(startTime, endDateTime)
    if (!isAvailable) {
      return null // Slot is already booked
    }

    const event = {
      summary: `${service.name} - ${customerName}`,
      start: {
        dateTime: startTime.toISO(),
        timeZone: 'Asia/Kuala_Lumpur'
      },
      end: {
        dateTime: endDateTime.toISO(),
        timeZone: 'Asia/Kuala_Lumpur'
      },
      extendedProperties: {
        private: {
          phone: customerPhone,
          serviceId: serviceId
        }
      }
    }

    const response = await this.calendar.events.insert({
      calendarId: calendarId,
      requestBody: event,
      sendUpdates: 'all'
    })

    return {
      id: response.data.id!,
      summary: response.data.summary!,
      start: response.data.start!.dateTime!,
      end: response.data.end!.dateTime!,
      phone: customerPhone,
      serviceId: serviceId
    }
  }

  /**
   * Delete a calendar event (cancel a booking)
   */
  async cancelBooking(eventId: string): Promise<void> {
    const calendarId = process.env.GOOGLE_CALENDAR_ID
    if (!calendarId) {
      throw new Error('GOOGLE_CALENDAR_ID environment variable not set')
    }

    await this.calendar.events.delete({
      calendarId: calendarId,
      eventId: eventId
    })
  }

  /**
   * Find all free slots for a given date
   */
  findFreeSlotsForDate(
    date: DateTime,
    serviceMinutes: number
  ): SlotInfo[] {
    const dayOfWeek = date.toLocaleString({ weekday: 'long' }).toLowerCase() as
      | 'monday'
      | 'tuesday'
      | 'wednesday'
      | 'thursday'
      | 'friday'
      | 'saturday'
      | 'sunday'

    const dayConfig = this.config.openingHours[dayOfWeek]

    // Closed on this day
    if (dayConfig.open === null || dayConfig.close === null) {
      return []
    }

    const openingTime = DateTime.fromFormat(dayConfig.open, 'HH:mm', {
      zone: 'Asia/Kuala_Lumpur'
    }).set({ year: date.year, month: date.month, day: date.day })

    const closingTime = DateTime.fromFormat(dayConfig.close, 'HH:mm', {
      zone: 'Asia/Kuala_Lumpur'
    }).set({ year: date.year, month: date.month, day: date.day })

    const totalDuration = serviceMinutes + this.config.bufferMinutes * 2

    const slots: SlotInfo[] = []
    let currentTime = openingTime

    while (currentTime.plus({ minutes: totalDuration }) <= closingTime) {
      const slotEnd = currentTime.plus({ minutes: serviceMinutes })
      const slot: SlotInfo = {
        start: currentTime.toISO()!,
        end: slotEnd.toISO()!,
        serviceMinutes: serviceMinutes
      }
      slots.push(slot)
      currentTime = currentTime.plus({ minutes: serviceMinutes + this.config.bufferMinutes })
    }

    return slots
  }

  /**
   * Get nearest available slots for a given date range
   */
  async getNearestSlots(
    startingDate: DateTime,
    serviceMinutes: number,
    count: number = 3
  ): Promise<SlotInfo[]> {
    const slots: SlotInfo[] = []
    let currentDate = startingDate.startOf('day')

    // If starting time is in the past, move to today's opening time
    const now = DateTime.now().setZone('Asia/Kuala_Lumpur')
    if (currentDate < now.startOf('day')) {
      currentDate = now.startOf('day')
    }

    while (slots.length < count) {
      // Skip past dates
      if (currentDate < now.startOf('day')) {
        currentDate = currentDate.plus({ days: 1 })
        continue
      }

      const daySlots = this.findFreeSlotsForDate(currentDate, serviceMinutes)

      // Filter out slots that are already taken
      for (const slot of daySlots) {
        if (slots.length >= count) {
          break
        }

        const slotStart = DateTime.fromISO(slot.start, { zone: 'Asia/Kuala_Lumpur' })
        const slotEnd = DateTime.fromISO(slot.end, { zone: 'Asia/Kuala_Lumpur' })

        const isAvailable = await this.isSlotAvailable(slotStart, slotEnd)
        if (isAvailable) {
          slots.push({
            ...slot,
            serviceMinutes: serviceMinutes
          })
        }
      }

      currentDate = currentDate.plus({ days: 1 })

      // Safety limit to avoid infinite loops
      if (currentDate > now.plus({ days: 365 })) {
        break
      }
    }

    return slots
  }

  /**
   * Check if a date is a public holiday (closed)
   */
  isPublicHoliday(date: DateTime): boolean {
    // For now, we'll use a simple check for Sunday (closed)
    // In a real implementation, this would check a public holiday calendar
    const dayOfWeek = date.weekdayLong
    if (!dayOfWeek) {
      return false
    }
    return dayOfWeek.toLowerCase() === 'sunday'
  }
}

// Helper functions for slot logic (pure functions)

/**
 * Convert time string to minutes from midnight
 */
export function timeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(':').map(Number)
  return hours * 60 + minutes
}

/**
 * Convert minutes from midnight to time string
 */
export function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`
}

/**
 * Check if a time is within opening hours
 */
export function isWithinOpeningHours(
  timeMinutes: number,
  openTime: string,
  closeTime: string
): boolean {
  const openMinutes = timeToMinutes(openTime)
  const closeMinutes = timeToMinutes(closeTime)
  return timeMinutes >= openMinutes && timeMinutes < closeMinutes
}

/**
 * Check if two time ranges overlap
 */
export function doRangesOverlap(
  start1: number,
  end1: number,
  start2: number,
  end2: number
): boolean {
  return start1 < end2 && start2 < end1
}

/**
 * Add buffer time to a slot
 */
export function addBufferToSlot(
  start: string,
  end: string,
  bufferMinutes: number
): { startWithBuffer: string; endWithBuffer: string } {
  const startMinutes = timeToMinutes(start)
  const endMinutes = timeToMinutes(end)

  const startWithBuffer = minutesToTime(startMinutes - bufferMinutes)
  const endWithBuffer = minutesToTime(endMinutes + bufferMinutes)

  return { startWithBuffer, endWithBuffer }
}

/**
 * Check if a new booking would overlap with an existing event
 * Uses buffer time from the salon config
 */
export function isOverlapping(
  newStart: DateTime,
  newEnd: DateTime,
  existingEvent: CalendarEvent,
  bufferMinutes: number
): boolean {
  const eventStart = DateTime.fromISO(existingEvent.start, { zone: 'Asia/Kuala_Lumpur' })
  const eventEnd = DateTime.fromISO(existingEvent.end, { zone: 'Asia/Kuala_Lumpur' })

  // Add buffer to both new booking and existing event
  const newStartWithBuffer = newStart.minus({ minutes: bufferMinutes })
  const newEndWithBuffer = newEnd.plus({ minutes: bufferMinutes })
  const eventStartWithBuffer = eventStart.minus({ minutes: bufferMinutes })
  const eventEndWithBuffer = eventEnd.plus({ minutes: bufferMinutes })

  // Check if the buffered ranges overlap
  return newStartWithBuffer < eventEndWithBuffer && eventStartWithBuffer < newEndWithBuffer
}
