# Portfolio contact Worker (Cloudflare → Discord)

A standalone Cloudflare Worker that receives contact form submissions from the portfolio, validates them, verifies Cloudflare Turnstile server-side, and posts a Discord embed to a private channel.

```text
GitHub Pages contact form
        │  POST JSON + Turnstile token
        ▼
Cloudflare Worker  ──  Turnstile siteverify
        │
        ▼
Discord webhook (secret)  →  private channel
```

Everything used here has a free tier: Cloudflare Workers Free, Cloudflare Turnstile Free, and Discord webhooks.

---

## What is included

- `POST /` endpoint accepting JSON: `name`, `email`, `subject`, `message`, `company` (honeypot), `turnstileToken`
- Server-side validation and size limits
- Server-side Turnstile verification with the `contact` action
- Honeypot rejection
- Best-effort per-IP rate limiting (8 requests / 10 minutes / Worker isolate)
- Link-spam heuristic (more than 3 links in a message is rejected)
- Discord embed with name, email, subject, message, timestamp, and footer
- `allowed_mentions: { parse: [] }` so submissions cannot ping `@everyone`, roles, or users
- CORS restricted to configured origins
- Success (`200`) returned only after Discord accepts the webhook

The Worker never returns the webhook URL, never logs it, and never logs submission content.

---

## Prerequisites

- A Discord account and a private server/channel
- A Cloudflare account (free)
- Node.js 20+ for Wrangler

---

## 1. Create the Discord webhook (manual)

1. Open Discord and go to the private server and channel that should receive messages.
2. Open **Channel settings → Integrations → Webhooks**.
3. Click **New Webhook**.
4. Name it something like `Portfolio Contact`.
5. Click **Copy Webhook URL**.
6. Keep this URL private. Anyone with it can post to the channel.

The URL looks like:

```text
https://discord.com/api/webhooks/<id>/<token>
```

Do **not** put it in `.env`, `VITE_*` variables, source code, screenshots, or GitHub.

---

## 2. Create a Turnstile widget (manual)

