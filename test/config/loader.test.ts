import { describe, it, expect, beforeEach } from 'vitest'
import { loadSalonConfig, SalonConfigSchema } from '../../src/config/loader.js'

describe('Salon config loader', () => {
  describe('loadSalonConfig', () => {
    it('loads valid salon.json successfully', () => {
      const config = loadSalonConfig()
      
      expect(config).toBeDefined()
      expect(config.name).toBe('Salon Mawar')
      expect(config.address).toBe('123 Jalan Merdeka, 50000 Kuala Lumpur, Malaysia')
      expect(config.phone).toBe('+603-1234 5678')
      expect(config.bufferMinutes).toBe(15)
      expect(config.services).toHaveLength(6)
    })

    it('opening hours are correctly loaded', () => {
      const config = loadSalonConfig()
      
      expect(config.openingHours.monday.open).toBe('09:00')
      expect(config.openingHours.monday.close).toBe('18:00')
      expect(config.openingHours.saturday.open).toBe('09:00')
      expect(config.openingHours.saturday.close).toBe('16:00')
      expect(config.openingHours.sunday.open).toBe(null)
      expect(config.openingHours.sunday.close).toBe(null)
    })

    it('services array contains correct data', () => {
      const config = loadSalonConfig()
      
      expect(config.services[0]).toEqual({
        id: 'haircut',
        name: 'Haircut',
        minutes: 30,
        priceRm: 25
      })
      expect(config.services[5]).toEqual({
        id: 'full-hair',
        name: 'Full Hair Styling',
        minutes: 120,
        priceRm: 150
      })
    })
  })

  describe('SalonConfigSchema validation', () => {
    it('rejects config with missing name', () => {
      const invalidConfig = {
        address: '123 Test St',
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
        services: [{ id: 'haircut', name: 'Haircut', minutes: 30, priceRm: 25 }],
        bufferMinutes: 15
      }
      
      expect(() => SalonConfigSchema.parse(invalidConfig)).toThrow(/name/)
    })

    it('rejects config with missing services array', () => {
      const invalidConfig = {
        name: 'Salon Mawar',
        address: '123 Test St',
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
        bufferMinutes: 15
      }
      
      expect(() => SalonConfigSchema.parse(invalidConfig)).toThrow(/services/)
    })

    it('rejects empty services array', () => {
      const invalidConfig = {
        name: 'Salon Mawar',
        address: '123 Test St',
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
        services: [],
        bufferMinutes: 15
      }
      
      expect(() => SalonConfigSchema.parse(invalidConfig)).toThrow(/services/)
    })

    it('rejects invalid time format (not HH:MM 24h)', () => {
      const invalidConfig = {
        name: 'Salon Mawar',
        address: '123 Test St',
        phone: '+603-1234 5678',
        openingHours: {
          monday: { open: '9am', close: '6pm' },
          tuesday: { open: '09:00', close: '18:00' },
          wednesday: { open: '09:00', close: '18:00' },
          thursday: { open: '09:00', close: '18:00' },
          friday: { open: '09:00', close: '18:00' },
          saturday: { open: '09:00', close: '16:00' },
          sunday: { open: null, close: null }
        },
        services: [{ id: 'haircut', name: 'Haircut', minutes: 30, priceRm: 25 }],
        bufferMinutes: 15
      }
      
      expect(() => SalonConfigSchema.parse(invalidConfig)).toThrow(/Must be HH:MM 24h format/)
    })

    it('rejects service with negative minutes', () => {
      const invalidConfig = {
        name: 'Salon Mawar',
        address: '123 Test St',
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
        services: [{ id: 'haircut', name: 'Haircut', minutes: -30, priceRm: 25 }],
        bufferMinutes: 15
      }
      
      expect(() => SalonConfigSchema.parse(invalidConfig)).toThrow(/minutes/)
    })

    it('rejects service with missing id', () => {
      const invalidConfig = {
        name: 'Salon Mawar',
        address: '123 Test St',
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
        services: [{ name: 'Haircut', minutes: 30, priceRm: 25 }],
        bufferMinutes: 15
      }
      
      expect(() => SalonConfigSchema.parse(invalidConfig)).toThrow(/Required/)
    })

    it('accepts valid config with exactly 1 service', () => {
      const validConfig = {
        name: 'Salon Mawar',
        address: '123 Test St',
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
        services: [{ id: 'haircut', name: 'Haircut', minutes: 30, priceRm: 25 }],
        bufferMinutes: 15
      }
      
      const result = SalonConfigSchema.parse(validConfig)
      expect(result.services).toHaveLength(1)
    })

    it('rejects service with negative price', () => {
      const invalidConfig = {
        name: 'Salon Mawar',
        address: '123 Test St',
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
        services: [{ id: 'haircut', name: 'Haircut', minutes: 30, priceRm: -25 }],
        bufferMinutes: 15
      }
      
      expect(() => SalonConfigSchema.parse(invalidConfig)).toThrow(/priceRm/)
    })
  })
})
