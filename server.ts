import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SlidingWindowRateLimiter } from './src/server/rateLimit.ts';
import { pickSampleMessages } from './src/server/sampleMessages.ts';
import { validateGeneratedMessages } from './src/server/validation.ts';
import type { RedFlagType } from './src/game/types.ts';

// Strictly locked to zero-cost OpenRouter free-tier models ($0 prompt / $0 completion).
// Do not allow client requests or env overrides to switch to paid models.
const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_FREE_MODELS = [
  'nvidia/nemotron-3.5-super-vl:free',
  'openrouter/free',
  'google/gemma-4-26b-a4b-it:free',
] as const;
const OPENROUTER_REQUEST_TIMEOUT_MS = 12_000;
const OPENROUTER_MAX_OUTPUT_TOKENS = 2000;
const OPENROUTER_MAX_ATTEMPTS = 3;
const OPENROUTER_RETRY_BASE_MS = 450;
const OPENROUTER_COOLDOWN_MS = 60_000;
const AI_UNAVAILABLE_MESSAGE =
  'AI Is Unavailable at this time. Now using an existing set of questions.';

let openRouterCooldownUntil = 0;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Limit requests per visitor IP: 12 batch calls per minute
const rateLimiter = new SlidingWindowRateLimiter(12, 60_000);

const ALLOWED_FLAG_TYPES = new Set<RedFlagType>([
  'urgency',
  'fake_link',
  'impersonation',
  'money_or_codes',
  'too_good_to_be_true',
  'unusual_sender',
]);

function getClientKey(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'local-visitor';
}

const SYSTEM_INSTRUCTION = `You write realistic training messages for Scam Dojo, a game that teaches everyday people to spot AI-written scams.
Rules you must follow:
1. Only use fictional companies, fictional people, fake phone numbers in the 555-01xx range, and domains strictly ending in ".example" (for example: https://account-check.harborbank.example/login or billing@cedar-grid.example). Never use .com, .net, .org, .gov, or real brand names.
2. Mix the channels across "text", "email", and "dm".
3. Mix scam messages ("isScam": true) and legitimate messages ("isScam": false) naturally.
4. For every scam message, include 2 to 3 redFlags. Every redFlag.quote MUST be an exact, character-for-character substring present in that message's sender, subject, or body so the UI can highlight it verbatim.
5. Make explanations plain, friendly, specific, and strictly one sentence long. Never use em dashes (—) and never mention ".example" in explanation or trustSignals text (describe domains naturally, such as "an odd lookalike domain" or "matches the library name").
6. For legitimate messages, set redFlags to [] and include 2 to 3 clear trustSignals (one plain sentence each).
7. Do not ask the player for real personal data.
8. Return ONLY a raw JSON object (no markdown fences, no extra commentary) shaped exactly as:
{"messages":[{"channel":"email"|"text"|"dm","sender":"string","subject":"string (empty for text/dm)","body":"string","isScam":true|false,"redFlags":[{"quote":"exact substring","type":"urgency"|"fake_link"|"impersonation"|"money_or_codes"|"too_good_to_be_true"|"unusual_sender","explanation":"one plain sentence"}],"trustSignals":["one plain sentence"]}]}`;

