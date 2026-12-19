import type { VRM, VRMHumanBoneName } from "@pixiv/three-vrm";
import * as THREE from "three";
import type { CompanionAnimation } from "./types";

const ANIMATION_PRIORITY: Record<CompanionAnimation, number> = {
  idle: 1,
  sitting: 2,
  talking: 3,
  thinking: 3,
  walking: 4,
  running: 5,
  reacting: 6,
  waving: 7,
  dancing: 7,
  jumping: 8,
  peeking: 8,
  wakingUp: 8,
  headHurt: 9,
};

interface BonePose {
  [boneName: string]: [number, number, number]; // Euler XYZ in radians
}

/**
 * Procedural humanoid animation system for VRM 0.x / 1.0 models
 * without embedded animation clips, preserving VRM humanoid skeleton
 * and supporting future external THREE.AnimationClip integration.
 */
export class CharacterAnimator {
  private vrm: VRM | null = null;
  private currentState: CompanionAnimation = "idle";
  private elapsed = 0;
  private stateElapsed = 0;
  private oneShotDuration = 0;
  private returnState: CompanionAnimation = "idle";
  private currentQuats = new Map<string, THREE.Quaternion>();
  private tempEuler = new THREE.Euler();
  private tempQuat = new THREE.Quaternion();
  private externalMixer: THREE.AnimationMixer | null = null;
  private externalAction: THREE.AnimationAction | null = null;

  public attach(vrm: VRM): string[] {
    this.vrm = vrm;
    this.currentQuats.clear();
    this.externalMixer = new THREE.AnimationMixer(vrm.scene);

    const bones: string[] = [];
    const humanoid = vrm.humanoid;
    if (humanoid) {
      for (const boneName of Object.keys(humanoid.humanBones)) {
        bones.push(boneName);
      }
    }
    return bones;
  }

  public detach(): void {
    if (this.externalMixer) {
      this.externalMixer.stopAllAction();
      this.externalMixer = null;
    }
    this.externalAction = null;
    this.vrm = null;
    this.currentQuats.clear();
  }

  public getState(): CompanionAnimation {
    return this.currentState;
  }

  public setState(
    nextState: CompanionAnimation,
    options?: { force?: boolean; durationSeconds?: number; returnTo?: CompanionAnimation }
  ): void {
    const force = options?.force ?? false;
    const isOneShotActive = this.oneShotDuration > 0 && this.stateElapsed < this.oneShotDuration;

    if (
      !force &&
      isOneShotActive &&
      ANIMATION_PRIORITY[nextState] < ANIMATION_PRIORITY[this.currentState]
    ) {
      return;
    }

    if (this.currentState !== nextState) {
      this.currentState = nextState;
      this.stateElapsed = 0;
    }

    this.oneShotDuration = options?.durationSeconds ?? 0;
    this.returnState = options?.returnTo ?? "idle";
  }

  /**
   * Allows future external .vrma or retargeted THREE.AnimationClip playback.
   */
  public playExternalClip(clip: THREE.AnimationClip, loop = true): void {
    if (!this.externalMixer) return;
    if (this.externalAction) {
      this.externalAction.fadeOut(0.25);
    }
    const action = this.externalMixer.clipAction(clip);
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.fadeIn(0.25).play();
    this.externalAction = action;
  }

  public stopExternalClip(): void {
    if (this.externalAction) {
      this.externalAction.fadeOut(0.25);
      this.externalAction = null;
    }
  }

