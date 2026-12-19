import { Router } from "express";
import { chatWithAssistant, streamChatWithAssistant } from "../controllers/assistantController";

const router = Router();

router.post("/chat", chatWithAssistant);
router.post("/chat/stream", streamChatWithAssistant);

export default router;
