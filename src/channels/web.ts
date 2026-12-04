import { Request, Response } from 'express'
import { runAgentLoop, type LlmClient } from '../agent/agent'
import { auditLog } from '../jobs/audit'

// Types
type ChatRequest = {
  message: string
  phoneNumber: string
  language?: string
}

type ChatResponse = {
  reply: string
  toolCalls: number
}

/**
 * Health check endpoint for demo and monitoring
 * Requirement 6.3: Judge-friendly demo with public URL
 */
export const healthCheck = (_req: Request, res: Response): void => {
  res.json({
    status: 'ok',
    service: 'salon-whatsapp-assistant',
    timestamp: new Date().toISOString()
  })
}

/**
 * Chat endpoint for web chat interface
 * Requirement 6.1: Chat page with web interface
 * Requirement 6.2: /api/chat endpoint
 */
export const chat = async (req: Request, res: Response): Promise<void> => {
  try {
    const { message, phoneNumber }: ChatRequest = req.body

    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'Message is required and must be a string' })
      return
    }

    if (!phoneNumber || typeof phoneNumber !== 'string') {
      res.status(400).json({ error: 'Phone number is required and must be a string' })
      return
    }

    // Get LLM client from request app locals (set up in index.ts)
    const llm = req.app.locals.llm as LlmClient | undefined

    if (!llm) {
      res.status(500).json({ error: 'LLM client not configured' })
      return
    }

    // Run agent loop with phone for session tracking
    const { reply, toolCalls, toolsCalled } = await runAgentLoop(message, llm, phoneNumber)

    // Audit the interaction
    auditLog({
      channel: 'web',
      phone: phoneNumber,
      message,
      reply,
      toolsCalled
    })

    const response: ChatResponse = {
      reply,
      toolCalls
    }

    res.json(response)
  } catch (error) {
    console.error('Chat error:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
}
