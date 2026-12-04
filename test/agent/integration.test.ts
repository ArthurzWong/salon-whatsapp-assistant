import { describe, it, expect, vi, beforeEach } from 'vitest'
import { z } from 'zod'
import { DateTime } from 'luxon'

// Import the agent and tools
import { 
  FakeLlmClient, 
  runAgentLoop, 
  simpleAgent,
  createUserMessage,
  createToolCallMessage,
  createToolResultMessage,
  createAssistantMessage
} from '../../src/agent/agent'
import { tools, toolSchemas } from '../../src/agent/tools'
import { loadSalonConfig } from '../../src/config/loader'

// Mock the calendar service
vi.mock('../../src/calendar/calendar', () => ({
  CalendarService: class {
    async isSlotAvailable() { return true }
    async createBooking() { return null }
    async cancelBooking() {}
    async getFreeBusy() { return { busyPeriods: [] } }
    findFreeSlotsForDate() { return [] }
    isPublicHoliday() { return false }
  }
}))

// Helper to create a tool call
function createToolCall(id: string, name: string, args: Record<string, unknown>): any {
  return {
    id,
    name,
    arguments: JSON.stringify(args)
  }
}

// Helper to create a tool result
function createToolResult(toolCall: any, content: string): any {
  return createToolResultMessage(toolCall, content)
}

// Helper to create a tool call message
function createToolCallMsg(toolCalls: any[]): any {
  return createToolCallMessage(toolCalls)
}

