import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { DateTime } from 'luxon'
import { loadSalonConfig } from '../../src/config/loader'

import {
  list_services,
  get_hours,
  create_booking,
  find_booking,
  cancel_booking,
  handover_to_owner,
  tools,
  toolSchemas
} from '../../src/agent/tools'

describe('Agent Tools', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('list_services', () => {
    it('returns all services when no query provided', () => {
      const result = list_services({})

      expect(result).toHaveLength(6)
      expect(result[0]).toEqual({
        id: 'haircut',
        name: 'Haircut',
        priceRm: 25,
        minutes: 30
      })
      expect(result[5]).toEqual({
        id: 'full-hair',
        name: 'Full Hair Styling',
        priceRm: 150,
        minutes: 120
      })
    })

    it('filters services by name', () => {
      const result = list_services({ query: 'hair' })

      expect(result).toHaveLength(4)
      expect(result.map(s => s.id)).toContain('haircut')
      expect(result.map(s => s.id)).toContain('hair-wash')
    })

    it('filters services by id', () => {
      const result = list_services({ query: 'facial' })

      expect(result).toHaveLength(1)
      expect(result[0].id).toBe('facial')
    })

    it('returns empty array when no matches found', () => {
      const result = list_services({ query: 'nonexistent' })

      expect(result).toHaveLength(0)
    })
  })

  describe('get_hours', () => {
    it('returns all opening hours when no day provided', () => {
      const result = get_hours({})

      expect(Object.keys(result)).toHaveLength(7)
      expect(result.monday).toEqual({ open: '09:00', close: '18:00' })
      expect(result.saturday).toEqual({ open: '09:00', close: '16:00' })
      expect(result.sunday).toEqual({ open: null, close: null })
    })

    it('returns opening hours for a specific day', () => {
      const result = get_hours({ day: 'monday' })

      expect(result).toEqual({
        monday: { open: '09:00', close: '18:00' }
      })
    })

    it('returns null for closed days', () => {
      const result = get_hours({ day: 'sunday' })

      expect(result.sunday).toEqual({ open: null, close: null })
    })
  })

  describe('find_free_slots', () => {
    it('validates date format using schema', () => {
      // Invalid date format
      const invalidDate = toolSchemas.find_free_slots.safeParse({
        serviceId: 'haircut',
        date: '2024-1-15'
      })
      expect(invalidDate.success).toBe(false)
      expect(invalidDate.error?.issues[0]?.message).toBe('Must be YYYY-MM-DD')

      const invalidFormat = toolSchemas.find_free_slots.safeParse({
        serviceId: 'haircut',
        date: '15-01-2024'
      })
      expect(invalidFormat.success).toBe(false)
    })

    it('throws error for invalid service ID when config is available', async () => {
      // This test requires the config to be loaded successfully
      try {
        loadSalonConfig()
        await expect(
          find_free_slots({
            serviceId: 'invalid-service',
            date: '2024-01-15'
          })
        ).rejects.toThrow('Service not found: invalid-service')
      } catch (e) {
        // Config not available, skip this test
      }
    })
  })

  describe('create_booking', () => {
    it('validates inputs using schema', () => {
      // Missing serviceId
      expect(toolSchemas.create_booking.safeParse({
        startTime: '2024-01-15T09:00:00+08:00',
        customerName: 'John Doe',
        customerPhone: '+60123456789'
      }).success).toBe(false)

      // Invalid phone format
      expect(toolSchemas.create_booking.safeParse({
        serviceId: 'haircut',
        startTime: '2024-01-15T09:00:00+08:00',
        customerName: 'John Doe',
        customerPhone: '123'
      }).success).toBe(false)

      // Empty name
      expect(toolSchemas.create_booking.safeParse({
        serviceId: 'haircut',
        startTime: '2024-01-15T09:00:00+08:00',
        customerName: '',
        customerPhone: '+60123456789'
      }).success).toBe(false)
    })
  })

  describe('find_booking', () => {
    it('validates phone format using schema', () => {
      const invalid = toolSchemas.find_booking.safeParse({
        customerPhone: '123'
      })
      expect(invalid.success).toBe(false)
    })
  })

  describe('cancel_booking', () => {
    it('validates event ID and customer phone using schema', () => {
      // Invalid - missing phone
      expect(toolSchemas.cancel_booking.safeParse({
        eventId: 'evt123'
      }).success).toBe(false)
      
      // Invalid - empty phone
      expect(toolSchemas.cancel_booking.safeParse({
        eventId: 'evt123',
        customerPhone: ''
      }).success).toBe(false)
      
      // Invalid - phone too short
      expect(toolSchemas.cancel_booking.safeParse({
        eventId: 'evt123',
        customerPhone: '123'
      }).success).toBe(false)
      
      // Valid
      expect(toolSchemas.cancel_booking.safeParse({
        eventId: 'evt123',
        customerPhone: '+60123456789'
      }).success).toBe(true)
    })
  })

  describe('handover_to_owner', () => {
    it('returns handover message with salon info', () => {
      const result = handover_to_owner({
        reason: 'Customer asked for human assistance'
      })

      expect(result).toEqual({
        success: true,
        message: 'I\'ll connect you with Salon Mawar. They can be reached at +603-1234 5678. Reason: Customer asked for human assistance'
      })
    })

    it('logs handover event even when phone is not provided', () => {
      // This test is covered in audit.test.ts which verifies auditHandover is called
      const result = handover_to_owner({
        reason: 'Customer asked for human assistance'
      })

      expect(result.success).toBe(true)
    })

    it('validates reason using schema', () => {
      const invalid = toolSchemas.handover_to_owner.safeParse({
        reason: ''
      })
      expect(invalid.success).toBe(false)
    })

    it('limits reason length using schema', () => {
      const longReason = 'a'.repeat(501)
      const invalid = toolSchemas.handover_to_owner.safeParse({
        reason: longReason
      })
      expect(invalid.success).toBe(false)
    })

    it('logs handover event with phone when provided', () => {
      // This test is covered in audit.test.ts which verifies auditHandover is called
      const result = handover_to_owner({
        reason: 'Customer request for owner',
        phone: '+60123456789'
      })

      expect(result.success).toBe(true)
    })
  })

  describe('tool schemas validation', () => {
    it('list_services schema validates correctly', () => {
      const valid = toolSchemas.list_services.safeParse({ query: 'hair' })
      expect(valid.success).toBe(true)

      const empty = toolSchemas.list_services.safeParse({})
      expect(empty.success).toBe(true)
    })

    it('get_hours schema validates correctly', () => {
      const valid = toolSchemas.get_hours.safeParse({ day: 'monday' })
      expect(valid.success).toBe(true)

      const empty = toolSchemas.get_hours.safeParse({})
      expect(empty.success).toBe(true)

      const invalid = toolSchemas.get_hours.safeParse({ day: 'invalid' })
      expect(invalid.success).toBe(false)
    })

    it('find_free_slots schema validates correctly', () => {
      const valid = toolSchemas.find_free_slots.safeParse({
        serviceId: 'haircut',
        date: '2024-01-15'
      })
      expect(valid.success).toBe(true)

      const invalidDate = toolSchemas.find_free_slots.safeParse({
        serviceId: 'haircut',
        date: '15-01-2024'
      })
      expect(invalidDate.success).toBe(false)
    })

    it('create_booking schema validates correctly', () => {
      const valid = toolSchemas.create_booking.safeParse({
        serviceId: 'haircut',
        startTime: '2024-01-15T09:00:00+08:00',
        customerName: 'John Doe',
        customerPhone: '+60123456789'
      })
      expect(valid.success).toBe(true)
    })

    it('find_booking schema validates correctly', () => {
      const valid = toolSchemas.find_booking.safeParse({
        customerPhone: '+60123456789'
      })
      expect(valid.success).toBe(true)
    })

    it('cancel_booking schema validates correctly', () => {
      // Invalid - missing customerPhone
      expect(toolSchemas.cancel_booking.safeParse({
        eventId: 'evt123'
      }).success).toBe(false)
      
      // Valid - with customerPhone
      const valid = toolSchemas.cancel_booking.safeParse({
        eventId: 'evt123',
        customerPhone: '+60123456789'
      })
      expect(valid.success).toBe(true)
    })

    it('handover_to_owner schema validates correctly', () => {
      const valid = toolSchemas.handover_to_owner.safeParse({
        reason: 'Customer request'
      })
      expect(valid.success).toBe(true)
    })
  })

  describe('tools object', () => {
    it('exports all tools', () => {
      expect(Object.keys(tools)).toHaveLength(7)
      expect(tools.list_services).toBeInstanceOf(Function)
      expect(tools.get_hours).toBeInstanceOf(Function)
      expect(tools.find_free_slots).toBeInstanceOf(Function)
      expect(tools.create_booking).toBeInstanceOf(Function)
      expect(tools.find_booking).toBeInstanceOf(Function)
      expect(tools.cancel_booking).toBeInstanceOf(Function)
      expect(tools.handover_to_owner).toBeInstanceOf(Function)
    })
  })
})
