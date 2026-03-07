import { z } from "zod";

export type SessionStatus =
  | "uploaded"
  | "transcribing"
  | "transcribed"
  | "generating_notes"
  | "complete"
  | "error";

export type AIModel = "gpt-4o" | "claude-sonnet-4-6";

export interface Session {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  filePath: string;
  status: SessionStatus;
  errorMessage?: string;
  transcription?: string;
  notes?: string;
  model?: AIModel;
  createdAt: string;
  updatedAt: string;
}

export const supportedFormats = [
  "mp4", "mov", "mkv", "wmv",
  "mp3", "wav", "flac", "aac", "m4a", "ogg", "aiff", "alac", "wma",
] as const;

export type SupportedFormat = typeof supportedFormats[number];

export const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024; // 2GB
