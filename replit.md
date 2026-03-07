# D&D Session Chronicle

A full-stack web app for transcribing D&D session recordings and generating detailed, structured session notes using AI.

## Features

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
- **Storage**: In-memory (no database required — sessions persist per server instance)
- **AI**: Replit AI Integrations (OpenAI + Anthropic) — no API keys required
- **File Processing**: `multer` for uploads, `ffmpeg` for audio extraction/chunking
- **Exports**: `pdfkit` for PDF, `docx` npm package for Word documents

## Project Structure

```
client/src/
  pages/
    home.tsx        # Upload zone + sessions list
    session.tsx     # Session detail, transcription, notes, downloads
  App.tsx           # Dark mode + routing

server/
  routes.ts         # All API endpoints
  storage.ts        # In-memory session storage
  transcription.ts  # Whisper transcription + ffmpeg chunking
  aiNotes.ts        # GPT/Claude note generation
  export.ts         # TXT/PDF/DOCX export

shared/
  schema.ts         # TypeScript types for Session, Status, etc.
```

## API Endpoints

- `GET /api/sessions` — List all sessions
- `GET /api/sessions/:id` — Get session by ID
- `POST /api/sessions/upload` — Upload a recording (multipart/form-data)
- `POST /api/sessions/:id/generate-notes` — Start AI note generation
- `GET /api/sessions/:id/download/:format` — Download notes (txt/pdf/docx)
- `DELETE /api/sessions/:id` — Delete a session

## Running

The `Start application` workflow runs `npm run dev` which starts both the Express backend and Vite frontend on port 5000.