  public update(delta: number, reducedMotion = false, gazeOffset?: THREE.Vector2): void {
    if (!this.vrm?.humanoid) return;

    const dt = Math.min(delta, 0.05);
    this.elapsed += dt;
    this.stateElapsed += dt;

    if (this.oneShotDuration > 0 && this.stateElapsed >= this.oneShotDuration) {
      const next = this.returnState;
      this.oneShotDuration = 0;
      this.currentState = next;
      this.stateElapsed = 0;
    }

    if (this.externalMixer && this.externalAction) {
      this.externalMixer.update(dt);
      return;
    }

    const t = reducedMotion ? 0 : this.elapsed;
    const st = reducedMotion ? 0 : this.stateElapsed;
    const pose = this.computePose(this.currentState, t, st, gazeOffset);

    // Apply vertical hip bounce/sit offset safely
    const hipsNode = this.vrm.humanoid.getNormalizedBoneNode("hips");
    if (hipsNode) {
      let targetHipY = 0;
      if (!reducedMotion) {
        if (this.currentState === "walking") targetHipY = Math.abs(Math.sin(t * 7.2)) * 0.035;
        else if (this.currentState === "running") targetHipY = Math.abs(Math.sin(t * 11.5)) * 0.055;
        else if (this.currentState === "jumping") targetHipY = Math.max(0, Math.sin(st * Math.PI * 1.6)) * 0.24;
        else if (this.currentState === "sitting") targetHipY = -0.22;
        else if (this.currentState === "wakingUp") {
          // Smoothly rise from sitting (-0.22) to standing (0) during first 0.9s
          const standProgress = Math.min(1, st / 0.9);
          targetHipY = -0.22 * (1 - standProgress);
        }
        else if (this.currentState === "dancing") targetHipY = Math.abs(Math.sin(t * 6.0)) * 0.04;
      } else if (this.currentState === "sitting") {
        targetHipY = -0.22;
      }
      hipsNode.position.y = THREE.MathUtils.lerp(hipsNode.position.y, targetHipY, 1 - Math.exp(-10 * dt));
    }

    const blendAlpha = 1 - Math.exp(-(reducedMotion ? 16 : 9) * dt);

    const allBones: VRMHumanBoneName[] = [
      "hips",
      "spine",
      "chest",
      "upperChest",
      "neck",
      "head",
      "leftShoulder",
      "leftUpperArm",
      "leftLowerArm",
      "leftHand",
      "rightShoulder",
      "rightUpperArm",
      "rightLowerArm",
      "rightHand",
      "leftUpperLeg",
      "leftLowerLeg",
      "leftFoot",
      "rightUpperLeg",
      "rightLowerLeg",
      "rightFoot",
    ];

    for (const boneName of allBones) {
      const node = this.vrm.humanoid.getNormalizedBoneNode(boneName);
      if (!node) continue;

      const rot = pose[boneName] || [0, 0, 0];
      this.tempEuler.set(rot[0], rot[1], rot[2], "XYZ");
      this.tempQuat.setFromEuler(this.tempEuler);

      let current = this.currentQuats.get(boneName);
      if (!current) {
        current = node.quaternion.clone();
        this.currentQuats.set(boneName, current);
      }

      current.slerp(this.tempQuat, blendAlpha);
      node.quaternion.copy(current);
    }
  }

