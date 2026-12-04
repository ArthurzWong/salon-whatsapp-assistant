import { vi } from 'vitest'
import type { CalendarService, CalendarEvent } from '../src/calendar/calendar'
import { DateTime } from 'luxon'

/**
 * Create a mock calendar service for testing
 */
export function createMockCalendarService(): CalendarService {
  const mockCalendar = {
    auth: {},
    calendar: {},
    config: {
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
        { id: 'hair-dye', name: 'Hair Dye', minutes: 90, priceRm: 80 },
        { id: 'beard-trim', name: 'Beard Trim', minutes: 20, priceRm: 20 },
        { id: 'facial', name: 'Facial Treatment', minutes: 60, priceRm: 120 },
        { id: 'full-hair', name: 'Full Hair Styling', minutes: 120, priceRm: 150 }
      ],
      bufferMinutes: 15
    },
    getFreeBusy: vi.fn(),
    isSlotAvailable: vi.fn(),
    createBooking: vi.fn(),
    cancelBooking: vi.fn(),
    findFreeSlotsForDate: vi.fn(),
    getNearestSlots: vi.fn(),
    isPublicHoliday: vi.fn()
  }

  // Set up default implementations
  mockCalendar.isSlotAvailable.mockResolvedValue(true)
  mockCalendar.createBooking.mockResolvedValue(null)
  mockCalendar.cancelBooking.mockResolvedValue(undefined)
  mockCalendar.findFreeSlotsForDate.mockReturnValue([])
  mockCalendar.getNearestSlots.mockResolvedValue([])
  mockCalendar.isPublicHoliday.mockReturnValue(false)

  return mockCalendar as unknown as CalendarService
}

/**
 * Create a mock calendar event
 */
export function createMockCalendarEvent(overrides?: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: 'event123',
    summary: 'Haircut - John Doe',
    start: '2024-01-01T09:00:00+08:00',
    end: '2024-01-01T09:30:00+08:00',
    phone: '+60123456789',
    serviceId: 'haircut',
    ...overrides
  }
}

/**
 * Create a mock DateTime object
 */
export function createMockDateTime(year: number, month: number, day: number, hour: number, minute: number) {
  return DateTime.fromObject({ year, month, day, hour, minute }, { zone: 'Asia/Kuala_Lumpur' })
}
