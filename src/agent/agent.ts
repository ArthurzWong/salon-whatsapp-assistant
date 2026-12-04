import { loadSalonConfig } from '../config/loader'
import { tools, toolSchemas } from './tools'
import { DateTime } from 'luxon'
import { getLanguage, getLanguageName } from './language'
import { getSession, addMessage } from './sessions'

// Types
export type Message = {
  from: string
  text: string
  receivedAt: string
}

export type ToolCall = {
  id: string
  name: string
  arguments: string
}

export type ToolResult = {
  id: string
  name: string
  content: string
}

export type AgentMessage = {
  role: 'user' | 'assistant' | 'tool' | 'system'
  content?: string
  tool_calls?: ToolCall[]
  tool_call_id?: string
}

export type LlmClient = {
  chat: (messages: AgentMessage[]) => Promise<{
    role: 'assistant'
    content?: string
    tool_calls?: ToolCall[]
  }>
}

// Types for tools
export type Tools = typeof tools

// Fake LLM for testing
export class FakeLlmClient implements LlmClient {
  private responses: Map<string, { content?: string; tool_calls?: ToolCall[] }> = new Map()
  private callCount: Map<string, number> = new Map()

  constructor(responses: { content?: string; tool_calls?: ToolCall[] }[]) {
    this.responses = new Map(responses.map((r, i) => [i.toString(), r]))
  }

  async chat(messages: AgentMessage[]): Promise<{
    role: 'assistant'
    content?: string
    tool_calls?: ToolCall[]
  }> {
    // Get the last user message as a key
    const userMessages = messages.filter(m => m.role === 'user')
    const lastUserMessage = userMessages[userMessages.length - 1]
    
    if (!lastUserMessage) {
      return { role: 'assistant', content: 'I am the salon assistant. How can I help you?' }
    }

    const messageKey = lastUserMessage.content || 'default'
    const count = this.callCount.get(messageKey) || 0
    this.callCount.set(messageKey, count + 1)

    // Return pre-defined response
    if (this.responses.has(count.toString())) {
      return { role: 'assistant', ...this.responses.get(count.toString())! }
    }

    // Fallback response
    return { role: 'assistant', content: 'I am the salon assistant. How can I help you?' }
  }
}

// Helper to generate tool result messages
export function createToolResultMessage(toolCall: ToolCall, content: string): AgentMessage {
  return {
    role: 'tool',
    tool_call_id: toolCall.id,
    content
  }
}

// Helper to create tool call messages
export function createToolCallMessage(toolCalls: ToolCall[]): AgentMessage {
  return {
    role: 'assistant',
    tool_calls: toolCalls
  }
}

// Helper to create user messages
export function createUserMessage(content: string): AgentMessage {
  return {
    role: 'user',
    content
  }
}

// Helper to create assistant messages
export function createAssistantMessage(content?: string): AgentMessage {
  return {
    role: 'assistant',
    content
  }
}

// Format date for display
export function formatDateTime(isoString: string): string {
  const dt = DateTime.fromISO(isoString, { zone: 'Asia/Kuala_Lumpur' })
  const time = dt.toFormat('h:mm a')
  const date = dt.toFormat('dd/MM/yyyy')
  return `${date}, ${time}`
}

// Get tool result for testing
function getToolResult(toolName: string, args: Record<string, unknown>): string {
  const config = loadSalonConfig()
  
  switch (toolName) {
    case 'list_services':
      const query = args.query as string | undefined
      if (!query) {
        const services = config.services.map(s => 
          `${s.name} - RM${s.priceRm} (${s.minutes} mins)`
        ).join('\n')
        return `We offer:\n${services}`
      }
      return `I found services matching "${query}"`

    case 'get_hours':
      const day = args.day as string | undefined
      if (day) {
        const hours = config.openingHours[day as keyof typeof config.openingHours]
        if (hours.open === null) {
          return `${day.charAt(0).toUpperCase() + day.slice(1)}: Closed`
        }
        return `${day.charAt(0).toUpperCase() + day.slice(1)}: ${hours.open} - ${hours.close}`
      }
      return JSON.stringify(config.openingHours, null, 2)

    case 'find_free_slots':
      return 'Slot data for testing'

    case 'create_booking':
      return JSON.stringify({ 
        success: true, 
        message: 'Booking confirmed!' 
      })

    case 'find_booking':
      return JSON.stringify([])

    case 'cancel_booking':
      return JSON.stringify({ success: true })

    case 'handover_to_owner':
      return JSON.stringify({ 
        success: true, 
        message: 'I will connect you with the owner.' 
      })

    default:
      return 'Unknown tool'
  }
}

