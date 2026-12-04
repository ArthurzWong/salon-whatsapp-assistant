import { OpenAI } from 'openai'

// Message types matching the agent interface
export type AgentMessage = {
  role: 'user' | 'assistant' | 'tool' | 'system'
  content?: string
  tool_calls?: Array<{ id: string; type: string; function: { name: string; arguments: string } }>
  tool_call_id?: string
}

// LLM client interface matching the agent
export interface LlmClient {
  chat: (messages: AgentMessage[]) => Promise<{
    role: 'assistant'
    content?: string
    tool_calls?: Array<{ id: string; type: string; function: { name: string; arguments: string } }>
  }>
}

// Convert AgentMessage to OpenAI format
function toOpenAIMessage(msg: AgentMessage): any {
  const base: any = { role: msg.role }
  if (msg.content !== undefined) {
    base.content = msg.content
  }
  if (msg.tool_calls) {
    base.tool_calls = msg.tool_calls.map((tc) => ({
      id: tc.id,
      type: tc.type,
      function: {
        name: tc.function.name,
        arguments: tc.function.arguments,
      },
    }))
  }
  if (msg.tool_call_id) {
    base.tool_call_id = msg.tool_call_id
  }
  return base
}

// Google AI LLM Client
export class GoogleAiClient implements LlmClient {
  private client: OpenAI

  constructor(apiKey: string, model: string = 'gemini-1.5-flash') {
    this.client = new OpenAI({
      apiKey,
      baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    })
  }

  async chat(messages: AgentMessage[]): Promise<{
    role: 'assistant'
    content?: string
    tool_calls?: Array<{ id: string; type: string; function: { name: string; arguments: string } }>
  }> {
    try {
      const response = await this.client.chat.completions.create({
        model: 'gemini-1.5-flash',
        messages: messages.map(toOpenAIMessage),
        temperature: 0.7,
        max_tokens: 1000,
      })

      const choice = response.choices[0]
      
      if (!choice) {
        return { role: 'assistant', content: 'Sorry, I could not get a response.' }
      }

      let toolCalls: Array<{ id: string; type: string; function: { name: string; arguments: string } }> | undefined = undefined
      if (choice.message.tool_calls && choice.message.tool_calls.length > 0) {
        toolCalls = choice.message.tool_calls.map((tc: any) => ({
          id: tc.id,
          type: 'function' as const,
          function: {
            name: tc.function.name,
            arguments: tc.function.arguments,
          },
        }))
      }

      return {
        role: 'assistant',
        content: choice.message.content ?? undefined,
        tool_calls: toolCalls,
      }
    } catch (error) {
      console.error('Google AI API error:', error)
      return { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.' }
    }
  }
}
