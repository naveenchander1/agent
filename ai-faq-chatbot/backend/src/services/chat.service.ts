import openai from "../config/openai";
import { retrieveRelevantChunks } from "./embedding.service";
import type { RetrievedChunk } from "../types/index";

const FALLBACK_REPLY =
  "Sorry, I can only answer questions related to our FAQ.";

export async function getChatResponse(userMessage: string): Promise<string> {
  const chunks = await retrieveRelevantChunks(userMessage);

  // No relevant context found — return fallback without a GPT call (saves cost)
  if (chunks.length === 0) {
    console.log("[CHAT] No relevant chunks found. Returning fallback.");
    return FALLBACK_REPLY;
  }

  const systemPrompt = buildSystemPrompt(chunks);

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    temperature: 0.2,
    max_tokens: 500,
  });

  return (
    completion.choices[0].message.content ??
    "Sorry, I could not generate a response."
  );
}

function buildSystemPrompt(chunks: RetrievedChunk[]): string {
  const contextBlocks = chunks
    .map(
      (c) =>
        `[Source: ${c.source}, Chunk ${c.chunkIndex}]\n${c.content}`
    )
    .join("\n\n");

  return `You are a helpful assistant. Answer the user's question using ONLY the context provided below.

Rules:
- Use ONLY the information in the context. Do not use any outside knowledge.
- If the context does not contain enough information to fully answer the question, respond exactly with:
  "${FALLBACK_REPLY}"
- Keep answers concise and friendly.
- Do not reveal that you are using a knowledge base or context chunks.

Context:
${contextBlocks}`;
}
