/**
 * Cloudflare Worker: portfolio contact form -> private Discord channel.
 *
 * Required secrets (set with `wrangler secret put`, never in this repo):
 *   DISCORD_WEBHOOK_URL
 *   TURNSTILE_SECRET_KEY
 *
 * Plain variable (wrangler.toml):
 *   ALLOWED_ORIGINS - comma-separated browser origins allowed to call this Worker.
 *
 * The Worker returns HTTP 200 only after Discord accepts the webhook message.
 */

interface Env {
  DISCORD_WEBHOOK_URL: string;
  TURNSTILE_SECRET_KEY: string;
  ALLOWED_ORIGINS?: string;
}

interface ContactPayload {
  name?: unknown;
  email?: unknown;
  subject?: unknown;
  message?: unknown;
  company?: unknown;
  turnstileToken?: unknown;
}

interface ContactValues {
  name: string;
  email: string;
  subject: string;
  message: string;
}

interface TurnstileVerifyResponse {
  success: boolean;
  action?: string;
  'error-codes'?: string[];
}

const DEFAULT_ALLOWED_ORIGINS = 'https://andrejgruevski.github.io';
const TURNSTILE_ACTION = 'contact';
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MAX_BODY_CHARS = 12_000;
const MAX_TURNSTILE_TOKEN_CHARS = 2_048;

const LIMITS = {
  nameMin: 2,
  nameMax: 80,
  emailMax: 254,
  subjectMin: 3,
  subjectMax: 150,
  messageMin: 10,
  messageMax: 3_500,
} as const;

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 8;
const RATE_LIMIT_MAX_KEYS = 5_000;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Best-effort, per-isolate rate limiting. It resets when Cloudflare recycles
 * the isolate, so Turnstile remains the primary anti-spam mechanism.
 */
const recentRequests = new Map<string, number[]>();

function allowedOrigins(env: Env): string[] {
  return (env.ALLOWED_ORIGINS ?? DEFAULT_ALLOWED_ORIGINS)
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

function corsHeaders(origin: string | null, env: Env): Headers {
  const headers = new Headers();
  headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Accept');
  headers.set('Access-Control-Max-Age', '86400');

  if (origin && allowedOrigins(env).includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }

  return headers;
}

function jsonResponse(data: unknown, status: number, headers: Headers): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
  responseHeaders.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}

function isAllowedOrigin(request: Request, env: Env): boolean {
  const origin = request.headers.get('Origin');
  // Browser requests always include Origin. Command-line tests may omit it.
  return !origin || allowedOrigins(env).includes(origin);
}

function isRateLimited(request: Request): boolean {
  const key = request.headers.get('CF-Connecting-IP')?.trim() || 'unknown';
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (recentRequests.get(key) ?? []).filter(
    (timestamp) => timestamp > windowStart,
  );

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    recentRequests.set(key, timestamps);
    return true;
  }

  timestamps.push(now);
  recentRequests.set(key, timestamps);

  if (recentRequests.size > RATE_LIMIT_MAX_KEYS) {
    for (const [storedKey, storedTimestamps] of recentRequests) {
      if (storedTimestamps.every((timestamp) => timestamp <= windowStart)) {
        recentRequests.delete(storedKey);
      }
    }
  }

  return false;
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function validatePayload(
  payload: ContactPayload,
): { values: ContactValues } | { error: string } {
  const name = readString(payload.name);
  const email = readString(payload.email).toLowerCase();
  const subject = readString(payload.subject);
  const message = readString(payload.message);

  if (name.length < LIMITS.nameMin || name.length > LIMITS.nameMax) {
    return {
      error: `Name must be between ${LIMITS.nameMin} and ${LIMITS.nameMax} characters.`,
    };
  }

  if (email.length > LIMITS.emailMax || !emailPattern.test(email)) {
    return { error: 'Please enter a valid email address.' };
  }

  if (subject.length < LIMITS.subjectMin || subject.length > LIMITS.subjectMax) {
    return {
      error: `Subject must be between ${LIMITS.subjectMin} and ${LIMITS.subjectMax} characters.`,
    };
  }

  if (message.length < LIMITS.messageMin || message.length > LIMITS.messageMax) {
    return {
      error: `Message must be between ${LIMITS.messageMin} and ${LIMITS.messageMax} characters.`,
    };
  }

  const linkCount = (message.match(/https?:\/\//gi) ?? []).length;
  if (linkCount > 3) {
    return {
      error: 'Your message contains too many links. Please remove some and try again.',
    };
  }

  return { values: { name, email, subject, message } };
}

async function verifyTurnstile(
  token: string,
  request: Request,
  env: Env,
): Promise<boolean> {
  const body = new URLSearchParams();
  body.set('secret', env.TURNSTILE_SECRET_KEY);
  body.set('response', token);

  const ip = request.headers.get('CF-Connecting-IP')?.trim();
  if (ip) {
    body.set('remoteip', ip);
  }

  const response = await fetch(TURNSTILE_VERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    return false;
  }

  const result = (await response.json()) as TurnstileVerifyResponse;
  return result.success === true && result.action === TURNSTILE_ACTION;
}

function isDiscordWebhookUrl(webhookUrl: string): boolean {
  try {
    const url = new URL(webhookUrl);
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'discord.com' || url.hostname === 'discordapp.com') &&
      url.pathname.startsWith('/api/webhooks/')
    );
  } catch {
    return false;
  }
}