// Tool handler for testing
export async function handleToolCall(
  toolCall: ToolCall,
  tools: Tools
): Promise<{ content: string }> {
  try {
    const schema = toolSchemas[toolCall.name as keyof typeof toolSchemas]
    if (!schema) {
      return { content: `Unknown tool: ${toolCall.name}` }
    }

    const args = JSON.parse(toolCall.arguments)
    const validatedArgs = schema.parse(args) as unknown

    // Use type assertion to bypass the complex intersection type issue
    // Each tool function expects specific arguments
    const toolFn = tools[toolCall.name as keyof typeof tools] as (...args: any[]) => any
    const result = await toolFn(validatedArgs)
    return { content: JSON.stringify(result) }
  } catch (error) {
    if (error instanceof Error) {
      return { content: `Error: ${error.message}` }
    }
    return { content: 'An error occurred while processing your request' }
  }
}

// Types for runAgentLoop return
export type AgentResult = {
  reply: string
  toolCalls: number
  toolsCalled: string[]
}

// Agent loop with tool-call cap
export async function runAgentLoop(
  userInput: string,
  llm: LlmClient,
  phone: string = 'default',
  maxToolCalls: number = 5
): Promise<AgentResult> {
  const config = loadSalonConfig()
  
  // Detect customer's language
  const language = getLanguage(userInput)
  const languageName = getLanguageName(language)

  // Get conversation history for this phone number
  const conversationHistory = getSession(phone)
  
  // Build system prompt with language
  const systemPrompt = `You are ${config.name}'s WhatsApp assistant. 

Your capabilities:
1. Answer enquiries about services, prices, and opening hours
2. Book appointments using Google Calendar
3. Cancel or reschedule bookings
4. Hand over to the owner when needed

Language rule: The customer wrote in ${languageName}. ALWAYS reply in ${languageName}.

Rules:
- Reply in the customer's language (English, Bahasa Malaysia, or Manglish)
- Keep replies short (max 3 sentences)
- For prices, use RM currency
- For times, use 12-hour format with am/pm
- If you don't know something, say so and offer to ask the owner
- Never confirm a booking until the calendar call succeeds
- Offer exactly 3 nearest free slots when the requested time is taken
- Refer to previous messages in the conversation context

Available tools:
- list_services(query): Get list of services
- get_hours(day): Get opening hours
- find_free_slots(serviceId, date): Find available slots
- create_booking(serviceId, startTime, customerName, customerPhone): Book an appointment
- find_booking(customerPhone): Find customer's bookings
- cancel_booking(eventId): Cancel a booking
- handover_to_owner(reason): Hand over to owner

Call tools as needed, but max ${maxToolCalls} tool calls per message.`

  // Build full message history
  const messages: Array<AgentMessage> = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory,
    createUserMessage(userInput)
  ]

  let toolCallCount = 0
  const toolsCalled: string[] = []
  let finalContent = ''

  while (toolCallCount < maxToolCalls) {
    const response = await llm.chat(messages)

    // Add assistant's response to history
    const assistantMessage = createAssistantMessage(response.content)
    addMessage(phone, assistantMessage)

    if (response.tool_calls && response.tool_calls.length > 0) {
      // Add assistant's tool call message
      messages.push(createToolCallMessage(response.tool_calls))

      // Process each tool call
      for (const toolCall of response.tool_calls) {
        const result = await handleToolCall(toolCall, tools)
        messages.push(createToolResultMessage(toolCall, result.content))
        addMessage(phone, createToolResultMessage(toolCall, result.content))
        toolsCalled.push(toolCall.name)
        toolCallCount++
      }
    } else if (response.content) {
      finalContent = response.content
      break
    } else {
      finalContent = 'I am the salon assistant. How can I help you?'
      break
    }
  }

  // If we hit the cap, return appropriate message
  if (toolCallCount >= maxToolCalls && !finalContent) {
    finalContent = "I've reached the maximum number of steps I can take. Please try again with a clearer request."
  }

  return { reply: finalContent, toolCalls: toolCallCount, toolsCalled }
}

// Simple agent for testing without real LLM
export async function simpleAgent(
  userInput: string,
  responses: { content?: string; tool_calls?: ToolCall[] }[],
  phone: string = 'default'
): Promise<{ reply: string; toolCalls: number }> {
  const llm = new FakeLlmClient(responses)
  return runAgentLoop(userInput, llm, phone)
}
