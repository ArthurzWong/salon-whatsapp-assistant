import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { runAgentLoop, simpleAgent, type AgentMessage, type ToolCall } from '../../src/agent/agent'
import { FakeLlmClient, type LlmClient } from '../../src/agent/agent'
import { getSession, addMessage, clearSession } from '../../src/agent/sessions'

describe('Session Management', () => {
  beforeEach(() => {
    clearSession('test-phone')
  })

  afterEach(() => {
    clearSession('test-phone')
    vi.clearAllMocks()
  })

  it('stores and retrieves conversation history', () => {
    const phone = 'test-phone'
    
    // Add first message
    addMessage(phone, { role: 'user', content: 'hi' })
    expect(getSession(phone)).toHaveLength(1)
    
    // Add second message
    addMessage(phone, { role: 'assistant', content: 'Hello!' })
    expect(getSession(phone)).toHaveLength(2)
    
    // Verify history is retrieved
    expect(getSession(phone)[0]).toEqual({ role: 'user', content: 'hi' })
    expect(getSession(phone)[1]).toEqual({ role: 'assistant', content: 'Hello!' })
  })

  it('clears session when requested', () => {
    const phone = 'test-phone'
    addMessage(phone, { role: 'user', content: 'test' })
    expect(getSession(phone)).toHaveLength(1)
    
    clearSession(phone)
    expect(getSession(phone)).toHaveLength(0)
  })
})

describe('Two-turn Booking Conversation', () => {
  it('completes booking without re-asking for service', async () => {
    clearSession('test-phone')
    
    // Mock LLM responses for two-turn booking
    const responses: { content?: string; tool_calls?: ToolCall[] }[] = [
      // First turn: customer says service
      { 
        tool_calls: [{ 
          id: 'tool_1', 
          name: 'find_free_slots', 
          arguments: '{"serviceId":"haircut","date":"2024-01-15"}' 
        }] 
      },
      // Tool result
      { 
        content: 'Available slots: 09:00-09:30, 10:00-10:30' 
      },
      // Assistant asks for time (simulated by returning partial response)
      { 
        tool_calls: [{ 
          id: 'tool_2', 
          name: 'create_booking', 
          arguments: '{"serviceId":"haircut","startTime":"2024-01-15T10:00:00+08:00","customerName":"Test User","customerPhone":"+60123456789"}' 
        }] 
      },
      // Booking confirmation
      { 
        content: '✅ Booking confirmed for 10:00 AM!' 
      }
    ]

    // First message - customer specifies service
    const llm1 = new FakeLlmClient(responses.slice(0, 2))
    await runAgentLoop('I want to book a haircut', llm1 as any, 'test-phone')
    
    // Second message - customer specifies time (or confirms slot)
    // The conversation history should now include the previous exchange
    const history = getSession('test-phone')
    expect(history.length).toBeGreaterThan(0)
    
    const llm2 = new FakeLlmClient(responses.slice(2))
    const result = await runAgentLoop('10:00 works', llm2 as any, 'test-phone')
    
    expect(result.reply).toBe('✅ Booking confirmed for 10:00 AM!')
    expect(result.toolCalls).toBeGreaterThan(0)
    
    clearSession('test-phone')
  })

  it('maintains context across multiple messages', async () => {
    clearSession('test-phone')
    
    const responses1 = [
      { tool_calls: [{ id: 't1', name: 'list_services', arguments: '{}' }] }
    ]
    const responses2 = [
      { tool_calls: [{ id: 't2', name: 'find_free_slots', arguments: '{"serviceId":"haircut","date":"2024-01-15"}' }] }
    ]
    
    // First message
    const llm1 = new FakeLlmClient(responses1)
    await runAgentLoop('what services?', llm1 as any, 'test-phone')
    
    // Second message should include history
    const llm2 = new FakeLlmClient(responses2)
    await runAgentLoop('haircut then', llm2 as any, 'test-phone')
    
    // Verify history was passed to agent
    const history = getSession('test-phone')
    expect(history.length).toBeGreaterThan(0)
    
    // Find the service tool call in history
    const serviceToolCall = history.find(m => 
      m.content?.includes('Haircut') || m.tool_calls?.some(tc => tc.name === 'list_services')
    )
    expect(serviceToolCall).toBeDefined()
    
    clearSession('test-phone')
  })
})
