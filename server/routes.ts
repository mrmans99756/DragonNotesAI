import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import { join, extname } from "path";
import { existsSync } from "fs";
import { unlink, mkdir } from "fs/promises";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import { storage, validateAccessToken, createAccessToken, getTokenBySessionId } from "./storage";
import { transcribeFile } from "./transcription";
import { generateNotes } from "./aiNotes";
import { exportAsTxt, exportAsPdf, exportAsDocx } from "./export";
import { MAX_FILE_SIZE, supportedFormats } from "@shared/schema";
import { getUncachableStripeClient, getStripePublishableKey } from "./stripeClient";
import type { AIModel } from "@shared/schema";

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
    "video/mp4", "video/quicktime", "video/x-matroska", "video/x-ms-wmv",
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

// Middleware to validate access token
function requirePayment(req: Request, res: Response, next: () => void) {
  const token = req.headers["x-access-token"] as string;
  if (!token) {
    return res.status(402).json({ error: "Payment required", code: "PAYMENT_REQUIRED" });
  }
  validateAccessToken(token).then((valid) => {
    if (!valid) {
      return res.status(402).json({ error: "Invalid or expired token", code: "PAYMENT_REQUIRED" });
    }
    next();
  }).catch(() => {
    res.status(500).json({ error: "Failed to validate payment" });
  });
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {

  // ── Payment endpoints (no auth required) ────────────────────────────────

  // Get Stripe publishable key
  app.get("/api/payment/config", async (_req: Request, res: Response) => {
    try {
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch {
      res.status(500).json({ error: "Failed to load payment config" });
    }
  });

  // Create checkout session
  app.post("/api/checkout", async (req: Request, res: Response) => {
    try {
      const stripe = await getUncachableStripeClient();
      const origin = `${req.protocol}://${req.get("host")}`;
      const plan: "monthly" | "yearly" = req.body?.plan === "yearly" ? "yearly" : "monthly";

      const prices = await stripe.prices.list({ active: true, limit: 20 });
      const price =
        plan === "yearly"
          ? prices.data.find((p) => p.unit_amount === 12000 && p.recurring?.interval === "year")
          : prices.data.find((p) => p.unit_amount === 1500 && p.recurring?.interval === "month");

      if (!price) {
        return res.status(400).json({ error: "Product not configured yet. Please run the seed script." });
      }

      const sessionParams: any = {
        payment_method_types: ["card"],
        line_items: [{ price: price.id, quantity: 1 }],
        mode: "subscription",
        success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/paywall`,
        metadata: { product: "session_chronicle_access", plan },
      };

      // Monthly plan gets a 14-day free trial
      if (plan === "monthly") {
        sessionParams.subscription_data = { trial_period_days: 14 };
      }

      const session = await stripe.checkout.sessions.create(sessionParams);
      res.json({ url: session.url });
    } catch (err: any) {
      console.error("Checkout error:", err);
      res.status(500).json({ error: err.message || "Failed to create checkout session" });
    }
  });

  // Verify payment and return access token
  app.post("/api/payment/verify", async (req: Request, res: Response) => {
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ error: "sessionId required" });

    try {
      // Check if we already issued a token for this session
      const existing = await getTokenBySessionId(sessionId);
      if (existing) {
        return res.json({ token: existing, success: true });
      }

      // Verify with Stripe
      const stripe = await getUncachableStripeClient();
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      const isValid =
        session.payment_status === "paid" ||
        session.payment_status === "no_payment_required" || // free trial
        (session.mode === "subscription" && session.status === "complete");

      if (!isValid) {
        return res.status(400).json({ error: "Payment not completed", success: false });
      }

      // Determine expiry based on plan
      const plan = session.metadata?.plan ?? "monthly";
      const expiresAt = new Date();
      if (plan === "yearly") {
        expiresAt.setDate(expiresAt.getDate() + 370); // ~13 months
      } else {
        expiresAt.setDate(expiresAt.getDate() + 35); // ~5 weeks (covers monthly cycle)
      }

      // Create access token
      const token = await createAccessToken(sessionId, expiresAt);
      res.json({ token, success: true });
    } catch (err: any) {
      console.error("Verify error:", err);
      res.status(500).json({ error: err.message || "Failed to verify payment" });
    }
  });

  // Validate access token
  app.get("/api/payment/validate", async (req: Request, res: Response) => {
    const token = req.query.token as string;
    if (!token) return res.json({ valid: false });
    const valid = await validateAccessToken(token);
    res.json({ valid });
  });

  // ── Session endpoints (payment required) ────────────────────────────────

  app.get("/api/sessions", requirePayment, async (_req: Request, res: Response) => {
    try {
      const sessions = await storage.getAllSessions();
      res.json(sessions.map(({ filePath, ...rest }) => rest));
    } catch {
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });

  app.get("/api/sessions/:id", requirePayment, async (req: Request, res: Response) => {
    try {
      const session = await storage.getSession(req.params.id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      const { filePath, ...safe } = session;
      res.json(safe);
    } catch {
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  app.post("/api/sessions/upload", requirePayment, (req: Request, res: Response) => {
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

      const title = req.body.title || file.originalname.replace(/\.[^/.]+$/, "");

      try {
        const session = await storage.createSession({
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

  app.post("/api/sessions/:id/generate-notes", requirePayment, async (req: Request, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    if (!session.transcription) return res.status(400).json({ error: "No transcription yet" });

    const model: AIModel = req.body.model === "gpt-4o" ? "gpt-4o" : "claude-sonnet-4-6";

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

  app.get("/api/sessions/:id/download/:format", requirePayment, async (req: Request, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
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

  app.delete("/api/sessions/:id", requirePayment, async (req: Request, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    if (session.filePath && existsSync(session.filePath)) {
      await unlink(session.filePath).catch(() => {});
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