1. Open the [Cloudflare dashboard](https://dash.cloudflare.com/) and go to **Turnstile**.
2. Click **Add widget** / **Add site**.
3. Configure:
   - **Widget name:** `Portfolio Contact`
   - **Hostname:** `andrejgruevski.github.io`
   - Add `localhost` too if you want to test locally with a real widget.
   - **Widget mode:** Managed
4. Save and copy:
   - **Site Key** — public, goes in the frontend build.
   - **Secret Key** — private, goes into the Worker secret only.

Turnstile may require the exact hostname without a path. `https://andrejgruevski.github.io/my-portfolio/` uses the hostname `andrejgruevski.github.io`.

---

## 3. Configure and deploy the Worker (manual)

From this `worker/` directory:

```bash
npm install
npx wrangler login
```

Set the two secrets. Wrangler prompts for each value and stores it encrypted; the value is not written to `wrangler.toml`.

```bash
npx wrangler secret put DISCORD_WEBHOOK_URL
npx wrangler secret put TURNSTILE_SECRET_KEY
```

Review `wrangler.toml` and confirm the allowed origin:

```toml
[vars]
ALLOWED_ORIGINS = "https://andrejgruevski.github.io"
```

For multiple allowed origins, use a comma-separated list:

```toml
ALLOWED_ORIGINS = "https://andrejgruevski.github.io,http://localhost:8080"
```

Deploy:

```bash
npm run deploy
# or: npx wrangler deploy
```

Wrangler prints the deployed URL, for example:

```text
https://portfolio-contact.<your-subdomain>.workers.dev
```

Copy that URL for the frontend. **Deployment is a manual action**; this repository does not deploy the Worker automatically.

---

## 4. Configure the frontend (manual)

The frontend needs only public values:

```bash
VITE_CONTACT_API_URL=https://portfolio-contact.<your-subdomain>.workers.dev
VITE_TURNSTILE_SITE_KEY=<your-public-site-key>
```

For local development, create `.env` in the project root:

```bash
VITE_CONTACT_API_URL=http://localhost:8787
VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA
```

For GitHub Pages, add repository **Variables** (not secrets) under **Settings → Secrets and variables → Actions → Variables**:

| Name | Value |
| --- | --- |
| `VITE_CONTACT_API_URL` | Deployed Worker URL |
| `VITE_TURNSTILE_SITE_KEY` | Public Turnstile site key |

The existing GitHub Actions workflow passes both values to `npm run build`. If `VITE_CONTACT_API_URL` is empty, the form falls back to the mailto flow and never claims a message was sent.

---

## 5. Safe local testing

### Test credentials

Cloudflare publishes Turnstile test keys for local development. These are public, documented test values — not real credentials.

| Purpose | Key |
| --- | --- |
| Site key that always passes | `1x00000000000000000000AA` |
| Secret key that always passes | `1x0000000000000000000000000000000AA` |

Use the always-pass site key in `.env` and the always-pass secret in `.dev.vars`.

### Worker local secrets

Copy the example file:

```bash
cd worker
cp .dev.vars.example .dev.vars
```

Edit `worker/.dev.vars`:

```dotenv
DISCORD_WEBHOOK_URL="https://discord.com/api/webhooks/REPLACE_WITH_TEST_WEBHOOK"
TURNSTILE_SECRET_KEY="1x0000000000000000000000000000000AA"
```

Recommendations for safe testing:

- Use a **separate test Discord server/channel and webhook**. Do not use your production webhook for repeated local tests.
- `.dev.vars` is gitignored. Keep it that way.
- To test the failure path without posting to Discord, temporarily point `DISCORD_WEBHOOK_URL` at a webhook you have deleted. The Worker should return `502` and the UI must not show success.
- To test Turnstile rejection, use Cloudflare's documented "always fails" test secret instead (see the Turnstile testing docs).

### Run locally

Terminal 1 — Worker:

```bash
cd worker
npx wrangler dev --var ALLOWED_ORIGINS:http://localhost:8080
```

Terminal 2 — frontend:

```bash
npm run dev
```

Open `http://localhost:8080`. Submit the form and confirm:

1. Validation errors appear for short/invalid fields.
2. The honeypot stays hidden and blocks automated fills.
3. A successful submission appears in the test Discord channel with an embed.
4. The green success message appears **only** when the Worker returns `200`.
5. Stopping the Worker or using a broken webhook produces an error state, not success.

### Test with curl

With no `Origin` header (command-line testing only), CORS does not apply:

```bash
curl -i -X POST http://localhost:8787 \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","subject":"Local test","message":"This is a local Worker test message.","company":"","turnstileToken":"<token>"}'
```

For local tests, a real Turnstile token is still required unless you use the always-pass test secret and a matching test token from the browser widget. Testing through the real form is simpler and recommended.

---

## 6. Security model

| Concern | Handling |
| --- | --- |
| Webhook secrecy | `DISCORD_WEBHOOK_URL` is a Wrangler secret; it is never sent to the browser |
| Turnstile secrecy | `TURNSTILE_SECRET_KEY` is a Wrangler secret; only the public site key is in the frontend |
| CORS | `ALLOWED_ORIGINS` allowlist; requests with a non-matching `Origin` get `403` |
| Spam | Turnstile + honeypot + rate limit + link limit + size limits |
| Mentions | Discord `allowed_mentions` is empty; messages cannot ping users or roles |
| Logs | The Worker does not log secrets or submission content |
| Success accuracy | `200` is returned only after Discord accepts the message |

### Limits

- `name`: 2–80 characters
- `email`: valid format, at most 254 characters
- `subject`: 3–150 characters
- `message`: 10–3,500 characters
- request body: 12,000 characters
- Turnstile token: at most 2,048 characters
- Discord embed content is truncated to Discord's limits

The per-isolate rate limiter is intentionally lightweight and resets when Cloudflare recycles an isolate. Turnstile is the primary anti-spam control. If abuse becomes a problem, add Cloudflare WAF/rate-limiting rules or a KV/Durable Object counter.

---

## 7. Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Browser CORS error | `ALLOWED_ORIGINS` does not include the exact origin (no path, no trailing slash needed) |
| `500 Contact service is not configured` | A Worker secret is missing, or `DISCORD_WEBHOOK_URL` is not a Discord webhook URL |
| `400 Verification is required` | Turnstile widget did not produce a token |
| `400 Verification failed` | Site key/secret mismatch, wrong hostname, expired token, or wrong action |
| `429 Too many requests` | Per-IP rate limit reached; wait and retry |
| `502 Message could not be delivered` | Discord rejected the webhook (deleted webhook, wrong URL, Discord outage) |
| Form still uses mailto | `VITE_CONTACT_API_URL` is unset in the build environment |

---

## 8. Useful commands

```bash
# From worker/
npm run dev        # local Worker at http://localhost:8787
npm run typecheck  # TypeScript check for the Worker
npm run deploy     # deploy with Wrangler

# From the project root
npm run lint
npm run typecheck
npm run build
```

No secrets are required for lint, typecheck, or build.
