import { z } from 'zod'
import { loadSalonConfig } from '../config/loader'
import { CalendarService, CalendarEvent } from '../calendar/calendar'
import { DateTime } from 'luxon'
import { auditLog, auditHandover } from '../jobs/audit'

// Types
type Tools = {
  list_services: typeof list_services
  get_hours: typeof get_hours
  find_free_slots: typeof find_free_slots
  create_booking: typeof create_booking
  find_booking: typeof find_booking
  cancel_booking: typeof cancel_booking
  handover_to_owner: typeof handover_to_owner
}

// =============================================================================
// Tool 1: list_services
// =============================================================================

const list_servicesSchema = z.object({
  query: z.string().optional()
})

type ListServicesInput = z.infer<typeof list_servicesSchema>
type ListServicesOutput = Array<{
  id: string
  name: string
  priceRm: number
  minutes: number
}>

export const list_services = ({ query }: ListServicesInput): ListServicesOutput => {
  const config = loadSalonConfig()
  
  if (!query) {
    return config.services.map(s => ({
      id: s.id,
      name: s.name,
      priceRm: s.priceRm,
      minutes: s.minutes
    }))
  }

  const searchTerm = query.toLowerCase()
  return config.services.filter(s =>
    s.name.toLowerCase().includes(searchTerm) ||
    s.id.toLowerCase().includes(searchTerm)
  ).map(s => ({
    id: s.id,
    name: s.name,
    priceRm: s.priceRm,
    minutes: s.minutes
  }))
}

export { list_servicesSchema }

// =============================================================================
// Tool 2: get_hours
// =============================================================================

const get_hoursSchema = z.object({
  day: z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']).optional()
})

type GetHoursInput = z.infer<typeof get_hoursSchema>
type GetHoursOutput = Record<string, { open: string | null; close: string | null }>

export const get_hours = ({ day }: GetHoursInput): GetHoursOutput => {
  const config = loadSalonConfig()
  
  if (day) {
    return {
      [day]: {
        open: config.openingHours[day].open,
        close: config.openingHours[day].close
      }
    }
  }

  return config.openingHours
}

export { get_hoursSchema }

// =============================================================================
// Tool 3: find_free_slots
// =============================================================================

const find_free_slotsSchema = z.object({
  serviceId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD')
})

type FindFreeSlotsInput = z.infer<typeof find_free_slotsSchema>
type FindFreeSlotsOutput = Array<{
  start: string
  end: string
  serviceMinutes: number
}>

export const find_free_slots = async (
  { serviceId, date }: FindFreeSlotsInput
): Promise<FindFreeSlotsOutput> => {
  const config = loadSalonConfig()
  const calendar = new CalendarService()
  
  const service = config.services.find(s => s.id === serviceId)
  if (!service) {
    throw new Error(`Service not found: ${serviceId}`)
  }

  const dateObj = DateTime.fromFormat(date, 'yyyy-LL-dd', {
    zone: 'Asia/Kuala_Lumpur'
  })

  // Check if it's a public holiday (closed day)
  if (calendar.isPublicHoliday(dateObj)) {
    return []
  }

  // Find all slots for this date
  const allSlots = calendar.findFreeSlotsForDate(dateObj, service.minutes)

  // Filter out already booked slots
  const freeSlots: Array<{
    start: string
    end: string
    serviceMinutes: number
  }> = []
  for (const slot of allSlots) {
    const slotStart = DateTime.fromISO(slot.start, { zone: 'Asia/Kuala_Lumpur' })
    const slotEnd = DateTime.fromISO(slot.end, { zone: 'Asia/Kuala_Lumpur' })
    
    const isAvailable = await calendar.isSlotAvailable(slotStart, slotEnd)
    if (isAvailable) {
      freeSlots.push({
        start: slot.start,
        end: slot.end,
        serviceMinutes: service.minutes
      })
    }
  }

  return freeSlots
}

export { find_free_slotsSchema }

// =============================================================================
// Tool 4: create_booking
// =============================================================================

