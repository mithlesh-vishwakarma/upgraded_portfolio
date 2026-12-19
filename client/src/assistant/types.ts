import type {
  CompanionAnimation,
  CompanionEmotion,
  MovementDestinationId,
} from "../character/types";

/**
 * Verified public static routes from client/src/App.tsx.
 */
export const ALLOWED_NAVIGATION_ROUTES = [
  "/",
  "/about",
  "/projects",
  "/articles",
  "/contact",
  "/resume-mithlesh",
  "/web-development",
  "/wordpress-development",
  "/saas-development",
  "/ai-agent-development",
  "/shopify-development",
  "/ecommerce-development",
  "/web-app-development",
  "/android-app-development",
] as const;

export const ALLOWED_ASSISTANT_EMOTIONS = [
  "neutral",
  "happy",
  "excited",
  "sad",
  "angry",
  "surprised",
  "curious",
  "confused",
  "thinking",
  "laughing",
  "sleepy",
] as const;

export const ALLOWED_ASSISTANT_ANIMATIONS = [
  "idle",
  "talking",
  "thinking",
  "waving",
  "reacting",
  "walking",
  "running",
  "jumping",
  "sitting",
  "dancing",
] as const;

export const ALLOWED_ASSISTANT_ACTIONS = ["none", "navigate"] as const;

export type AllowedNavigationRoute = (typeof ALLOWED_NAVIGATION_ROUTES)[number];
export type AllowedAssistantEmotion = (typeof ALLOWED_ASSISTANT_EMOTIONS)[number];
export type AllowedAssistantAnimation = (typeof ALLOWED_ASSISTANT_ANIMATIONS)[number];

export interface AssistantAction {
  type: "none" | "navigate";
  target: AllowedNavigationRoute | null;
}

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
  reply: string;
  response: string;
  emotion: CompanionEmotion;
  animation: CompanionAnimation;
  action: AssistantAction;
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
  isStreaming?: boolean;
}

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}
