import "dotenv/config";
import app from "./app";
import { initEmbeddings } from "./services/embedding.service";

const PORT = process.env.PORT || 3000;

if (!process.env.OPENAI_API_KEY) {
  console.error("[FATAL] OPENAI_API_KEY is not set. Add it to your .env file.");
  process.exit(1);
}

initEmbeddings()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`[SERVER] AI FAQ Chatbot running on http://localhost:${PORT}`);
    });
  })
  .catch((err: Error) => {
    console.error("[FATAL] Failed to initialize embeddings:", err.message);
    process.exit(1);
  });