const create_bookingSchema = z.object({
  serviceId: z.string(),
  startTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/, 'Must be ISO format'),
  customerName: z.string().min(1).max(100),
  customerPhone: z.string().min(5).max(20)
})

type CreateBookingInput = z.infer<typeof create_bookingSchema>
type CreateBookingOutput = CalendarEvent | null

export const create_booking = async (
  { serviceId, startTime, customerName, customerPhone }: CreateBookingInput
): Promise<CreateBookingOutput> => {
  const calendar = new CalendarService()
  
  const startDateTime = DateTime.fromISO(startTime, {
    zone: 'Asia/Kuala_Lumpur'
  })

  const event = await calendar.createBooking(
    serviceId,
    startDateTime,
    customerName,
    customerPhone
  )

  // Log the booking creation if successful
  if (event) {
    auditLog({
      channel: 'whatsapp',
      phone: customerPhone,
      message: `Booking created: ${event.summary}`,
      toolsCalled: ['create_booking']
    })
  }

  return event
}

export { create_bookingSchema }

// =============================================================================
// Tool 5: find_booking
// =============================================================================

const find_bookingSchema = z.object({
  customerPhone: z.string().min(5).max(20)
})

type FindBookingInput = z.infer<typeof find_bookingSchema>
type FindBookingOutput = Array<{
  id: string
  summary: string
  start: string
  end: string
  phone: string
  serviceId: string
  serviceName?: string
}>

export const find_booking = async (
  { customerPhone }: FindBookingInput
): Promise<FindBookingOutput> => {
  // For now, return empty array
  // A real implementation would query Google Calendar for events with matching phone numbers
  return []
}

export { find_bookingSchema }

// =============================================================================
// Tool 6: cancel_booking
// =============================================================================

const cancel_bookingSchema = z.object({
  eventId: z.string().min(1),
  customerPhone: z.string().min(5).max(20)
})

type CancelBookingInput = z.infer<typeof cancel_bookingSchema>
type CancelBookingOutput = void

export const cancel_booking = async (
  { eventId, customerPhone }: CancelBookingInput
): Promise<void> => {
  const calendar = new CalendarService()
  
  await calendar.cancelBooking(eventId)

  // Log the booking cancellation
  auditLog({
    channel: 'whatsapp',
    phone: customerPhone,
    message: `Booking cancelled: eventId ${eventId}`,
    toolsCalled: ['cancel_booking']
  })
}

export { cancel_bookingSchema }

// =============================================================================
// Tool 7: handover_to_owner
// =============================================================================

const handover_to_ownerSchema = z.object({
  reason: z.string().min(1).max(500),
  phone: z.string().min(5).max(20).optional()
})

type HandoverToOwnerInput = z.infer<typeof handover_to_ownerSchema>
type HandoverToOwnerOutput = {
  success: boolean
  message: string
}

export const handover_to_owner = (
  { reason, phone }: HandoverToOwnerInput
): HandoverToOwnerOutput => {
  const config = loadSalonConfig()
  
  // Always audit the handover event
  // If phone is not provided, use a placeholder (e.g., "unknown")
  auditHandover({
    phone: phone || 'unknown',
    reason,
    salonContact: config.phone
  })
  
  return {
    success: true,
    message: `I'll connect you with ${config.name}. They can be reached at ${config.phone}. Reason: ${reason}`
  }
}

export { handover_to_ownerSchema }

// =============================================================================
// Export all tools
// =============================================================================

export const tools: Tools = {
  list_services,
  get_hours,
  find_free_slots,
  create_booking,
  find_booking,
  cancel_booking,
  handover_to_owner
}

export const toolSchemas = {
  list_services: list_servicesSchema,
  get_hours: get_hoursSchema,
  find_free_slots: find_free_slotsSchema,
  create_booking: create_bookingSchema,
  find_booking: find_bookingSchema,
  cancel_booking: cancel_bookingSchema,
  handover_to_owner: handover_to_ownerSchema
}
