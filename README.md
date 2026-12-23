# Scam Dojo

Scam Dojo is a browser training game built for the **ForgeHacks December 2026 (AI + Cybersecurity)** track. It helps everyday users practice spotting modern, AI-written scams across SMS, email, and direct messages without risking exposure to real phishing links.

> **Track & Originality Note:** Built during **ForgeHacks December 2026 (Dec 20–27, 2026)** specifically for the **AI + Cybersecurity** track. It is an original project created for this event and is not a previously submitted hackathon project.

## The problem

Typos and broken grammar used to be an easy clue that a message was fraudulent. Today, attackers use language models to write calm, polite, error-free delivery alerts, payroll notices, and coworker DMs. People need fast, low-risk repetition learning what actually matters: sender domains, subtle urgency, payment or passcode requests, and lookalike URLs.

## How Scam Dojo works

- Opens directly into an **8-message playable round** mixing SMS, email, and direct messages across scam and legitimate notes.
- Choose **Scam** (`S`) or **Legit** (`L`) using buttons or keyboard shortcuts.
- When marking **Scam**, select the exact suspicious phrases inside the sender line, subject, or message body (`Space` or `Enter` toggles a focused span).
- Every link and address is rendered as plain, non-clickable monospace text strictly restricted to synthetic `.example` domains.
- Feedback explains each red flag with one plain sentence (or explains why a legitimate message is trustworthy), awards points (`+100` verdict, `+40` per flag found, `-15` false-positive click), updates streak and belt rank (White through Black), and finishes with a six-category coaching report.
- Clicking **Scam Dojo** in the header opens a calm overview screen with an annotated sample email.

## Architecture

```mermaid
flowchart LR
  U[Browser Client<br/>React 19 + Vite + Tailwind] -->|1. GET /api/session| S[Express Security Gateway<br/>server.ts]
  S -->|Short-lived HMAC nonce| U
  U -->|2. POST /api/round<br/>X-Dojo-Nonce + focusTypes| S
  S --> G[Origin Check · 4 KB JSON Cap<br/>parseRoundRequest · RequestCostGuard]
  G -->|Pass| AI[OpenRouter Free-Tier Models<br/>nvidia/nemotron-3.5-super-vl:free<br/>openrouter/free · gemma-4-26b-a4b-it:free]
  AI -->|JSON output| V[Validator & Sanitizer<br/>src/server/validation.ts]
  V -->|Verbatim quotes + .example only| U
  AI -.->|Timeout / 429 / validation failure| F[Curated Local Sample Deck<br/>src/server/sampleMessages.ts]
  V -.->|Reject unsafe output after 1 retry| F
  F -->|Neutralized fallback batch| U
```

## How AI is used (beyond a wrapper)

Rather than forwarding user prompts to a model and displaying raw text, Scam Dojo wraps generation inside a closed, verified training loop:

1. **Adaptive difficulty inside and across rounds:** After Message 4 of an 8-message round, `getAdaptiveFocus()` summarizes the player's missed categories (`urgency`, `fake_link`, `impersonation`, `money_or_codes`, `too_good_to_be_true`, `unusual_sender`) and subtlety tier (`1` to `3`), then requests Messages 5–8 targeting those exact blind spots.
2. **Strict schema & runtime validation:** `parseRoundRequest()` rejects unknown fields, prototype keys, out-of-range counts, and invalid IDs before any upstream call. `validateGeneratedMessages()` enforces length caps, channel enums, boolean flags, and safe output structures.
3. **Verbatim quote grounding:** Every AI-generated `redFlag.quote` must exist character-for-character inside that message's `sender`, `subject`, or `body` so the UI highlights exact, grounded text spans instead of hallucinated summaries.
4. **Synthetic `.example` safety allowlist:** `hasUnsafeExternalDomain()` and `hasDangerousMarkupOrScheme()` reject any URL host, email domain, or bare domain-like token that does not end in `.example`, as well as IPv4/IPv6/localhost URLs, `javascript:`/`data:`/`vbscript:` schemes, active HTML tags, inline event handlers, and BiDi/zero-width control characters.
5. **Free-tier lock & bounded retries:** `server.ts` enforces `isStrictlyFreeModelId()` (`openrouter/free` or `:free` models only: `nvidia/nemotron-3.5-super-vl:free`, `openrouter/free`, `google/gemma-4-26b-a4b-it:free`), caps output at 2,000 tokens, sets a 12-second timeout, and allows at most 1 retry (2 total attempts) with a 60-second cooldown after `429`/`402`.
6. **Graceful offline & fallback deck:** When `OPENROUTER_API_KEY` is missing, rate-limited, or returns invalid output, Scam Dojo transparently serves adaptive rounds from `src/server/sampleMessages.ts` with an understated inline notice (`AI Is Unavailable at this time. Now using an existing set of questions.`).

