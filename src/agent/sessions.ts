import { type AgentMessage } from './agent'

// In-memory session store (for production, use Redis or similar)
const sessions = new Map<string, AgentMessage[]>()
const MAX_MESSAGES = 20 // Keep last 20 messages per session

export function getSession(phone: string): AgentMessage[] {
  return sessions.get(phone) ?? []
}

export function addMessage(phone: string, message: AgentMessage): void {
  const history = sessions.get(phone) ?? []
  history.push(message)
  
  // Trim old messages if needed
  if (history.length > MAX_MESSAGES) {
    history.splice(0, history.length - MAX_MESSAGES)
  }
  
  sessions.set(phone, history)
}

export function clearSession(phone: string): void {
  sessions.delete(phone)
}
