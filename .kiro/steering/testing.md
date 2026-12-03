# Testing
- Every task in tasks.md ends with passing Vitest tests before it is marked done.
- Use fakes for the LLM and the calendar. Tests must never call real APIs.
- Slot logic needs cases for: outside hours, overlap, buffer, past date, midnight, public holiday closed day.
- Name tests as behaviour: "offers 3 nearest slots when requested time is taken".
