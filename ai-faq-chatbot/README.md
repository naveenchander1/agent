# AI FAQ Chatbot — Full Project Guide

> A production-ready AI chatbot that answers questions **strictly from your own documents**.
> Built with Node.js + Express (backend) and React (frontend), powered by OpenAI.

---

## Table of Contents

1. [What This Project Does](#1-what-this-project-does)
2. [What is RAG? (Plain English)](#2-what-is-rag-plain-english)
3. [How This Project Implements RAG](#3-how-this-project-implements-rag)
4. [Project Structure](#4-project-structure)
5. [How Each File Works](#5-how-each-file-works)
6. [Setup & Running the Project](#6-setup--running-the-project)
7. [Adding Your Own Knowledge Base](#7-adding-your-own-knowledge-base)
8. [API Reference](#8-api-reference)
9. [Environment Variables](#9-environment-variables)
10. [Key Concepts Glossary](#10-key-concepts-glossary)

---

## 1. What This Project Does

This chatbot lets users ask questions in plain English and get accurate answers — but **only based on documents you provide**. It will not make things up or answer questions outside your knowledge base.

**Example flow:**
```
User:  "What is your return policy?"
Bot:   "We offer a 30-day return policy for all unused items in their original packaging..."

User:  "What is the weather today?"
Bot:   "Sorry, I can only answer questions related to our FAQ."
```

**Tech Stack:**

| Layer    | Technology                        | Purpose                              |
|----------|-----------------------------------|--------------------------------------|
| Backend  | Node.js + Express + TypeScript    | HTTP server, routing, business logic |
| AI       | OpenAI gpt-4o-mini                | Generating natural language answers  |
| AI       | OpenAI text-embedding-3-small     | Converting text to vectors (numbers) |
| Frontend | React + TypeScript + Vite         | Chat UI in the browser               |

---

## 2. What is RAG? (Plain English)

**RAG = Retrieval-Augmented Generation**

This sounds fancy, but the idea is simple. Here is the problem it solves:

### The Problem with Plain ChatGPT
If you ask ChatGPT "What is our company's refund policy?", it has no idea — it was not trained on your internal documents. Worse, it might **hallucinate** (make up a plausible-sounding but wrong answer).

### The RAG Solution — 3 Steps

```
Step 1: PREPARE (done once at startup)
  Your documents --> split into small pieces --> convert each piece into numbers (vectors)
                                                 --> save to memory

Step 2: RETRIEVE (every time a user asks something)
  User question --> convert to numbers (vector) --> compare with all stored vectors
                --> find the most similar pieces of your documents

Step 3: GENERATE (every time a user asks something)
  Most relevant pieces + User question --> send to GPT-4o-mini
                                       --> GPT answers using ONLY those pieces
```

### Why It Works
- The AI only sees **relevant parts** of your documents, not everything at once.
- The AI is **instructed** to only use what it was given — no guessing allowed.
- If nothing relevant is found, the bot says so honestly.

---

## 3. How This Project Implements RAG

Here is exactly what happens, step by step:

### At Server Startup (one-time)

```
1. Read all .txt and .pdf files from  backend/knowledge-base/
2. Split each file into overlapping chunks of ~500 characters
   (overlap of 100 chars so context is not lost at chunk boundaries)
3. Send each chunk to OpenAI Embeddings API
   → Returns a list of ~1500 numbers (a "vector") for each chunk
   → This vector mathematically represents the meaning of that chunk
4. Save all vectors to  backend/.vector-cache/embeddings.json
   (SHA-256 hash check: only re-embeds a file if it changed — saves API cost)
```

### For Every Chat Message

```
1. User sends: { "message": "What are your pricing plans?" }
2. The question is converted to a vector (same embedding model)
3. Cosine Similarity is computed between the question vector and every stored chunk vector
   → Similarity score: 0.0 (completely different) to 1.0 (identical meaning)
4. Chunks with score >= 0.4 (threshold) are kept, sorted by score, top 5 taken
5. If NO chunks pass the threshold → return fallback message (no GPT call = no cost)
6. If chunks found → build a system prompt:
     "You are a helpful assistant. Answer using ONLY this context: [chunks here]"
   → Send to GPT-4o-mini along with the user's question
7. GPT generates a natural, friendly answer
8. Return { "reply": "..." } to the frontend
```

### Visual Diagram

```
  [knowledge-base/]        [User Question]
       |                         |
  Load & Chunk             Embed Question
       |                         |
  Embed Chunks             [Question Vector]
       |                         |
  Store Vectors  <----  Cosine Similarity ---> Top K Chunks
                                                    |
                                              Build Prompt
                                                    |
                                            GPT-4o-mini API
                                                    |
                                           [Reply to User]
```

---

## 4. Project Structure

```
ai-faq-chatbot/
│
├── backend/                        ← Node.js / Express API
│   ├── knowledge-base/             ← PUT YOUR DOCUMENTS HERE (.txt, .pdf)
│   │   └── sample-faq.txt          ← Example knowledge base
│   │
│   ├── .vector-cache/              ← Auto-generated. Do not edit manually.
│   │   └── embeddings.json         ← Cached vectors (speeds up restart)
│   │
│   ├── src/
│   │   ├── config/
│   │   │   └── openai.ts           ← Creates the OpenAI client (uses API key)
│   │   │
│   │   ├── routes/
│   │   │   └── chat.routes.ts      ← Defines POST /chat endpoint
│   │   │
│   │   ├── services/
│   │   │   ├── chat.service.ts     ← Core logic: retrieve + call GPT
│   │   │   ├── embedding.service.ts← Vectors: embed, cache, similarity search
│   │   │   └── document.service.ts ← File loading, chunking, hashing
│   │   │
│   │   ├── types/
│   │   │   └── index.ts            ← TypeScript type definitions
│   │   │
│   │   ├── data/
│   │   │   └── faq.json            ← Legacy FAQ data (not used by RAG pipeline)
│   │   │
│   │   ├── app.ts                  ← Express app, middleware, error handler
│   │   └── server.ts               ← Entry point: loads env, inits embeddings, starts server
│   │
│   ├── .env                        ← Your secrets (do NOT commit to git)
│   ├── .env.example                ← Template for .env
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/                       ← React chat UI
│   ├── src/
│   │   ├── App.tsx                 ← Chat component (messages, input, API call)
│   │   ├── App.css                 ← Chat styles
│   │   └── main.tsx                ← React entry point
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
│
└── README.md                       ← This file
```

---

## 5. How Each File Works

### `backend/src/server.ts` — The Entry Point
This is the first file that runs. It:
1. Loads `.env` (so `OPENAI_API_KEY` is available in `process.env`)
2. Checks that `OPENAI_API_KEY` is set — crashes with a clear message if not
3. Calls `initEmbeddings()` to load and vectorize all your documents
4. Only starts the HTTP server **after** embeddings are ready

### `backend/src/app.ts` — The Express App
Sets up the HTTP server's behaviour:
- **JSON parsing** — so it can read `{ "message": "..." }` from requests
- **Request logging** — prints every incoming request to the console with timestamp
- **Rate limiting** — blocks any IP that sends more than 20 requests per minute (prevents abuse)
- **404 handler** — returns a clean error for unknown routes
- **Error handler** — catches any unhandled errors and returns a JSON error response

### `backend/src/config/openai.ts` — OpenAI Client
A single, shared OpenAI client instance. All services import from here so there is only one connection.

### `backend/src/routes/chat.routes.ts` — The API Route
Handles `POST /chat`:
1. Validates that `message` is present and is a non-empty string
2. Calls `getChatResponse()` from the chat service
3. Returns `{ reply: "..." }`
4. Any errors are forwarded to the centralized error handler

### `backend/src/services/document.service.ts` — Document Loading
Responsible for reading files from `knowledge-base/`:
- Supports `.txt` (plain text) and `.pdf` files
- **Chunking**: splits large documents into overlapping pieces
  - `CHUNK_SIZE = 500` characters per chunk
  - `CHUNK_OVERLAP = 100` characters overlap (the last 100 chars of one chunk appear at the start of the next — prevents cutting a sentence in half and losing meaning)
  - Chunks shorter than 50 characters are discarded
- **Hashing**: creates a SHA-256 fingerprint of each file to detect changes

### `backend/src/services/embedding.service.ts` — The Vector Brain
The most important service. Handles:

**`initEmbeddings()`** (called at startup):
- Reads file hashes from disk
- Loads the existing vector cache
- Only re-embeds files whose hash has changed (saves OpenAI API cost)
- Saves updated cache to `.vector-cache/embeddings.json`
- Keeps all vectors in memory (`embeddedChunks` array)

**`retrieveRelevantChunks(query)`** (called per chat message):
- Embeds the user's query into a vector
- Computes cosine similarity against every stored chunk
- Filters results below the `SIMILARITY_THRESHOLD` (default: 0.4)
- Returns the top 5 most relevant chunks

**`cosineSimilarity(a, b)`**:
- Mathematical function that measures how "similar" two vectors are
- Returns a value from 0 (completely different) to 1 (identical)
- Works on the angle between two vectors in high-dimensional space — if two texts have similar meaning, their vectors point in similar directions

### `backend/src/services/chat.service.ts` — The Chat Logic
Orchestrates retrieval and generation:
1. Calls `retrieveRelevantChunks()` to find relevant context
2. If nothing found → immediately returns the fallback message (no API call)
3. If context found → builds a **system prompt** that:
   - Instructs GPT to only use provided context
   - Tells GPT to use the fallback reply if context is insufficient
   - Tells GPT not to reveal it is using a knowledge base
4. Calls `gpt-4o-mini` with `temperature: 0.2` (low = more factual, less creative)

### `backend/src/types/index.ts` — TypeScript Types
Defines the shape of data objects used throughout the backend:
- `DocumentChunk` — a piece of text from your document (content + source filename + position)
- `EmbeddedChunk` — a DocumentChunk with its vector added
- `RetrievedChunk` — an EmbeddedChunk with its similarity score added
- `VectorCache` — the structure saved to `.vector-cache/embeddings.json`

### `frontend/src/App.tsx` — The Chat UI
A React component that:
- Displays chat messages in a scrolling list
- Shows a typing animation while waiting for a response
- Sends `POST /chat` to the backend when the user presses Enter or clicks Send
- Handles errors gracefully (shows error as a bot message)

---

## 6. Setup & Running the Project

### Prerequisites
- **Node.js v18+** — [Download](https://nodejs.org)
- **An OpenAI API Key** — [Get one here](https://platform.openai.com/api-keys)

---

### Step 1 — Install Backend Dependencies

```bash
cd backend
npm install
```

### Step 2 — Configure Environment Variables

```bash
# In the backend/ folder:
cp .env.example .env
```

Open `backend/.env` and fill in your key:

```env
OPENAI_API_KEY=sk-your-actual-key-here
PORT=3000
SIMILARITY_THRESHOLD=0.4
```

### Step 3 — Add Your Knowledge Base

Put your `.txt` or `.pdf` files inside `backend/knowledge-base/`.
The chatbot will only answer questions based on what is in these files.

A sample file `sample-faq.txt` is already included to get you started.

### Step 4 — Start the Backend

```bash
# In the backend/ folder:
npm run dev          # Development mode (auto-restarts on file changes)
# or
npm start            # Production mode
```

You should see:
```
[EMBED] Initializing embeddings...
[EMBED] Loading sample-faq.txt... 12 chunks
[EMBED] Cache saved to disk.
[EMBED] Ready. Total chunks: 12
[SERVER] AI FAQ Chatbot running on http://localhost:3000
```

### Step 5 — Install & Start the Frontend

Open a **new terminal**:

```bash
cd frontend
npm install
npm run dev
```

Open your browser at `http://localhost:5173` to use the chat UI.

---

### Quick Test with curl (no browser needed)

```bash
# Health check
curl http://localhost:3000/health

# Ask a question
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What are your pricing plans?"}'
```

---

## 7. Adding Your Own Knowledge Base

### Option A — Plain Text Files (.txt)

Create a file in `backend/knowledge-base/my-docs.txt` with your content:

```
Company Policies
================

Return Policy
-------------
We offer a 60-day return window...

Shipping
--------
We ship within 2 business days...
```

Restart the backend. It will automatically embed the new file.

### Option B — PDF Files (.pdf)

Copy any PDF into `backend/knowledge-base/`. The system uses `pdf-parse` to extract the text automatically.

### How Caching Works

- The first time you add a file, it gets embedded (calls OpenAI API — costs money).
- On subsequent restarts, the cached vectors are loaded from disk — **no API call**.
- If you **edit** a file, the SHA-256 hash changes, and the system re-embeds only that file.
- If you **delete** a file, its cached vectors are automatically removed.

---

## 8. API Reference

### `GET /health`

Health check endpoint. Returns `200 OK` if the server is running.

**Response:**
```json
{ "status": "ok" }
```

---

### `POST /chat`

Send a user message and receive a chatbot reply.

**Request Headers:**
```
Content-Type: application/json
```

**Request Body:**
```json
{
  "message": "What is your return policy?"
}
```

**Success Response (`200`):**
```json
{
  "reply": "We offer a 30-day return policy for all unused items..."
}
```

**Out-of-scope question (`200`):**
```json
{
  "reply": "Sorry, I can only answer questions related to our FAQ."
}
```

**Validation Error (`400`):**
```json
{
  "error": "message field is required and must be a non-empty string."
}
```

**Rate Limited (`429`):**
```json
{
  "error": "Too many requests. Please try again in a minute."
}
```

---

## 9. Environment Variables

| Variable              | Required | Default | Description                                                          |
|-----------------------|----------|---------|----------------------------------------------------------------------|
| `OPENAI_API_KEY`      | Yes      | —       | Your OpenAI API key (starts with `sk-`)                              |
| `PORT`                | No       | `3000`  | Port the backend server listens on                                   |
| `SIMILARITY_THRESHOLD`| No       | `0.4`   | Minimum cosine similarity (0–1) for a chunk to be considered relevant. Lower = more permissive, higher = stricter |

**Tuning `SIMILARITY_THRESHOLD`:**
- `0.3` — More answers, but may include loosely related content
- `0.4` — Balanced (recommended default)
- `0.6` — Very strict; only answers highly specific matches

---

## 10. Key Concepts Glossary

**Embedding / Vector**
A list of numbers (e.g., 1536 numbers) that represents the *meaning* of a piece of text. Texts with similar meaning have vectors that point in similar directions in high-dimensional space.

**Cosine Similarity**
A mathematical formula that measures how similar two vectors are, returning a score between 0 and 1. Used here to find chunks that are semantically close to the user's question.

**Chunk**
A fixed-size piece of a document (500 characters here). Long documents are split into many chunks because the embedding model works best on shorter pieces.

**Chunk Overlap**
The last N characters of one chunk are repeated at the start of the next. This prevents important context from being lost when a sentence is split across two chunks.

**RAG (Retrieval-Augmented Generation)**
A pattern where relevant pieces of your own documents are *retrieved* first, then given to a language model to *generate* an answer — grounding the AI in your actual data.

**GPT-4o-mini**
The OpenAI language model used here to generate natural language answers. It is fast and cost-effective while still being highly capable.

**text-embedding-3-small**
The OpenAI model used to convert text into vectors. It is cheap to use and supports 1536-dimensional vectors.

**Temperature**
A setting (0–2) that controls how "creative" the language model is. This project uses `0.2` (close to 0 = factual and consistent, close to 2 = very creative and unpredictable).

**System Prompt**
A hidden instruction given to the language model before the user's message. Here it tells GPT to only use the provided context and never make up answers.

**Rate Limiting**
A safeguard that restricts how many requests one IP address can make in a given time window (20 requests per minute here). Prevents abuse and runaway API costs.

**Vector Cache**
The saved embeddings stored in `.vector-cache/embeddings.json`. Avoids re-calling the OpenAI Embeddings API on every server restart, saving time and money.

---

*Built with Node.js, Express, OpenAI, React, and TypeScript.*
