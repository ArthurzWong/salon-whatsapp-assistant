# Design: WhatsApp Salon Assistant

## Overview
One small TypeScript service. A channel adapter turns incoming messages (Twilio WhatsApp webhook or web chat) into a common message shape. An agent loop calls an LLM with tools. Tools read the salon config and Google Calendar. Replies go back through the same channel.

## Architecture
WhatsApp customer -> Twilio webhook (POST /webhook/whatsapp) -> Agent core -> Tools -> Google Calendar
Web chat (GET /) -> POST /api/chat -> Agent core (same code path)

## Stack
- Node 20, TypeScript, Express
- Twilio WhatsApp sandbox for the demo (swap to WhatsApp Business API later)
- LLM with tool calling (one provider, behind a small interface)
- Google Calendar API with a service account
- Vitest for tests
- Deploy to Render, Railway or Fly.io free tier for the public URL

## Components
1. channels/whatsapp.ts: validates the Twilio signature, maps the payload to a Message, sends the reply.
2. channels/web.ts: serves the chat page and the /api/chat endpoint.
3. agent/agent.ts: builds the prompt from steering-style rules and salon config, runs the tool loop, caps at 5 tool calls per message.
4. agent/tools.ts: list_services, get_hours, find_free_slots, create_booking, find_booking, cancel_booking, handover_to_owner.
5. calendar/calendar.ts: thin wrapper over Google Calendar (free/busy, insert, delete). Owns all time-zone logic in Asia/Kuala_Lumpur.
6. config/salon.json: name, address, hours, services (name, minutes, price_rm), buffer minutes.
7. store/sessions.ts: short conversation history per phone number, in memory, trimmed to the last 20 messages.
8. jobs/reminders.ts: a timer that scans the next 24 hours and sends one reminder per booking.

## Data models
- Message: { channel, from, text, receivedAt }
- Service: { id, name, minutes, priceRm }
- Booking (stored as a calendar event): title "Service - Name", start, end, extendedProperties.private { phone, serviceId }

## Error handling
- Calendar API failure: apologise, do not claim a booking was made, flag for the owner.
- LLM failure or timeout: send a short fallback and log it.
- Unknown service or past date: ask again, never guess.

## Testing strategy
- Unit tests: slot finding (opening hours, buffers, overlaps), config validation.
- Agent tests with a fake LLM and a fake calendar: book, conflict, cancel, unknown question.
- One manual end-to-end run on real WhatsApp, recorded for the demo.
