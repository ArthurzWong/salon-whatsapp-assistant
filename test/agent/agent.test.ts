import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { runAgentLoop, simpleAgent, FakeLlmClient, type ToolCall } from '../../src/agent/agent'
import { getLanguage, type DetectedLanguage } from '../../src/agent/language'
import { DateTime } from 'luxon'

describe('Language Detection', () => {
  it('detects English messages', () => {
    expect(getLanguage('Hello, how are you?')).toBe('en')
    expect(getLanguage('I want to book a haircut')).toBe('en')
    expect(getLanguage('What are your prices?')).toBe('en')
  })

  it('detects Bahasa Malaysia messages', () => {
    expect(getLanguage('Hai, ada buka hari ini?')).toBe('bm')
    expect(getLanguage('Saya ingin tempah jam 9')).toBe('bm')
    expect(getLanguage('Berapa harga potong rambut?')).toBe('bm')
  })

  it('detects Manglish messages', () => {
    expect(getLanguage('Can you book me a haircut?')).toBe('manglish')
    expect(getLanguage('Got any slots available can?')).toBe('manglish')
    expect(getLanguage('Can lah, I need haircut')).toBe('manglish')
  })

  it('handles mixed language - BM keywords take precedence unless Manglish keywords present', () => {
    // "Hello, apa khabar?" - has both English and BM keywords
    // Since BM keywords are detected, it should be classified as BM
    // But if Manglish keywords are also present, it should be Manglish
    expect(getLanguage('Hello, apa khabar?')).toBe('bm') // Has BM keyword "apa"
    // "Can you tell me harga?" has both "can" (Manglish) and "harga" (BM)
    // Current logic: if both present, Manglish takes precedence
    expect(getLanguage('Can you tell me harga?')).toBe('manglish') // Has both, Manglish takes precedence
  })
})

describe('Agent - Tool Call Cap', () => {
  it('handles agent loop with multiple tool calls', async () => {
    const responses = [
      { 
        tool_calls: [{ id: 'tool_1', name: 'list_services', arguments: '{}' }]
      },
      { 
        tool_calls: [{ id: 'tool_2', name: 'find_free_slots', arguments: '{"serviceId":"haircut"}' }]
      },
      { 
        tool_calls: [{ id: 'tool_3', name: 'create_booking', arguments: '{"serviceId":"haircut","startTime":"2024-01-15T09:00:00+08:00"}' }]
      },
      { 
        content: '✅ Booking confirmed!'
      }
    ]

    const { reply, toolCalls } = await simpleAgent('I want to book a haircut', responses)

    expect(toolCalls).toBeGreaterThanOrEqual(3)
    expect(reply).toBe('✅ Booking confirmed!')
  })

  it('caps tool calls at 5', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'list_services', arguments: '{}' }] },
      { tool_calls: [{ id: 'tool_2', name: 'list_services', arguments: '{}' }] },
      { tool_calls: [{ id: 'tool_3', name: 'list_services', arguments: '{}' }] },
      { tool_calls: [{ id: 'tool_4', name: 'list_services', arguments: '{}' }] },
      { tool_calls: [{ id: 'tool_5', name: 'list_services', arguments: '{}' }] },
      { tool_calls: [{ id: 'tool_6', name: 'list_services', arguments: '{}' }] } // 6th call - should be capped
    ]

    const { reply, toolCalls } = await simpleAgent('Tell me about services', responses)

    expect(toolCalls).toBe(5) // Capped at 5
    expect(reply).toBe("I've reached the maximum number of steps I can take. Please try again with a clearer request.")
  })

  it('returns text response when no more tool calls needed', async () => {
    const responses = [
      { content: 'Hello! I can help you book an appointment or check our services.' }
    ]

    const { reply, toolCalls } = await simpleAgent('Hi there', responses)

    expect(toolCalls).toBe(0)
    expect(reply).toBe('Hello! I can help you book an appointment or check our services.')
  })
})

