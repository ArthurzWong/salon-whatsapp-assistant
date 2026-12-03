# Product
We build a WhatsApp assistant for ONE business type: a small Malaysian hair salon. It does two jobs only: answer enquiries and book, change or cancel appointments.

## Rules
- Never add features outside those two jobs. Say no to payments, loyalty, marketing and multi-branch.
- Customers write English, Bahasa Malaysia and Manglish. Reply in the customer's language, short and friendly, max 3 sentences per message.
- Prices are in RM. Times are 12-hour with am/pm in Asia/Kuala_Lumpur.
- If the answer is not in config/salon.json, say you do not know and offer to ask the owner. Never invent prices, hours or availability.
- Never say a booking is confirmed until the calendar call has succeeded.
