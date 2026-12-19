import type { VRM } from "@pixiv/three-vrm";
import * as THREE from "three";
import type { CompanionEmotion, VowelViseme } from "./types";

const EMOTION_EXPRESSION_WEIGHTS: Record<CompanionEmotion, Record<string, number>> = {
  neutral: {},
  happy: { happy: 0.78, relaxed: 0.25 },
  excited: { happy: 0.95, "Brows up": 0.6 },
  sad: { sad: 0.8, "Brows down": 0.35 },
  angry: { angry: 0.85, "Brows down": 0.75 },
  surprised: { "Brows up": 0.9, oh: 0.35 },
  curious: { "Brows up": 0.55, relaxed: 0.3 },
  confused: { "Brows down": 0.45, sad: 0.25 },
  thinking: { "Brows down": 0.35, lookUp: 0.45 },
  laughing: { happy: 1.0, relaxed: 0.5, blink: 0.55 },
  sleepy: { relaxed: 0.35, blink: 1.0 },
  blinking: { blink: 1.0 },
  talking: { relaxed: 0.25 },
};

const VISEME_EXPRESSIONS: VowelViseme[] = ["aa", "ih", "ou", "ee", "oh"];

/**
 * Controls Tufrilla's VRM expressionManager blendshapes, natural blinking,
 * eye gaze, and subtle head tilt without React re-renders per frame.
 */
export class ExpressionController {
  private vrm: VRM | null = null;
  private availableExpressions = new Set<string>();
  private currentWeights = new Map<string, number>();
  private targetWeights = new Map<string, number>();
  private activeEmotion: CompanionEmotion = "neutral";
  private manualOverrides = new Map<string, number>();

  // Blinking state
  private blinkTimer = 0;
  private nextBlinkInterval = 3.2;
  private blinkPhase = 0; // 0 = open, >0 = blinking
  private isBlinking = false;

  // Lip sync state
  private mouthWeights: Record<VowelViseme, number> = {
    aa: 0,
    ih: 0,
    ou: 0,
    ee: 0,
    oh: 0,
  };

  // Gaze & head tilt
  private gazeTarget = new THREE.Vector2(0, 0);
  private gazeCurrent = new THREE.Vector2(0, 0);

  // Cached expression keys resolved once on attach (avoids per-frame lookups)
  private cachedBlinkKey: string | null = null;
  private cachedLookKeys: {
    lookRight: string | null;
    lookLeft: string | null;
    lookUp: string | null;
    lookDown: string | null;
  } = { lookRight: null, lookLeft: null, lookUp: null, lookDown: null };
  private cachedLookKeySet = new Set<string>();
  private hasLookAtBones = false;

  public attach(vrm: VRM): string[] {
    this.vrm = vrm;
    this.availableExpressions.clear();
    this.currentWeights.clear();
    this.targetWeights.clear();
    this.cachedLookKeySet.clear();

    const expressionMap = vrm.expressionManager?.expressionMap;
    if (expressionMap) {
      for (const name of Object.keys(expressionMap)) {
        this.availableExpressions.add(name);
        this.currentWeights.set(name, 0);
        this.targetWeights.set(name, 0);
      }
    }

    this.cachedBlinkKey = this.resolveExpressionName("blink");
    this.cachedLookKeys = {
      lookRight: this.resolveExpressionName("lookRight"),
      lookLeft: this.resolveExpressionName("lookLeft"),
      lookUp: this.resolveExpressionName("lookUp"),
      lookDown: this.resolveExpressionName("lookDown"),
    };
    for (const key of Object.values(this.cachedLookKeys)) {
      if (key) this.cachedLookKeySet.add(key);
    }

    const humanBones = vrm.humanoid?.humanBones as Record<string, unknown> | undefined;
    this.hasLookAtBones = Boolean(humanBones && (humanBones.leftEye || humanBones.rightEye));

    return Array.from(this.availableExpressions);
  }

  public detach(): void {
    this.vrm = null;
    this.availableExpressions.clear();
    this.currentWeights.clear();
    this.targetWeights.clear();
    this.manualOverrides.clear();
    this.cachedBlinkKey = null;
    this.cachedLookKeys = { lookRight: null, lookLeft: null, lookUp: null, lookDown: null };
    this.cachedLookKeySet.clear();
    this.hasLookAtBones = false;
  }

  public getAvailableExpressions(): string[] {
    return Array.from(this.availableExpressions);
  }

  public getEmotion(): CompanionEmotion {
    return this.activeEmotion;
  }

  public setEmotion(emotion: CompanionEmotion, intensity = 1): void {
    this.activeEmotion = emotion;
    this.manualOverrides.clear();
    const scale = THREE.MathUtils.clamp(intensity, 0, 1);

    // Reset all targets to 0 to prevent conflicting expressions (mouthWeights are tracked separately)
    for (const key of this.availableExpressions) {
      this.targetWeights.set(key, 0);
    }

    const recipe = EMOTION_EXPRESSION_WEIGHTS[emotion] || {};
    for (const [rawKey, weight] of Object.entries(recipe)) {
      const resolved = this.resolveExpressionName(rawKey);
      if (resolved) {
        this.targetWeights.set(resolved, THREE.MathUtils.clamp(weight * scale, 0, 1));
      }
    }
  }

  public setExpressionWeight(name: string, weight: number): void {
    const resolved = this.resolveExpressionName(name);
    if (!resolved) return;
    const clamped = THREE.MathUtils.clamp(weight, 0, 1);
    this.manualOverrides.set(resolved, clamped);
    this.targetWeights.set(resolved, clamped);
  }

  public resetExpression(): void {
    this.activeEmotion = "neutral";
    this.manualOverrides.clear();
    for (const key of this.availableExpressions) {
      this.targetWeights.set(key, 0);
    }
  }

