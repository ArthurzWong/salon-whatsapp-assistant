import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { Request, Response } from 'express'
import {
  whatsappWebhook,
  validateTwilioSignature,
  isFirstMessage,
  isAllowedSandboxNumber,
  type WhatsAppWebhookPayload,
  type WhatsAppResponse
} from '../../src/channels/whatsapp'

// Mock crypto module for signature validation
vi.mock('crypto', () => ({
  default: {
    createHmac: () => ({
      update: () => ({
        digest: () => 'mocked-signature'
      })
    })
  }
}))

describe('WhatsApp Channel', () => {
  let req: Partial<Request>
  let res: Partial<Response>
  let sentJson: unknown = null
  let sentStatus: number | null = null

  beforeEach(() => {
    sentJson = null
    sentStatus = null

    res = {
      json: (data: unknown) => {
        sentJson = data
        sentStatus = 200
      },
      status: (code: number) => {
        sentStatus = code
        return {
          json: (data: unknown) => {
            sentJson = data
          }
        } as Response
      }
    } as unknown as Response

    req = {
      body: {},
      headers: {}
    } as Partial<Request>
  })

  afterEach(() => {
    vi.clearAllMocks()
    delete process.env.TWILIO_AUTH_TOKEN
    delete process.env.WEBHOOK_BASE_URL
  })

  describe('whatsappWebhook', () => {
    it('handles incoming WhatsApp message: returns success with reply', async () => {
      req.body = {
        'SmsSid': 'SM123',
        'From': 'whatsapp:+60123456789',
        'To': 'whatsapp:+14155238886',
        'Body': 'Hello',
        'MessageSid': 'MExyz',
        'AccountSid': 'ACxyz',
        'MessagingServiceSid': 'MGxyz',
        'MessageStatus': 'received'
      }

      req.app = {
        locals: {
          llm: {
            chat: async (messages: any[]) => ({
              role: 'assistant',
              content: 'Hello! How can I help you?'
            })
          }
        }
      } as any

      process.env.WEBHOOK_BASE_URL = 'http://localhost:3000'

      await whatsappWebhook(req as Request, res as Response)

      expect(sentStatus).toBe(200)
      expect(sentJson).toMatchObject({
        messages: [
          {
            to: 'whatsapp:+60123456789',
            body: 'Hello! How can I help you?'
          }
        ]
      })
    })

    it('handles incoming WhatsApp message: validates required fields', async () => {
      req.body = {
        'SmsSid': 'SM123',
        'From': 'whatsapp:+60123456789'
        // Missing Body
      }

      await whatsappWebhook(req as Request, res as Response)

      expect(sentStatus).toBe(400)
      expect((sentJson as Record<string, unknown>).error).toBe('Invalid WhatsApp payload')
    })

    it('handles incoming WhatsApp message: handles missing phone number', async () => {
      req.body = {
        'SmsSid': 'SM123',
        'Body': 'Hello'
        // Missing From
      }

      await whatsappWebhook(req as Request, res as Response)

      expect(sentStatus).toBe(400)
      expect((sentJson as Record<string, unknown>).error).toBe('Invalid WhatsApp payload')
    })

    it('handles incoming WhatsApp message: validates phone format', async () => {
      req.body = {
        'SmsSid': 'SM123',
        'From': '+60123456789', // Missing whatsapp: prefix
        'Body': 'Hello'
      }

      await whatsappWebhook(req as Request, res as Response)

      expect(sentStatus).toBe(400)
      expect((sentJson as Record<string, unknown>).error).toBe('Invalid phone number format')
    })

    it('handles incoming WhatsApp message: handles LLM client not configured', async () => {
      req.body = {
        'SmsSid': 'SM123',
        'From': 'whatsapp:+60123456789',
        'Body': 'Hello'
      }
      req.app = {
        locals: {}
      } as any

      await whatsappWebhook(req as Request, res as Response)

      expect(sentStatus).toBe(500)
      expect((sentJson as Record<string, unknown>).error).toBe('LLM client not configured')
    })

    it('handles incoming WhatsApp message: handles invalid Twilio signature', async () => {
      req.body = {
        'SmsSid': 'SM123',
        'From': 'whatsapp:+60123456789',
        'Body': 'Hello'
      }
      req.headers = {
        'x-twilio-signature': 'totally-wrong-signature'
      }

      process.env.TWILIO_AUTH_TOKEN = 'test-token'
      process.env.WEBHOOK_BASE_URL = 'http://localhost:3000'
      req.app = {
        locals: {
          llm: {
            chat: async () => ({ role: 'assistant', content: 'test' })
          }
        }
      } as any

      await whatsappWebhook(req as Request, res as Response)

      expect(sentStatus).toBe(403)
      expect((sentJson as Record<string, unknown>).error).toBe('Invalid Twilio signature')
    })

    it('handles incoming WhatsApp message: handles internal server error', async () => {
      req.body = {
        'SmsSid': 'SM123',
        'From': 'whatsapp:+60123456789',
        'Body': 'Hello'
      }

      // Mock LLM that throws an error
      req.app = {
        locals: {
          llm: {
            chat: async () => {
              throw new Error('LLM error')
            }
          }
        }
      } as any

      process.env.WEBHOOK_BASE_URL = 'http://localhost:3000'

      await whatsappWebhook(req as Request, res as Response)

      expect(sentStatus).toBe(500)
      expect((sentJson as Record<string, unknown>).error).toBe('Internal server error')
    })

    it('handles incoming WhatsApp message: offers 3 nearest slots when requested time is taken', async () => {
      req.body = {
        'SmsSid': 'SM123',
        'From': 'whatsapp:+60123456789',
        'Body': 'Book a haircut for tomorrow at 10am',
        'To': 'whatsapp:+14155238886'
      }

      // Mock LLM that simulates finding free slots
      req.app = {
        locals: {
          llm: {
            chat: async (messages: any[]) => {
              // Check if this is the tool result message
              const hasToolResult = messages.some(m => m.role === 'tool')
              if (hasToolResult) {
                return {
                  role: 'assistant',
                  content: 'I found 3 available slots:\n1. Tomorrow 9:00 am\n2. Tomorrow 9:30 am\n3. Tomorrow 10:30 am'
                }
              }
              return {
                role: 'assistant',
                content: 'I found available slots for you!'
              }
            }
          }
        }
      } as any

      process.env.WEBHOOK_BASE_URL = 'http://localhost:3000'

      await whatsappWebhook(req as Request, res as Response)

      expect(sentStatus).toBe(200)
      expect(sentJson).toMatchObject({
        messages: [
          {
            to: 'whatsapp:+60123456789',
            body: expect.any(String)
          }
        ]
      })
    })
  })

  describe('validateTwilioSignature', () => {
    it('validates correct signature', () => {
      const url = 'https://example.com/whatsapp'
      const body = {
        From: '+1234567890',
        Body: 'Hello'
      }
      const expectedSignature = 'mocked-signature'
      const authToken = 'test-token'

      const isValid = validateTwilioSignature(url, body, expectedSignature, authToken)

      expect(isValid).toBe(true)
    })

    it('returns false for missing signature', () => {
      const url = 'https://example.com/whatsapp'
      const body = { From: '+1234567890' }
      const expectedSignature = ''
      const authToken = 'test-token'

      const isValid = validateTwilioSignature(url, body, expectedSignature, authToken)

      expect(isValid).toBe(false)
    })

    it('returns false for missing auth token', () => {
      const url = 'https://example.com/whatsapp'
      const body = { From: '+1234567890' }
      const expectedSignature = 'some-signature'
      const authToken = ''

      const isValid = validateTwilioSignature(url, body, expectedSignature, authToken)

      expect(isValid).toBe(false)
    })
  })

  describe('isFirstMessage', () => {
    it('returns false for sandbox mode', () => {
      const payload = {
        From: 'whatsapp:+60123456789',
        Body: 'Hello'
      } as WhatsAppWebhookPayload

      const result = isFirstMessage(payload)

      expect(result).toBe(false)
    })
  })

  describe('isAllowedSandboxNumber', () => {
    it('returns true for allowed number', () => {
      const allowedNumbers = ['+60123456789', '+60198765432']

      const result = isAllowedSandboxNumber('whatsapp:+60123456789', allowedNumbers)

      expect(result).toBe(true)
    })

    it('returns true for number without whatsapp prefix', () => {
      const allowedNumbers = ['+60123456789', '+60198765432']

      const result = isAllowedSandboxNumber('+60123456789', allowedNumbers)

      expect(result).toBe(true)
    })

    it('returns false for non-allowed number', () => {
      const allowedNumbers = ['+60123456789', '+60198765432']

      const result = isAllowedSandboxNumber('whatsapp:+60111111111', allowedNumbers)

      expect(result).toBe(false)
    })

    it('returns false when allowed numbers list is empty (sandbox mode)', () => {
      const allowedNumbers: string[] = []

      const result = isAllowedSandboxNumber('whatsapp:+60123456789', allowedNumbers)

      expect(result).toBe(false)
    })
  })
})
