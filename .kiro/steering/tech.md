# Tech stack
- Node 20, TypeScript strict mode, Express, Vitest. No other web framework.
- Twilio for WhatsApp (sandbox now). Google Calendar API via googleapis with a service account.
- One LLM provider behind the LlmClient interface in src/agent/llm.ts. Do not call the provider SDK from anywhere else.
- Dates: use Luxon with zone Asia/Kuala_Lumpur. Never use bare Date for business logic.
- Validate all external input (webhooks, config) with zod.
- Secrets only from environment variables. Update .env.example when adding one. Never commit .env.