## Security, privacy, and compliance

- **Server-only secrets:** `OPENROUTER_API_KEY` is read strictly on the server inside `server.ts` and never appears in client bundles (`npm run security:check` enforces this against `dist/` and `src/`).
- **Abuse & cost controls:** Same-origin check (`Origin` and `Sec-Fetch-Site`), short-lived HMAC-SHA256 `X-Dojo-Nonce` tokens (`src/server/nonce.ts`), `4kb` strict JSON limit, and `RequestCostGuard` (`8/min` per HMAC-hashed visitor, `60/min` global, `1` concurrent in-flight lock, `1.5s` spacing) backed by a bounded, pluggable `RateLimitStore` (`src/server/rateLimit.ts`).
- **Hardened headers:** `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, COOP, CORP, `Cache-Control: no-store` on `/api/*`, plus `X-Frame-Options: DENY` and HSTS in standalone production (`vercel.json`).
- **No PII or external media:** Zero accounts, zero `localStorage`/`sessionStorage` usage, zero clickable `<a>` links inside message content, fictional names and `555-01xx` numbers only, and procedural Web Audio API sound effects (`src/game/sound.ts`) with no copyrighted audio or stock imagery.

## Local setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (optional: without `OPENROUTER_API_KEY`, the app runs on the built-in practice deck):
   ```bash
   cp .env.example .env
   ```
3. Start the dev server on `http://localhost:3000`:
   ```bash
   npm run dev
   ```

## Scripts and verification

```bash
npm run lint           # TypeScript type-check (tsc --noEmit)
npm test               # Unit & security validation tests (node:test)
npm run build          # Production Vite build (sourcemaps disabled)
npm run security:check # Scans dist/ and src/ for leaked secrets, source maps, and unsafe DOM sinks
```

## Deployment (Vercel / Node)

Set these server-only environment variables in your host (never prefix with `VITE_`):

- `OPENROUTER_API_KEY`: Free-tier / `$0` capped OpenRouter key.
- `APP_URL`: Exact production origin (for example `https://your-app.vercel.app`).
- `ROUND_SIGNING_SECRET`: Random 32+ byte string (`openssl rand -base64 32`) shared across instances.
- `TRUST_PROXY_HOPS`: Set to `1` behind a single trusted reverse proxy/CDN.

`vercel.json` ships production security headers (`X-Frame-Options: DENY`, strict `Content-Security-Policy`, HSTS, and `Cache-Control: no-store` on `/api/*`). For high-traffic multi-instance serverless deployments, swap `MemoryRateLimitStore` in `src/server/rateLimit.ts` for Redis or Vercel KV.

> **Private repository note:** If your GitHub repository is private for judging, add **`team@forgehacks.dev`** as a collaborator before the submission deadline.

## ForgeHacks build changelog (Dec 20–27, 2026)

- Built core 8-message inspection game across SMS, email, and DMs with verbatim span highlighting, keyboard navigation, scoring, streaks, belt ranks, and 6-category coaching report.
- Implemented server-only OpenRouter free-tier generation with in-round adaptive difficulty, strict `.example` domain allowlisting, verbatim quote grounding, capped retries, and curated fallback deck.
- Performed full security audit and hardening pass (CSP/security headers, HMAC session nonces, bounded sliding-window rate limiting + duplicate-request guard, `4kb` body cap, `sourcemap: false`, `scripts/security-check.ts`).
- Rebuilt UI in a grayscale-first dark slate design system with top-down lighting, generous whitespace, and WCAG AA contrast; added React `ErrorBoundary`, overview screen, and `npm test` script.
- Removed unused starter assets.
