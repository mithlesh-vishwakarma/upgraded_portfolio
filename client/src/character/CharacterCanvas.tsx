import React, { useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { VRMCharacter } from "./VRMCharacter";
import type { ExpressionController } from "./ExpressionController";
import type { CharacterAnimator } from "./CharacterAnimator";
import type { LipSyncController } from "./LipSyncController";
import type { CompanionDiagnostics } from "./types";

export type CameraViewAngle = "front" | "left" | "back" | "right";

const CAMERA_POSITIONS: Record<CameraViewAngle, [number, number, number]> = {
  front: [0, 0.05, -3.85],
  left: [-3.85, 0.05, 0],
  back: [0, 0.05, 3.85],
  right: [3.85, 0.05, 0],
};

interface CameraRigProps {
  viewAngle: CameraViewAngle;
  viewTrigger: number;
}

const CameraRig: React.FC<CameraRigProps> = ({ viewAngle, viewTrigger }) => {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    const pos = CAMERA_POSITIONS[viewAngle];
    camera.position.set(pos[0], pos[1], pos[2]);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, -0.05, 0);
      controlsRef.current.update();
    }
  }, [viewAngle, viewTrigger, camera]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      enableZoom={true}
      minDistance={1.35}
      maxDistance={5.5}
      minPolarAngle={Math.PI / 5}
      maxPolarAngle={Math.PI / 1.75}
      target={[0, -0.05, 0]}
    />
  );
};

interface CharacterCanvasProps {
  modelUrl: string;
  expressionController: ExpressionController;
  animator: CharacterAnimator;
  lipSyncController: LipSyncController;
  facingY: number;
  viewAngle: CameraViewAngle;
  viewTrigger: number;
  reducedMotion: boolean;
  onLoaded: (diagnostics: Partial<CompanionDiagnostics>) => void;
  onError: (message: string) => void;
  onDoubleClick?: () => void;
  onInteract?: () => void;
}

function detectWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") || canvas.getContext("webgl"))
    );
  } catch {
    return false;
  }
}

export const CharacterCanvas: React.FC<CharacterCanvasProps> = ({
  modelUrl,
  expressionController,
  animator,
  lipSyncController,
  facingY,
  viewAngle,
  viewTrigger,
  reducedMotion,
  onLoaded,
  onError,
  onDoubleClick,
  onInteract,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const [webglSupported] = useState<boolean>(() => detectWebGL());
  const [isVisible, setIsVisible] = useState(true);
  const [isTabHidden, setIsTabHidden] = useState(false);

  useEffect(() => {
    const handleVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!webglSupported) {
    return (
      <button
        type="button"
        onClick={onInteract ?? onDoubleClick}
        className="w-full h-full flex flex-col items-center justify-center rounded-2xl bg-slate-900/90 border border-yellow-500/30 p-4 text-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-yellow-400"
        aria-label="Open Tufrilla chat (3D view unavailable)"
      >
        <div className="w-14 h-14 rounded-full bg-yellow-400/20 border border-yellow-400/50 flex items-center justify-center text-yellow-400 font-bold text-xl mb-2">
          T
        </div>
        <p className="text-xs font-semibold text-white">Tufrilla Companion</p>
        <p className="text-[11px] text-gray-400 mt-1">
          3D view unavailable (WebGL disabled). Click to chat!
        </p>
      </button>
    );
  }

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      aria-label="Tufrilla 3D companion. Click or press Enter to toggle chat."
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onInteract?.();
        }
      }}
      onPointerDown={(e) => {
        pointerDownPos.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        if (!pointerDownPos.current || !onInteract) return;
        const dist = Math.hypot(
          e.clientX - pointerDownPos.current.x,
          e.clientY - pointerDownPos.current.y
        );
        pointerDownPos.current = null;
        if (dist < 6) {
          onInteract();
        }
      }}
      onDoubleClick={onDoubleClick}
      className="w-full h-full cursor-grab active:cursor-grabbing select-none rounded-2xl focus:outline-none focus:ring-2 focus:ring-yellow-400/70"
      title="Drag to rotate 360°, scroll to zoom, click to chat"
    >
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 0.05, -3.85], fov: 36, near: 0.1, far: 30 }}
        gl={{
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
        }}
        style={{ background: "transparent" }}
      >
        <ambientLight intensity={1.0} />
        <directionalLight position={[1.5, 2.5, -2.5]} intensity={1.35} />
        <directionalLight position={[-1.5, 1.4, 2.2]} intensity={0.65} color="#fde047" />
        <CameraRig viewAngle={viewAngle} viewTrigger={viewTrigger} />
        <VRMCharacter
          modelUrl={modelUrl}
          expressionController={expressionController}
          animator={animator}
          lipSyncController={lipSyncController}
          facingY={facingY}
          reducedMotion={reducedMotion}
          isPaused={!isVisible || isTabHidden}
          onLoaded={onLoaded}
          onError={onError}
        />
      </Canvas>
    </div>
  );
};
