import { z } from "zod";
import { pgTable, text, timestamp, varchar, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { sql } from "drizzle-orm";

export * from "./models/auth";

// ── Users ──────────────────────────────────────────────────────────────────
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  provider: text("provider").notNull().default("email"), // 'email' | 'google' | 'discord' | etc
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// ── User Sessions ──────────────────────────────────────────────────────────
export const userSessions = pgTable("user_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export type UserSession = typeof userSessions.$inferSelect;

// ── Access Tokens (Stripe subscriptions) ──────────────────────────────────
export const accessTokens = pgTable("access_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  token: text("token").notNull().unique(),
  stripeSessionId: text("stripe_session_id").notNull().unique(),
  stripeSubscriptionId: text("stripe_subscription_id"),
  userId: varchar("user_id"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  cancelledAt: timestamp("cancelled_at"),
});

export const insertAccessTokenSchema = createInsertSchema(accessTokens).omit({ id: true, createdAt: true });
export type InsertAccessToken = z.infer<typeof insertAccessTokenSchema>;
export type AccessToken = typeof accessTokens.$inferSelect;

// ── TypeScript types for in-memory session management ─────────────────────
export type SessionStatus =
  | "uploaded"
  | "transcribing"
  | "transcribed"
  | "generating_notes"
  | "complete"
  | "error";

export type AIModel = "gpt-4o" | "claude-sonnet-4-6" | "gpt-5.4" | "claude-opus-4-6";
export const PREMIUM_MODELS: AIModel[] = ["gpt-5.4", "claude-opus-4-6"];

export interface Session {
  id: string;
  userId: string;
  title: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  filePath: string;
  additionalFilePaths?: string[];
  recordingCount?: number;
  status: SessionStatus;
  errorMessage?: string;
  transcription?: string;
  notes?: string;
  model?: AIModel;
  createdAt: string;
  updatedAt: string;
}

export const MAX_FILES_PER_SESSION = 3;

export const FREE_MAX_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const FREE_MAX_DURATION_SECONDS = 2 * 60 * 60; // 2 hours
export const FREE_COOLDOWN_MS = 48 * 60 * 60 * 1000; // 48 hours

export const supportedFormats = [
  "mp4", "mov", "mkv", "wmv", "webm",
  "mp3", "wav", "flac", "aac", "m4a", "ogg", "aiff", "alac", "wma",
] as const;

export type SupportedFormat = typeof supportedFormats[number];

export const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024; // 2GB
