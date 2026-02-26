# AI FAQ Chatbot

A production-ready AI-powered FAQ chatbot backend built with Node.js, Express, and OpenAI.

## Features

- Answers user questions strictly based on a curated FAQ dataset
- Refuses to answer out-of-scope questions (no hallucinations)
- Clean folder structure (routes / services / config / data)
- Centralized error handling and request logging
- Environment-based configuration

## Project Structure

```
ai-faq-chatbot/
├── src/
│   ├── config/
│   │   └── openai.js        # OpenAI client initialization
│   ├── routes/
│   │   └── chat.routes.js   # POST /chat endpoint
│   ├── services/
│   │   └── chat.service.js  # Business logic + prompt engineering
│   ├── data/
│   │   └── faq.json         # FAQ knowledge base
│   ├── app.js               # Express app setup + middleware
│   └── server.js            # Entry point
├── .env                     # Environment variables (do not commit)
├── .env.example             # Example env file
├── package.json
└── README.md
```

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and add your OpenAI API key:

```bash
cp .env.example .env
```

Edit `.env`:

```
OPENAI_API_KEY=sk-...
PORT=3000
```

### 3. Run the server

```bash
# Production
npm start

# Development (with auto-reload, Node.js 18+)
npm run dev
```

## API Usage

### Health Check

```
GET /health
```

Response:
```json
{ "status": "ok" }
```

### Chat

```
POST /chat
Content-Type: application/json

{
  "message": "What is your return policy?"
}
```

Response:
```json
{
  "reply": "We offer a 30-day return policy for all unused items in their original packaging..."
}
```

Out-of-scope question response:
```json
{
  "reply": "Sorry, I can only answer questions related to our FAQ."
}
```

## Customizing the FAQ

Edit `src/data/faq.json` to add, remove, or update FAQ entries:

```json
[
  {
    "question": "Your question here?",
    "answer": "Your answer here."
  }
]
```

The chatbot will automatically use the updated FAQ on next restart.

## Environment Variables

| Variable         | Required | Default | Description              |
|-----------------|----------|---------|--------------------------|
| `OPENAI_API_KEY` | Yes      | —       | Your OpenAI API key      |
| `PORT`           | No       | 3000    | Port the server listens on |
