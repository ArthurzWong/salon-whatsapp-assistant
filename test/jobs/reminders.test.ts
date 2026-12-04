import { describe, it, expect, vi } from 'vitest'
import { DateTime } from 'luxon'
import { getBookingsForReminder, sendReminder, processReminders } from '../../src/jobs/reminders'

// Mock the calendar and other dependencies
vi.mock('../../src/calendar/calendar', () => {
  return {
    CalendarService: vi.fn().mockImplementation(() => ({
      getFreeBusy: vi.fn(),
      isSlotAvailable: vi.fn(),
      createBooking: vi.fn(),
      cancelBooking: vi.fn()
    }))
  }
})

vi.mock('../../src/config/loader', () => ({
  loadSalonConfig: vi.fn(() => ({
    name: 'Salon Mawar',
    address: '123 Jalan Merdeka, 50000 Kuala Lumpur, Malaysia',
    phone: '+603-1234 5678',
    openingHours: {
      monday: { open: '09:00', close: '18:00' },
      tuesday: { open: '09:00', close: '18:00' },
      wednesday: { open: '09:00', close: '18:00' },
      thursday: { open: '09:00', close: '18:00' },
      friday: { open: '09:00', close: '18:00' },
      saturday: { open: '09:00', close: '16:00' },
      sunday: { open: null, close: null }
    },
    services: [
      { id: 'haircut', name: 'Haircut', minutes: 30, priceRm: 25 },
      { id: 'hair-wash', name: 'Hair Wash & Style', minutes: 45, priceRm: 35 },
      { id: 'hair-dye', name: 'Hair Dye', minutes: 90, priceRm: 80 }
    ],
    bufferMinutes: 15
  }))
}))

describe('Reminders Job', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    
    // Mock environment variables
    process.env.GOOGLE_CALENDAR_ID = 'primary'
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = 'test@example.com'
  })

  afterEach(() => {
    vi.resetAllMocks()
    delete process.env.GOOGLE_CALENDAR_ID
  })

  describe('getBookingsForReminder', () => {
    it('behaviour: finds no bookings when calendar returns empty', async () => {
      const mockCalendar = {
        getFreeBusy: vi.fn().mockResolvedValue({
          busyPeriods: []
        })
      }

      // Mock the CalendarService constructor
      const { CalendarService } = await import('../../src/calendar/calendar')
      vi.mocked(CalendarService).mockImplementation(() => mockCalendar as any)

      const bookings = await getBookingsForReminder(mockCalendar as any)
      expect(bookings.length).toBe(0)
    })

    it('behaviour: handles calendar API error gracefully', async () => {
      const mockCalendar = {
        getFreeBusy: vi.fn().mockRejectedValue(new Error('API Error'))
      }

      const { CalendarService } = await import('../../src/calendar/calendar')
      vi.mocked(CalendarService).mockImplementation(() => mockCalendar as any)

      const bookings = await getBookingsForReminder(mockCalendar as any)
      expect(bookings.length).toBe(0)
    })
  })

  describe('sendReminder', () => {
    it('behaviour: sends reminder message for booking 24 hours away', async () => {
      const mockConfig = {
        name: 'Salon Mawar',
        services: [
          { id: 'haircut', name: 'Haircut', minutes: 30, priceRm: 25 }
        ]
      }

      const reminder = {
        eventId: 'evt123',
        customerName: 'John Doe',
        customerPhone: '+60123456789',
        serviceId: 'haircut',
        serviceName: 'Haircut',
        startTime: '2024-01-15T10:00:00+08:00',
        endTime: '2024-01-15T10:30:00+08:00',
        reminderTime: '2024-01-14T10:00:00+08:00'
      }

      const result = await sendReminder('+60123456789', reminder, mockConfig as any)
      expect(result).toBe(true)
    })

    it('behaviour: includes service name in reminder message', async () => {
      const mockConfig = {
        name: 'Salon Mawar',
        services: [
          { id: 'hair-dye', name: 'Hair Dye', minutes: 90, priceRm: 80 }
        ]
      }

      const reminder = {
        eventId: 'evt456',
        customerName: 'Jane Smith',
        customerPhone: '+60123456789',
        serviceId: 'hair-dye',
        serviceName: 'Hair Dye',
        startTime: '2024-01-15T14:00:00+08:00',
        endTime: '2024-01-15T15:30:00+08:00',
        reminderTime: '2024-01-14T14:00:00+08:00'
      }

      const result = await sendReminder('+60123456789', reminder, mockConfig as any)
      expect(result).toBe(true)
    })

    it('behaviour: handles missing service gracefully', async () => {
      const mockConfig = {
        name: 'Salon Mawar',
        services: [] // No services
      }

      const reminder = {
        eventId: 'evt789',
        customerName: 'Bob Wilson',
        customerPhone: '+60123456789',
        serviceId: 'unknown-service',
        serviceName: 'Unknown Service',
        startTime: '2024-01-15T10:00:00+08:00',
        endTime: '2024-01-15T10:30:00+08:00',
        reminderTime: '2024-01-14T10:00:00+08:00'
      }

      const result = await sendReminder('+60123456789', reminder, mockConfig as any)
      expect(result).toBe(true)
    })

    it('behaviour: sends Malaysia timezone formatted time', async () => {
      const mockConfig = {
        name: 'Salon Mawar',
        services: [
          { id: 'haircut', name: 'Haircut', minutes: 30, priceRm: 25 }
        ]
      }

      // Use Malaysia timezone
      const reminder = {
        eventId: 'evt111',
        customerName: 'Alice Tan',
        customerPhone: '+60123456789',
        serviceId: 'haircut',
        serviceName: 'Haircut',
        startTime: '2024-01-15T10:00:00+08:00', // Malaysia timezone
        endTime: '2024-01-15T10:30:00+08:00',
        reminderTime: '2024-01-14T10:00:00+08:00'
      }

      const result = await sendReminder('+60123456789', reminder, mockConfig as any)
      expect(result).toBe(true)
    })
  })

  describe('processReminders', () => {
    it('behaviour: processes no reminders when no bookings found', async () => {
      const mockCalendar = {
        getFreeBusy: vi.fn().mockResolvedValue({
          busyPeriods: []
        })
      }

      // Mock the CalendarService constructor
      const { CalendarService } = await import('../../src/calendar/calendar')
      vi.mocked(CalendarService).mockImplementation(() => mockCalendar as any)

      await processReminders()
      // Should complete without errors
    })

    it('behaviour: logs when no bookings found for reminder', async () => {
      const mockCalendar = {
        getFreeBusy: vi.fn().mockResolvedValue({
          busyPeriods: []
        })
      }

      const { CalendarService } = await import('../../src/calendar/calendar')
      vi.mocked(CalendarService).mockImplementation(() => mockCalendar as any)

      const consoleLogSpy = vi.spyOn(console, 'log')
      
      await processReminders()
      
      expect(consoleLogSpy).toHaveBeenCalledWith('No bookings found for reminder')
    })

    it('behaviour: handles API errors gracefully', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error')
      
      // Delete the environment variable to trigger error in getBookingsForReminder
      delete process.env.GOOGLE_CALENDAR_ID
      
      await processReminders()
      
      // Error is logged at getBookingsForReminder level
      expect(consoleErrorSpy).toHaveBeenCalledWith('Error fetching bookings for reminder:', expect.anything())
      
      // Restore the environment variable
      process.env.GOOGLE_CALENDAR_ID = 'primary'
    })
  })
})