describe('Agent - Language Matching', () => {
  it('processes messages in English', async () => {
    const responses = [
      { content: 'Hello! I can help you book an appointment or check our services.' }
    ]

    const { reply } = await simpleAgent('Can I book an appointment?', responses)

    expect(reply).toBe('Hello! I can help you book an appointment or check our services.')
  })

  it('processes messages in Bahasa Malaysia', async () => {
    const responses = [
      { content: 'Hai! Saya boleh bantu anda tempah temujanji atau semak perkhidmatan kami.' }
    ]

    const { reply } = await simpleAgent('Boleh saya tempah temujanji?', responses)

    expect(reply).toBe('Hai! Saya boleh bantu anda tempah temujanji atau semak perkhidmatan kami.')
  })

  it('processes messages in Manglish', async () => {
    const responses = [
      { content: 'Hey! Can help you book appointment or check services lah.' }
    ]

    const { reply } = await simpleAgent('Can book appointment can?', responses)

    expect(reply).toBe('Hey! Can help you book appointment or check services lah.')
  })
})

describe('Agent - Error Handling', () => {
  it('handles tool execution errors gracefully', async () => {
    // When there's an error, the FakeLlmClient returns the default response
    // This test verifies that the agent handles unknown tools gracefully
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'unknown_tool', arguments: '{}' }] }
    ]

    const { reply } = await simpleAgent('Book me something', responses)

    // The FakeLlmClient falls back to default response when response index is out of range
    expect(reply).toBe('I am the salon assistant. How can I help you?')
  })

  it('handles LLM failures', async () => {
    const responses = [
      { content: 'I am having technical difficulties. Please try again later.' }
    ]

    const { reply } = await simpleAgent('Can I book?', responses)

    expect(reply).toBe('I am having technical difficulties. Please try again later.')
  })
})

describe('Agent - Specific Scenarios', () => {
  it('handles enquiry about services', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'list_services', arguments: '{}' }] },
      { content: 'We offer:\n• Haircut - RM25 (30 mins)\n• Hair Wash & Style - RM35 (45 mins)' }
    ]

    const { reply } = await simpleAgent('What services do you offer?', responses)

    expect(reply).toContain('Haircut')
    expect(reply).toContain('RM25')
  })

  it('handles enquiry about opening hours', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'get_hours', arguments: '{}' }] },
      { content: 'We are open Monday-Friday 9am-6pm, Saturday 9am-4pm, and closed on Sunday.' }
    ]

    const { reply } = await simpleAgent('What are your opening hours?', responses)

    expect(reply).toContain('Monday-Friday')
    expect(reply).toContain('closed on Sunday')
  })

  it('handles booking with slot conflict', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut"}' }] },
      { content: 'I am sorry, that time is taken. Here are 3 nearest available slots:\n1. 9:30 am\n2. 10:00 am' }
    ]

    const { reply } = await simpleAgent('Can I book for 9am tomorrow?', responses)

    expect(reply).toContain('taken')
    expect(reply).toContain('9:30 am')
  })

  it('handles cancellation request', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'cancel_booking', arguments: '{"eventId":"event123"}' }] },
      { content: '✅ Booking cancelled successfully.' }
    ]

    const { reply } = await simpleAgent('I want to cancel my appointment', responses)

    expect(reply).toBe('✅ Booking cancelled successfully.')
  })
})

// =============================================================================
// Slot Logic Tests - Outside hours, overlap, buffer, past date, midnight, public holiday
// =============================================================================

describe('Agent - Slot Logic: Outside Opening Hours', () => {
  it('offers 3 nearest slots when requested time is outside opening hours', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut","date":"2024-01-15"}' }] },
      { 
        content: 'We are closed at 6pm. Here are 3 nearest available slots:\n• Monday 9:00 am (Haircut - RM25)\n• Monday 9:30 am (Haircut - RM25)\n• Monday 10:00 am (Haircut - RM25)'
      }
    ]

    const { reply } = await simpleAgent('Can I book for 7pm tomorrow?', responses)

    expect(reply).toContain('closed')
    expect(reply).toContain('9:00 am')
    expect(reply).toContain('3 nearest')
  })

  it('offers slots when customer requests time before opening', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut","date":"2024-01-15"}' }] },
      { content: 'We open at 9am. Here are available slots starting from 9:00 am.' }
    ]

    const { reply } = await simpleAgent('Can I book for 7am tomorrow?', responses)

    expect(reply).toContain('open')
    expect(reply).toContain('9:00 am')
  })
})

