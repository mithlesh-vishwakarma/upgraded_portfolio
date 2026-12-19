export type CompanionEmotion =
  | "neutral"
  | "happy"
  | "excited"
  | "sad"
  | "angry"
  | "surprised"
  | "curious"
  | "confused"
  | "thinking"
  | "laughing"
  | "sleepy"
  | "blinking"
  | "talking";

export type CompanionAnimation =
  | "idle"
  | "walking"
  | "running"
  | "jumping"
  | "sitting"
  | "waving"
  | "dancing"
  | "talking"
  | "thinking"
  | "reacting"
  | "peeking"
  | "headHurt"
  | "wakingUp";

export type MovementDestinationId =
  | "home-corner"
  | "hero-stage"
  | "projects-spot"
  | "about-spot"
  | "contact-spot"
  | "center-stage";

export type VowelViseme = "aa" | "ih" | "ou" | "ee" | "oh";

export interface MovementDestination {
  id: MovementDestinationId;
  label: string;
  /** Viewport anchor offsets (CSS percentages or px-safe dock coords) */
  screenAnchor: {
    rightPercent: number;
    bottomPercent: number;
  };
  /** Character Y-axis facing angle in radians */
  facingY: number;
  /** Suggested default pose at destination */
  defaultAnimation?: CompanionAnimation;
}

export interface CompanionDiagnostics {
  vrmVersion: string;
  availableExpressions: string[];
  availableHumanBones: string[];
  hasEmbeddedAnimations: boolean;
  webglSupported: boolean;
}
