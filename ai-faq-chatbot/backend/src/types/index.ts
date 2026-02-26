export interface DocumentChunk {
  content: string;    // text content of the chunk
  source: string;     // original filename
  chunkIndex: number; // position within the source document
}

export interface EmbeddedChunk extends DocumentChunk {
  embedding: number[];
}

export interface RetrievedChunk extends DocumentChunk {
  score: number; // cosine similarity
}

export interface CacheEntry {
  fileHash: string;       // SHA-256 of the source file
  chunks: EmbeddedChunk[];
}

export interface VectorCache {
  version: string;
  entries: Record<string, CacheEntry>; // keyed by filename
}
