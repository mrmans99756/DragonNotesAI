import OpenAI, { toFile } from "openai";
import { spawn } from "child_process";
import { writeFile, unlink, readFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { randomUUID } from "crypto";
import { tmpdir } from "os";
import { join, extname } from "path";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const CHUNK_DURATION = 1200; // 20 minutes in seconds
const TMP_DIR = join(tmpdir(), "dnd-transcription");

async function ensureTmpDir() {
  if (!existsSync(TMP_DIR)) {
    await mkdir(TMP_DIR, { recursive: true });
  }
}

async function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", args);
    let stderr = "";
    proc.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg error (code ${code}): ${stderr.slice(-500)}`));
    });
    proc.on("error", reject);
  });
}

async function extractAudio(inputPath: string, outputPath: string): Promise<void> {
  await runFfmpeg([
    "-i", inputPath,
    "-vn",
    "-acodec", "libmp3lame",
    "-ar", "16000",
    "-ac", "1",
    "-q:a", "5",
    "-y",
    outputPath,
  ]);
}

async function getDuration(filePath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      filePath,
    ]);
    let output = "";
    proc.stdout.on("data", (d: Buffer) => { output += d.toString(); });
    proc.on("close", (code) => {
      if (code === 0) resolve(parseFloat(output.trim()) || 0);
      else reject(new Error("Failed to get duration"));
    });
    proc.on("error", reject);
  });
}

async function splitAudio(inputPath: string, outputPattern: string): Promise<string[]> {
  await runFfmpeg([
    "-i", inputPath,
    "-f", "segment",
    "-segment_time", CHUNK_DURATION.toString(),
    "-acodec", "libmp3lame",
    "-ar", "16000",
    "-ac", "1",
    "-q:a", "5",
    "-y",
    outputPattern,
  ]);

  // Collect chunk files
  const chunks: string[] = [];
  let i = 0;
  while (true) {
    const chunkPath = outputPattern.replace("%03d", String(i).padStart(3, "0"));
    if (existsSync(chunkPath)) {
      chunks.push(chunkPath);
      i++;
    } else {
      break;
    }
  }
  return chunks;
}

async function transcribeChunk(filePath: string): Promise<string> {
  const buffer = await readFile(filePath);
  const file = await toFile(buffer, "audio.mp3", { type: "audio/mpeg" });
  const response = await openai.audio.transcriptions.create({
    file,
    model: "gpt-4o-mini-transcribe",
    response_format: "text",
  });
  return typeof response === "string" ? response : (response as any).text || "";
}

export async function transcribeFile(
  filePath: string,
  mimeType: string,
  onProgress?: (message: string) => void
): Promise<string> {
  await ensureTmpDir();
  const sessionId = randomUUID();
  const audioPath = join(TMP_DIR, `${sessionId}.mp3`);

  try {
    onProgress?.("Extracting audio from file...");
    await extractAudio(filePath, audioPath);

    const duration = await getDuration(audioPath);
    onProgress?.(`Audio duration: ${Math.round(duration / 60)} minutes`);

    // If short enough, transcribe directly
    if (duration <= CHUNK_DURATION) {
      onProgress?.("Transcribing audio...");
      const text = await transcribeChunk(audioPath);
      await unlink(audioPath).catch(() => {});
      return text;
    }

    // Split into chunks
    const numChunks = Math.ceil(duration / CHUNK_DURATION);
    onProgress?.(`Splitting into ${numChunks} chunks for transcription...`);
    const chunkPattern = join(TMP_DIR, `${sessionId}_chunk_%03d.mp3`);
    const chunks = await splitAudio(audioPath, chunkPattern);
    await unlink(audioPath).catch(() => {});

    const transcriptions: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      onProgress?.(`Transcribing chunk ${i + 1} of ${chunks.length}...`);
      const text = await transcribeChunk(chunks[i]);
      transcriptions.push(text);
      await unlink(chunks[i]).catch(() => {});
    }

    return transcriptions.join("\n\n");
  } catch (err) {
    await unlink(audioPath).catch(() => {});
    throw err;
  }
}