  public setMouthVisemes(weights: Partial<Record<VowelViseme, number>>): void {
    for (const viseme of VISEME_EXPRESSIONS) {
      this.mouthWeights[viseme] = THREE.MathUtils.clamp(weights[viseme] ?? 0, 0, 1);
    }
  }

  public resetMouth(): void {
    for (const viseme of VISEME_EXPRESSIONS) {
      this.mouthWeights[viseme] = 0;
    }
  }

  public setGaze(x: number, y: number): void {
    this.gazeTarget.set(
      THREE.MathUtils.clamp(x, -1, 1),
      THREE.MathUtils.clamp(y, -1, 1)
    );
  }

  private resolveExpressionName(name: string): string | null {
    if (this.availableExpressions.has(name)) return name;
    const aliases: Record<string, string[]> = {
      happy: ["joy", "Joy", "happy"],
      joy: ["happy", "Joy"],
      sad: ["sorrow", "Sorrow", "sad"],
      sorrow: ["sad", "Sorrow"],
      angry: ["angry", "Angry"],
      relaxed: ["fun", "Fun", "relaxed"],
      fun: ["relaxed", "Fun"],
      blink: ["blink", "Blink"],
      lookUp: ["lookUp", "lookup", "LookUp"],
      lookDown: ["lookDown", "lookdown", "LookDown"],
      lookLeft: ["lookLeft", "lookleft", "LookLeft"],
      lookRight: ["lookRight", "lookright", "LookRight"],
      "Brows up": ["Brows up", "browsUp"],
      "Brows down": ["Brows down", "browsDown"],
    };

    const candidates = aliases[name] || [name];
    for (const c of candidates) {
      if (this.availableExpressions.has(c)) return c;
    }
    return null;
  }

  public update(delta: number, reducedMotion = false): void {
    if (!this.vrm?.expressionManager) return;

    const clampedDelta = Math.min(delta, 0.05);
    const lerpSpeed = reducedMotion ? 18 : 10;
    const alpha = 1 - Math.exp(-lerpSpeed * clampedDelta);

    // 1. Natural blinking (unless sleepy/blinking overrides it)
    let autoBlinkWeight = 0;
    if (
      !reducedMotion &&
      this.activeEmotion !== "blinking" &&
      this.activeEmotion !== "sleepy"
    ) {
      this.blinkTimer += clampedDelta;
      if (!this.isBlinking && this.blinkTimer >= this.nextBlinkInterval) {
        this.isBlinking = true;
        this.blinkPhase = 0;
        this.blinkTimer = 0;
        this.nextBlinkInterval = 2.4 + Math.random() * 3.5;
      }

      if (this.isBlinking) {
        this.blinkPhase += clampedDelta * 8.5;
        if (this.blinkPhase >= Math.PI) {
          this.isBlinking = false;
          autoBlinkWeight = 0;
        } else {
          autoBlinkWeight = Math.sin(this.blinkPhase);
        }
      }
    }

    // 2. Smooth gaze (avoid double-driving bone lookAt when model uses blendshapes without eye bones)
    this.gazeCurrent.lerp(this.gazeTarget, 1 - Math.exp(-9 * clampedDelta));
    if (this.vrm.lookAt && (this.hasLookAtBones || this.cachedLookKeySet.size === 0)) {
      this.vrm.lookAt.applier?.applyYawPitch(
        this.gazeCurrent.x * 16,
        this.gazeCurrent.y * 12
      );
    }

    const lookWeights: Record<string, number> = {};
    if (this.cachedLookKeys.lookRight) {
      lookWeights[this.cachedLookKeys.lookRight] = Math.max(0, this.gazeCurrent.x) * 0.75;
    }
    if (this.cachedLookKeys.lookLeft) {
      lookWeights[this.cachedLookKeys.lookLeft] = Math.max(0, -this.gazeCurrent.x) * 0.75;
    }
    if (this.cachedLookKeys.lookUp) {
      lookWeights[this.cachedLookKeys.lookUp] = Math.max(0, this.gazeCurrent.y) * 0.75;
    }
    if (this.cachedLookKeys.lookDown) {
      lookWeights[this.cachedLookKeys.lookDown] = Math.max(0, -this.gazeCurrent.y) * 0.75;
    }

    // 3. Apply non-viseme expression weights smoothly
    const blinkKey = this.cachedBlinkKey;
    for (const name of this.availableExpressions) {
      if (VISEME_EXPRESSIONS.includes(name as VowelViseme)) {
        // Blend emotion mouth shape (e.g., "surprised" -> "oh") with lip-sync viseme weight
        const mouthTarget = this.mouthWeights[name as VowelViseme] ?? 0;
        const emotionTarget = this.targetWeights.get(name) ?? 0;
        const target = Math.max(mouthTarget, emotionTarget);
        const prev = this.currentWeights.get(name) ?? 0;
        const next = THREE.MathUtils.lerp(prev, target, 1 - Math.exp(-22 * clampedDelta));
        this.currentWeights.set(name, next);
        this.vrm.expressionManager.setValue(name, next);
        continue;
      }

      let target = this.targetWeights.get(name) ?? 0;
      if (this.cachedLookKeySet.has(name)) {
        const gazeVal = lookWeights[name] ?? 0;
        target = Math.max(target, gazeVal);
      }
      if (name === blinkKey && autoBlinkWeight > target) {
        target = autoBlinkWeight;
      }

      const prev = this.currentWeights.get(name) ?? 0;
      const next = THREE.MathUtils.lerp(prev, target, alpha);
      this.currentWeights.set(name, next);
      this.vrm.expressionManager.setValue(name, next);
    }
  }
}
