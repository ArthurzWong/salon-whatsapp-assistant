import { readFileSync } from 'fs'
import { join } from 'path'
import { z } from 'zod'

// Schema for a single opening hour entry
const OpeningHoursSchema = z.object({
  open: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Must be HH:MM 24h format'),
  close: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Must be HH:MM 24h format')
})

const ClosedDaySchema = z.object({
  open: z.literal(null),
  close: z.literal(null)
})

const DayOpeningSchema = z.union([OpeningHoursSchema, ClosedDaySchema])

// Schema for services array
const ServiceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  minutes: z.number().int().positive(),
  priceRm: z.number().int().min(0)
})

// Main salon config schema
export const SalonConfigSchema = z.object({
  name: z.string().min(1),
  address: z.string().min(1),
  phone: z.string().min(1),
  openingHours: z.object({
    monday: DayOpeningSchema,
    tuesday: DayOpeningSchema,
    wednesday: DayOpeningSchema,
    thursday: DayOpeningSchema,
    friday: DayOpeningSchema,
    saturday: DayOpeningSchema,
    sunday: DayOpeningSchema
  }),
  services: z.array(ServiceSchema).min(1),
  bufferMinutes: z.number().int().min(0)
})

export type SalonConfig = z.infer<typeof SalonConfigSchema>

// Load and validate salon config
export function loadSalonConfig(): SalonConfig {
  const configPath = join(__dirname, 'salon.json')
  
  try {
    const rawConfig = readFileSync(configPath, 'utf-8')
    const parsed = JSON.parse(rawConfig)
    const validated = SalonConfigSchema.parse(parsed)
    return validated
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      const errors = error.errors.map(e => `  - ${e.path.join('.')}: ${e.message}`).join('\n')
      throw new Error(`Salon config validation failed:\n${errors}`)
    }
    const errorMessage = error instanceof Error ? error.message : String(error)
    throw new Error(`Failed to load salon config: ${errorMessage}`)
  }
}
