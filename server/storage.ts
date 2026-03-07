import { randomUUID } from "crypto";
import type { Session, SessionStatus, AIModel } from "@shared/schema";

export interface IStorage {
  createSession(data: Omit<Session, "id" | "createdAt" | "updatedAt">): Promise<Session>;
  getSession(id: string): Promise<Session | undefined>;
  getAllSessions(): Promise<Session[]>;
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

  async getAllSessions(): Promise<Session[]> {
    return Array.from(this.sessions.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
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
