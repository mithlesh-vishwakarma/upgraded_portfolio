import type {
  CompanionAnimation,
  CompanionEmotion,
  MovementDestinationId,
} from "../character/types";

export const ALLOWED_NAVIGATION_ROUTES = [
  "/",
  "/about",
  "/projects",
  "/contact",
  "/articles",
  "/web-development",
  "/saas-development",
  "/ai-agent-development",
  "/shopify-development",
  "/ecommerce-development",
  "/web-app-development",
  "/android-app-development",
  "/wordpress-development",
  "/resume-mithlesh",
] as const;

export type AllowedNavigationRoute = (typeof ALLOWED_NAVIGATION_ROUTES)[number];

export interface AssistantNavigationAction {
  type: "navigate";
  path: AllowedNavigationRoute;
  label?: string;
}

export interface AssistantMovementAction {
  type: "move";
  destination: MovementDestinationId;
}

export interface AssistantResponsePayload {
  response: string;
  emotion: CompanionEmotion;
  animation: CompanionAnimation;
  navigationAction: AssistantNavigationAction | null;
  movementAction: AssistantMovementAction | null;
  source?: "llm" | "knowledge-base";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  emotion?: CompanionEmotion;
  animation?: CompanionAnimation;
  navigationAction?: AssistantNavigationAction | null;
}

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}