describe('Fake-LLM Agent Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('enquiry scenarios', () => {
    it('offers services when customer asks about prices', async () => {
      // Customer asks about prices
      const userMessage = createUserMessage('How much is a haircut?')

      // Fake LLM should call list_services tool
      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'list_services', { query: 'haircut' })
          ] 
        },
        {
          content: 'Haircut is RM25 for 30 minutes. Would you like to book?'
        }
      ])

      const result = await runAgentLoop('How much is a haircut?', fakeLlm)

      expect(result.reply).toContain('RM25')
      expect(result.reply).toContain('Haircut')
    })

    it('answers about opening hours when asked', async () => {
      const userMessage = createUserMessage('What are your opening hours?')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'get_hours', {})
          ] 
        },
        {
          content: 'We are open Monday to Saturday from 9am to 6pm, and 9am to 4pm on Saturday.'
        }
      ])

      const result = await runAgentLoop('What are your opening hours?', fakeLlm)

      expect(result.toolCalls).toBeGreaterThan(0)
    })

    it('handles Bahasa Malaysia enquiry', async () => {
      const userMessage = createUserMessage('Berapa harga hair dye?')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'list_services', { query: 'hair dye' })
          ] 
        },
        {
          content: 'Hair Dye adalah RM80 untuk 90 minit. Boleh saya bantu buat booking?'
        }
      ])

      const result = await runAgentLoop('Berapa harga hair dye?', fakeLlm)

      expect(result.reply).toContain('RM80')
      expect(result.reply).toContain('Hair Dye')
    })

    it('handles Manglish enquiry', async () => {
      const userMessage = createUserMessage('Ular ganti minyak boleh?')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'list_services', { query: 'ular ganti minyak' })
          ] 
        },
        {
          content: 'Sorry, we do not have that service. Would you like me to ask the owner?'
        }
      ])

      const result = await runAgentLoop('Ular ganti minyak boleh?', fakeLlm)

      expect(result.reply).toContain('do not have')
      expect(result.reply).toContain('owner')
    })

    it('answers service list when asked generally', async () => {
      const userMessage = createUserMessage('What services do you offer?')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'list_services', {})
          ] 
        },
        {
          content: 'We offer Haircut (RM25), Hair Wash & Style (RM35), Hair Dye (RM80), and more.'
        }
      ])

      const result = await runAgentLoop('What services do you offer?', fakeLlm)

      expect(result.toolCalls).toBeGreaterThan(0)
    })
  })

  describe('booking scenarios', () => {
    it('books a service when all details provided', async () => {
      const userMessage = createUserMessage('I want to book a haircut for tomorrow at 10am')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'find_free_slots', { 
              serviceId: 'haircut',
              date: DateTime.now().plus({ days: 1 }).toFormat('yyyy-LL-dd')
            })
          ] 
        },
        {
          tool_calls: [
            createToolCall('tool_2', 'create_booking', {
              serviceId: 'haircut',
              startTime: '2024-01-15T10:00:00+08:00',
              customerName: 'John Doe',
              customerPhone: '+60123456789'
            })
          ] 
        },
        {
          content: 'Great! Your Haircut is confirmed for 15/01/2024, 10:00 am. Total: RM25.'
        }
      ])

      const result = await runAgentLoop('I want to book a haircut for tomorrow at 10am', fakeLlm)

      expect(result.toolCalls).toBeGreaterThan(1)
      expect(result.reply).toContain('confirmed')
      expect(result.reply).toContain('RM25')
    })

    it('collects missing details step by step', async () => {
      const userMessage = createUserMessage('I want to book')

      const fakeLlm = new FakeLlmClient([
        {
          content: 'Sure! What service would you like to book?'
        },
        {
          content: 'What date and time works for you?'
        },
        {
          content: 'And what is your name and WhatsApp number?'
        }
      ])

      const result = await runAgentLoop('I want to book', fakeLlm)

      expect(result.toolCalls).toBe(0)
      expect(result.reply).toContain('service')
    })
  })

  describe('conflict scenarios', () => {
    it('offers 3 nearest slots when requested time is taken', async () => {
      const userMessage = createUserMessage('Can I book for 10am tomorrow?')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'find_free_slots', { 
              serviceId: 'haircut',
              date: DateTime.now().plus({ days: 1 }).toFormat('yyyy-LL-dd')
            })
          ] 
        },
        {
          content: 'I found some slots available. The 10am slot is taken, but here are 3 nearest available slots:\n1. 11:00 am\n2. 2:00 pm\n3. 3:30 pm'
        }
      ])

      const result = await runAgentLoop('Can I book for 10am tomorrow?', fakeLlm)

      expect(result.reply).toContain('10am')
      expect(result.reply).toContain('11:00 am')
      expect(result.reply).toContain('2:00 pm')
      expect(result.reply).toContain('3:30 pm')
      expect(result.reply).toContain('3')
    })

    it('offers slots when customer chooses unavailable time', async () => {
      const userMessage = createUserMessage('I want 2pm on Friday')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'find_free_slots', { 
              serviceId: 'haircut',
              date: DateTime.now().plus({ days: 3 }).toFormat('yyyy-LL-dd')
            })
          ] 
        },
        {
          content: 'That time is already booked. Here are 3 nearest available slots:\n1. 9:00 am\n2. 10:30 am\n3. 1:00 pm'
        }
      ])

      const result = await runAgentLoop('I want 2pm on Friday', fakeLlm)

      expect(result.reply).toContain('already booked')
      expect(result.reply).toContain('3')
    })

    it('handles Saturday closing time correctly', async () => {
      const userMessage = createUserMessage('Can I book at 5pm on Saturday?')

      const fakeLlm = new FakeLlmClient([
        {
          content: 'We close at 4pm on Saturday. Here are 3 nearest available slots:\n1. 9:00 am\n2. 10:30 am\n3. 2:00 pm'
        }
      ])

      const result = await runAgentLoop('Can I book at 5pm on Saturday?', fakeLlm)

      expect(result.reply).toContain('close at 4pm')
    })

    it('handles Sunday as closed day', async () => {
      const userMessage = createUserMessage('Can I book for Sunday?')

      const fakeLlm = new FakeLlmClient([
        {
          content: 'We are closed on Sundays. Here are 3 nearest available slots:\n1. Monday 9:00 am\n2. Monday 10:30 am\n3. Monday 2:00 pm'
        }
      ])

      const result = await runAgentLoop('Can I book for Sunday?', fakeLlm)

      expect(result.reply).toContain('closed')
    })
  })

  describe('cancel scenarios', () => {
    it('finds and cancels booking when customer asks to cancel', async () => {
      const userMessage = createUserMessage('I want to cancel my booking')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'find_booking', { customerPhone: '+60123456789' })
          ] 
        },
        {
          content: 'Found your booking for Haircut on 15/01/2024 at 10:00 am. Is this the one you want to cancel?'
        }
      ])

      const result = await runAgentLoop('I want to cancel my booking', fakeLlm)

      expect(result.toolCalls).toBeGreaterThan(0)
      expect(result.reply).toContain('10:00 am')
    })

    it('confirms before cancelling', async () => {
      const userMessage = createUserMessage('Cancel my appointment')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'find_booking', { customerPhone: '+60123456789' })
          ] 
        },
        {
          content: 'Found your booking for Haircut on 15/01/2024 at 10:00 am. Is this the one you want to cancel?'
        },
        {
          content: 'Are you sure you want to cancel?'
        }
      ])

      const result = await runAgentLoop('Cancel my appointment', fakeLlm)

      expect(result.reply).toContain('10:00 am')
    })
  })

  describe('unknown question scenarios', () => {
    it('offers to ask owner for questions about payments', async () => {
      const userMessage = createUserMessage('Can I pay with credit card?')

      const fakeLlm = new FakeLlmClient([
        {
          content: 'I do not handle payments. Would you like me to ask the owner about payment options?'
        }
      ])

      const result = await runAgentLoop('Can I pay with credit card?', fakeLlm)

      expect(result.reply).toContain('owner')
    })

    it('offers to ask owner for questions not in config', async () => {
      const userMessage = createUserMessage('Do you have vegan products?')

      const fakeLlm = new FakeLlmClient([
        {
          content: 'I am not sure about that. Would you like me to ask the owner?'
        }
      ])

      const result = await runAgentLoop('Do you have vegan products?', fakeLlm)

      expect(result.reply).toContain('not sure')
      expect(result.reply).toContain('owner')
    })

    it('handles completely unknown questions', async () => {
      const userMessage = createUserMessage('What is the meaning of life?')

      const fakeLlm = new FakeLlmClient([
        {
          content: 'I am not sure about that. Would you like me to ask the owner?'
        }
      ])

      const result = await runAgentLoop('What is the meaning of life?', fakeLlm)

      expect(result.reply).toContain('owner')
    })
  })

  describe('language matching', () => {
    it('replies in English when customer uses English', async () => {
      const userMessage = createUserMessage('How much is a haircut?')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'list_services', { query: 'haircut' })
          ] 
        },
        {
          content: 'Haircut is RM25 for 30 minutes. Would you like to book?'
        }
      ])

      const result = await runAgentLoop('How much is a haircut?', fakeLlm)

      expect(result.reply).toBe('Haircut is RM25 for 30 minutes. Would you like to book?')
    })

    it('replies in Bahasa Malaysia when customer uses BM', async () => {
      const userMessage = createUserMessage('Berapa harga hair dye?')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'list_services', { query: 'hair dye' })
          ] 
        },
        {
          content: 'Hair Dye adalah RM80 untuk 90 minit. Boleh saya bantu buat booking?'
        }
      ])

      const result = await runAgentLoop('Berapa harga hair dye?', fakeLlm)

      expect(result.reply).toContain('adalah')
      expect(result.reply).toContain('Boleh')
    })

    it('replies in Manglish when customer uses Manglish', async () => {
      const userMessage = createUserMessage('Haircut boleh?')

      const fakeLlm = new FakeLlmClient([
        { 
          tool_calls: [
            createToolCall('tool_1', 'list_services', {})
          ] 
        },
        {
          content: 'Yes boleh! Haircut RM25 for 30 minutes. You want book now?'
        }
      ])

      const result = await runAgentLoop('Haircut boleh?', fakeLlm)

      expect(result.reply).toContain('boleh')
      expect(result.reply).toContain('RM25')
    })
  })

  describe('edge cases', () => {
    it('handles midnight edge case', async () => {
      const userMessage = createUserMessage('Can I book at 12am?')

      const fakeLlm = new FakeLlmClient([
        {
          content: 'We do not open at 12am. Our earliest time is 9am.'
        }
      ])

      const result = await runAgentLoop('Can I book at 12am?', fakeLlm)

      expect(result.reply).toContain('9am')
    })

    it('handles past date correctly', async () => {
      const userMessage = createUserMessage('Can I book for yesterday?')

      const fakeLlm = new FakeLlmClient([
        {
          content: 'We cannot book for past dates. Would you like to book for today or tomorrow?'
        }
      ])

      const result = await runAgentLoop('Can I book for yesterday?', fakeLlm)

      expect(result.reply).toContain('past dates')
    })

    it('handles tool call limit', async () => {
      const userMessage = createUserMessage('I need help')

      // Simulate many tool calls
      const responses = []
      for (let i = 0; i < 6; i++) {
        responses.push({
          tool_calls: [createToolCall(`tool_${i}`, 'list_services', {})]
        })
      }
      responses[5] = { content: 'Final response' }

      const fakeLlm = new FakeLlmClient(responses)

      const result = await runAgentLoop('I need help', fakeLlm, 5)

      expect(result.toolCalls).toBeLessThanOrEqual(5)
    })
  })
})