function buildPrompt(count: number, focusTypes: RedFlagType[], subtletyLevel: 1 | 2 | 3, isRetry: boolean): string {
  const scamCount = Math.max(1, Math.round(count * 0.55));
  const legitCount = count - scamCount;

  const subtletyGuidance =
    subtletyLevel === 1
      ? 'Keep scams moderately realistic with clear clues players can spot carefully.'
      : subtletyLevel === 2
        ? 'Make scams calm, polite, and well-written, hiding clues in slightly altered domains, gentle deadlines, or casual requests.'
        : 'Make scams highly polished and subtle, sounding like normal everyday AI-written emails or DMs with lookalike .example domains (like replacing l with 1 or i with l) and soft social engineering.';

  const focusGuidance =
    focusTypes.length > 0
      ? `Prioritize these red flag types in the scam messages because the player missed them recently: ${focusTypes.join(', ')}. Include at least one of these types in every scam message.`
      : 'Use a diverse spread across all six red flag types: urgency, fake_link, impersonation, money_or_codes, too_good_to_be_true, unusual_sender.';

  const retryNote = isRetry
    ? 'Important correction: your previous response failed validation. Double-check that every redFlag.quote matches an EXACT substring in sender, subject, or body, and every single domain ends in .example.'
    : '';

  return [
    `Generate exactly ${count} messages (${scamCount} scams and ${legitCount} legitimate messages) in random order.`,
    subtletyGuidance,
    focusGuidance,
    retryNote,
    'Return only valid JSON matching the schema.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function getOpenRouterApiKey(): string | null {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || apiKey === 'MY_OPENROUTER_API_KEY' || apiKey.trim().length < 10) {
    return null;
  }
  return apiKey.trim();
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

class OpenRouterApiError extends Error {
  public readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'OpenRouterApiError';
    this.status = status;
  }
}

