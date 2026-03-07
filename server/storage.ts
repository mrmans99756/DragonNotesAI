import { randomUUID } from "crypto";
import type { Session, SessionStatus, AIModel } from "@shared/schema";
import { accessTokens } from "@shared/schema";
import { db } from "./db";
import { eq, sql } from "drizzle-orm";

// ── In-memory session storage ──────────────────────────────────────────────

export interface IStorage {
  createSession(data: Omit<Session, "id" | "createdAt" | "updatedAt">): Promise<Session>;
  getSession(id: string): Promise<Session | undefined>;
  getSessionsByUserId(userId: string): Promise<Session[]>;
  updateSession(id: string, data: Partial<Session>): Promise<Session | undefined>;
  deleteSession(id: string): Promise<boolean>;
}

export class MemStorage implements IStorage {
  private sessions: Map<string, Session> = new Map();

  async createSession(data: Omit<Session, "id" | "createdAt" | "updatedAt">): Promise<Session> {
    const id = randomUUID();
    const now = new Date().toISOString();
    const session: Session = { ...data, id, createdAt: now, updatedAt: now };
    this.sessions.set(id, session);
    return session;
  }

  async getSession(id: string): Promise<Session | undefined> {
    return this.sessions.get(id);
  }

  async getSessionsByUserId(userId: string): Promise<Session[]> {
    return Array.from(this.sessions.values())
      .filter((s) => s.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async updateSession(id: string, data: Partial<Session>): Promise<Session | undefined> {
    const session = this.sessions.get(id);
    if (!session) return undefined;
    const updated: Session = { ...session, ...data, updatedAt: new Date().toISOString() };
    this.sessions.set(id, updated);
    return updated;
  }

  async deleteSession(id: string): Promise<boolean> {
    return this.sessions.delete(id);
  }
}

export const storage = new MemStorage();

// ── PostgreSQL access token storage ───────────────────────────────────────

export async function ensureAccessTokensTable() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS access_tokens (
      id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
      token TEXT NOT NULL UNIQUE,
      stripe_session_id TEXT NOT NULL UNIQUE,
      stripe_subscription_id TEXT,
      user_id VARCHAR,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      cancelled_at TIMESTAMP
    )
  `);
}

export async function createAccessToken(
  stripeSessionId: string,
  expiresAt: Date,
  userId?: string,
  stripeSubscriptionId?: string
): Promise<string> {
  const token = randomUUID();

  await db.insert(accessTokens).values({
    token,
    stripeSessionId,
    stripeSubscriptionId: stripeSubscriptionId ?? null,
    userId: userId ?? null,
    expiresAt,
    cancelledAt: null,
  });

  return token;
}

export async function getActiveAccessTokenByUserId(userId: string) {
  const [row] = await db
    .select()
    .from(accessTokens)
    .where(eq(accessTokens.userId, userId));
  return row ?? null;
}

export async function validateAccessToken(token: string): Promise<boolean> {
  const [row] = await db.select().from(accessTokens).where(eq(accessTokens.token, token));
  if (!row) return false;
  if (row.cancelledAt) return false;
  return new Date(row.expiresAt) > new Date();
}

export async function getTokenBySessionId(sessionId: string): Promise<string | null> {
  const [row] = await db.select().from(accessTokens).where(eq(accessTokens.stripeSessionId, sessionId));
  return row?.token ?? null;
}

export async function cancelAccessTokenBySubscriptionId(subscriptionId: string): Promise<boolean> {
  const result = await db
    .update(accessTokens)
    .set({ cancelledAt: new Date() })
    .where(eq(accessTokens.stripeSubscriptionId, subscriptionId));
  return true;
}

export async function cancelAccessTokenByUserId(userId: string): Promise<boolean> {
  await db
    .update(accessTokens)
    .set({ cancelledAt: new Date() })
    .where(eq(accessTokens.userId, userId));
  return true;
}
