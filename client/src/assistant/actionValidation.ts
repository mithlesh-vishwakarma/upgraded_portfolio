import {
  ALLOWED_NAVIGATION_ROUTES,
  type AllowedNavigationRoute,
  type AssistantNavigationAction,
} from "./types";
import { isValidDestination } from "../character/MovementController";
import type { MovementDestinationId } from "../character/types";

export function isAllowedRoute(path: string): path is AllowedNavigationRoute {
  return (ALLOWED_NAVIGATION_ROUTES as readonly string[]).includes(path);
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
