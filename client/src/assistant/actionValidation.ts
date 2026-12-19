import {
  ALLOWED_ASSISTANT_ANIMATIONS,
  ALLOWED_ASSISTANT_EMOTIONS,
  ALLOWED_NAVIGATION_ROUTES,
  type AllowedAssistantAnimation,
  type AllowedAssistantEmotion,
  type AllowedNavigationRoute,
  type AssistantAction,
  type AssistantNavigationAction,
} from "./types";
import { isValidDestination } from "../character/MovementController";
import type { MovementDestinationId } from "../character/types";

export function isAllowedRoute(path: unknown): path is AllowedNavigationRoute {
  return (
    typeof path === "string" &&
    (ALLOWED_NAVIGATION_ROUTES as readonly string[]).includes(path)
  );
}

export function validateEmotion(emotion: unknown): AllowedAssistantEmotion {
  return typeof emotion === "string" &&
    (ALLOWED_ASSISTANT_EMOTIONS as readonly string[]).includes(emotion)
    ? (emotion as AllowedAssistantEmotion)
    : "neutral";
}

export function validateAnimation(animation: unknown): AllowedAssistantAnimation {
  return typeof animation === "string" &&
    (ALLOWED_ASSISTANT_ANIMATIONS as readonly string[]).includes(animation)
    ? (animation as AllowedAssistantAnimation)
    : "idle";
}

export function validateAction(action: unknown): AssistantAction {
  if (!action || typeof action !== "object") {
    return { type: "none", target: null };
  }
  const candidate = action as Record<string, unknown>;
  if (candidate.type === "navigate" && isAllowedRoute(candidate.target)) {
    return {
      type: "navigate",
      target: candidate.target,
    };
  }
  return { type: "none", target: null };
}

export function validateNavigationAction(
  action: unknown
): AssistantNavigationAction | null {
  if (!action || typeof action !== "object") return null;
  const candidate = action as Record<string, unknown>;
  if (candidate.type !== "navigate" || typeof candidate.path !== "string") {
    return null;
  }
  if (!isAllowedRoute(candidate.path)) {
    return null;
  }
  return {
    type: "navigate",
    path: candidate.path,
    label: typeof candidate.label === "string" ? candidate.label.slice(0, 60) : undefined,
  };
}

export function validateMovementAction(
  action: unknown
): { type: "move"; destination: MovementDestinationId } | null {
  if (!action || typeof action !== "object") return null;
  const candidate = action as Record<string, unknown>;
  if (candidate.type !== "move" || typeof candidate.destination !== "string") {
    return null;
  }
  if (!isValidDestination(candidate.destination)) {
    return null;
  }
  return {
    type: "move",
    destination: candidate.destination,
  };
}
