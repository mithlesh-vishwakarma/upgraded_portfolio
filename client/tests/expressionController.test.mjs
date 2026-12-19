import test from "node:test";
import assert from "node:assert/strict";
import { ExpressionController } from "../src/character/ExpressionController.ts";

/**
 * Matches the actual VRM 0.0 -> @pixiv/three-vrm expressionManager map
 * inspected directly from client/public/models/TufrillaVRM.vrm.
 */
function createMockVrm() {
  const names = [
    "neutral",
    "aa",
    "ih",
    "ou",
    "ee",
    "oh",
    "blink",
    "blinkLeft",
    "blinkRight",
    "happy",
    "angry",
    "sad",
    "relaxed",
    "lookUp",
    "lookDown",
    "lookLeft",
    "lookRight",
    "Brows up",
    "Brows down",
  ];
  const values = new Map(names.map((n) => [n, 0]));
  const expressionMap = Object.fromEntries(names.map((n) => [n, {}]));
  return {
    values,
    expressionManager: {
      expressionMap,
      setValue(name, v) {
        values.set(name, v);
      },
      getValue(name) {
        return values.get(name) ?? 0;
      },
    },
    lookAt: {
      applier: {
        lastYaw: 0,
        lastPitch: 0,
        applyYawPitch(yaw, pitch) {
          this.lastYaw = yaw;
          this.lastPitch = pitch;
        },
      },
    },
  };
}

function advance(ctrl, seconds, reducedMotion = false) {
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    ctrl.update(0.05, reducedMotion);
  }
}

test("All 13 emotions attach to real Tufrilla VRM expressions and transition smoothly", () => {
  const vrm = createMockVrm();
  const ctrl = new ExpressionController();
  const attached = ctrl.attach(vrm);
  assert.ok(attached.includes("happy"));
  assert.ok(attached.includes("Brows up"));
  assert.ok(attached.includes("oh"));

  const emotions = [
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
    "blinking",
    "talking",
  ];

  for (const emotion of emotions) {
    ctrl.setEmotion(emotion);
    advance(ctrl, 0.8, true);
    assert.equal(ctrl.getEmotion(), emotion);
  }

  // Verify specific key emotions drive expected real blendshapes
  ctrl.setEmotion("happy");
  advance(ctrl, 0.8, true);
  assert.ok(vrm.values.get("happy") > 0.7);
  assert.ok(vrm.values.get("relaxed") > 0.2);

  ctrl.setEmotion("excited");
  advance(ctrl, 0.8, true);
  assert.ok(vrm.values.get("happy") > 0.9);
  assert.ok(vrm.values.get("Brows up") > 0.5);

  ctrl.setEmotion("surprised");
  advance(ctrl, 0.8, true);
  assert.ok(vrm.values.get("Brows up") > 0.8);
  assert.ok(vrm.values.get("oh") > 0.3, "surprised should blend the 'oh' mouth shape");

  ctrl.setEmotion("laughing");
  advance(ctrl, 0.8, true);
  assert.ok(vrm.values.get("happy") > 0.95);
  assert.ok(vrm.values.get("blink") > 0.5);

  ctrl.setEmotion("thinking");
  advance(ctrl, 0.8, true);
  assert.ok(vrm.values.get("Brows down") > 0.3);
  assert.ok(vrm.values.get("lookUp") > 0.4);
});

test("Expression intensity scaling and resetExpression work cleanly", () => {
  const vrm = createMockVrm();
  const ctrl = new ExpressionController();
  ctrl.attach(vrm);

  ctrl.setEmotion("happy", 0.5);
  advance(ctrl, 0.8, true);
  assert.ok(vrm.values.get("happy") > 0.3 && vrm.values.get("happy") < 0.5);

  ctrl.resetExpression();
  advance(ctrl, 0.8, true);
  assert.equal(ctrl.getEmotion(), "neutral");
  assert.ok(vrm.values.get("happy") < 0.01);
  assert.ok(vrm.values.get("oh") < 0.01);
});

test("Eye gaze updates look expressions without double-driving missing eye bones", () => {
  const vrm = createMockVrm();
  const ctrl = new ExpressionController();
  ctrl.attach(vrm);

  ctrl.setGaze(1, 0.5);
  advance(ctrl, 0.8, true);
  // Tufrilla has no leftEye/rightEye humanBones, so lookAt applier should not double-drive
  assert.equal(vrm.lookAt.applier.lastYaw, 0);
  assert.ok(vrm.values.get("lookRight") > 0.6);
  assert.ok(vrm.values.get("lookUp") > 0.3);

  // When a model DOES have eye bones, lookAt applier should be driven
  const boneVrm = createMockVrm();
  boneVrm.humanoid = { humanBones: { leftEye: {}, rightEye: {} } };
  const ctrl2 = new ExpressionController();
  ctrl2.attach(boneVrm);
  ctrl2.setGaze(1, 0.5);
  advance(ctrl2, 0.8, true);
  assert.ok(boneVrm.lookAt.applier.lastYaw > 10);
});

test("Automatic blinking triggers over time when reducedMotion is false", () => {
  const vrm = createMockVrm();
  const ctrl = new ExpressionController();
  ctrl.attach(vrm);

  let maxBlink = 0;
  for (let i = 0; i < 160; i++) {
    ctrl.update(0.05, false);
    const b = vrm.values.get("blink") ?? 0;
    if (b > maxBlink) maxBlink = b;
  }
  assert.ok(maxBlink > 0.5, `expected auto-blink peak > 0.5, got ${maxBlink}`);
});
