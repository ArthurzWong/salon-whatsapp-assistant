import { OpenAiClient, type AgentMessage, type LlmClient } from './openai'
import { GoogleAiClient } from './googleai'

// LLM client factory
export function createLlmClient(provider: 'openai' | 'googleai' | 'deepseek', apiKey: string, model?: string): LlmClient {
  if (provider === 'googleai') {
    return new GoogleAiClient(apiKey, model)
  }
  
  // For deepseek, use OpenAI-compatible API
  const baseURL = provider === 'deepseek' 
    ? 'https://api.deepseek.com/v1'
    : undefined
    
  const client = new OpenAiClient(apiKey, model)
  if (baseURL) {
    // DeepSeek uses standard OpenAI API, no base URL needed
  }
  return client
}

// Export types
export type { AgentMessage, LlmClient }
