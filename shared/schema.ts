import { z } from "zod";
import { pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";

// === Drizzle table for persistent access tokens ===
export const accessTokens = pgTable("access_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  token: text("token").notNull().unique(),
  stripeSessionId: text("stripe_session_id").notNull().unique(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

export const insertAccessTokenSchema = createInsertSchema(accessTokens).omit({ id: true, createdAt: true });
export type InsertAccessToken = z.infer<typeof insertAccessTokenSchema>;
export type AccessToken = typeof accessTokens.$inferSelect;

// === TypeScript types for in-memory session management ===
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
