import React, { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as THREE from "three";
import { ExpressionController } from "./ExpressionController";
import { CharacterAnimator } from "./CharacterAnimator";
import { LipSyncController } from "./LipSyncController";
import type { CompanionDiagnostics } from "./types";

interface VRMCharacterProps {
  modelUrl: string;
  expressionController: ExpressionController;
  animator: CharacterAnimator;
  lipSyncController: LipSyncController;
  facingY: number;
  reducedMotion: boolean;
  isPaused: boolean;
  onLoaded: (diagnostics: Partial<CompanionDiagnostics>) => void;
  onError: (message: string) => void;
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of materials) {
        const record = mat as unknown as Record<string, unknown>;
        for (const value of Object.values(record)) {
          if (value && typeof (value as THREE.Texture).dispose === "function") {
            (value as THREE.Texture).dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

export const VRMCharacter: React.FC<VRMCharacterProps> = ({
  modelUrl,
  expressionController,
  animator,
  lipSyncController,
  facingY,
  reducedMotion,
  isPaused,
  onLoaded,
  onError,
}) => {
  const { scene, gl, camera } = useThree();
  const vrmRef = useRef<VRM | null>(null);
  const loadedUrlRef = useRef<string | null>(null);
  const onLoadedRef = useRef(onLoaded);
  const onErrorRef = useRef(onError);
  onLoadedRef.current = onLoaded;
  onErrorRef.current = onError;
  const globalPointerRef = useRef(new THREE.Vector2(0, 0));
  const camRightVec = useRef(new THREE.Vector3());
  const localRightVec = useRef(new THREE.Vector3());
  const invSceneQuat = useRef(new THREE.Quaternion());
  const adjustedGaze = useRef(new THREE.Vector2(0, 0));

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      const faceX = rect.left + rect.width * 0.5;
      const faceY = rect.top + rect.height * 0.28;
      const nx = THREE.MathUtils.clamp((e.clientX - faceX) / (window.innerWidth * 0.32), -1, 1);
      const ny = THREE.MathUtils.clamp((faceY - e.clientY) / (window.innerHeight * 0.32), -1, 1);
      globalPointerRef.current.set(nx, ny);
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [gl]);

  useEffect(() => {
    if (loadedUrlRef.current === modelUrl && vrmRef.current) {
      return;
    }

    let cancelled = false;
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    loader.load(
      modelUrl,
      (gltf) => {
        if (cancelled) {
          disposeObject3D(gltf.scene);
          return;
        }

        const vrm = gltf.userData.vrm as VRM | undefined;
        if (!vrm) {
          onErrorRef.current("Invalid VRM model data.");
          return;
        }

        // Optimize VRM 0.x & 1.0 meshes and rotate VRM 0.x to face camera (+Z)
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.combineSkeletons(gltf.scene);
        if (vrm.meta?.metaVersion === "0") {
          VRMUtils.rotateVRM0(vrm);
        }

        vrm.scene.traverse((obj) => {
          obj.frustumCulled = false;
        });

        vrm.scene.position.set(0, -0.85, 0);
        vrm.scene.rotation.y = facingY;

        if (vrmRef.current) {
          scene.remove(vrmRef.current.scene);
          disposeObject3D(vrmRef.current.scene);
        }

        scene.add(vrm.scene);
        vrmRef.current = vrm;
        loadedUrlRef.current = modelUrl;

        const availableExpressions = expressionController.attach(vrm);
        const availableHumanBones = animator.attach(vrm);
        animator.setState("waving", { force: true, durationSeconds: 2.0, returnTo: "idle" });
        expressionController.setEmotion("happy");

        onLoadedRef.current({
          vrmVersion: vrm.meta?.metaVersion === "0" ? "VRM 0.x" : "VRM 1.0",
          availableExpressions,
          availableHumanBones,
          hasEmbeddedAnimations: (gltf.animations?.length ?? 0) > 0,
        });
      },
      undefined,
      (err) => {
        if (cancelled) return;
        console.error("Failed to load VRM:", err);
        onErrorRef.current("Could not load 3D companion model.");
      }
    );

    return () => {
      cancelled = true;
      if (vrmRef.current) {
        expressionController.detach();
        animator.detach();
        scene.remove(vrmRef.current.scene);
        disposeObject3D(vrmRef.current.scene);
        vrmRef.current = null;
        loadedUrlRef.current = null;
      }
    };
  }, [modelUrl, scene, expressionController, animator]);

  useFrame((_, delta) => {
    const vrm = vrmRef.current;
    if (!vrm || isPaused) return;

    const effectiveDelta = Math.min(delta, 0.05);

    const isTalking = animator.getState() === "talking";
    const targetFacingY = isTalking ? 0 : facingY;

    // Smoothly rotate toward target facing direction (face front when talking)
    vrm.scene.rotation.y = THREE.MathUtils.lerp(
      vrm.scene.rotation.y,
      targetFacingY,
      1 - Math.exp(-6 * effectiveDelta)
    );

    if (isTalking) {
      // Face straight ahead at the visitor while talking; pause cursor tracking
      adjustedGaze.current.set(0, 0);
    } else {
      // Global cursor eye & head tracking (360° camera-aware so back/side views never invert left/right)
      const rawGaze = globalPointerRef.current;
      camRightVec.current.set(1, 0, 0).applyQuaternion(camera.quaternion);
      invSceneQuat.current.copy(vrm.scene.quaternion).invert();
      localRightVec.current.copy(camRightVec.current).applyQuaternion(invSceneQuat.current);
      // In VRM local space (-Z forward), screen-right corresponds to -X; dot with (-1, 0, 0)
      const yawSign = -localRightVec.current.x;
      adjustedGaze.current.set(
        THREE.MathUtils.clamp(rawGaze.x * yawSign, -1, 1),
        rawGaze.y
      );
    }

    expressionController.setGaze(adjustedGaze.current.x, adjustedGaze.current.y);
    lipSyncController.update(effectiveDelta, reducedMotion);
    expressionController.update(effectiveDelta, reducedMotion);
    animator.update(effectiveDelta, reducedMotion, adjustedGaze.current);
    vrm.update(effectiveDelta);
  });

  return null;
};
