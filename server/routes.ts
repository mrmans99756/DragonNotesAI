import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import { setupAuth } from "./replit_integrations/auth";
import multer from "multer";
import { join, extname } from "path";
import { existsSync } from "fs";
import { unlink, mkdir } from "fs/promises";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import { spawn } from "child_process";
import { z } from "zod";
import {
  storage,
  validateAccessToken,
  createAccessToken,
  getTokenBySessionId,
  getActiveAccessTokenByUserId,
  cancelAccessTokenByUserId,
} from "./storage";
import {
  createUser,
  getUserByEmail,
  getUserById,
  createSession,
  validateSession,
  deleteSession,
  verifyPassword,
  extractAuthToken,
  getLastFreeUpload,
  updateLastFreeUpload,
} from "./auth";
import { transcribeFile } from "./transcription";
import { generateNotes } from "./aiNotes";
import { exportAsTxt, exportAsPdf, exportAsDocx } from "./export";
import {
  MAX_FILE_SIZE,
  FREE_MAX_SIZE_BYTES,
  FREE_MAX_DURATION_SECONDS,
  FREE_COOLDOWN_MS,
  PREMIUM_MODELS,
  MAX_FILES_PER_SESSION,
  supportedFormats,
} from "@shared/schema";
import { getUncachableStripeClient, getStripePublishableKey } from "./stripeClient";
import type { AIModel, User } from "@shared/schema";

// ── Free tier helpers ─────────────────────────────────────────────────────

function getFileDurationSeconds(filePath: string): Promise<number | null> {
  return new Promise((resolve) => {
    const proc = spawn("ffprobe", [
      "-v", "quiet",
      "-show_entries", "format=duration",
      "-of", "csv=p=0",
      filePath,
    ]);
    let out = "";
    proc.stdout.on("data", (d: Buffer) => { out += d.toString(); });
    proc.on("close", () => {
      const val = parseFloat(out.trim());
      resolve(isNaN(val) ? null : val);
    });
    proc.on("error", () => resolve(null));
  });
}

async function isPaidUser(userId: string): Promise<boolean> {
  const record = await getActiveAccessTokenByUserId(userId);
  if (!record) return false;
  if (record.cancelledAt) return false;
  if (new Date(record.expiresAt) < new Date()) return false;
  return true;
}

const UPLOAD_DIR = join(tmpdir(), "dnd-uploads");

(async () => {
  if (!existsSync(UPLOAD_DIR)) {
    await mkdir(UPLOAD_DIR, { recursive: true });
  }
})();

const multerStorage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const ext = extname(file.originalname).toLowerCase().replace(".", "");
    cb(null, `${randomUUID()}.${ext}`);
  },
});

