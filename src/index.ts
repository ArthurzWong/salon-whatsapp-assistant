import express from 'express'
import { config } from 'dotenv'
import { healthCheck, chat } from './channels/web'
import { whatsappWebhook } from './channels/whatsapp'
import { createLlmClient } from './agent/llm'
import path from 'path'

// Load environment variables from .env file
config()

const app = express()
const PORT = process.env.PORT || 3000

app.use(express.json())

// Serve static files from public directory
app.use(express.static(path.join(__dirname, '../public')))

// Health check route (Requirement 6.3)
app.get('/health', healthCheck)

// Chat endpoint (Requirements 6.1, 6.2)
app.post('/api/chat', chat)

// WhatsApp webhook endpoint (Requirement 6)
app.post('/whatsapp', whatsappWebhook)

// Root route - serve the web chat page
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'))
})

// Set up LLM client from environment variables
const llmProvider = process.env.LLM_PROVIDER || 'openai'
const llmApiKey = process.env.LLM_API_KEY
const llmModel = process.env.LLM_MODEL || 'gpt-4o-mini'

if (!llmApiKey) {
  console.warn('Warning: LLM_API_KEY not set. Using fallback responses.')
}

const llmClient = createLlmClient(llmProvider as any, llmApiKey || 'dummy-key', llmModel)
app.locals.llm = llmClient

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
  console.log(`Web chat: http://localhost:${PORT}`)
  console.log(`LLM Provider: ${llmProvider}`)
  console.log(`LLM Model: ${llmModel}`)
})