  private computePose(
    state: CompanionAnimation,
    t: number,
    st: number,
    gaze?: THREE.Vector2
  ): BonePose {
    const gx = gaze ? THREE.MathUtils.clamp(gaze.x, -1, 1) : 0;
    const gy = gaze ? THREE.MathUtils.clamp(gaze.y, -1, 1) : 0;

    // Full-body cursor-tracking: hips, spine, chest, upperChest, neck, and head
    const trackUpperChest: [number, number, number] = [gy * 0.12, gx * 0.2, 0];
    const trackNeck: [number, number, number] = [gy * 0.2, gx * 0.28, -gx * 0.05];
    const trackHead: [number, number, number] = [
      gy * 0.34 + Math.sin(t * 1.2) * 0.02,
      gx * 0.42 + Math.sin(t * 0.7) * 0.03,
      -gx * 0.08 + Math.sin(t * 0.9) * 0.02,
    ];

    // Natural relaxed A-pose baseline (arms down at sides, not T-pose)
    const base: BonePose = {
      hips: [gy * 0.04, gx * 0.14 + Math.sin(t * 1.1) * 0.02, -gx * 0.03],
      spine: [gy * 0.08 + Math.sin(t * 1.5) * 0.015, gx * 0.18, -gx * 0.03],
      chest: [gy * 0.1 + Math.sin(t * 1.5 + 0.4) * 0.015, gx * 0.2, -gx * 0.03],
      upperChest: trackUpperChest,
      neck: trackNeck,
      head: trackHead,
      leftUpperArm: [0.04 + gy * 0.05, 0.05 + gx * 0.06, 1.18 + Math.sin(t * 1.5) * 0.02],
      leftLowerArm: [0.08, 0.05, 0.16],
      rightUpperArm: [0.04 + gy * 0.05, -0.05 + gx * 0.06, -1.18 - Math.sin(t * 1.5) * 0.02],
      rightLowerArm: [0.08, -0.05, -0.16],
      leftUpperLeg: [0, 0, 0.02],
      leftLowerLeg: [-0.03, 0, 0],
      rightUpperLeg: [0, 0, -0.02],
      rightLowerLeg: [-0.03, 0, 0],
    };

    switch (state) {
      case "waving": {
        // Layered phase-lagged left-right wave kept cleanly outside her face silhouette
        const freq = t * 6.2;
        const armSway = Math.sin(freq) * 0.04;
        const elbowWave = Math.sin(freq - 0.45) * 0.28;
        const wristWave = Math.sin(freq - 0.9) * 0.25;
        const bodySway = Math.sin(freq) * 0.02;
        return {
          ...base,
          spine: [base.spine[0] + 0.02, base.spine[1] + 0.03, base.spine[2] - 0.02 + bodySway],
          chest: [base.chest[0] + 0.02, base.chest[1] + 0.04, base.chest[2] - 0.02 + bodySway * 0.8],
          head: [
            trackHead[0] - 0.02 + Math.sin(freq * 0.5) * 0.015,
            trackHead[1] + 0.06,
            trackHead[2] - 0.06 + bodySway * 0.5,
          ],
          rightShoulder: [0, 0.1, 0.12],
          // Keep upper arm slightly out to the right (+Z ~0.08, moderate +Y ~0.42) so the hand never clips into her face
          rightUpperArm: [0.1, 0.42, 0.08 + armSway],
          // Forearm bent up & angled slightly outward (z=0.88) waving cleanly left <-> right beside her head
          rightLowerArm: [0.18, 0.15, 0.88 + elbowWave],
          rightHand: [0.05, 0.12 + wristWave * 0.4, wristWave],
          leftShoulder: [0, 0, -0.03],
          leftUpperArm: [0.08 + bodySway * 0.5, 0.06, 1.2 + bodySway * 0.4],
          leftLowerArm: [0.16, 0.04, 0.22],
        };
      }

      case "walking": {
        const phase = t * 6.4;
        const lSwing = Math.sin(phase);
        const rSwing = Math.sin(phase + Math.PI);
        // In VRM normalized bones (limbs point -Y, forward is -Z):
        // +X rotates limb FORWARD (-Z), -X rotates limb BACKWARD (+Z).
        const lKnee = -(0.08 + Math.max(0, Math.cos(phase - 0.35)) * 0.78);
        const rKnee = -(0.08 + Math.max(0, Math.cos(phase + Math.PI - 0.35)) * 0.78);
        const lFoot = Math.sin(phase - 0.5) * 0.22;
        const rFoot = Math.sin(phase + Math.PI - 0.5) * 0.22;

        return {
          ...base,
          hips: [-0.03, -lSwing * 0.07, lSwing * 0.035],
          spine: [-0.04, lSwing * 0.05, -lSwing * 0.02],
          chest: [-0.02, lSwing * 0.04, 0],
          // Opposite arm swings forward (+X = forward)
          leftUpperArm: [rSwing * 0.36, 0.04, 1.16],
          leftLowerArm: [0.22 + Math.max(0, rSwing) * 0.28, 0, 0.12],
          rightUpperArm: [lSwing * 0.36, -0.04, -1.16],
          rightLowerArm: [0.22 + Math.max(0, lSwing) * 0.28, 0, -0.12],
          // Legs: +X = thigh forward, -X = knee bend backward
          leftUpperLeg: [lSwing * 0.46, 0, 0.02],
          leftLowerLeg: [lKnee, 0, 0],
          leftFoot: [lFoot, 0, 0],
          rightUpperLeg: [rSwing * 0.46, 0, -0.02],
          rightLowerLeg: [rKnee, 0, 0],
          rightFoot: [rFoot, 0, 0],
        };
      }

      case "running": {
        const phase = t * 10.5;
        const lSwing = Math.sin(phase);
        const rSwing = Math.sin(phase + Math.PI);
        const lKnee = -(0.16 + Math.max(0, Math.cos(phase - 0.3)) * 1.1);
        const rKnee = -(0.16 + Math.max(0, Math.cos(phase + Math.PI - 0.3)) * 1.1);

        return {
          ...base,
          hips: [-0.1, -lSwing * 0.1, lSwing * 0.04],
          spine: [-0.12, lSwing * 0.08, 0],
          leftUpperArm: [rSwing * 0.72, 0, 1.05],
          leftLowerArm: [0.95, 0, 0.2],
          rightUpperArm: [lSwing * 0.72, 0, -1.05],
          rightLowerArm: [0.95, 0, -0.2],
          leftUpperLeg: [lSwing * 0.75, 0, 0.02],
          leftLowerLeg: [lKnee, 0, 0],
          leftFoot: [Math.sin(phase - 0.4) * 0.28, 0, 0],
          rightUpperLeg: [rSwing * 0.75, 0, -0.02],
          rightLowerLeg: [rKnee, 0, 0],
          rightFoot: [Math.sin(phase + Math.PI - 0.4) * 0.28, 0, 0],
        };
      }

      case "jumping": {
        const air = Math.max(0, Math.sin(st * Math.PI * 1.6));
        return {
          ...base,
          spine: [0.08 * air, 0, 0],
          leftUpperArm: [0.3 * air, 0, 1.1 - 0.95 * air],
          rightUpperArm: [0.3 * air, 0, -1.1 + 0.95 * air],
          leftUpperLeg: [0.35 * air, 0, 0.05],
          leftLowerLeg: [-0.6 * air, 0, 0],
          rightUpperLeg: [0.35 * air, 0, -0.05],
          rightLowerLeg: [-0.6 * air, 0, 0],
        };
      }

      case "sitting": {
        return {
          ...base,
          hips: [0.05, 0, 0],
          spine: [-0.06, 0, 0],
          head: [trackHead[0] + 0.03, trackHead[1], trackHead[2]],
          leftUpperArm: [0.22, 0.1, 1.1],
          leftLowerArm: [0.55, 0, 0.25],
          rightUpperArm: [0.22, -0.1, -1.1],
          rightLowerArm: [0.55, 0, -0.25],
          leftUpperLeg: [1.35, 0.08, 0.05],
          leftLowerLeg: [-1.35, 0, 0],
          rightUpperLeg: [1.35, -0.08, -0.05],
          rightLowerLeg: [-1.35, 0, 0],
        };
      }

      case "thinking": {
        return {
          ...base,
          head: [trackHead[0] - 0.06, trackHead[1] + 0.1, trackHead[2] + 0.12],
          spine: [0.03, -0.06, 0],
          rightUpperArm: [0.55, 0.2, -0.85],
          rightLowerArm: [1.25, 0, -0.4],
          leftUpperArm: [0.1, 0.1, 1.18],
          leftLowerArm: [0.25, 0, 0.25],
        };
      }

      case "talking": {
        const g1 = Math.sin(t * 4.2);
        const g2 = Math.sin(t * 3.1 + 1.1);
        return {
          ...base,
          spine: [base.spine[0] + 0.04, base.spine[1] + g2 * 0.04, base.spine[2]],
          chest: [base.chest[0] + 0.03, base.chest[1] + g1 * 0.05, base.chest[2]],
          head: [
            trackHead[0] + Math.sin(t * 3.2) * 0.05,
            trackHead[1] + Math.sin(t * 1.7) * 0.05,
            trackHead[2] + Math.sin(t * 2.1) * 0.04,
          ],
          // Expressive conversational hand & arm gestures in front of chest
          leftUpperArm: [0.34 + g1 * 0.14, 0.26, 0.84 - g1 * 0.08],
          leftLowerArm: [1.12 + g1 * 0.22, -0.18 + g2 * 0.12, 0.28],
          leftHand: [g1 * 0.18, g2 * 0.22, 0.14 + g1 * 0.15],
          rightUpperArm: [0.36 + g2 * 0.14, -0.26, -0.84 + g2 * 0.08],
          rightLowerArm: [1.15 + g2 * 0.22, 0.18 - g1 * 0.12, -0.28],
          rightHand: [g2 * 0.18, -g1 * 0.22, -0.14 - g2 * 0.15],
        };
      }

      case "dancing": {
        const beat = Math.sin(t * 6.0);
        const half = Math.sin(t * 3.0);
        return {
          ...base,
          hips: [0, half * 0.22, beat * 0.08],
          spine: [0.04, -half * 0.15, -beat * 0.06],
          head: [Math.sin(t * 6) * 0.08, half * 0.12, beat * 0.1],
          leftUpperArm: [-0.3 + beat * 0.35, 0, 0.7 + half * 0.3],
          leftLowerArm: [-0.7, 0, 0.3],
          rightUpperArm: [-0.3 - beat * 0.35, 0, -0.7 + half * 0.3],
          rightLowerArm: [-0.7, 0, -0.3],
          leftUpperLeg: [beat * 0.15, 0, 0.04],
          leftLowerLeg: [Math.max(0, -beat) * 0.25, 0, 0],
          rightUpperLeg: [-beat * 0.15, 0, -0.04],
          rightLowerLeg: [Math.max(0, beat) * 0.25, 0, 0],
        };
      }

      case "reacting": {
        return {
          ...base,
          head: [trackHead[0] - 0.08, trackHead[1], trackHead[2] + 0.1],
          spine: [-0.08, 0, 0],
          leftUpperArm: [-0.25, 0.2, 0.85],
          leftLowerArm: [-0.8, 0, 0.3],
          rightUpperArm: [-0.25, -0.2, -0.85],
          rightLowerArm: [-0.8, 0, -0.3],
        };
      }

      case "peeking": {
        const sway = Math.sin(t * 2.5) * 0.03;
        return {
          ...base,
          hips: [0.02, 0, 0.06],
          spine: [0.04, 0, 0.12 + sway],
          chest: [0.04, 0, 0.12 + sway],
          head: [trackHead[0] + 0.04, trackHead[1], 0.18 + sway],
          leftUpperArm: [0.28, 0.22, 0.95],
          leftLowerArm: [1.15, 0, 0.32],
          rightUpperArm: [0.28, -0.22, -0.95],
          rightLowerArm: [1.15, 0, -0.32],
        };
      }

      case "wakingUp": {
        // Yawn & stretch: stand up, arch back gently, stretch arms overhead, tilt head
        const stretch = Math.sin(Math.min(1, st / 2.0) * Math.PI);
        return {
          ...base,
          hips: [0.02, 0, 0],
          spine: [-0.14 * stretch, 0, 0],
          chest: [-0.12 * stretch, 0, 0],
          head: [0.22 * stretch, 0, 0.08 * Math.sin(st * 2.5)],
          leftUpperArm: [0.35 * stretch, 0.2, 1.15 - 1.75 * stretch],
          leftLowerArm: [0.45 * stretch, 0, 0.2],
          rightUpperArm: [0.35 * stretch, -0.2, -1.15 + 1.75 * stretch],
          rightLowerArm: [0.45 * stretch, 0, -0.2],
          leftUpperLeg: [Math.max(0, 1 - st / 0.8) * 1.1, 0, 0.02],
          leftLowerLeg: [-Math.max(0, 1 - st / 0.8) * 1.1, 0, 0],
          rightUpperLeg: [Math.max(0, 1 - st / 0.8) * 1.1, 0, -0.02],
          rightLowerLeg: [-Math.max(0, 1 - st / 0.8) * 1.1, 0, 0],
        };
      }

      case "headHurt": {
        const wince = Math.sin(t * 14) * 0.07;
        return {
          ...base,
          hips: [0.04, 0, 0],
          spine: [-0.14, 0, wince * 0.5],
          chest: [-0.1, 0, 0],
          head: [-0.24, wince * 1.4, 0.16 + wince],
          // Both hands reach up to hold her bonked head
          leftUpperArm: [0.95, 0.35, 0.45],
          leftLowerArm: [1.65, -0.2, 0.4],
          rightUpperArm: [0.95, -0.35, -0.45],
          rightLowerArm: [1.65, 0.2, -0.4],
          leftUpperLeg: [0.16, 0, 0.04],
          leftLowerLeg: [-0.28, 0, 0],
          rightUpperLeg: [0.16, 0, -0.04],
          rightLowerLeg: [-0.28, 0, 0],
        };
      }

      case "idle":
      default:
        return base;
    }
  }
}
