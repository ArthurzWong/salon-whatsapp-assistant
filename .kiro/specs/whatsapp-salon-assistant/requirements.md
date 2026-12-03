# Requirements: WhatsApp Salon Assistant

## Introduction
A WhatsApp assistant for ONE Malaysian hair salon ("Salon Mawar", a sample tenant). It answers customer enquiries and books appointments through chat. Customers write in English, Bahasa Malaysia or Manglish. The owner configures services, prices and hours in one JSON file and sees bookings in Google Calendar. Out of scope: payments, multi-branch, staff rostering, marketing broadcasts.

## Glossary
- Customer: a person messaging the salon on WhatsApp.
- Owner: the salon owner who manages config and the calendar.
- Service: a bookable item with a name, duration in minutes and price in RM.
- Slot: a free time window on the calendar long enough for a service.

## Requirement 1: Answer enquiries
**User story:** As a customer, I want quick answers about services, prices and opening hours, so that I do not have to wait for the owner to reply.

#### Acceptance criteria
1. WHEN a customer asks about services or prices THEN the system SHALL reply with matching items from the salon config, with prices in RM.
2. WHEN a customer asks about opening hours or location THEN the system SHALL reply from the config.
3. WHEN a question cannot be answered from the config THEN the system SHALL say so and offer to pass the question to the owner, and SHALL NOT invent an answer.
4. WHEN a customer writes in English, Bahasa Malaysia or mixed language THEN the system SHALL reply in the language the customer used.

## Requirement 2: Book an appointment
**User story:** As a customer, I want to book a service for a time that suits me, so that I get a confirmed slot without calling.

#### Acceptance criteria
1. WHEN a customer asks to book THEN the system SHALL collect service, preferred date and time, and name, asking only for what is missing.
2. WHEN the requested time is free THEN the system SHALL create a Google Calendar event and reply with a confirmation (service, date, time, price).
3. WHEN the requested time is taken or outside opening hours THEN the system SHALL offer the three nearest free slots instead.
4. WHEN a booking is created THEN the system SHALL NOT double-book a slot that overlaps an existing event.
5. IF the booking request has no valid service THEN the system SHALL ask the customer to choose from the service list.

## Requirement 3: Change or cancel
**User story:** As a customer, I want to reschedule or cancel by chat, so that the salon is not left with a no-show.

#### Acceptance criteria
1. WHEN a customer asks to cancel THEN the system SHALL find their upcoming booking by WhatsApp number and, after the customer confirms, delete the calendar event.
2. WHEN a customer asks to reschedule THEN the system SHALL apply Requirement 2 to the new time and release the old slot only after the new one is confirmed.

## Requirement 4: Reminders
**User story:** As an owner, I want customers reminded the day before, so that fewer people forget.

#### Acceptance criteria
1. WHEN a booking is 24 hours away THEN the system SHALL send one WhatsApp reminder with a reply option to confirm or cancel.

## Requirement 5: Owner handover
**User story:** As an owner, I want to see what the assistant did and take over when needed.

#### Acceptance criteria
1. WHEN a booking is created, changed or cancelled THEN the system SHALL log it with timestamp and customer number.
2. WHEN a customer asks for a human, or the assistant fails twice in a row THEN the system SHALL tell the customer the owner will reply, and flag the chat as needing a human.

## Requirement 6: Judge-friendly demo
**User story:** As a hackathon judge, I want to try the assistant without a WhatsApp setup, so that I can test it in two minutes.

#### Acceptance criteria
1. WHEN a judge opens the public app URL THEN the system SHALL show a web chat that talks to the same assistant logic as WhatsApp.
2. WHEN the web chat is used THEN the system SHALL use a separate demo calendar so that no real data is touched.
3. The README SHALL explain how to run the app locally and how to connect Twilio WhatsApp.

## Requirement 7: Privacy
**User story:** As a customer, I want my details handled carefully.

#### Acceptance criteria
1. The system SHALL store only WhatsApp number, name, and booking details.
2. The system SHALL keep all API keys in environment variables and SHALL NOT commit them.
