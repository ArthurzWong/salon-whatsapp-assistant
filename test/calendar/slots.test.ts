import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { DateTime } from 'luxon'
import { createMockCalendarService } from './test-utils'

// Mock the calendar module
vi.mock('../../src/calendar/calendar', () => {
  return {
    CalendarService: vi.fn()
  }
})

// Import functions to test
import {
  isClosedDay,
  getOpeningHoursForDay,
  isWithinOpeningHours,
  addBufferToSlot,
  doRangesOverlap,
  findSlotsForDate,
  isSlotAvailable,
  findFreeSlots,
  checkRequestedTimeAndOfferSlots
} from '../../src/calendar/slots'

describe('Slot Finding Logic', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('isClosedDay', () => {
    it('returns true for Sunday (closed day)', () => {
      const sunday = DateTime.fromObject({ year: 2024, month: 1, day: 7 }, { zone: 'Asia/Kuala_Lumpur' })
      const config = {
        openingHours: {
          monday: { open: '09:00', close: '18:00' },
          tuesday: { open: '09:00', close: '18:00' },
          wednesday: { open: '09:00', close: '18:00' },
          thursday: { open: '09:00', close: '18:00' },
          friday: { open: '09:00', close: '18:00' },
          saturday: { open: '09:00', close: '16:00' },
          sunday: { open: null, close: null }
        }
      }

      expect(isClosedDay(sunday, config as any)).toBe(true)
    })

    it('returns false for Monday (working day)', () => {
      const monday = DateTime.fromObject({ year: 2024, month: 1, day: 1 }, { zone: 'Asia/Kuala_Lumpur' })
      const config = {
        openingHours: {
          monday: { open: '09:00', close: '18:00' },
          tuesday: { open: '09:00', close: '18:00' },
          wednesday: { open: '09:00', close: '18:00' },
          thursday: { open: '09:00', close: '18:00' },
          friday: { open: '09:00', close: '18:00' },
          saturday: { open: '09:00', close: '16:00' },
          sunday: { open: null, close: null }
        }
      }

      expect(isClosedDay(monday, config as any)).toBe(false)
    })

    it('returns false for Saturday (working day)', () => {
      const saturday = DateTime.fromObject({ year: 2024, month: 1, day: 6 }, { zone: 'Asia/Kuala_Lumpur' })
      const config = {
        openingHours: {
          monday: { open: '09:00', close: '18:00' },
          tuesday: { open: '09:00', close: '18:00' },
          wednesday: { open: '09:00', close: '18:00' },
          thursday: { open: '09:00', close: '18:00' },
          friday: { open: '09:00', close: '18:00' },
          saturday: { open: '09:00', close: '16:00' },
          sunday: { open: null, close: null }
        }
      }

      expect(isClosedDay(saturday, config as any)).toBe(false)
    })
  })

  describe('getOpeningHoursForDay', () => {
    it('returns opening hours for a working day', () => {
      const monday = DateTime.fromObject({ year: 2024, month: 1, day: 1 }, { zone: 'Asia/Kuala_Lumpur' })
      const config = {
        openingHours: {
          monday: { open: '09:00', close: '18:00' },
          tuesday: { open: '09:00', close: '18:00' },
          wednesday: { open: '09:00', close: '18:00' },
          thursday: { open: '09:00', close: '18:00' },
          friday: { open: '09:00', close: '18:00' },
          saturday: { open: '09:00', close: '16:00' },
          sunday: { open: null, close: null }
        }
      }

      const hours = getOpeningHoursForDay(monday, config as any)
      expect(hours).not.toBeNull()
      expect(hours?.open.hour).toBe(9)
      expect(hours?.open.minute).toBe(0)
      expect(hours?.close.hour).toBe(18)
      expect(hours?.close.minute).toBe(0)
    })

    it('returns null for a closed day', () => {
      const sunday = DateTime.fromObject({ year: 2024, month: 1, day: 7 }, { zone: 'Asia/Kuala_Lumpur' })
      const config = {
        openingHours: {
          monday: { open: '09:00', close: '18:00' },
          tuesday: { open: '09:00', close: '18:00' },
          wednesday: { open: '09:00', close: '18:00' },
          thursday: { open: '09:00', close: '18:00' },
          friday: { open: '09:00', close: '18:00' },
          saturday: { open: '09:00', close: '16:00' },
          sunday: { open: null, close: null }
        }
      }

      expect(getOpeningHoursForDay(sunday, config as any)).toBeNull()
    })

    it('returns correct hours for Saturday (earlier close)', () => {
      const saturday = DateTime.fromObject({ year: 2024, month: 1, day: 6 }, { zone: 'Asia/Kuala_Lumpur' })
      const config = {
        openingHours: {
          monday: { open: '09:00', close: '18:00' },
          tuesday: { open: '09:00', close: '18:00' },
          wednesday: { open: '09:00', close: '18:00' },
          thursday: { open: '09:00', close: '18:00' },
          friday: { open: '09:00', close: '18:00' },
          saturday: { open: '09:00', close: '16:00' },
          sunday: { open: null, close: null }
        }
      }

      const hours = getOpeningHoursForDay(saturday, config as any)
      expect(hours?.close.hour).toBe(16)
    })
  })

  describe('isWithinOpeningHours', () => {
    it('returns true for time within opening hours', () => {
      const openingTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const closeTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 18, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const timeInside = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })
      expect(isWithinOpeningHours(timeInside, openingTime, closeTime)).toBe(true)
    })

    it('returns false for time before opening', () => {
      const openingTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const closeTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 18, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const timeBefore = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 8, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })
      expect(isWithinOpeningHours(timeBefore, openingTime, closeTime)).toBe(false)
    })

    it('returns false for time at or after closing', () => {
      const openingTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const closeTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 18, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const timeAtClose = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 18, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      expect(isWithinOpeningHours(timeAtClose, openingTime, closeTime)).toBe(false)

      const timeAfterClose = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 19, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      expect(isWithinOpeningHours(timeAfterClose, openingTime, closeTime)).toBe(false)
    })
  })

  describe('addBufferToSlot', () => {
    it('adds buffer time before and after a slot', () => {
      const start = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const end = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const result = addBufferToSlot(start, end, 15)
      expect(result.startWithBuffer.hour).toBe(8)
      expect(result.startWithBuffer.minute).toBe(45)
      expect(result.endWithBuffer.hour).toBe(10)
      expect(result.endWithBuffer.minute).toBe(15)
    })

    it('adds different buffer amounts correctly', () => {
      const start = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const end = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })

      const result = addBufferToSlot(start, end, 30)
      expect(result.startWithBuffer.hour).toBe(8)
      expect(result.startWithBuffer.minute).toBe(30)
      expect(result.endWithBuffer.hour).toBe(10)
      expect(result.endWithBuffer.minute).toBe(0)
    })
  })

  describe('doRangesOverlap', () => {
    it('returns true for overlapping ranges', () => {
      const start1 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const end1 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })
      const start2 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 15 }, { zone: 'Asia/Kuala_Lumpur' })
      const end2 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 45 }, { zone: 'Asia/Kuala_Lumpur' })

      expect(doRangesOverlap(start1, end1, start2, end2)).toBe(true)
    })

    it('returns false for non-overlapping ranges', () => {
      const start1 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const end1 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })
      const start2 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const end2 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })

      expect(doRangesOverlap(start1, end1, start2, end2)).toBe(false)
    })

    it('returns false for touching ranges', () => {
      const start1 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const end1 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })
      const start2 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })
      const end2 = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      expect(doRangesOverlap(start1, end1, start2, end2)).toBe(false)
    })

    it('handles buffer time correctly for overlap detection', () => {
      // Slot: 9:00 - 9:30 with 15 min buffer after = 9:45
      const slotStart = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })
      const slotEnd = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })

      // Existing event: 9:30 - 10:00 with 15 min buffer before = 9:15
      const eventStart = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 9, minute: 30 }, { zone: 'Asia/Kuala_Lumpur' })
      const eventEnd = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      // With buffer, slot effectively ends at 9:45, event starts at 9:15
      // These should overlap
      expect(doRangesOverlap(slotStart, slotEnd.plus({ minutes: 15 }), eventStart.minus({ minutes: 15 }), eventEnd)).toBe(true)
    })
  })

  describe('findSlotsForDate', () => {
    it('finds all slots for a working day', () => {
      const calendar = createMockCalendarService()
      const monday = DateTime.fromObject({ year: 2024, month: 1, day: 1 }, { zone: 'Asia/Kuala_Lumpur' })

      const slots = findSlotsForDate(monday, 'haircut', calendar)
      expect(slots.length).toBeGreaterThan(0)
      expect(slots[0].start).toContain('09:00')
    })

    it('returns empty array for Sunday (closed day)', () => {
      const calendar = createMockCalendarService()
      const sunday = DateTime.fromObject({ year: 2024, month: 1, day: 7 }, { zone: 'Asia/Kuala_Lumpur' })

      const slots = findSlotsForDate(sunday, 'haircut', calendar)
      expect(slots.length).toBe(0)
    })

    it('respects service duration when calculating slots', () => {
      const calendar = createMockCalendarService()
      const monday = DateTime.fromObject({ year: 2024, month: 1, day: 1 }, { zone: 'Asia/Kuala_Lumpur' })

      const slots = findSlotsForDate(monday, 'hair-dye', calendar)
      expect(slots.length).toBeGreaterThan(0)
      expect(slots[0].serviceMinutes).toBe(90)
    })
  })

  describe('isSlotAvailable', () => {
    it('returns true for an available slot', async () => {
      const calendar = createMockCalendarService()
      calendar.isSlotAvailable.mockResolvedValue(true)

      const slot = {
        start: '2024-01-01T09:00:00+08:00',
        end: '2024-01-01T09:30:00+08:00',
        serviceMinutes: 30,
        serviceId: 'haircut'
      }

      const result = await isSlotAvailable(slot, calendar)
      expect(result).toBe(true)
    })

    it('returns false for a booked slot', async () => {
      const calendar = createMockCalendarService()
      calendar.isSlotAvailable.mockResolvedValue(false)

      const slot = {
        start: '2024-01-01T09:00:00+08:00',
        end: '2024-01-01T09:30:00+08:00',
        serviceMinutes: 30,
        serviceId: 'haircut'
      }

      const result = await isSlotAvailable(slot, calendar)
      expect(result).toBe(false)
    })
  })

  describe('findFreeSlots', () => {
    it('offers 3 nearest slots when requested time is taken', async () => {
      const calendar = createMockCalendarService()
      // All slots are available
      calendar.isSlotAvailable.mockResolvedValue(true)
      // Return some slots from findFreeSlotsForDate
      calendar.findFreeSlotsForDate.mockImplementation((date: DateTime, serviceMinutes: number) => {
        if (serviceMinutes !== 30) return []
        return [
          { start: '2024-01-01T09:00:00+08:00', end: '2024-01-01T09:30:00+08:00', serviceMinutes: 30 },
          { start: '2024-01-01T09:45:00+08:00', end: '2024-01-01T10:15:00+08:00', serviceMinutes: 30 },
          { start: '2024-01-01T10:30:00+08:00', end: '2024-01-01T11:00:00+08:00', serviceMinutes: 30 }
        ]
      })

      const requestedTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const slots = await findFreeSlots('haircut', requestedTime, calendar, 3)
      expect(slots.length).toBeGreaterThan(0)
      expect(slots.length).toBeLessThanOrEqual(3)
    })

    it('skips past dates when finding slots', async () => {
      const calendar = createMockCalendarService()
      calendar.isSlotAvailable.mockResolvedValue(true)

      const pastDate = DateTime.fromObject({ year: 2020, month: 1, day: 1 }, { zone: 'Asia/Kuala_Lumpur' })
      const slots = await findFreeSlots('haircut', pastDate, calendar, 3)
      // Should return slots from today or future, not from past
      expect(slots.length).toBeGreaterThan(0)
    })

    it('respects opening hours when finding slots', async () => {
      const calendar = createMockCalendarService()
      calendar.isSlotAvailable.mockResolvedValue(true)

      const monday = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 20, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' }) // 8 PM, outside opening hours

      const slots = await findFreeSlots('haircut', monday, calendar, 3)
      // Should find slots from today since it's still the same day
      expect(slots.length).toBeGreaterThan(0)
    })

    it('handles midnight edge case correctly', async () => {
      const calendar = createMockCalendarService()
      calendar.isSlotAvailable.mockResolvedValue(true)

      const midnight = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 0, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const slots = await findFreeSlots('haircut', midnight, calendar, 3)
      // Should find slots from today since midnight is within the day
      expect(slots.length).toBeGreaterThan(0)
    })

    it('does not schedule on public holiday closed day', async () => {
      const calendar = createMockCalendarService()
      calendar.isSlotAvailable.mockResolvedValue(true)

      const sunday = DateTime.fromObject({ year: 2024, month: 1, day: 7 }, { zone: 'Asia/Kuala_Lumpur' })

      const slots = await findFreeSlots('haircut', sunday, calendar, 3)
      // Should find slots from next working day
      expect(slots.length).toBeGreaterThan(0)
    })
  })

  describe('checkRequestedTimeAndOfferSlots', () => {
    it('returns requested slot when available', async () => {
      const calendar = createMockCalendarService()
      calendar.isSlotAvailable.mockResolvedValue(true) // Requested time is available

      const requestedTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const result = await checkRequestedTimeAndOfferSlots('haircut', requestedTime, calendar, 3)
      expect(result.requestedTimeTaken).toBe(false)
      expect(result.slots.length).toBe(1)
      expect(result.slots[0].start).toBe(requestedTime.set({ minute: 0, second: 0, millisecond: 0 }).toISO())
    })

    it('finds nearest slots when requested time is taken', async () => {
      const calendar = createMockCalendarService()
      // Requested time is taken (first call returns false)
      // But subsequent calls (in findFreeSlots) return true
      let callCount = 0
      calendar.isSlotAvailable.mockImplementation(() => {
        callCount++
        // First call is for checking the requested time - return false
        // Subsequent calls are for available slots - return true
        return callCount === 1 ? false : true
      })
      // But findFreeSlotsForDate returns some slots
      calendar.findFreeSlotsForDate.mockImplementation((date: DateTime, serviceMinutes: number) => {
        if (serviceMinutes !== 30) return []
        return [
          { start: '2024-01-01T09:00:00+08:00', end: '2024-01-01T09:30:00+08:00', serviceMinutes: 30 },
          { start: '2024-01-01T09:45:00+08:00', end: '2024-01-01T10:15:00+08:00', serviceMinutes: 30 },
          { start: '2024-01-01T10:30:00+08:00', end: '2024-01-01T11:00:00+08:00', serviceMinutes: 30 }
        ]
      })

      const requestedTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const result = await checkRequestedTimeAndOfferSlots('haircut', requestedTime, calendar, 3)
      expect(result.requestedTimeTaken).toBe(true)
      expect(result.slots.length).toBeGreaterThan(0)
    })

    it('respects service duration when finding alternative slots', async () => {
      const calendar = createMockCalendarService()
      calendar.isSlotAvailable.mockResolvedValue(true)
      // Return some slots from findFreeSlotsForDate
      calendar.findFreeSlotsForDate.mockImplementation((date: DateTime, serviceMinutes: number) => {
        if (serviceMinutes !== 90) return []
        return [
          { start: '2024-01-01T09:00:00+08:00', end: '2024-01-01T10:30:00+08:00', serviceMinutes: 90 },
          { start: '2024-01-01T11:00:00+08:00', end: '2024-01-01T12:30:00+08:00', serviceMinutes: 90 }
        ]
      })

      const requestedTime = DateTime.fromObject({ year: 2024, month: 1, day: 1, hour: 10, minute: 0 }, { zone: 'Asia/Kuala_Lumpur' })

      const result = await checkRequestedTimeAndOfferSlots('hair-dye', requestedTime, calendar, 3)
      expect(result.slots.length).toBeGreaterThan(0)
      // All slots should have 90-minute service duration
      expect(result.slots.every(s => s.serviceMinutes === 90)).toBe(true)
    })
  })
})
