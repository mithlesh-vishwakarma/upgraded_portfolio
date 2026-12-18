import api from "../api/api";
import { validateMovementAction, validateNavigationAction } from "./actionValidation";
import type { AssistantResponsePayload, ConversationTurn } from "./types";

export async function sendAssistantMessage(
  message: string,
  history: ConversationTurn[],
  currentRoute: string
): Promise<AssistantResponsePayload> {
  const { data } = await api.post("/assistant/chat", {
    message,
    history,
    currentRoute,
  });

  return {
    response:
      typeof data?.response === "string"
        ? data.response
        : "I'm here to help you explore OrdinaryCoder!",
    emotion: data?.emotion || "happy",
    animation: data?.animation || "talking",
    navigationAction: validateNavigationAction(data?.navigationAction),
    movementAction: validateMovementAction(data?.movementAction),
    source: data?.source,
  };
}
