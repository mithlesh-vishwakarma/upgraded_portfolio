import type { MovementDestination, MovementDestinationId } from "./types";

/**
 * Predefined safe destinations for the companion across the viewport.
 * Never accepts arbitrary coordinates; all moves are validated against this map.
 */
export const MOVEMENT_DESTINATIONS: Record<MovementDestinationId, MovementDestination> = {
  "home-corner": {
    id: "home-corner",
    label: "Home Corner",
    screenAnchor: { rightPercent: 2, bottomPercent: 2 },
    facingY: -0.2,
    defaultAnimation: "idle",
  },
  "hero-stage": {
    id: "hero-stage",
    label: "Hero Stage",
    screenAnchor: { rightPercent: 4, bottomPercent: 6 },
    facingY: -0.25,
    defaultAnimation: "waving",
  },
  "projects-spot": {
    id: "projects-spot",
    label: "Projects Showcase",
    screenAnchor: { rightPercent: 3, bottomPercent: 4 },
    facingY: -0.18,
    defaultAnimation: "idle",
  },
  "about-spot": {
    id: "about-spot",
    label: "About Corner",
    screenAnchor: { rightPercent: 3, bottomPercent: 4 },
    facingY: -0.15,
    defaultAnimation: "idle",
  },
  "contact-spot": {
    id: "contact-spot",
    label: "Contact Desk",
    screenAnchor: { rightPercent: 3, bottomPercent: 4 },
    facingY: -0.22,
    defaultAnimation: "waving",
  },
  "center-stage": {
    id: "center-stage",
    label: "Center Stage",
    screenAnchor: { rightPercent: 18, bottomPercent: 4 },
    facingY: 0,
    defaultAnimation: "idle",
  },
};

export function isValidDestination(id: string): id is MovementDestinationId {
  return Object.prototype.hasOwnProperty.call(MOVEMENT_DESTINATIONS, id);
}

export type EntranceMode =
  | "left-full"
  | "left-peek"
  | "right-full"
  | "right-peek"
  | "bottom-pop"
  | "behind-profile";

export function pickRandomEntrance(hasProfileAnchor: boolean): EntranceMode {
  const pool: EntranceMode[] = [
    "left-full",
    "left-peek",
    "right-full",
    "right-peek",
    "bottom-pop",
  ];
  if (hasProfileAnchor) {
    // Give behind-profile a fun higher weight on the hero page
    pool.push("behind-profile", "behind-profile");
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function getDestinationForRoute(pathname: string): MovementDestinationId {
  if (pathname.startsWith("/projects")) return "projects-spot";
  if (pathname.startsWith("/about")) return "about-spot";
  if (pathname.startsWith("/contact")) return "contact-spot";
  if (pathname === "/") return "hero-stage";
  return "home-corner";
}
