import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import { join, extname } from "path";
import { existsSync } from "fs";
import { unlink, mkdir } from "fs/promises";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import { storage } from "./storage";
import { transcribeFile } from "./transcription";
import { generateNotes } from "./aiNotes";
import { exportAsTxt, exportAsPdf, exportAsDocx } from "./export";
import { MAX_FILE_SIZE, supportedFormats } from "@shared/schema";
import type { AIModel } from "@shared/schema";

const UPLOAD_DIR = join(tmpdir(), "dnd-uploads");

// Ensure upload dir exists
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
  // Also allow by mime type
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
    cb(new Error(`Unsupported file format: .${ext}. Supported: ${supportedFormats.join(", ")}`));
  }
}

const upload = multer({
  storage: multerStorage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {

  // GET all sessions
  app.get("/api/sessions", async (_req: Request, res: Response) => {
    try {
      const sessions = await storage.getAllSessions();
      // Don't send file paths to client
      const safe = sessions.map(({ filePath, ...rest }) => rest);
      res.json(safe);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch sessions" });
    }
  });

  // GET single session
  app.get("/api/sessions/:id", async (req: Request, res: Response) => {
    try {
      const session = await storage.getSession(req.params.id);
      if (!session) return res.status(404).json({ error: "Session not found" });
      const { filePath, ...safe } = session;
      res.json(safe);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch session" });
    }
  });

  // POST upload file and start transcription
  app.post("/api/sessions/upload", (req: Request, res: Response) => {
    upload.single("file")(req, res, async (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({ error: "File too large. Maximum size is 2GB." });
        }
        return res.status(400).json({ error: `Upload error: ${err.message}` });
      }
      if (err) {
        return res.status(400).json({ error: err.message });
      }

      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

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

        // Process transcription asynchronously
        processTranscription(session.id, file.path, file.mimetype);
      } catch (e) {
        await unlink(file.path).catch(() => {});
        res.status(500).json({ error: "Failed to create session" });
      }
    });
  });

  // POST generate notes for a session
  app.post("/api/sessions/:id/generate-notes", async (req: Request, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    if (!session.transcription) {
      return res.status(400).json({ error: "Session has no transcription yet" });
    }

    const model: AIModel = req.body.model === "gpt-4o" ? "gpt-4o" : "claude-sonnet-4-6";

    try {
      await storage.updateSession(session.id, { status: "generating_notes", model });
      res.json({ status: "generating_notes" });

      // Generate notes asynchronously
      const notes = await generateNotes(session.transcription, model);
      await storage.updateSession(session.id, { status: "complete", notes, model });
    } catch (err: any) {
      await storage.updateSession(session.id, {
        status: "error",
        errorMessage: err?.message || "Failed to generate notes",
      });
    }
  });

  // GET download notes
  app.get("/api/sessions/:id/download/:format", async (req: Request, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });
    if (!session.notes) return res.status(400).json({ error: "No notes available" });

    const format = req.params.format as "txt" | "pdf" | "docx";
    const safeTitle = session.title.replace(/[^a-z0-9]/gi, "_").toLowerCase();

    try {
      if (format === "txt") {
        const buffer = exportAsTxt(session.notes);
        res.setHeader("Content-Type", "text/plain");
        res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}_notes.txt"`);
        return res.send(buffer);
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

      res.status(400).json({ error: "Invalid format. Use txt, pdf, or docx." });
    } catch (err: any) {
      console.error("Export error:", err);
      res.status(500).json({ error: "Failed to export file" });
    }
  });

  // DELETE session
  app.delete("/api/sessions/:id", async (req: Request, res: Response) => {
    const session = await storage.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });

    // Clean up file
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
    const transcription = await transcribeFile(
      filePath,
      mimeType,
      (message) => console.log(`[Session ${sessionId}] ${message}`)
    );

    await storage.updateSession(sessionId, {
      status: "transcribed",
      transcription,
    });
  } catch (err: any) {
    console.error(`Transcription failed for session ${sessionId}:`, err);
    await storage.updateSession(sessionId, {
      status: "error",
      errorMessage: err?.message || "Transcription failed",
    });
  } finally {
    // Clean up uploaded file
    if (existsSync(filePath)) {
      await unlink(filePath).catch(() => {});
    }
  }
}