function fileFilter(_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) {
  const ext = extname(file.originalname).toLowerCase().replace(".", "");
  const validExts = [...supportedFormats] as string[];
  const validMimes = [
    "video/mp4", "video/quicktime", "video/x-matroska", "video/x-ms-wmv", "video/webm",
    "audio/mpeg", "audio/wav", "audio/x-wav", "audio/flac", "audio/x-flac",
    "audio/aac", "audio/x-aac", "audio/mp4", "audio/ogg", "audio/aiff",
    "audio/x-aiff", "audio/x-m4a", "audio/alac", "audio/x-ms-wma",
    "audio/x-wma", "video/x-msvideo",
  ];
  if (validExts.includes(ext) || validMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported format: .${ext}. Supported: ${supportedFormats.join(", ")}`));
  }
}

const upload = multer({
  storage: multerStorage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

const uploadMulti = multer({
  storage: multerStorage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

// ── Middleware ────────────────────────────────────────────────────────────

async function requireAuth(req: Request & { user?: User }, res: Response, next: () => void) {
  const token = extractAuthToken(req as any);
  if (!token) return res.status(401).json({ error: "Authentication required", code: "UNAUTHENTICATED" });

  const user = await validateSession(token);
  if (!user) return res.status(401).json({ error: "Invalid or expired session", code: "UNAUTHENTICATED" });

  req.user = user;
  next();
}

async function requirePayment(req: Request & { user?: User }, res: Response, next: () => void) {
  const token = extractAuthToken(req as any);
  if (!token) return res.status(401).json({ error: "Authentication required", code: "UNAUTHENTICATED" });

  const user = await validateSession(token);
  if (!user) return res.status(401).json({ error: "Invalid or expired session", code: "UNAUTHENTICATED" });

  req.user = user;

  const record = await getActiveAccessTokenByUserId(user.id);
  if (!record || record.cancelledAt || new Date(record.expiresAt) < new Date()) {
    return res.status(402).json({ error: "Subscription required", code: "PAYMENT_REQUIRED" });
  }

  next();
}

// ── Helper to get subscription details from Stripe ───────────────────────

async function getSubscriptionDetails(subscriptionId: string) {
  const stripe = await getUncachableStripeClient();
  const sub = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["items.data.price"],
  });
  const price = sub.items.data[0]?.price;
  const interval = price?.recurring?.interval;
  const plan = interval === "year" ? "yearly" : "monthly";

  return {
    plan,
    status: sub.status,
    currentPeriodEnd: new Date(sub.current_period_end * 1000).toISOString(),
    trialEnd: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
    cancelAtPeriodEnd: sub.cancel_at_period_end,
    amount: price?.unit_amount ?? 0,
    currency: price?.currency ?? "usd",
    subscriptionId: sub.id,
  };
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {

  // ── Replit Auth (OIDC — handles /api/login and /api/callback for social login) ──
  await setupAuth(app);

  // ── Auth endpoints ───────────────────────────────────────────────────────

  app.post("/api/auth/register", async (req: Request, res: Response) => {
    const schema = z.object({
      name: z.string().min(1, "Name is required").max(100),
      email: z.string().email("Invalid email"),
      password: z.string().min(8, "Password must be at least 8 characters"),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }

    const { name, email, password } = parsed.data;

    const existing = await getUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists" });
    }

    try {
      const user = await createUser(email, password, name);
      const sessionToken = await createSession(user.id);
      res.status(201).json({
        token: sessionToken,
        user: { id: user.id, email: user.email, name: user.name },
      });
    } catch (err: any) {
      console.error("Register error:", err);
      res.status(500).json({ error: "Failed to create account" });
    }
  });

  app.post("/api/auth/login", async (req: Request, res: Response) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(1),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid email or password" });
    }

    const { email, password } = parsed.data;
    const user = await getUserByEmail(email);

    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const sessionToken = await createSession(user.id);
    res.json({
      token: sessionToken,
      user: { id: user.id, email: user.email, name: user.name },
    });
  });

  app.post("/api/auth/logout", async (req: Request, res: Response) => {
    const token = extractAuthToken(req as any);
    if (token) await deleteSession(token);
    res.status(200).json({ success: true });
  });

  app.get("/api/auth/me", async (req: Request & { user?: User }, res: Response) => {
    const token = extractAuthToken(req as any);
    if (!token) return res.json({ user: null, subscription: null });

    const user = await validateSession(token);
    if (!user) return res.json({ user: null, subscription: null });

    const record = await getActiveAccessTokenByUserId(user.id);
    let subscription = null;

    if (record && !record.cancelledAt && new Date(record.expiresAt) > new Date()) {
      if (record.stripeSubscriptionId) {
        try {
          subscription = await getSubscriptionDetails(record.stripeSubscriptionId);
        } catch {
          // Stripe unreachable — fall back to DB-only info
          subscription = { plan: "unknown", status: "active" };
        }
      } else {
        subscription = { plan: "unknown", status: "active" };
      }
    }

    res.json({ user: { id: user.id, email: user.email, name: user.name }, subscription });
  });

  // ── Stripe config ─────────────────────────────────────────────────────────

  app.get("/api/payment/config", async (_req: Request, res: Response) => {
    try {
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch {
      res.status(500).json({ error: "Failed to load payment config" });
    }
  });

  // ── Checkout (requires auth) ──────────────────────────────────────────────

  app.post("/api/checkout", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    try {
      const stripe = await getUncachableStripeClient();
      const origin = `${req.protocol}://${req.get("host")}`;
      const plan: "monthly" | "yearly" = req.body?.plan === "yearly" ? "yearly" : "monthly";

      const prices = await stripe.prices.list({ active: true, limit: 20 });
      const price =
        plan === "yearly"
          ? prices.data.find((p) => p.unit_amount === 18000 && p.recurring?.interval === "year")
          : prices.data.find((p) => p.unit_amount === 2000 && p.recurring?.interval === "month");

      if (!price) {
        return res.status(400).json({ error: "Product not configured yet. Please run the seed script." });
      }

      const sessionParams: any = {
        payment_method_types: ["card"],
        line_items: [{ price: price.id, quantity: 1 }],
        mode: "subscription",
        customer_email: req.user!.email,
        success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/paywall`,
        metadata: { product: "session_chronicle_access", plan, userId: req.user!.id },
      };

      if (plan === "monthly") {
        sessionParams.subscription_data = {
          trial_period_days: 14,
          metadata: { userId: req.user!.id, plan },
        };
      } else {
        sessionParams.subscription_data = {
          metadata: { userId: req.user!.id, plan },
        };
      }

      const session = await stripe.checkout.sessions.create(sessionParams);
      res.json({ url: session.url });
    } catch (err: any) {
      console.error("Checkout error:", err);
      res.status(500).json({ error: err.message || "Failed to create checkout session" });
    }
  });

  // ── Payment verify (requires auth) ───────────────────────────────────────

  app.post("/api/payment/verify", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    try {
      const existing = await getTokenBySessionId(sessionId);
      if (existing) return res.json({ success: true });

      const stripe = await getUncachableStripeClient();
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      const isValid =
        session.payment_status === "paid" ||
        session.payment_status === "no_payment_required" ||
        (session.mode === "subscription" && session.status === "complete");

      if (!isValid) {
        return res.status(400).json({ error: "Payment not completed", success: false });
      }

      const plan = session.metadata?.plan ?? "monthly";
      const subscriptionId = typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id;

      const expiresAt = new Date();
      if (plan === "yearly") {
        expiresAt.setDate(expiresAt.getDate() + 370);
      } else {
        expiresAt.setDate(expiresAt.getDate() + 35);
      }

      await createAccessToken(sessionId, expiresAt, req.user!.id, subscriptionId);
      res.json({ success: true });
    } catch (err: any) {
      console.error("Verify error:", err);
      res.status(500).json({ error: err.message || "Failed to verify payment" });
    }
  });

  // Legacy token validation (kept for compatibility)
  app.get("/api/payment/validate", async (req: Request, res: Response) => {
    const token = req.query.token as string;
    if (!token) return res.json({ valid: false });
    const valid = await validateAccessToken(token);
    res.json({ valid });
  });

  // ── Subscription management ───────────────────────────────────────────────

  app.get("/api/subscriptions/status", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    const record = await getActiveAccessTokenByUserId(req.user!.id);
    if (!record || record.cancelledAt || new Date(record.expiresAt) < new Date()) {
      return res.json({ subscription: null });
    }
    if (!record.stripeSubscriptionId) {
      return res.json({ subscription: { plan: "unknown", status: "active" } });
    }
    try {
      const details = await getSubscriptionDetails(record.stripeSubscriptionId);
      res.json({ subscription: details });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to fetch subscription" });
    }
  });

  app.post("/api/subscriptions/cancel", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    const schema = z.object({
      password: z.string().min(1, "Password is required"),
      confirm: z.literal("CANCEL"),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message });
    }

    const user = req.user!;
    if (!user.passwordHash) {
      return res.status(400).json({ error: "Account does not use password authentication" });
    }

    const validPassword = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!validPassword) {
      return res.status(401).json({ error: "Incorrect password" });
    }

    const record = await getActiveAccessTokenByUserId(user.id);
    if (!record || record.cancelledAt) {
      return res.status(404).json({ error: "No active subscription found" });
    }

    try {
      if (record.stripeSubscriptionId) {
        const stripe = await getUncachableStripeClient();
        await stripe.subscriptions.cancel(record.stripeSubscriptionId);
      }
      await cancelAccessTokenByUserId(user.id);
      res.json({ success: true, message: "Subscription cancelled successfully" });
    } catch (err: any) {
      console.error("Cancel subscription error:", err);
      res.status(500).json({ error: err.message || "Failed to cancel subscription" });
    }
  });

  // ── D&D Session endpoints (require auth + payment) ───────────────────────

  // ── Free tier status ───────────────────────────────────────────────────

  app.get("/api/free-status", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    try {
      const userId = req.user!.id;
      const paid = await isPaidUser(userId);
      if (paid) return res.json({ tier: "paid" });

      const lastUpload = await getLastFreeUpload(userId);
      const now = Date.now();
      const cooldownRemaining = lastUpload
        ? Math.max(0, lastUpload.getTime() + FREE_COOLDOWN_MS - now)
        : 0;
      const nextAvailableAt = cooldownRemaining > 0
        ? new Date(now + cooldownRemaining).toISOString()
        : null;

      res.json({
        tier: "free",
        canUpload: cooldownRemaining === 0,
        nextAvailableAt,
        limits: {
          maxSizeBytes: FREE_MAX_SIZE_BYTES,
          maxDurationSeconds: FREE_MAX_DURATION_SECONDS,
          cooldownHours: 48,
        },
      });
    } catch (err) {
      res.status(500).json({ error: "Failed to get free tier status" });
    }
  });

  // ── Session endpoints (auth required; free tier allowed with limits) ───

  app.get("/api/sessions", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    try {
      const sessions = await storage.getSessionsByUserId(req.user!.id);
      res.json(sessions.map(({ filePath, ...rest }) => rest));
    } catch {
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });

  app.get("/api/sessions/:id", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    try {
      const session = await storage.getSession(req.params.id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      if (session.userId !== req.user!.id) return res.status(403).json({ error: "Forbidden" });
      const { filePath, ...safe } = session;
      res.json(safe);
    } catch {
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  // ── Multi-file upload (paid only, up to 3 files) ─────────────────────────

  app.post("/api/sessions/upload-multi", requireAuth, (req: Request & { user?: User }, res: Response) => {
    uploadMulti.array("files", MAX_FILES_PER_SESSION)(req, res, async (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") return res.status(400).json({ error: "One or more files exceed the 2GB limit." });
        return res.status(400).json({ error: `Upload error: ${err.message}` });
      }
      if (err) return res.status(400).json({ error: err.message });

      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) return res.status(400).json({ error: "No files uploaded." });
      if (files.length > MAX_FILES_PER_SESSION) {
        for (const f of files) await unlink(f.path).catch(() => {});
        return res.status(400).json({ error: `Maximum ${MAX_FILES_PER_SESSION} files per upload.` });
      }

      const userId = req.user!.id;
      const paid = await isPaidUser(userId);
      if (!paid) {
        for (const f of files) await unlink(f.path).catch(() => {});
        return res.status(403).json({ error: "Uploading multiple files requires a paid account.", code: "PAID_REQUIRED" });
      }

      const sessionMode = req.body.sessionMode as "same" | "separate";
      const baseTitle = req.body.title?.trim() || "Session Recording";

      try {
        if (sessionMode === "same") {
          const session = await storage.createSession({
            userId,
            title: baseTitle,
            fileName: files.map(f => f.originalname).join(", "),
            fileSize: files.reduce((sum, f) => sum + f.size, 0),
            mimeType: files[0].mimetype,
            filePath: files[0].path,
            additionalFilePaths: files.slice(1).map(f => f.path),
            recordingCount: files.length,
            status: "transcribing",
          });
          res.status(201).json({ mode: "same", id: session.id });
          processMultiTranscription(
            session.id,
            files.map(f => f.path),
            files.map(f => f.mimetype)
          );
        } else {
          const sessions = [];
          for (let i = 0; i < files.length; i++) {
            const f = files[i];
            const session = await storage.createSession({
              userId,
              title: `${baseTitle} — Part ${i + 1}`,
              fileName: f.originalname,
              fileSize: f.size,
              mimeType: f.mimetype,
              filePath: f.path,
              recordingCount: 1,
              status: "transcribing",
            });
            sessions.push(session);
            processTranscription(session.id, f.path, f.mimetype);
          }
          res.status(201).json({ mode: "separate", ids: sessions.map(s => s.id) });
        }
      } catch {
        for (const f of files) await unlink(f.path).catch(() => {});
        res.status(500).json({ error: "Failed to create session(s)" });
      }
    });
  });

  app.post("/api/sessions/upload", requireAuth, (req: Request & { user?: User }, res: Response) => {
    upload.single("file")(req, res, async (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({ error: "File too large. Maximum size is 2GB." });
        }
        return res.status(400).json({ error: `Upload error: ${err.message}` });
      }
      if (err) return res.status(400).json({ error: err.message });

      const file = req.file;
      if (!file) return res.status(400).json({ error: "No file uploaded" });

      const userId = req.user!.id;
      const paid = await isPaidUser(userId);

      if (!paid) {
        // ── Free tier checks ─────────────────────────────────────────────
        if (file.size > FREE_MAX_SIZE_BYTES) {
          await unlink(file.path).catch(() => {});
          return res.status(400).json({
            error: `Free accounts are limited to 50MB. Your file is ${(file.size / 1024 / 1024).toFixed(1)}MB.`,
            code: "FREE_SIZE_EXCEEDED",
          });
        }

        const lastUpload = await getLastFreeUpload(userId);
        if (lastUpload) {
          const elapsed = Date.now() - lastUpload.getTime();
          if (elapsed < FREE_COOLDOWN_MS) {
            const nextAvailableAt = new Date(lastUpload.getTime() + FREE_COOLDOWN_MS).toISOString();
            await unlink(file.path).catch(() => {});
            return res.status(429).json({
              error: "Free accounts can upload once every 48 hours.",
              code: "FREE_COOLDOWN_ACTIVE",
              nextAvailableAt,
            });
          }
        }

        const durationSeconds = await getFileDurationSeconds(file.path);
        if (durationSeconds !== null && durationSeconds > FREE_MAX_DURATION_SECONDS) {
          const hours = Math.round(durationSeconds / 3600 * 10) / 10;
          await unlink(file.path).catch(() => {});
          return res.status(400).json({
            error: `Free accounts are limited to 2-hour recordings. Your file is ${hours} hours.`,
            code: "FREE_DURATION_EXCEEDED",
          });
        }

        await updateLastFreeUpload(userId);
      }

      const title = req.body.title || file.originalname.replace(/\.[^/.]+$/, "");

      try {
        const session = await storage.createSession({
          userId,
          title,
          fileName: file.originalname,
          fileSize: file.size,
          mimeType: file.mimetype,
          filePath: file.path,
          status: "transcribing",
        });

        res.status(201).json({ id: session.id, status: session.status });
        processTranscription(session.id, file.path, file.mimetype);
      } catch {
        await unlink(file.path).catch(() => {});
        res.status(500).json({ error: "Failed to create session" });
      }
    });
  });

  app.post("/api/sessions/:id/generate-notes", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    if (session.userId !== req.user!.id) return res.status(403).json({ error: "Forbidden" });
    if (!session.transcription) return res.status(400).json({ error: "No transcription yet" });

    const validModels: AIModel[] = ["gpt-4o", "claude-sonnet-4-6", "gpt-5.4"];
    const requestedModel = req.body.model as AIModel;
    const model: AIModel = validModels.includes(requestedModel) ? requestedModel : "claude-sonnet-4-6";

    if (PREMIUM_MODELS.includes(model)) {
      const paid = await isPaidUser(req.user!.id);
      if (!paid) {
        return res.status(403).json({
          error: "ChatGPT o3 is a paid-only feature. Upgrade to access it.",
          code: "PREMIUM_MODEL_REQUIRED",
        });
      }
    }

    try {
      await storage.updateSession(session.id, { status: "generating_notes", model });
      res.json({ status: "generating_notes" });
      const notes = await generateNotes(session.transcription, model);
      await storage.updateSession(session.id, { status: "complete", notes, model });
    } catch (err: any) {
      await storage.updateSession(session.id, {
        status: "error",
        errorMessage: err?.message || "Failed to generate notes",
      });
    }
  });

  app.get("/api/sessions/:id/download/:format", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    if (session.userId !== req.user!.id) return res.status(403).json({ error: "Forbidden" });
    if (!session.notes) return res.status(400).json({ error: "No notes available" });

    const format = req.params.format as "txt" | "pdf" | "docx";
    const safeTitle = session.title.replace(/[^a-z0-9]/gi, "_").toLowerCase();

    try {
      if (format === "txt") {
        res.setHeader("Content-Type", "text/plain");
        res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}_notes.txt"`);
        return res.send(exportAsTxt(session.notes));
      }
      if (format === "pdf") {
        const buffer = await exportAsPdf(session.notes, session.title);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}_notes.pdf"`);
        return res.send(buffer);
      }
      if (format === "docx") {
        const buffer = await exportAsDocx(session.notes, session.title);
        res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}_notes.docx"`);
        return res.send(buffer);
      }
      res.status(400).json({ error: "Invalid format" });
    } catch (err: any) {
      console.error("Export error:", err);
      res.status(500).json({ error: "Failed to export file" });
    }
  });

  app.delete("/api/sessions/:id", requireAuth, async (req: Request & { user?: User }, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    if (session.userId !== req.user!.id) return res.status(403).json({ error: "Forbidden" });
    if (session.filePath && existsSync(session.filePath)) {
      await unlink(session.filePath).catch(() => {});
    }
    for (const p of session.additionalFilePaths ?? []) {
      if (existsSync(p)) await unlink(p).catch(() => {});
    }
    await storage.deleteSession(session.id);
    res.status(204).send();
  });

  return httpServer;
}