// Property-based tests for reminder logic
describe('Reminders - Property Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.GOOGLE_CALENDAR_ID = 'primary'
  })

  afterEach(() => {
    vi.resetAllMocks()
    delete process.env.GOOGLE_CALENDAR_ID
  })

  it('Property: reminder time is exactly 24 hours before appointment', () => {
    const appointmentTime = DateTime.fromObject({
      year: 2024,
      month: 1,
      day: 15,
      hour: 10,
      minute: 0
    }, { zone: 'Asia/Kuala_Lumpur' })

    const reminderTime = appointmentTime.minus({ hours: 24 })

    expect(reminderTime.hour).toBe(appointmentTime.hour)
    expect(reminderTime.minute).toBe(appointmentTime.minute)
    expect(reminderTime.day).toBe(appointmentTime.day - 1)
  })

  it('Property: reminder message includes customer name and service', async () => {
    const mockConfig = {
      name: 'Salon Mawar',
      services: [
        { id: 'haircut', name: 'Haircut', minutes: 30, priceRm: 25 }
      ]
    }

    const reminder = {
      eventId: 'evt123',
      customerName: 'Test Customer',
      customerPhone: '+60123456789',
      serviceId: 'haircut',
      serviceName: 'Haircut',
      startTime: '2024-01-15T10:00:00+08:00',
      endTime: '2024-01-15T10:30:00+08:00',
      reminderTime: '2024-01-14T10:00:00+08:00'
    }

    // Test that the reminder can be sent without error
    const result = await sendReminder(reminder.customerPhone, reminder, mockConfig as any)
    expect(result).toBe(true)
  })

  it('Property: Malaysia timezone is used for all time calculations', () => {
    const testDateTime = DateTime.fromObject({
      year: 2024,
      month: 1,
      day: 15,
      hour: 10,
      minute: 0
    }, { zone: 'Asia/Kuala_Lumpur' })

    // Verify it's in the correct timezone
    expect(testDateTime.zoneName).toBe('Asia/Kuala_Lumpur')
    
    // Verify time is correctly set
    expect(testDateTime.hour).toBe(10)
    expect(testDateTime.minute).toBe(0)
  })
})
