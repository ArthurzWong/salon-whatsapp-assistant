import { DateTime, Duration } from 'luxon'
import { loadSalonConfig, type SalonConfig } from '../config/loader'
import { CalendarService, type CalendarEvent } from './calendar'

// Types
export interface FreeSlot {
  start: string
  end: string
  serviceMinutes: number
  serviceId: string
}

export interface FindSlotsResult {
  requestedTimeTaken: boolean
  slots: FreeSlot[]
}

// =============================================================================
// Public helper functions
// =============================================================================

/**
 * Check if a date is a public holiday (closed day)
 * For now, Sunday is considered a closed day
 */
export function isClosedDay(date: DateTime, config: SalonConfig): boolean {
  const dayOfWeek = date.weekdayLong?.toLowerCase() as keyof typeof config.openingHours
  const dayConfig = config.openingHours[dayOfWeek]
  return dayConfig.open === null || dayConfig.close === null
}

/**
 * Get opening hours for a given day as DateTime objects
 */
export function getOpeningHoursForDay(
  date: DateTime,
  config: SalonConfig
): { open: DateTime; close: DateTime } | null {
  const dayOfWeek = date.weekdayLong?.toLowerCase() as keyof typeof config.openingHours
  const dayConfig = config.openingHours[dayOfWeek]

  if (dayConfig.open === null || dayConfig.close === null) {
    return null
  }

  const openTime = DateTime.fromFormat(dayConfig.open, 'HH:mm', {
    zone: 'Asia/Kuala_Lumpur'
  }).set({ year: date.year, month: date.month, day: date.day })

  const closeTime = DateTime.fromFormat(dayConfig.close, 'HH:mm', {
    zone: 'Asia/Kuala_Lumpur'
  }).set({ year: date.year, month: date.month, day: date.day })

  return { open: openTime, close: closeTime }
}

/**
 * Check if a time is within opening hours
 */
export function isWithinOpeningHours(
  time: DateTime,
  openTime: DateTime,
  closeTime: DateTime
): boolean {
  return time >= openTime && time < closeTime
}

/**
 * Add buffer time to a slot
 */
export function addBufferToSlot(
  start: DateTime,
  end: DateTime,
  bufferMinutes: number
): { startWithBuffer: DateTime; endWithBuffer: DateTime } {
  const startWithBuffer = start.minus({ minutes: bufferMinutes })
  const endWithBuffer = end.plus({ minutes: bufferMinutes })
  return { startWithBuffer, endWithBuffer }
}

/**
 * Check if two time ranges overlap
 */
export function doRangesOverlap(
  start1: DateTime,
  end1: DateTime,
  start2: DateTime,
  end2: DateTime
): boolean {
  return start1 < end2 && start2 < end1
}

/**
 * Check if a slot overlaps with an existing event
 */
export function slotOverlapsWithEvent(
  slotStart: DateTime,
  slotEnd: DateTime,
  event: CalendarEvent,
  config: SalonConfig
): boolean {
  const eventStart = DateTime.fromISO(event.start, { zone: 'Asia/Kuala_Lumpur' })
  const eventEnd = DateTime.fromISO(event.end, { zone: 'Asia/Kuala_Lumpur' })

  // Add buffer to both slot and event
  const slotWithBuffer = addBufferToSlot(slotStart, slotEnd, config.bufferMinutes)
  const eventWithBuffer = addBufferToSlot(eventStart, eventEnd, config.bufferMinutes)

  return doRangesOverlap(slotWithBuffer.startWithBuffer, slotWithBuffer.endWithBuffer, eventWithBuffer.startWithBuffer, eventWithBuffer.endWithBuffer)
}



// =============================================================================
// Main slot finding functions
// =============================================================================

/**
 * Find all available slots for a given service on a specific date
 */
