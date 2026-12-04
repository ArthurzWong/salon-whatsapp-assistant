# Salon WhatsApp Assistant

WhatsApp assistant for Malaysian small businesses: answers customer enquiries and books appointments.

Built with Kiro for Kiroween 2026.

## Features

- ✅ Answer customer enquiries about services, prices, and opening hours
- ✅ Book appointments via Google Calendar
- ✅ Cancel or reschedule bookings
- ✅ Hand over to salon owner when needed
- ✅ Support for English, Bahasa Malaysia, and Manglish
- ✅ WhatsApp channel (Twilio)
- ✅ Web chat demo interface

## Tech Stack

- Node 20
- TypeScript
- Express
- Vitest
- Twilio (WhatsApp)
- Google Calendar API
- Luxon (date handling)
- Zod (validation)

## Local Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd salon-whatsapp-assistant
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   
   Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```
   
   Required variables:
   - `TWILIO_ACCOUNT_SID` - Your Twilio Account SID
   - `TWILIO_AUTH_TOKEN` - Your Twilio Auth Token
   - `TWILIO_WHATSAPP_NUMBER` - Your Twilio WhatsApp number (e.g., `whatsapp:+14155238886`)
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL` - Google service account email
   - `GOOGLE_SERVICE_ACCOUNT_KEY` - Google service account JSON key (single-quoted)
   - `GOOGLE_CALENDAR_ID` - Your Google Calendar ID (usually `primary`)
   - `LLM_API_KEY` - Your LLM provider API key (e.g., OpenAI)
   - `LLM_MODEL` - LLM model name (e.g., `gpt-4`)
   - `WEBHOOK_BASE_URL` - Your public webhook URL (e.g., `https://abc123.ngrok.io`)

4. **Set up public URL for Twilio (ngrok)**
   
   For local testing, use ngrok to expose your local server:
   ```bash
   # Install ngrok (macOS with Homebrew)
   brew install ngrok
   
   # Or download from https://ngrok.com/download
   
   # Start ngrok for your server
   ngrok http 3000
   ```
   
   Copy the HTTPS URL from ngrok (e.g., `https://abc123.ngrok.io`) and set it as your `WEBHOOK_BASE_URL` in `.env`:
   ```bash
   WEBHOOK_BASE_URL=https://abc123.ngrok.io
   ```

5. **Build the project**
   ```bash
   npm run build
   ```

6. **Run the server**
   ```bash
   npm start
   ```
   
   The server runs on port 3000 by default.

7. **Run tests**
   ```bash
   npm test
   ```
   
   For watch mode:
   ```bash
   npm run test:watch
   ```

4. **Build the project**
   ```bash
   npm run build
   ```

5. **Run the server**
   ```bash
   npm start
   ```
   
   The server runs on port 3000 by default.

6. **Run tests**
   ```bash
   npm test
   ```
   
   For watch mode:
   ```bash
   npm run test:watch
   ```

## Twilio WhatsApp Setup

1. **Create a Twilio account**
   - Go to [Twilio](https://www.twilio.com/)
   - Sign up and get your Account SID and Auth Token

2. **Set up WhatsApp sandbox**
   - Go to the [Twilio WhatsApp Sandbox](https://console.twilio.com/us1/develop/whatsapp/sandbox)
   - Join the sandbox by sending a WhatsApp message to `+14155238886` with the keyword provided
   - Note your Twilio WhatsApp number (e.g., `whatsapp:+14155238886`)

3. **Configure webhook URL**
   - In the sandbox settings, set the webhook URL to:
     ```
     https://your-domain.com/whatsapp
     ```
   - Set the HTTP method to `HTTP POST`

4. **Signature Verification**
   - Twilio signs webhook requests using your Auth Token
   - The server validates the `X-Twilio-Signature` header
   - Never disable signature verification in production

## Judge Demo Setup

### Option 1: Local Demo (No Ngrok needed)

1. **Start the development server**
   ```bash
   npm run dev
   ```

2. **Access the web chat demo**
   - Open your browser to `http://localhost:3000`
   - Use the web chat interface to interact with the assistant
   - Try messages in English, Bahasa Malaysia, or Manglish

3. **Test endpoints**
   - Health check: `http://localhost:3000/health`
   - Chat API: `POST http://localhost:3000/api/chat`
     ```json
     {
       "message": "Hello",
       "phoneNumber": "+60123456789"
     }
     ```

## Running Judge Tests

1. **Set up environment variables**
   ```bash
   # For development/testing
   export TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   export TWILIO_AUTH_TOKEN=test_token
   export TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886
   export WEBHOOK_BASE_URL=http://localhost:3000
   ```

2. **Run all tests**
   ```bash
   npm test
   ```

3. **Run specific test files**
   ```bash
   # Web channel tests
   npm test -- test/channels/web.test.ts
   
   # WhatsApp channel tests
   npm test -- test/channels/whatsapp.test.ts
   
   # Agent tests
   npm test -- test/agent/
   ```

4. **Test coverage**
   ```bash
   npm run test:coverage
   ```

## Project Structure

```
src/
├── agent/          # LLM client, tools, agent loop
├── calendar/       # Google Calendar integration
├── channels/       # WhatsApp and web chat adapters
├── config/         # Salon configuration and validation
├── jobs/           # Background jobs (reminders, audit)
└── index.ts        # Express server entry point
```

## Requirements Reference

- **6.1** - Chat page with web interface
- **6.2** - /api/chat endpoint for demo
- **6.3** - Judge-friendly demo with public URL
- **7.2** - Health check endpoint

## License

MIT
