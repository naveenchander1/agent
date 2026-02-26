import { Router, Request, Response, NextFunction } from "express";
import { getChatResponse } from "../services/chat.service";

const router = Router();

router.post("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { message } = req.body as { message: unknown };

    if (!message || typeof message !== "string" || message.trim() === "") {
      res.status(400).json({ error: "message field is required and must be a non-empty string." });
      return;
    }

    console.log(`[CHAT] Incoming message: "${message.trim()}"`);

    const reply = await getChatResponse(message.trim());

    console.log(`[CHAT] Reply: "${reply}"`);

    res.json({ reply });
  } catch (err) {
    next(err);
  }
});

export default router;