export function findSlotsForDate(
  date: DateTime,
  serviceId: string,
  calendar: CalendarService
): FreeSlot[] {
  const config = loadSalonConfig()
  const service = config.services.find(s => s.id === serviceId)
  if (!service) {
    throw new Error(`Service not found: ${serviceId}`)
  }

  // Check if it's a closed day
  if (isClosedDay(date, config)) {
    return []
  }

  const openingHours = getOpeningHoursForDay(date, config)
  if (!openingHours) {
    return []
  }

  const { open: openingTime, close: closingTime } = openingHours
  const totalDuration = service.minutes + config.bufferMinutes

  const slots: FreeSlot[] = []
  let currentTime = openingTime

  while (currentTime.plus({ minutes: service.minutes }) <= closingTime) {
    const slotEnd = currentTime.plus({ minutes: service.minutes })
    const slot: FreeSlot = {
      start: currentTime.toISO()!,
      end: slotEnd.toISO()!,
      serviceMinutes: service.minutes,
      serviceId: serviceId
    }
    slots.push(slot)
    currentTime = currentTime.plus({ minutes: totalDuration })
  }

  return slots
}

/**
 * Check if a slot is available (not booked and within opening hours)
 */
export async function isSlotAvailable(
  slot: FreeSlot,
  calendar: CalendarService
): Promise<boolean> {
  const slotStart = DateTime.fromISO(slot.start, { zone: 'Asia/Kuala_Lumpur' })
  const slotEnd = DateTime.fromISO(slot.end, { zone: 'Asia/Kuala_Lumpur' })

  return await calendar.isSlotAvailable(slotStart, slotEnd)
}

/**
 * Find the nearest free slots starting from a given date/time
 * Returns at least 3 nearest available slots
 */
export async function findFreeSlots(
  serviceId: string,
  startingDate: DateTime,
  calendar: CalendarService,
  count: number = 3
): Promise<FreeSlot[]> {
  const config = loadSalonConfig()
  const service = config.services.find(s => s.id === serviceId)
  if (!service) {
    throw new Error(`Service not found: ${serviceId}`)
  }

  const slots: FreeSlot[] = []
  let currentDate = startingDate.startOf('day')
  const now = DateTime.now().setZone('Asia/Kuala_Lumpur')

  // If starting time is in the past, move to today's opening time
  if (currentDate < now.startOf('day')) {
    currentDate = now.startOf('day')
  }

  // Safety limit to avoid infinite loops
  const maxDaysToCheck = 365
  let daysChecked = 0

  while (slots.length < count && daysChecked < maxDaysToCheck) {
    // Skip past dates completely
    if (currentDate < now.startOf('day')) {
      currentDate = currentDate.plus({ days: 1 })
      daysChecked++
      continue
    }

    // Check if it's a closed day
    if (isClosedDay(currentDate, config)) {
      currentDate = currentDate.plus({ days: 1 })
      daysChecked++
      continue
    }

    // Find all slots for this date
    const dateSlots = findSlotsForDate(currentDate, serviceId, calendar)

    // Filter out already booked slots
    for (const slot of dateSlots) {
      if (slots.length >= count) {
        break
      }

      const isAvailable = await isSlotAvailable(slot, calendar)
      if (isAvailable) {
        slots.push(slot)
      }
    }

    currentDate = currentDate.plus({ days: 1 })
    daysChecked++
  }

  return slots
}

/**
 * Check if a specific requested time is taken and offer nearest slots
 */
export async function checkRequestedTimeAndOfferSlots(
  serviceId: string,
  requestedTime: DateTime,
  calendar: CalendarService,
  count: number = 3
): Promise<FindSlotsResult> {
  const config = loadSalonConfig()
  const service = config.services.find(s => s.id === serviceId)
  if (!service) {
    throw new Error(`Service not found: ${serviceId}`)
  }

  // Normalize the requested time to the start of the slot
  const normalizedTime = requestedTime.set({
    minute: Math.floor(requestedTime.minute / 30) * 30,
    second: 0,
    millisecond: 0
  })

  // Create a slot from the requested time
  const slotFromRequest: FreeSlot = {
    start: normalizedTime.toISO()!,
    end: normalizedTime.plus({ minutes: service.minutes }).toISO()!,
    serviceMinutes: service.minutes,
    serviceId: serviceId
  }

  // Check if the requested slot is available
  const requestedTimeTaken = !(await isSlotAvailable(slotFromRequest, calendar))

  // If the requested time is taken, find nearest available slots
  const slots = requestedTimeTaken
    ? await findFreeSlots(serviceId, requestedTime, calendar, count)
    : [slotFromRequest]

  return {
    requestedTimeTaken,
    slots
  }
}