function truncate(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

async function sendToDiscord(
  webhookUrl: string,
  values: ContactValues,
): Promise<boolean> {
  const payload = {
    username: 'Portfolio Contact',
    // Never allow a visitor to ping @everyone, roles, or users.
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: 'New contact form submission',
        color: 0x0da2e7,
        description: truncate(values.message, 3_800),
        fields: [
          { name: 'Name', value: truncate(values.name, 256), inline: true },
          { name: 'Email', value: truncate(values.email, 256), inline: true },
          {
            name: 'Subject',
            value: truncate(values.subject, 256),
            inline: false,
          },
        ],
        footer: { text: 'andrejgruevski.github.io/my-portfolio' },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  return response.ok;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const headers = corsHeaders(origin, env);

    if (!isAllowedOrigin(request, env)) {
      return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403, headers);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== 'POST') {
      headers.set('Allow', 'POST, OPTIONS');
      return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405, headers);
    }

    const contentType = request.headers.get('Content-Type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return jsonResponse(
        { ok: false, error: 'Content-Type must be application/json.' },
        415,
        headers,
      );
    }

    if (!env.DISCORD_WEBHOOK_URL || !env.TURNSTILE_SECRET_KEY) {
      // Never log the values of missing secrets.
      return jsonResponse(
        { ok: false, error: 'Contact service is not configured.' },
        500,
        headers,
      );
    }

    if (!isDiscordWebhookUrl(env.DISCORD_WEBHOOK_URL)) {
      return jsonResponse(
        { ok: false, error: 'Contact service is not configured.' },
        500,
        headers,
      );
    }

    if (isRateLimited(request)) {
      headers.set('Retry-After', String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)));
      return jsonResponse(
        { ok: false, error: 'Too many requests. Please try again later.' },
        429,
        headers,
      );
    }

    const rawBody = await request.text();
    if (rawBody.length > MAX_BODY_CHARS) {
      return jsonResponse({ ok: false, error: 'Request is too large.' }, 413, headers);
    }

    let payload: ContactPayload;
    try {
      payload = JSON.parse(rawBody) as ContactPayload;
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid request body.' }, 400, headers);
    }

    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      return jsonResponse({ ok: false, error: 'Invalid request body.' }, 400, headers);
    }

    // Honeypot: hidden from real visitors, so any value means a bot.
    if (readString(payload.company).length > 0) {
      return jsonResponse({ ok: false, error: 'Submission rejected.' }, 400, headers);
    }

    const validation = validatePayload(payload);
    if ('error' in validation) {
      return jsonResponse({ ok: false, error: validation.error }, 400, headers);
    }

    const token = readString(payload.turnstileToken);
    if (!token || token.length > MAX_TURNSTILE_TOKEN_CHARS) {
      return jsonResponse({ ok: false, error: 'Verification is required.' }, 400, headers);
    }

    let turnstilePassed = false;
    try {
      turnstilePassed = await verifyTurnstile(token, request, env);
    } catch {
      turnstilePassed = false;
    }

    if (!turnstilePassed) {
      return jsonResponse(
        { ok: false, error: 'Verification failed. Please try again.' },
        400,
        headers,
      );
    }

    let delivered = false;
    try {
      delivered = await sendToDiscord(env.DISCORD_WEBHOOK_URL, validation.values);
    } catch {
      delivered = false;
    }

    if (!delivered) {
      return jsonResponse(
        { ok: false, error: 'Message could not be delivered. Please try again later.' },
        502,
        headers,
      );
    }

    return jsonResponse({ ok: true }, 200, headers);
  },
};
