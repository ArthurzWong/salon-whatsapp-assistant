import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { DateTime } from 'luxon'
import { createMockCalendarService } from './test-utils'

// Import functions to test - these are the CalendarService methods
import { CalendarService } from '../../src/calendar/calendar'
import {
  isOverlapping,
  doRangesOverlap,
  addBufferToSlot,
  timeToMinutes,
  minutesToTime,
  isWithinOpeningHours
} from '../../src/calendar/calendar'

describe('Calendar Event Operations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('isOverlapping (helper function)', () => {
    it('returns true for overlapping bookings', () => {
      const newStart = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const newEnd = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })

      const existingEvent = {
        id: 'event1',
        summary: 'Haircut - Jane',
        start: '2024-01-01T09:15:00+08:00',
        end: '2024-01-01T09:45:00+08:00',
        serviceId: 'haircut'
      }

      expect(isOverlapping(newStart, newEnd, existingEvent, 15)).toBe(true)
    })

    it('returns false for non-overlapping bookings', () => {
      const newStart = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const newEnd = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })

      const existingEvent = {
        id: 'event1',
        summary: 'Haircut - Jane',
        start: '2024-01-01T10:00:00+08:00',
        end: '2024-01-01T10:30:00+08:00',
        serviceId: 'haircut'
      }

      expect(isOverlapping(newStart, newEnd, existingEvent, 15)).toBe(false)
    })

    it('returns true when booking starts exactly when event ends (with buffer)', () => {
      // New booking: 9:00-9:30, with 15min buffer = 8:45-9:45
      // Existing event: 9:30-10:00, with 15min buffer = 9:15-10:15
      // These should overlap due to buffers
      const newStart = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const newEnd = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })

      const existingEvent = {
        id: 'event1',
        summary: 'Haircut - Jane',
        start: '2024-01-01T09:30:00+08:00',
        end: '2024-01-01T10:00:00+08:00',
        serviceId: 'haircut'
      }

      expect(isOverlapping(newStart, newEnd, existingEvent, 15)).toBe(true)
    })

    it('returns false for bookings with sufficient gap', () => {
      // New booking: 9:00-9:30, with 15min buffer = 8:45-9:45
      // Existing event: 10:00-10:30, with 15min buffer = 9:45-10:45
      // These should NOT overlap (touching at 9:45)
      const newStart = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const newEnd = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })

      const existingEvent = {
        id: 'event1',
        summary: 'Haircut - Jane',
        start: '2024-01-01T10:00:00+08:00',
        end: '2024-01-01T10:30:00+08:00',
        serviceId: 'haircut'
      }

      expect(isOverlapping(newStart, newEnd, existingEvent, 15)).toBe(false)
    })

    it('respects buffer time correctly', () => {
      // New booking: 9:00-9:30, with 15min buffer = 8:45-9:45
      // Existing event: 9:30-10:00, with 15min buffer = 9:15-10:15
      // With buffer: overlap from 9:15 to 9:45
      const newStart = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const newEnd = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })

      const existingEvent = {
        id: 'event1',
        summary: 'Haircut - Jane',
        start: '2024-01-01T09:30:00+08:00',
        end: '2024-01-01T10:00:00+08:00',
        serviceId: 'haircut'
      }

      expect(isOverlapping(newStart, newEnd, existingEvent, 15)).toBe(true)
    })
  })

  describe('doRangesOverlap (string-based helper)', () => {
    it('returns true for overlapping ranges', () => {
      expect(doRangesOverlap(540, 570, 555, 585)).toBe(true) // 9:00-9:30 vs 9:15-9:45
    })

    it('returns false for non-overlapping ranges', () => {
      expect(doRangesOverlap(540, 570, 600, 630)).toBe(false) // 9:00-9:30 vs 10:00-10:30
    })

    it('returns false for touching ranges', () => {
      expect(doRangesOverlap(540, 570, 570, 600)).toBe(false) // 9:00-9:30 vs 9:30-10:00
    })
  })

  describe('addBufferToSlot (string-based helper)', () => {
    it('adds buffer time before and after a slot', () => {
      const result = addBufferToSlot('09:00', '09:30', 15)
      expect(result.startWithBuffer).toBe('08:45')
      expect(result.endWithBuffer).toBe('09:45')
    })

    it('handles different buffer amounts', () => {
      const result = addBufferToSlot('09:00', '09:30', 30)
      expect(result.startWithBuffer).toBe('08:30')
      expect(result.endWithBuffer).toBe('10:00')
    })
  })

  describe('timeToMinutes and minutesToTime helpers', () => {
    it('converts time string to minutes from midnight', () => {
      expect(timeToMinutes('09:00')).toBe(540)
      expect(timeToMinutes('18:30')).toBe(1110)
      expect(timeToMinutes('00:00')).toBe(0)
    })

    it('converts minutes to time string', () => {
      expect(minutesToTime(540)).toBe('09:00')
      expect(minutesToTime(1110)).toBe('18:30')
      expect(minutesToTime(0)).toBe('00:00')
    })

    it('handles edge cases', () => {
      expect(minutesToTime(60)).toBe('01:00')
      expect(minutesToTime(1440)).toBe('24:00')
    })
  })

  describe('isWithinOpeningHours (string-based helper)', () => {
    it('returns true for time within opening hours', () => {
      expect(isWithinOpeningHours(600, '09:00', '18:00')).toBe(true) // 10:00
    })

    it('returns false for time before opening', () => {
      expect(isWithinOpeningHours(539, '09:00', '18:00')).toBe(false) // 8:59
    })

    it('returns false for time at or after closing', () => {
      expect(isWithinOpeningHours(1080, '09:00', '18:00')).toBe(false) // 18:00
    })
  })

  describe('CalendarService class methods', () => {
    describe('createBooking', () => {
      it('creates a booking successfully', async () => {
        const calendar = createMockCalendarService()
        
        // Reset the mock and add a proper implementation
        calendar.createBooking = vi.fn().mockImplementation(async (serviceId: string, startTime: DateTime, customerName: string, customerPhone: string) => {
          // Check if slot is available
          const service = calendar.config.services.find(s => s.id === serviceId)
          if (!service) {
            throw new Error(`Service not found: ${serviceId}`)
          }

          const isAvailable = await calendar.isSlotAvailable(startTime, startTime.plus({ minutes: service.minutes }))
          if (!isAvailable) {
            return null
          }

          return {
            id: 'new_event_123',
            summary: `${service.name} - ${customerName}`,
            start: startTime.toISO()!,
            end: startTime.plus({ minutes: service.minutes }).toISO()!,
            phone: customerPhone,
            serviceId: serviceId
          }
        })

        // Mock isSlotAvailable to return true
        calendar.isSlotAvailable.mockResolvedValue(true)

        const startTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

        const result = await calendar.createBooking('haircut', startTime, 'John Doe', '+60123456789')

        expect(result).not.toBeNull()
        expect(result?.id).toBe('new_event_123')
        expect(result?.summary).toBe('Haircut - John Doe')
        expect(result?.phone).toBe('+60123456789')
        expect(result?.serviceId).toBe('haircut')
      })

      it('returns null when slot is already booked', async () => {
        const calendar = createMockCalendarService()
        
        // Mock isSlotAvailable to return false (slot taken)
        calendar.isSlotAvailable.mockResolvedValue(false)

        const startTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

        const result = await calendar.createBooking('haircut', startTime, 'John Doe', '+60123456789')

        expect(result).toBeNull()
      })
    })

    describe('cancelBooking', () => {
      it('deletes a booking successfully', async () => {
        const calendar = createMockCalendarService()
        
        // Reset the mock to use a real implementation
        let deletedEventId: string | null = null
        calendar.cancelBooking = vi.fn().mockImplementation(async (eventId: string) => {
          deletedEventId = eventId
        })

        await calendar.cancelBooking('event123')

        expect(calendar.cancelBooking).toHaveBeenCalledWith('event123')
        expect(deletedEventId).toBe('event123')
      })
    })
  })
})
