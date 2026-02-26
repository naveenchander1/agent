import { readdir, readFile } from "fs/promises";
import { createHash } from "crypto";
import { createRequire } from "module";
import path from "path";
import type { DocumentChunk } from "../types/index";

const require = createRequire(import.meta.url);

const KNOWLEDGE_DIR = path.join(process.cwd(), "knowledge-base");
const CHUNK_SIZE = 500;
const CHUNK_OVERLAP = 100;
const MIN_CHUNK_LENGTH = 50;

export async function loadAllDocuments(): Promise<DocumentChunk[]> {
  const files = await getKnowledgeFiles();
  const allChunks: DocumentChunk[] = [];

  for (const filePath of files) {
    const text = await extractText(filePath);
    const chunks = chunkText(text, path.basename(filePath));
    allChunks.push(...chunks);
  }

  return allChunks;
}

export async function getFileHashes(): Promise<Record<string, string>> {
  const files = await getKnowledgeFiles();
  const hashes: Record<string, string> = {};

  for (const filePath of files) {
    const content = await readFile(filePath);
    hashes[path.basename(filePath)] = createHash("sha256").update(content).digest("hex");
  }

  return hashes;
}

async function getKnowledgeFiles(): Promise<string[]> {
  try {
    const entries = await readdir(KNOWLEDGE_DIR);
    return entries
      .filter((f) => f.endsWith(".txt") || f.endsWith(".pdf"))
      .map((f) => path.join(KNOWLEDGE_DIR, f));
  } catch {
    return [];
  }
}

async function extractText(filePath: string): Promise<string> {
  if (filePath.endsWith(".pdf")) {
    // pdf-parse is a CommonJS module; use createRequire for ESM compatibility
    const pdfParse = require("pdf-parse") as (
      buffer: Buffer
    ) => Promise<{ text: string }>;
    const buffer = await readFile(filePath);
    const data = await pdfParse(buffer);
    return data.text;
  }
  return readFile(filePath, "utf-8");
}

function chunkText(text: string, source: string): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let start = 0;
  let chunkIndex = 0;

  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    const content = text.slice(start, end).trim();

    if (content.length >= MIN_CHUNK_LENGTH) {
      chunks.push({ content, source, chunkIndex });
      chunkIndex++;
    }

    if (end === text.length) break;
    start += CHUNK_SIZE - CHUNK_OVERLAP;
  }

  return chunks;
}