async function processTranscription(sessionId: string, filePath: string, mimeType: string) {
  try {
    const transcription = await transcribeFile(filePath, mimeType,
      (msg) => console.log(`[Session ${sessionId}] ${msg}`)
    );
    await storage.updateSession(sessionId, { status: "transcribed", transcription });
  } catch (err: any) {
    console.error(`Transcription failed for ${sessionId}:`, err);
    await storage.updateSession(sessionId, {
      status: "error",
      errorMessage: err?.message || "Transcription failed",
    });
  } finally {
    if (existsSync(filePath)) await unlink(filePath).catch(() => {});
  }
}

async function processMultiTranscription(sessionId: string, filePaths: string[], mimeTypes: string[]) {
  try {
    const parts: string[] = [];
    for (let i = 0; i < filePaths.length; i++) {
      console.log(`[Session ${sessionId}] Transcribing recording ${i + 1} of ${filePaths.length}...`);
      const transcription = await transcribeFile(
        filePaths[i],
        mimeTypes[i],
        (msg) => console.log(`[Session ${sessionId}] Recording ${i + 1}: ${msg}`)
      );
      parts.push(`--- Recording ${i + 1} of ${filePaths.length} ---\n\n${transcription}`);
    }
    const combined = parts.join("\n\n");
    await storage.updateSession(sessionId, { status: "transcribed", transcription: combined });
  } catch (err: any) {
    console.error(`Multi-transcription failed for ${sessionId}:`, err);
    await storage.updateSession(sessionId, {
      status: "error",
      errorMessage: err?.message || "Transcription failed",
    });
  } finally {
    for (const p of filePaths) {
      if (existsSync(p)) await unlink(p).catch(() => {});
    }
  }
}
