# D&D Session Chronicle

A full-stack web app for transcribing D&D session recordings and generating detailed, structured session notes using AI. Protected behind a $15 one-time Stripe paywall.

## Features

- **$15 One-Time Paywall**: Stripe Checkout payment gate before any feature access
  - Access tokens stored in PostgreSQL, lifetime validity (1 year)
  - Token stored in browser localStorage for seamless return visits
- **File Upload**: Drag-and-drop or browse upload for audio/video recordings
  - Supported formats: `mp4`, `mov`, `mkv`, `wmv`, `mp3`, `wav`, `flac`, `aac`, `m4a`, `ogg`, `aiff`, `alac`, `wma`
  - Max file size: 2GB
- **Transcription**: Uses OpenAI Whisper (`gpt-4o-mini-transcribe`) via Replit AI Integrations
  - Automatically splits long recordings into 20-minute chunks for processing
  - Extracts audio from video files using `ffmpeg`
- **AI Note Generation**: Supports two models:
  - Claude Sonnet (`claude-sonnet-4-6`) via Anthropic AI Integrations
  - GPT-4 (`gpt-5.2`) via OpenAI AI Integrations
- **D&D Session Notes**: Generates structured notes covering:
  - Session Summary, Party Members, Key Events, NPCs, Locations, Combat, Treasure, Lore, Cliffhangers, DM Notes
- **Download Formats**: TXT, PDF (formatted), DOCX (Word document)
- **Dark Mode**: Default dark theme for atmospheric D&D aesthetics

## Architecture

- **Frontend**: React + TypeScript + Tailwind CSS + Shadcn UI
- **Backend**: Express.js + TypeScript
- **Database**: PostgreSQL (Replit-provided) — stores access tokens via Drizzle ORM
  - `access_tokens` table: id, token, stripe_session_id, created_at, expires_at
  - Stripe sync schema (stripe.*) managed by `stripe-replit-sync`
- **AI**: Replit AI Integrations (OpenAI + Anthropic) — no API keys required
- **File Processing**: `multer` for uploads, `ffmpeg` for audio extraction/chunking
- **Exports**: `pdfkit` for PDF, `docx` npm package for Word documents
- **Payments**: Stripe via Replit connector integration (`stripe-replit-sync`)

## Project Structure

```
client/src/
  pages/
    home.tsx              # Upload zone + sessions list
    session.tsx           # Session detail, transcription, notes, downloads
    paywall.tsx           # $15 purchase page
    checkout-success.tsx  # Post-payment token issuance page
  App.tsx                 # Dark mode + routing + PaymentGate component

server/
  routes.ts         # All API endpoints (session + payment)
  storage.ts        # In-memory session storage + PostgreSQL access token ops
  db.ts             # Drizzle ORM database connection
  stripeClient.ts   # Stripe client via Replit connector credentials
  webhookHandlers.ts# Stripe webhook processing
  seedStripe.ts     # One-time script to create $15 Stripe product
  transcription.ts  # Whisper transcription + ffmpeg chunking
  aiNotes.ts        # GPT/Claude note generation
  export.ts         # TXT/PDF/DOCX export

shared/
  schema.ts         # Drizzle access_tokens table + TypeScript types
```

## Payment Flow

1. User visits any protected route → `PaymentGate` checks localStorage for `dnd_access_token`
2. No token → redirect to `/paywall`
3. User clicks "Get Access — $15" → `POST /api/checkout` creates Stripe Checkout session
4. Stripe redirects to `/checkout/success?session_id=...` after payment
5. Frontend calls `POST /api/payment/verify { sessionId }` → backend verifies with Stripe
6. Token created in `access_tokens` table, returned to frontend
7. Token stored in localStorage, user redirected to home

## API Endpoints

**Payment (public)**
- `GET /api/payment/config` — Get Stripe publishable key
- `POST /api/checkout` — Create Stripe checkout session
- `POST /api/payment/verify` — Verify payment and issue access token
- `GET /api/payment/validate?token=` — Validate an access token

**Sessions (requires X-Access-Token header)**
- `GET /api/sessions` — List all sessions
- `GET /api/sessions/:id` — Get session by ID
- `POST /api/sessions/upload` — Upload a recording (multipart/form-data)
- `POST /api/sessions/:id/generate-notes` — Start AI note generation
- `GET /api/sessions/:id/download/:format` — Download notes (txt/pdf/docx)
- `DELETE /api/sessions/:id` — Delete a session

**Stripe**
- `POST /api/stripe/webhook` — Stripe webhook (registered before express.json())

## Running

The `Start application` workflow runs `npm run dev` which starts both the Express backend and Vite frontend on port 5000.

## Stripe Product Seed

Run once to create the $15 product in Stripe:
```
npx tsx server/seedStripe.ts
```
