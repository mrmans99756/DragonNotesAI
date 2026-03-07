import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { db } from "./db";
import { users, userSessions } from "@shared/schema";
import { eq, sql } from "drizzle-orm";
import type { User } from "@shared/schema";

const SALT_ROUNDS = 12;
const SESSION_DURATION_DAYS = 30;

// ── Password utilities ────────────────────────────────────────────────────

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ── Table setup ───────────────────────────────────────────────────────────

export async function ensureAuthTables() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT,
      name TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'email',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
    )
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS user_sessions (
      id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id VARCHAR NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMP NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
    )
  `);

  // Add new columns to access_tokens if they don't exist
  await db.execute(sql`
    ALTER TABLE access_tokens
    ADD COLUMN IF NOT EXISTS user_id VARCHAR,
    ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP
  `);

  // Add free-tier tracking column
  await db.execute(sql`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS last_free_upload_at TIMESTAMP
  `);
}

// ── User operations ───────────────────────────────────────────────────────

export async function createUser(email: string, password: string, name: string): Promise<User> {
  const passwordHash = await hashPassword(password);
  const [user] = await db.insert(users).values({
    email: email.toLowerCase().trim(),
    passwordHash,
    name: name.trim(),
    provider: "email",
  }).returning();
  return user;
}

export async function getUserByEmail(email: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim()));
  return user ?? null;
}

export async function getUserById(id: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.id, id));
  return user ?? null;
}

// ── Session operations ────────────────────────────────────────────────────

export async function createSession(userId: string): Promise<string> {
  const token = randomUUID();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_DURATION_DAYS);

  await db.insert(userSessions).values({ userId, token, expiresAt });
  return token;
}

export async function validateSession(token: string): Promise<User | null> {
  const [row] = await db
    .select({ session: userSessions, user: users })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(eq(userSessions.token, token));

  if (!row) return null;
  if (new Date(row.session.expiresAt) < new Date()) {
    await db.delete(userSessions).where(eq(userSessions.token, token));
    return null;
  }

  return row.user;
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(userSessions).where(eq(userSessions.token, token));
}

// ── Request auth helper ───────────────────────────────────────────────────

export function extractAuthToken(req: { headers: Record<string, string | string[] | undefined> }): string | null {
  const header = req.headers["x-auth-token"];
  if (typeof header === "string" && header.length > 0) return header;
  return null;
}

// ── Free tier tracking ────────────────────────────────────────────────────

export async function getLastFreeUpload(userId: string): Promise<Date | null> {
  const result = await db.execute(
    sql`SELECT last_free_upload_at FROM users WHERE id = ${userId}`
  );
  const row = (result as any).rows?.[0];
  if (!row?.last_free_upload_at) return null;
  return new Date(row.last_free_upload_at);
}

export async function updateLastFreeUpload(userId: string): Promise<void> {
  await db.execute(
    sql`UPDATE users SET last_free_upload_at = NOW() WHERE id = ${userId}`
  );
}
