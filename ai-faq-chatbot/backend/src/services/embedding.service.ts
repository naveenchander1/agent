import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import openai from "../config/openai";
import { loadAllDocuments, getFileHashes } from "./document.service";
import type {
  DocumentChunk,
  EmbeddedChunk,
  RetrievedChunk,
  VectorCache,
} from "../types/index";

const CACHE_DIR = path.join(process.cwd(), ".vector-cache");
const CACHE_FILE = path.join(CACHE_DIR, "embeddings.json");
const CACHE_VERSION = "1.0";
const BATCH_SIZE = 100;
const DEFAULT_TOP_K = 5;

// In-memory store populated at startup
let embeddedChunks: EmbeddedChunk[] = [];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function initEmbeddings(): Promise<void> {
  console.log("[EMBED] Initializing embeddings...");

  const fileHashes = await getFileHashes();
  const fileNames = Object.keys(fileHashes);

  if (fileNames.length === 0) {
    console.log(
      "[EMBED] No files found in knowledge-base/. Add .txt or .pdf files to enable RAG."
    );
    return;
  }

  // Load existing cache from disk
  let cache: VectorCache = { version: CACHE_VERSION, entries: {} };
  try {
    const raw = await readFile(CACHE_FILE, "utf-8");
    const parsed = JSON.parse(raw) as VectorCache;
    if (parsed.version === CACHE_VERSION) {
      cache = parsed;
      console.log("[EMBED] Loaded existing cache from disk.");
    }
  } catch {
    // No cache yet — start fresh
  }

  // Determine which files need re-embedding
  const filesToEmbed = fileNames.filter((fn) => {
    const cached = cache.entries[fn];
    return !cached || cached.fileHash !== fileHashes[fn];
  });

  // Load + chunk only when needed
  let docsByFile: Map<string, DocumentChunk[]> = new Map();
  if (filesToEmbed.length > 0) {
    const allDocs = await loadAllDocuments();
    for (const doc of allDocs) {
      const arr = docsByFile.get(doc.source) ?? [];
      arr.push(doc);
      docsByFile.set(doc.source, arr);
    }
  }

  const resultChunks: EmbeddedChunk[] = [];
  let cacheUpdated = false;

  for (const fileName of fileNames) {
    const currentHash = fileHashes[fileName];
    const cached = cache.entries[fileName];

    if (cached && cached.fileHash === currentHash) {
      console.log(`[EMBED] Cache hit: ${fileName}`);
      resultChunks.push(...cached.chunks);
      continue;
    }

    const fileChunks = docsByFile.get(fileName) ?? [];
    console.log(`[EMBED] Loading ${fileName}... ${fileChunks.length} chunks`);

    const embedded = await embedChunks(fileChunks);
    cache.entries[fileName] = { fileHash: currentHash, chunks: embedded };
    resultChunks.push(...embedded);
    cacheUpdated = true;
  }

  // Prune stale entries (deleted files)
  for (const cachedFile of Object.keys(cache.entries)) {
    if (!fileHashes[cachedFile]) {
      delete cache.entries[cachedFile];
      cacheUpdated = true;
    }
  }

  if (cacheUpdated) {
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(CACHE_FILE, JSON.stringify(cache, null, 2), "utf-8");
    console.log("[EMBED] Cache saved to disk.");
  }

  embeddedChunks = resultChunks;
  console.log(`[EMBED] Ready. Total chunks: ${embeddedChunks.length}`);
}

export async function retrieveRelevantChunks(
  query: string,
  topK = DEFAULT_TOP_K,
  threshold?: number
): Promise<RetrievedChunk[]> {
  if (embeddedChunks.length === 0) return [];

  const similarityThreshold =
    threshold ?? parseFloat(process.env.SIMILARITY_THRESHOLD ?? "0.4");

  const [queryEmbedding] = await embedBatch([query]);

  const scored = embeddedChunks.map((chunk) => ({
    ...chunk,
    score: cosineSimilarity(queryEmbedding, chunk.embedding),
  }));

  // Debug: log top 5 scores regardless of threshold
  const sortedAll = [...scored].sort((a, b) => b.score - a.score).slice(0, 5);
  console.log(`[EMBED] Query: "${query}" | Threshold: ${similarityThreshold}`);
  for (const c of sortedAll) {
    console.log(
      `[EMBED]   score=${c.score.toFixed(4)} | ${c.source} chunk#${c.chunkIndex} | "${c.content.slice(0, 80)}..."`
    );
  }

  const results = scored
    .filter((c) => c.score >= similarityThreshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  if (results.length > 0) {
    console.log(
      `[EMBED] Top match: "${results[0].source}" score=${results[0].score.toFixed(3)}`
    );
  } else {
    console.log(`[EMBED] No chunks passed threshold (${similarityThreshold}).`);
  }

  return results;
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

async function embedChunks(chunks: DocumentChunk[]): Promise<EmbeddedChunk[]> {
  const result: EmbeddedChunk[] = [];

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const texts = batch.map((c) => c.content);
    const embeddings = await embedBatch(texts);

    for (let j = 0; j < batch.length; j++) {
      result.push({ ...batch[j], embedding: embeddings[j] });
    }
  }

  return result;
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: texts,
  });
  // API returns embeddings in the same order as input
  return response.data.map((d) => d.embedding);
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}
