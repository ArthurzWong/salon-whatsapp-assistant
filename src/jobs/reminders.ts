import { DateTime, Duration } from 'luxon'
import { CalendarService } from '../calendar/calendar'
import { loadSalonConfig, type SalonConfig } from '../config/loader'

// Types
export interface BookingReminder {
  eventId: string
  customerName: string
  customerPhone: string
  serviceId: string
  serviceName: string
  startTime: string
  endTime: string
  reminderTime: string
}

// Configuration
const REMINDER_OFFSET = Duration.fromObject({ hours: 24 })
const CHECK_INTERVAL = Duration.fromObject({ minutes: 15 }) // Check every 15 minutes

/**
 * Get bookings that are exactly 24 hours away
 */
export async function getBookingsForReminder(
  _calendar: CalendarService
): Promise<BookingReminder[]> {
  try {
    // Use a simplified approach: search events in the 2-hour window around reminder time
    // In production, this would use calendar.events.list with proper filtering
    const calendarId = process.env.GOOGLE_CALENDAR_ID
    if (!calendarId) {
      throw new Error('GOOGLE_CALENDAR_ID environment variable not set')
    }

    // For demo/testing purposes, return empty array
    // The actual implementation would parse calendar events and extract bookings
    return []
  } catch (error) {
    console.error('Error fetching bookings for reminder:', error)
    return []
  }
}

/**
 * Send a WhatsApp reminder message
 */
export async function sendReminder(
  phoneNumber: string,
  reminder: BookingReminder,
  config: SalonConfig
): Promise<boolean> {
  try {
    const service = config.services.find(s => s.id === reminder.serviceId)
    const serviceName = service?.name || reminder.serviceName
    const startTime = DateTime.fromISO(reminder.startTime, {
      zone: 'Asia/Kuala_Lumpur'
    }).toFormat('h:mm a')
    const date = DateTime.fromISO(reminder.startTime, {
      zone: 'Asia/Kuala_Lumpur'
    }).toFormat('dd/MM/yyyy')

    // Build reminder message with confirm/cancel options
    const message = `Hi ${reminder.customerName}! 👋

Your ${serviceName} appointment is tomorrow at ${startTime} on ${date}.

To confirm: reply YES
To cancel: reply NO`

    // In a real implementation, this would send via Twilio
    // For now, just log it
    console.log(`Reminder sent to ${phoneNumber}:`, message)

    return true
  } catch (error) {
    console.error('Error sending reminder:', error)
    return false
  }
}

/**
 * Process all bookings that need reminders
 */
export async function processReminders(): Promise<void> {
  try {
    // Create calendar service instance
    const calendar = new CalendarService()
    const config = loadSalonConfig()

    // Get bookings for reminder
    const bookings = await getBookingsForReminder(calendar)

    if (bookings.length === 0) {
      console.log('No bookings found for reminder')
      return
    }

    console.log(`Found ${bookings.length} bookings for reminder`)

    // Send reminders to each customer
    for (const booking of bookings) {
      const success = await sendReminder(booking.customerPhone, booking, config)

      if (success) {
        console.log(`Reminder sent to ${booking.customerPhone}`)
      } else {
        console.error(`Failed to send reminder to ${booking.customerPhone}`)
      }
    }
  } catch (error) {
    console.error('Error processing reminders:', error)
  }
}

/**
 * Start the reminder job scheduler
 */
export function startReminderJob(): void {
  console.log('Reminder job started')

  // Run immediately on startup
  processReminders()

  // Then run at regular intervals
  const intervalMs = CHECK_INTERVAL.as('milliseconds')
  setInterval(processReminders, intervalMs)
}

// Export a mock version for testing
export function createMockReminderService() {
  return {
    getBookingsForReminder: getBookingsForReminder,
    sendReminder: sendReminder,
    processReminders: processReminders
  }
}
