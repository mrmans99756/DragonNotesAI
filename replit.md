# D&D Session Chronicle

A full-stack web app for transcribing D&D session recordings and generating AI-powered session notes. Protected behind user authentication and a Stripe subscription paywall.

## Features

- **User Accounts**: Sign up / sign in with email + password. Google and Apple sign-in work via Replit OIDC. Discord, Facebook, Microsoft buttons show a "requires setup" message.
- **Cookie Consent**: Banner appears on first visit (800ms delay), stored in localStorage as `dnd_cookie_consent`. Includes link to /terms.
- **Terms of Service**: Full ToS page at `/terms` (public, no auth required). Linked from cookie consent banner and signup form.
- **CAPTCHA on Signup**: Math-based challenge (add/subtract/multiply single digits). Refreshes on wrong answer.
- **ToS Checkbox on Signup**: Must check "I agree to Terms of Service" before account creation.
- **Subscription Plans** (Stripe):
  - Monthly: $15/month with a **14-day free trial**
  - Yearly: $120/year ($10/month effective, no trial)
- **Subscription Management**: `/account` page shows plan details. Cancel flow requires typing `CANCEL` + entering account password.
- **File Upload**: Drag-and-drop or browse; audio/video recordings up to 2GB (14 formats)
- **Transcription**: OpenAI Whisper (`gpt-4o-mini-transcribe`) — auto-splits long files into 20-min chunks via ffmpeg
- **AI Note Generation**: Claude Sonnet (`claude-sonnet-4-6`) or GPT-4 (`gpt-5.2`)
- **D&D Notes**: Session summary, party members, key events, NPCs, locations, combat, treasure, lore, cliffhangers, DM notes
- **Export**: TXT, PDF, DOCX

## Architecture

- **Frontend**: React + TypeScript + Tailwind CSS + Shadcn UI
- **Backend**: Express.js + TypeScript
- **Database**: PostgreSQL (Replit-provided) via Drizzle ORM
  - `users` table: id, email, password_hash, name, provider, created_at
  - `user_sessions` table: id, user_id, token, expires_at, created_at
  - `access_tokens` table: id, token, stripe_session_id, stripe_subscription_id, user_id, created_at, expires_at, cancelled_at
  - Stripe sync schema managed by `stripe-replit-sync`
- **Auth**: Custom email/password with bcryptjs (SALT_ROUNDS=12), 30-day sessions
- **Payments**: Stripe via Replit connector integration
- **AI**: Replit AI Integrations (OpenAI + Anthropic) — no user API keys needed

## Authentication Flow

```
Unauthenticated → /auth (sign up or sign in)
Authenticated (any tier) → main app (/)
Free tier limit hit → /paywall?reason=limit
/account → accessible with auth (no subscription required)
/paywall → accessible without subscription
```

- Auth token: `dnd_auth_token` in localStorage, sent as `x-auth-token` header
- All API requests intercepted via `window.fetch` override to attach header
- XHR upload manually sets `x-auth-token` header
- Session validation: `requireAuth` middleware (all users allowed; free tier enforced per-request)

## Free Tier

Free (no subscription) users can use the app with limits enforced on the backend:
- **50MB** max file size
- **2 hours** max recording duration (checked via ffprobe)
- **1 upload per 48 hours** cooldown

Free tier endpoint: `GET /api/free-status` → `{ tier, canUpload, nextAvailableAt, limits }`

When a free user hits a limit, the upload returns an error with a code (`FREE_SIZE_EXCEEDED`, `FREE_COOLDOWN_ACTIVE`, `FREE_DURATION_EXCEEDED`) and the frontend redirects to `/paywall?reason=limit`.

Home page shows a free tier banner with limits + live countdown timer + "Upgrade to Pro" button.
Sessions are scoped per user (`getSessionsByUserId`); users only see their own sessions.

## Subscription Cancellation Flow

1. Go to `/account` → click "Cancel Subscription"
2. Step 1 dialog: warning + "Yes, Continue"
3. Step 2 dialog: type `CANCEL` (exact) + enter account password
4. Backend: verifies password (bcrypt), cancels Stripe subscription, marks access token cancelled

## Project Structure

```
client/src/
  pages/
    auth.tsx               # Sign up/login with email + 5 OAuth placeholders
    home.tsx               # Upload zone + sessions list + user menu
    session.tsx            # Session detail, transcription, notes, downloads
    paywall.tsx            # Plan selector (monthly/yearly)
    checkout-success.tsx   # Post-payment verification
    manage-subscription.tsx # Account info + cancel subscription
  App.tsx                  # AuthContext, AppGate, routing

server/
  auth.ts            # Password hashing, session management
  db.ts              # Drizzle ORM database connection
  routes.ts          # All API endpoints
  storage.ts         # In-memory session storage + access token ops
  stripeClient.ts    # Stripe client via Replit connector
  webhookHandlers.ts # Stripe webhook processing
  seedStripe.ts      # One-time product/price creation script

shared/
  schema.ts          # Drizzle tables (users, userSessions, accessTokens) + TypeScript types
```

## API Endpoints

**Auth (public)**
- `POST /api/auth/register` — `{ name, email, password }` → `{ token, user }`
- `POST /api/auth/login` — `{ email, password }` → `{ token, user }`
- `POST /api/auth/logout` → 200
- `GET /api/auth/me` — returns `{ user, subscription }` (null if not authenticated)

**Payment (public / auth-required)**
- `GET /api/payment/config` — Stripe publishable key
- `POST /api/checkout` (auth required) — `{ plan: "monthly" | "yearly" }` → `{ url }`
- `POST /api/payment/verify` (auth required) — `{ sessionId }` → `{ success }`

**Subscription (auth required)**
- `GET /api/subscriptions/status` — subscription details from Stripe
- `POST /api/subscriptions/cancel` — `{ confirm: "CANCEL", password }` → cancels

**Sessions (auth + subscription required)**
- `GET /api/sessions` — List all sessions
- `GET /api/sessions/:id` — Get session
- `POST /api/sessions/upload` — Upload recording (multipart/form-data)
- `POST /api/sessions/:id/generate-notes` — `{ model }` → start note generation
- `GET /api/sessions/:id/download/:format` — Download notes (txt/pdf/docx)
- `DELETE /api/sessions/:id` — Delete session

**Stripe**
- `POST /api/stripe/webhook` — Registered BEFORE express.json()

## Stripe Seed Script

Run once to create products/prices in Stripe:
```
npx tsx server/seedStripe.ts
```

## Running

`npm run dev` starts Express backend + Vite frontend on port 5000.
