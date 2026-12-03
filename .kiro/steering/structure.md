# Structure
src/channels/   whatsapp.ts, web.ts (adapters only, no business logic)
src/agent/      agent.ts, tools.ts, llm.ts, prompts.ts
src/calendar/   calendar.ts (all Google Calendar access)
src/config/     salon.json, loader.ts
src/jobs/       reminders.ts
test/           mirrors src/, one test file per module
- Business logic never lives in a channel adapter.
- One exported function per tool in tools.ts, each with a zod schema and a unit test.
- Keep files under 200 lines. Prefer small pure functions for slot logic.
