# Scam Dojo

Scam Dojo is a short browser game that trains people to spot modern, AI-written scams across text messages, emails, and direct messages.

## The problem

Polished writing used to be a rough sign that a message was legitimate. Today, attackers use AI to write calm, well-formatted emails, delivery alerts, and coworker messages with very few typos. People need low-risk practice slowing down, checking the sender address, noticing subtle urgency, and reading links before clicking.

## How Scam Dojo works

- Each round contains **8 messages** mixing texts, emails, and direct messages, with both scams and legitimate notes.
- Pick **Scam** or **Legit** using buttons or keyboard shortcuts (`S` and `L`).
- When you pick **Scam**, click or tap every suspicious part inside the sender line, subject, or message body. Links are rendered as plain text and cannot be clicked.
- After submitting, Scam Dojo stamps the result, highlights the real red flags with one plain-sentence explanation each, or explains what makes a legitimate message trustworthy.
- Scoring rewards accurate verdicts (`+100`) and each red flag spotted (`+40`), and subtracts points for wrong clicks (`-15`). Points drive your belt rank from White belt up to Black belt.

## How AI is used

- All AI calls run strictly on the server inside `server.ts` using the `OPENROUTER_API_KEY` environment variable against OpenRouter (`https://openrouter.ai/api/v1/chat/completions`). The key is never sent to the browser.
- The server is locked to zero-cost free-tier models only (`google/gemma-4-26b-a4b-it:free`, `google/gemma-4-31b-it:free`, and `openrouter/free` as automatic free fallback). Every model ID is enforced to end in `:free` or equal `openrouter/free` so paid models are never called, with output capped at 2,000 tokens per batch.
- Every generated batch requests JSON output and is validated on the server to confirm exact verbatim quotes, valid red-flag categories, and safe placeholder domains ending in `.example`. Invalid responses trigger one automatic retry.
- Adaptive difficulty runs both **inside a round** and **across rounds**. After Message 4, Scam Dojo sends the red-flag types you missed to generate Messages 5 through 8 using those same tactics more often and more subtly.
- If `OPENROUTER_API_KEY` is missing, rejected, unreachable, or hits a free-tier rate limit, the server transparently serves curated built-in sample messages from `src/server/sampleMessages.ts` and notifies the player in the UI.
- Requests to `/api/round` are rate-limited per visitor with a sliding window limiter (12 requests per minute).

## Safety and privacy

- No sign-in and no personal data collection.
- All organizations, people, phone numbers (`555-01xx`), and domains (`.example`) are fictional.
- Links inside messages are never rendered as clickable `<a>` tags.

## Running locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your OpenRouter API key (optional; without it, Scam Dojo uses the built-in practice deck):
   ```bash
   cp .env.example .env
   ```
3. Start the development server on port 3000:
   ```bash
   npm run dev
   ```
4. Run unit tests:
   ```bash
   npx --yes tsx --test src/game/rules.test.ts src/server/validation.test.ts
   ```
5. Build for production:
   ```bash
   npm run build
   ```
