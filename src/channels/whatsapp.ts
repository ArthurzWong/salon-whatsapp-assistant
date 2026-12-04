import { Request, Response } from 'express'
import { runAgentLoop, type LlmClient } from '../agent/agent'
import { auditLog } from '../jobs/audit'
import crypto from 'crypto'

/**
 * WhatsApp webhook payload from Twilio
 * https://faq.whatsapp.com/1220296497317467
 */
export type WhatsAppWebhookPayload = {
  'SmsSid': string
  'From': string
  'To': string
  'Body': string
  'MessageSid': string
  'AccountSid': string
  'MessagingServiceSid': string
  'MessageStatus': string
  [key: string]: string
}

/**
 * WhatsApp response format
 * https://faq.whatsapp.com/1220296497317467
 */
export type WhatsAppResponse = {
  messages: Array<{
    to: string
    body: string
  }>
}

/**
 * Twilio webhook signature validation
 * https://www.twilio.com/docs/usage/tutorials/how-to-secure-your-twilio-account
 */
export function validateTwilioSignature(
  url: string,
  body: Record<string, string>,
  expectedSignature: string,
  authToken: string
): boolean {
  if (!expectedSignature || !authToken) {
    return false
  }

  // Sort the parameters by key (alphabetically)
  const sortedParams = Object.keys(body)
    .sort()
    .map(key => `${key}${body[key]}`)
    .join('')

  // Concatenate the URL and sorted parameters
  const concatenatedData = `${url}${sortedParams}`

  // Calculate HMAC-SHA1 signature
  const signature = crypto
    .createHmac('sha1', authToken)
    .update(concatenatedData)
    .digest('base64')

  return signature === expectedSignature
}

/**
 * WhatsApp webhook handler
 * Processes incoming WhatsApp messages and returns responses
 */
export const whatsappWebhook = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { body } = req

    // Validate request body
    if (!body || !body.From || !body.Body) {
      res.status(400).json({ error: 'Invalid WhatsApp payload' })
      return
    }

    // Get Twilio authentication token from environment
    const authToken = process.env.TWILIO_AUTH_TOKEN
    const signature = req.headers['x-twilio-signature'] as string
    const webhookUrl = `${process.env.WEBHOOK_BASE_URL || 'http://localhost:3000'}/whatsapp`

    // Validate Twilio signature if auth token is configured
    if (authToken && signature) {
      const isValid = validateTwilioSignature(
        webhookUrl,
        body,
        signature,
        authToken
      )
      if (!isValid) {
        res.status(403).json({ error: 'Invalid Twilio signature' })
        return
      }
    }

    // Validate phone number format (starts with whatsapp:+)
    const fromPhone = body.From
    if (!fromPhone.startsWith('whatsapp:')) {
      res.status(400).json({ error: 'Invalid phone number format' })
      return
    }

    // Extract phone number without whatsapp: prefix
    const phoneNumber = fromPhone.replace('whatsapp:', '')

    // Get LLM client from app locals
    const llm = req.app.locals.llm as LlmClient | undefined

    if (!llm) {
      res.status(500).json({ error: 'LLM client not configured' })
      return
    }

    // Run agent loop with message and phone number
    const { reply, toolCalls, toolsCalled } = await runAgentLoop(body.Body, llm, body.From)

    // Audit the interaction
    auditLog({
      channel: 'whatsapp',
      phone: phoneNumber,
      message: body.Body,
      reply,
      toolsCalled
    })

    // Build WhatsApp response
    const response: WhatsAppResponse = {
      messages: [
        {
          to: fromPhone,
          body: reply
        }
      ]
    }

    res.json(response)
  } catch (error) {
    console.error('WhatsApp webhook error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
}

/**
 * Handle WhatsApp message templates for first message
 * https://faq.whatsapp.com/1220296497317467
 */
export function isFirstMessage(body: WhatsAppWebhookPayload): boolean {
  // WhatsApp business accounts can use message templates for first contact
  // For sandbox, this is typically not applicable
  return false
}

/**
 * Check if message is from a sandbox allowed number
 */
export function isAllowedSandboxNumber(phoneNumber: string, allowedNumbers: string[]): boolean {
  // In sandbox mode, only pre-registered numbers can send messages
  // Remove whatsapp: prefix for comparison
  const cleanNumber = phoneNumber.replace('whatsapp:', '')
  return allowedNumbers.includes(cleanNumber) || allowedNumbers.includes(phoneNumber)
}
