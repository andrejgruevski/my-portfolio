# Andrej Gruevski — Portfolio

A responsive, dark-themed personal portfolio for Andrej Gruevski, a Full-Stack Developer and Computer Science student at FINKI in Skopje. The site presents academic project repositories, technical skills, and contact information in a single-page experience with subtle motion and accessible navigation.

**Live website:** [https://andrejgruevski.github.io/my-portfolio/](https://andrejgruevski.github.io/my-portfolio/)

![Portfolio preview](public/preview.png)

## Features

- Responsive single-page layout with a dark visual theme
- Animated hero, section reveals, and navigation with reduced-motion support
- About section with focus, education, and language highlights
- Academic Projects section linking to six course repositories
- Categorized technical skill badges
- Contact form backed by a Cloudflare Worker, Turnstile verification, Discord notifications, and a mailto fallback
- Accessible navigation, skip-to-content link, focus-visible styles, and screen-reader-friendly typing text
- SEO metadata, Open Graph and Twitter cards, JSON-LD Person data, sitemap, and robots.txt
- Automated deployment to GitHub Pages via GitHub Actions

## Technologies

- React 18
- TypeScript 5
- Vite 5
- Tailwind CSS 3
- Framer Motion 12
- Radix UI Toast
- Lucide React icons
- Cloudflare Workers and Turnstile
- Discord webhooks
- ESLint and TypeScript checks
- GitHub Actions and GitHub Pages

## Project structure

```text
.
├── .github/
│   └── workflows/deploy.yml       # Lint, typecheck, build, and deploy to Pages
├── public/                        # Static assets (icons, preview, robots, sitemap)
├── worker/                        # Cloudflare Worker: contact form -> Discord
│   ├── src/index.ts
│   ├── wrangler.toml
│   └── README.md                  # Deployment and manual setup guide
├── src/
│   ├── assets/                    # Profile image
│   ├── components/                # Page sections and UI components
│   ├── data/                      # Academic projects, featured projects, skills
│   ├── hooks/                     # Toast hook
│   ├── pages/                     # Page entry
│   ├── App.tsx
│   ├── index.css                  # Design tokens, Tailwind layers, accessibility styles
│   └── main.tsx
├── .env.example                   # Public Worker URL and Turnstile site key
├── index.html                     # SEO metadata and JSON-LD
├── tailwind.config.ts
├── tsconfig.app.json
├── tsconfig.node.json
└── vite.config.ts
```

## Getting started

Requirements: Node.js 20+ and npm.

```bash
git clone https://github.com/andrejgruevski/my-portfolio.git
cd my-portfolio
npm install
```

Optionally create a local environment file:

```bash
cp .env.example .env
```

Start the development server:

```bash
npm run dev
```

## Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Run TypeScript checks and create a production build in `dist/` |
| `npm run build:dev` | Create a development-mode production build |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Check the app, Node, and Worker TypeScript configurations |
| `npm run deploy` | Publish `dist/` with the `gh-pages` package |

## Contact form configuration

The contact form supports two modes.

### 1. Cloudflare Worker → Discord

The Worker in [`worker/`](worker/README.md) validates submissions, verifies a Turnstile token server-side, and posts a Discord embed to a private channel. It returns success only after Discord accepts the message.

Public frontend values (safe to ship):

```bash
VITE_CONTACT_API_URL=https://portfolio-contact.<your-subdomain>.workers.dev
VITE_TURNSTILE_SITE_KEY=<your-public-site-key>
```

Manual setup is required:

1. Create a Discord webhook in the private channel.
2. Create a Turnstile widget for `andrejgruevski.github.io`.
3. Store `DISCORD_WEBHOOK_URL` and `TURNSTILE_SECRET_KEY` as Worker secrets with `wrangler secret put`.
4. Deploy the Worker with Wrangler.
5. Add the two public variables above to the GitHub Actions repository variables.

See [`worker/README.md`](worker/README.md) for the complete step-by-step guide, local testing instructions, and security notes. Never put the Discord webhook or Turnstile secret in a `VITE_*` variable.

### 2. Mailto fallback

If `VITE_CONTACT_API_URL` is unset or empty, submitting the form opens the visitor's email application with the name, email, subject, and message prepared. The site does not claim the message was sent until the visitor sends it from their email app.

## Deployment

Pushing to `main` triggers the GitHub Actions workflow in `.github/workflows/deploy.yml`, which runs lint, typecheck, and the production build before deploying `dist/` to GitHub Pages.

Vite uses a relative base path (`./`) so assets work under the `/my-portfolio/` GitHub Pages subdirectory.

To connect the deployed contact form, add repository variables named `VITE_CONTACT_API_URL` and `VITE_TURNSTILE_SITE_KEY` under **Settings → Secrets and variables → Actions → Variables**. The workflow passes them to the build step. Leave `VITE_CONTACT_API_URL` unset to keep the mailto fallback. The Worker itself is deployed separately from the `worker/` directory.
