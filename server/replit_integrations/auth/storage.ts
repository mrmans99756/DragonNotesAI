import { users } from "@shared/schema";
import { db } from "../../db";
import { eq } from "drizzle-orm";
import type { User } from "@shared/schema";

export interface IAuthStorage {
  getUser(id: string): Promise<User | undefined>;
  upsertSocialUser(data: { id: string; email: string; name: string }): Promise<User>;
}

class AuthStorage implements IAuthStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertSocialUser(data: { id: string; email: string; name: string }): Promise<User> {
    const [user] = await db
      .insert(users)
      .values({
        id: data.id,
        email: data.email.toLowerCase().trim(),
        name: data.name || data.email.split("@")[0],
        provider: "replit",
        passwordHash: null,
      })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          email: data.email.toLowerCase().trim(),
          name: data.name || data.email.split("@")[0],
        },
      })
      .returning();
    return user;
  }
}

export const authStorage = new AuthStorage();
