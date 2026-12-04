import { describe, it, expect, beforeEach, vi } from 'vitest'
import { Request, Response } from 'express'
import { healthCheck, chat } from '../../src/channels/web'
import { FakeLlmClient, type LlmClient } from '../../src/agent/agent'

// Helper to create mock request
function createMockRequest(overrides: Partial<Request> = {}): Request {
  return {
    body: {
      message: 'Hello',
      phoneNumber: '+60123456789',
      language: 'en',
      ...((overrides.body as unknown) || {})
    },
    headers: {},
    params: {},
    query: {},
    originalUrl: '/api/chat',
    route: { path: '/api/chat', stack: [] },
    method: 'POST',
    app: {
      locals: { llm: undefined }
    },
    ...overrides
  } as Request
}

// Helper to create mock response with spies
function createMockResponse() {
  const res = {
    json: vi.fn(),
    status: vi.fn().mockReturnThis()
  } as unknown as Response

  // Make status return the same object for chaining
  vi.spyOn(res, 'status').mockImplementation((code: number) => {
    res['_statusCode'] = code
    return res
  })

  vi.spyOn(res, 'json').mockImplementation((data: unknown) => {
    res['_sent'] = data
    return res as unknown as Response
  })

  return res
}

describe('Web Chat Channel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('healthCheck', () => {
    it('returns status ok with service info', () => {
      const req = {} as Request
      let sentJson: unknown = null

      const res = {
        json: (data: unknown) => { sentJson = data }
      } as unknown as Response

      healthCheck(req, res)

      expect(sentJson).toMatchObject({
        status: 'ok',
        service: 'salon-whatsapp-assistant'
      })
      expect((sentJson as Record<string, unknown>).timestamp).toBeDefined()
    })
  })

  describe('POST /api/chat', () => {
    it('handles web chat message: returns reply and toolCalls count', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello, I want to book a haircut',
          phoneNumber: '+60123456789'
        }
      })

      const responses = [
        { content: 'Hello! I can help you book a haircut.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Hello! I can help you book a haircut.',
        toolCalls: 0
      })
    })

    it('handles agent loop with tool calls: returns toolsCalled array', async () => {
      const req = createMockRequest({
        body: {
          message: 'What services do you offer?',
          phoneNumber: '+60123456789'
        }
      })

      const responses = [
        { tool_calls: [{ id: 'tool_1', name: 'list_services', arguments: '{}' }] },
        { content: 'We offer Haircut, Hair Wash & Style, and more.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'We offer Haircut, Hair Wash & Style, and more.',
        toolCalls: 1
      })
    })

    it('handles missing message: returns 400 error', async () => {
      const req = createMockRequest({
        body: {
          message: '',
          phoneNumber: '+60123456789'
        }
      })
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(400)
      expect(res.json).toHaveBeenCalled()
    })

    it('handles missing phone number: returns 400 error', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello',
          phoneNumber: ''
        }
      })
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(400)
      expect(res.json).toHaveBeenCalled()
    })

    it('handles invalid message type: returns 400 error', async () => {
      const req = createMockRequest({
        body: {
          message: 123 as unknown as string,
          phoneNumber: '+60123456789'
        }
      })
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(400)
    })

    it('handles missing LLM client: returns 500 error', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello',
          phoneNumber: '+60123456789'
        }
      })
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(500)
      expect(res.json).toHaveBeenCalledWith({ error: 'LLM client not configured' })
    })

    it('handles server errors gracefully', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello',
          phoneNumber: '+60123456789'
        }
      })
      const fakeLlm = {
        chat: vi.fn().mockRejectedValue(new Error('LLM Error'))
      }
      req.app = { locals: { llm: fakeLlm } }
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(500)
      expect(res.json).toHaveBeenCalledWith({ error: 'Internal server error' })
    })
  })

  describe('Language matching', () => {
    it('processes English messages', async () => {
      const req = createMockRequest({
        body: {
          message: 'Can I book an appointment?',
          phoneNumber: '+60123456789',
          language: 'en'
        }
      })

      const responses = [
        { content: 'Hello! I can help you book an appointment.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Hello! I can help you book an appointment.',
        toolCalls: 0
      })
    })

    it('processes Bahasa Malaysia messages', async () => {
      const req = createMockRequest({
        body: {
          message: 'Boleh saya tempah temujanji?',
          phoneNumber: '+60123456789',
          language: 'bm'
        }
      })

      const responses = [
        { content: 'Hai! Saya boleh bantu anda tempah temujanji.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Hai! Saya boleh bantu anda tempah temujanji.',
        toolCalls: 0
      })
    })

    it('processes Manglish messages', async () => {
      const req = createMockRequest({
        body: {
          message: 'Can book appointment can?',
          phoneNumber: '+60123456789',
          language: 'manglish'
        }
      })

      const responses = [
        { content: 'Hey! Can help you book appointment lah.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Hey! Can help you book appointment lah.',
        toolCalls: 0
      })
    })

    it('handles mixed language input (Manglish)', async () => {
      const req = createMockRequest({
        body: {
          message: 'Can you tell me harga?',
          phoneNumber: '+60123456789',
          language: 'manglish'
        }
      })

      const responses = [
        { content: 'Harga depends on the service you choose.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Harga depends on the service you choose.',
        toolCalls: 0
      })
    })
  })

  describe('Enquiry handling', () => {
    it('handles enquiry about services', async () => {
      const req = createMockRequest({
        body: {
          message: 'What services do you offer?',
          phoneNumber: '+60123456789'
        }
      })

      const responses = [
        { tool_calls: [{ id: 'tool_1', name: 'list_services', arguments: '{}' }] },
        { content: 'We offer:\nHaircut - RM25 (30 mins)\nHair Wash & Style - RM35 (45 mins)' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'We offer:\nHaircut - RM25 (30 mins)\nHair Wash & Style - RM35 (45 mins)',
        toolCalls: 1
      })
    })

    it('handles enquiry about opening hours', async () => {
      const req = createMockRequest({
        body: {
          message: 'What are your opening hours?',
          phoneNumber: '+60123456789'
        }
      })

      const responses = [
        { tool_calls: [{ id: 'tool_1', name: 'get_hours', arguments: '{}' }] },
        { content: 'We are open Monday-Friday 9am-6pm, Saturday 9am-4pm.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'We are open Monday-Friday 9am-6pm, Saturday 9am-4pm.',
        toolCalls: 1
      })
    })

    it('handles booking request', async () => {
      const req = createMockRequest({
        body: {
          message: 'Can I book a haircut for tomorrow at 9am?',
          phoneNumber: '+60123456789'
        }
      })

      const responses = [
        { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"haircut"}' }] },
        { content: 'Yes, we have a slot at 9:00 am tomorrow!' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Yes, we have a slot at 9:00 am tomorrow!',
        toolCalls: 1
      })
    })

    it('handles cancellation request', async () => {
      const req = createMockRequest({
        body: {
          message: 'I want to cancel my booking',
          phoneNumber: '+60123456789'
        }
      })

      const responses = [
        { tool_calls: [{ id: 'tool_1', name: 'find_booking', arguments: '{"customerPhone":"+60123456789"}' }] },
        { content: 'Your booking has been cancelled.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Your booking has been cancelled.',
        toolCalls: expect.any(Number)
      })
    })
  })

  describe('Error cases', () => {
    it('handles empty message gracefully', async () => {
      const req = createMockRequest({
        body: {
          message: '',
          phoneNumber: '+60123456789'
        }
      })
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(400)
    })

    it('handles empty phone number gracefully', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello',
          phoneNumber: ''
        }
      })
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(400)
    })

    it('handles null message gracefully', async () => {
      const req = createMockRequest({
        body: {
          message: null as unknown as string,
          phoneNumber: '+60123456789'
        }
      })
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(400)
    })

    it('handles null phone number gracefully', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello',
          phoneNumber: null as unknown as string
        }
      })
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(400)
    })

    it('handles LLM client not configured with empty locals', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello',
          phoneNumber: '+60123456789'
        }
      })
      const res = createMockResponse()
      req.app = { locals: {} }

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(500)
    })

    it('handles server errors with detailed logging', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello',
          phoneNumber: '+60123456789'
        }
      })
      const fakeLlm = {
        chat: vi.fn().mockRejectedValue(new Error('Connection timeout'))
      }
      req.app = { locals: { llm: fakeLlm } }
      const res = createMockResponse()

      await chat(req, res)

      expect(res.status).toHaveBeenCalledWith(500)
      expect(res.json).toHaveBeenCalledWith({ error: 'Internal server error' })
    })
  })

  describe('Multiple tool calls', () => {
    it('handles multiple tool calls in agent loop', async () => {
      const req = createMockRequest({
        body: {
          message: 'Book a hair dye for next Friday at 2pm',
          phoneNumber: '+60123456789'
        }
      })

      // FakeLlmClient uses the user message as key and counts calls
      // For multiple tool calls, we need to simulate the agent loop behavior
      const responses = [
        { tool_calls: [{ id: 'tool_1', name: 'find_free_slots', arguments: '{"serviceId":"hair-dye"}' }] },
        { content: 'Yes, we have slots on Friday at 2pm. Would you like to confirm?' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      // The agent will make tool calls, then respond with final message
      // With our responses, it makes 1 tool call then responds
      expect(res.json).toHaveBeenCalledWith({
        reply: 'Yes, we have slots on Friday at 2pm. Would you like to confirm?',
        toolCalls: 1
      })
    })
  })

  describe('Edge cases', () => {
    it('handles very long messages', async () => {
      const longMessage = 'A'.repeat(1000)
      const req = createMockRequest({
        body: {
          message: longMessage,
          phoneNumber: '+60123456789'
        }
      })

      const responses = [
        { content: 'I received your message.' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'I received your message.',
        toolCalls: 0
      })
    })

    it('handles messages with special characters', async () => {
      const req = createMockRequest({
        body: {
          message: 'Can I book? 😊 & <test> "quotes"',
          phoneNumber: '+60123456789'
        }
      })

      const responses = [
        { content: 'Yes, I can help you book!' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Yes, I can help you book!',
        toolCalls: 0
      })
    })

    it('handles numeric-only phone numbers', async () => {
      const req = createMockRequest({
        body: {
          message: 'Hello',
          phoneNumber: '60123456789'
        }
      })

      const responses = [
        { content: 'Hello! How can I help you?' }
      ]

      const fakeLlm = new FakeLlmClient(responses)
      req.app = { locals: { llm: fakeLlm } }

      const res = createMockResponse()

      await chat(req, res)

      expect(res.json).toHaveBeenCalledWith({
        reply: 'Hello! How can I help you?',
        toolCalls: 0
      })
    })
  })
})