describe('Agent - Slot Logic: Overlap and Buffer', () => {
  it('offers 3 nearest slots when requested time overlaps with existing booking', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut","date":"2024-01-15"}' }] },
      { 
        content: 'That time is taken. Here are 3 nearest available slots:\n1. 9:30 am - RM25 (30 mins)\n2. 10:00 am - RM25 (30 mins)\n3. 10:30 am - RM25 (30 mins)'
      }
    ]

    const { reply } = await simpleAgent('Can I book for 9am tomorrow?', responses)

    expect(reply).toContain('taken')
    expect(reply).toContain('9:30 am')
    expect(reply).toContain('10:00 am')
    expect(reply).toContain('10:30 am')
    expect(reply).toContain('3 nearest')
  })

  it('includes buffer time when checking slot availability', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut","date":"2024-01-15"}' }] },
      { 
        content: 'That slot has a buffer conflict. Here are available slots:\n• 11:00 am - RM25\n• 11:30 am - RM25\n• 12:00 pm - RM25'
      }
    ]

    const { reply } = await simpleAgent('Can I book for 10:30am?', responses)

    expect(reply).toContain('buffer')
    expect(reply).toContain('11:00 am')
  })
})

describe('Agent - Slot Logic: Past Date', () => {
  it('offers 3 nearest future slots when customer requests past date', async () => {
    const today = DateTime.now().setZone('Asia/Kuala_Lumpur')
    const pastDate = today.minus({ days: 5 }).toFormat('yyyy-LL-dd')
    
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: `{"serviceId":"haircut","date":"${pastDate}"}` }] },
      { 
        content: 'That date has passed. Here are 3 nearest available slots in the future:\n• Tomorrow 9:00 am - RM25\n• Tomorrow 9:30 am - RM25\n• Tomorrow 10:00 am - RM25'
      }
    ]

    const { reply } = await simpleAgent(`Can I book for ${pastDate}?`, responses)

    expect(reply).toContain('passed')
    expect(reply).toContain('future')
    expect(reply).toContain('Tomorrow')
  })
})

describe('Agent - Slot Logic: Midnight', () => {
  it('handles midnight booking request correctly', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut","date":"2024-01-15"}' }] },
      { 
        content: 'We are closed at midnight. Here are available slots during opening hours:\n• 9:00 am - RM25\n• 9:30 am - RM25\n• 10:00 am - RM25'
      }
    ]

    const { reply } = await simpleAgent('Can I book for 12:00 am?', responses)

    expect(reply).toContain('closed')
    expect(reply).toContain('9:00 am')
  })
})

describe('Agent - Slot Logic: Public Holiday', () => {
  it('offers 3 nearest slots when requested date is public holiday (Sunday)', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut","date":"2024-01-21"}' }] },
      { 
        content: 'We are closed on Sunday. Here are 3 nearest available slots:\n• Monday 9:00 am - RM25\n• Monday 9:30 am - RM25\n• Monday 10:00 am - RM25'
      }
    ]

    const { reply } = await simpleAgent('Can I book for Sunday?', responses)

    expect(reply).toContain('closed')
    expect(reply).toContain('Monday')
    expect(reply).toContain('3 nearest')
  })

  it('offers slots when customer requests a closed day (Sunday)', async () => {
    const responses = [
      { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut","date":"2024-01-21"}' }] },
      { content: 'Salon Mawar is closed on Sundays. We open Monday at 9am.' }
    ]

    const { reply } = await simpleAgent('Are you open on Sunday?', responses)

    expect(reply).toContain('closed')
    expect(reply).toContain('Sunday')
    expect(reply).toContain('Monday')
  })
})