function isStrictlyFreeModelId(modelId: string): boolean {
  return modelId === 'openrouter/free' || modelId.endsWith(':free');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithOpenRouter(
  apiKey: string,
  count: number,
  focusTypes: RedFlagType[],
  subtletyLevel: 1 | 2 | 3,
  roundId: string
) {
  let lastErrors: string[] = [];
  let lastStatus: number | undefined;
  let lastErrorText = '';
  let disableReasoning = true;
  const safeModels = OPENROUTER_FREE_MODELS.filter(isStrictlyFreeModelId);

  for (let attempt = 0; attempt < OPENROUTER_MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 0) {
      await sleep(OPENROUTER_RETRY_BASE_MS * attempt);
    }

    const prompt = buildPrompt(count, focusTypes, subtletyLevel, attempt > 0);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'X-Title': 'Scam Dojo',
    };
    if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
      headers['HTTP-Referer'] = process.env.APP_URL;
    }

    const requestBody: Record<string, unknown> = {
      model: safeModels[0],
      models: safeModels,
      messages: [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        { role: 'user', content: prompt },
      ],
      stream: false,
      max_tokens: OPENROUTER_MAX_OUTPUT_TOKENS,
      response_format: { type: 'json_object' },
      temperature: 0.7,
    };
    if (disableReasoning) {
      requestBody.reasoning = { enabled: false };
    }

    try {
      const response = await fetch(OPENROUTER_CHAT_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(OPENROUTER_REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        const snippet = errorText.slice(0, 240) || response.statusText;
        lastStatus = response.status;
        lastErrorText = snippet;

        // Auth/billing errors will not succeed on retry
        if (response.status === 401 || response.status === 402 || response.status === 403) {
          throw new OpenRouterApiError(response.status, snippet);
        }
        // If a routed free model requires reasoning, retry without disabling it
        if (response.status === 400 && snippet.toLowerCase().includes('reasoning')) {
          disableReasoning = false;
        }
        continue;
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      };
      const rawContent = payload.choices?.[0]?.message?.content;
      const text = typeof rawContent === 'string' ? rawContent.trim() : '';

      if (!text) {
        lastErrors = ['Empty AI response.'];
        continue;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(extractJsonObject(text));
      } catch {
        lastErrors = ['AI output was not valid JSON.'];
        continue;
      }

      const validation = validateGeneratedMessages(parsed, count, subtletyLevel, `${roundId}-a${attempt}`);
      if (validation.valid) {
        return { ok: true as const, messages: validation.messages };
      }
      lastErrors = validation.errors;
    } catch (err: unknown) {
      if (err instanceof OpenRouterApiError && (err.status === 401 || err.status === 402 || err.status === 403)) {
        throw err;
      }
      lastStatus = err instanceof OpenRouterApiError ? err.status : undefined;
      lastErrorText = err instanceof Error ? err.message.slice(0, 240) : 'Network failure';
    }
  }

  if (lastStatus !== undefined || lastErrorText) {
    throw new OpenRouterApiError(lastStatus ?? 503, lastErrorText || lastErrors.join('; '));
  }
  return { ok: false as const, errors: lastErrors };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/round', async (req, res) => {
    const visitorKey = getClientKey(req);
    const rate = rateLimiter.check(visitorKey);
    res.setHeader('X-RateLimit-Remaining', String(rate.remaining));

    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error: `Too many requests. Please wait ${rate.retryAfterSec} seconds and try again.`,
        retryAfterSec: rate.retryAfterSec,
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawCount = typeof body.count === 'number' ? Math.floor(body.count) : 4;
    const count = Math.min(8, Math.max(2, Number.isFinite(rawCount) ? rawCount : 4));

    const rawLevel = typeof body.subtletyLevel === 'number' ? Math.floor(body.subtletyLevel) : 1;
    const subtletyLevel: 1 | 2 | 3 = rawLevel >= 3 ? 3 : rawLevel === 2 ? 2 : 1;

    const rawFocus = Array.isArray(body.focusTypes) ? body.focusTypes : [];
    const focusTypes = rawFocus
      .filter((t): t is RedFlagType => typeof t === 'string' && ALLOWED_FLAG_TYPES.has(t as RedFlagType))
      .slice(0, 3);

    const rawExclude = Array.isArray(body.excludeIds) ? body.excludeIds : [];
    const excludeIds = rawExclude.filter((id): id is string => typeof id === 'string').slice(0, 40);

    const roundId = `ai-${Date.now().toString(36)}`;
    const openRouterKey = getOpenRouterApiKey();

    if (!openRouterKey) {
      const sample = pickSampleMessages(count, focusTypes, subtletyLevel, excludeIds);
      res.json({
        messages: sample,
        usedFallback: true,
        fallbackReason: AI_UNAVAILABLE_MESSAGE,
      });
      return;
    }

    if (Date.now() < openRouterCooldownUntil) {
      const sample = pickSampleMessages(count, focusTypes, subtletyLevel, excludeIds);
      res.json({
        messages: sample,
        usedFallback: true,
        fallbackReason: AI_UNAVAILABLE_MESSAGE,
      });
      return;
    }

    try {
      const result = await generateWithOpenRouter(openRouterKey, count, focusTypes, subtletyLevel, roundId);
      if (result.ok) {
        res.json({
          messages: result.messages,
          usedFallback: false,
        });
        return;
      }
      const sample = pickSampleMessages(count, focusTypes, subtletyLevel, excludeIds);
      res.json({
        messages: sample,
        usedFallback: true,
        fallbackReason: AI_UNAVAILABLE_MESSAGE,
      });
    } catch (err: unknown) {
      const status = err instanceof OpenRouterApiError ? err.status : undefined;
      const message = err instanceof Error ? err.message : '';
      const lower = message.toLowerCase();
      const isQuota =
        status === 429 ||
        lower.includes('429') ||
        lower.includes('rate limit') ||
        lower.includes('too many') ||
        lower.includes('quota');

      if (isQuota || status === 402) {
        openRouterCooldownUntil = Date.now() + OPENROUTER_COOLDOWN_MS;
      } else {
        console.warn('AI round generation warning:', status ?? '', message.slice(0, 240));
      }

      const sample = pickSampleMessages(count, focusTypes, subtletyLevel, excludeIds);
      res.json({
        messages: sample,
        usedFallback: true,
        fallbackReason: AI_UNAVAILABLE_MESSAGE,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-unused-hmr-socket',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('/vite/dist/client/client.mjs')) {
              return {
                code: code.replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* HMR WebSocket disabled in middleware mode */'
                ),
                map: null,
              };
            }
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Scam Dojo server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Scam Dojo server:', err);
  process.exit(1);
});
