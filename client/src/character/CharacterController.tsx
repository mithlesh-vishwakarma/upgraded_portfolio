import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { MessageCircle, Move, X } from "lucide-react";
import { useCharacter } from "./CharacterProvider";
import { CharacterChat } from "./CharacterChat";
import type { EntranceMode } from "./MovementController";

const LazyCharacterCanvas = lazy(() =>
  import("./CharacterCanvas").then((mod) => ({ default: mod.CharacterCanvas }))
);

const MODEL_URL = "/models/TufrillaVRM.vrm";

interface ScreenPos {
  left: number;
  top: number;
}

const CHAR_WIDTH = 224;
const CHAR_HEIGHT = 340;
const WALK_SPEED_PX_PER_SEC = 125;

function clampScreenPos(left: number, top: number): ScreenPos {
  if (typeof window === "undefined") return { left, top };
  return {
    left: Math.max(8, Math.min(window.innerWidth - CHAR_WIDTH - 8, left)),
    top: Math.max(80, Math.min(window.innerHeight - CHAR_HEIGHT - 8, top)),
  };
}

function getEntrancePoints(mode: EntranceMode): {
  start: ScreenPos;
  end: ScreenPos;
  walkFacingY: number;
  restFacingY: number;
} {
  const w = typeof window !== "undefined" ? window.innerWidth : 1280;
  const h = typeof window !== "undefined" ? window.innerHeight : 800;

  if (mode === "behind-profile" && typeof document !== "undefined") {
    const el = document.getElementById("hero-profile-anchor");
    if (el) {
      const rect = el.getBoundingClientRect();
      const endPos = clampScreenPos(rect.right - 48, rect.top - 24);
      return {
        start: { left: rect.left + 20, top: endPos.top },
        end: endPos,
        walkFacingY: 1.2,
        restFacingY: -0.15,
      };
    }
  }

  switch (mode) {
    case "left-full":
      return {
        start: { left: -CHAR_WIDTH, top: h - CHAR_HEIGHT - 16 },
        end: clampScreenPos(24, h - CHAR_HEIGHT - 16),
        walkFacingY: Math.PI / 2,
        restFacingY: 0.2,
      };
    case "left-peek":
      return {
        start: { left: -CHAR_WIDTH, top: h - CHAR_HEIGHT - 48 },
        end: { left: -36, top: Math.max(80, h - CHAR_HEIGHT - 48) },
        walkFacingY: Math.PI / 2,
        restFacingY: 0.25,
      };
    case "right-peek":
      return {
        start: { left: w + 20, top: h - CHAR_HEIGHT - 48 },
        end: { left: w - CHAR_WIDTH + 36, top: Math.max(80, h - CHAR_HEIGHT - 48) },
        walkFacingY: -Math.PI / 2,
        restFacingY: -0.25,
      };
    case "bottom-pop":
      return {
        start: { left: w / 2 - CHAR_WIDTH / 2, top: h + 20 },
        end: clampScreenPos(w / 2 - CHAR_WIDTH / 2, h - CHAR_HEIGHT - 16),
        walkFacingY: 0,
        restFacingY: 0,
      };
    case "right-full":
    default:
      return {
        start: { left: w + 20, top: h - CHAR_HEIGHT - 16 },
        end: clampScreenPos(w - CHAR_WIDTH - 28, h - CHAR_HEIGHT - 16),
        walkFacingY: -Math.PI / 2,
        restFacingY: -0.2,
      };
  }
}

export const CharacterController: React.FC = () => {
  const {
    isEnabled,
    isSummoned,
    entranceMode,
    summonTufrilla,
    isChatOpen,
    setIsChatOpen,
    isLoadingModel,
    modelError,
    isListening,
    isThinking,
    isSpeaking,
    reducedMotion,
    expressionController,
    animator,
    lipSyncController,
    handleModelLoaded,
    handleModelError,
    triggerReaction,
  } = useCharacter();

  const [pos, setPos] = useState<ScreenPos>({ left: 800, top: 400 });
  const [facingY, setFacingY] = useState(-0.2);
  const [isWalking, setIsWalking] = useState(false);
  const [walkDurationMs, setWalkDurationMs] = useState(1400);
  const posRef = useRef(pos);
  posRef.current = pos;
  const draggingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
  }>({ active: false, startX: 0, startY: 0, origLeft: 0, origTop: 0 });

  // Smooth walking entrance whenever Tufrilla is summoned
  useEffect(() => {
    if (!isSummoned) return;
    const { start, end, walkFacingY, restFacingY } = getEntrancePoints(entranceMode);
    const dist = Math.hypot(end.left - start.left, end.top - start.top);
    const durMs = Math.max(900, Math.min(2400, Math.round((dist / WALK_SPEED_PX_PER_SEC) * 1000)));

    setWalkDurationMs(durMs);
    setIsWalking(true);
    setPos(start);
    setFacingY(walkFacingY);
    animator.setState("walking", {
      force: true,
      durationSeconds: durMs / 1000,
      returnTo: "idle",
    });

    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setPos(end);
      });
    });

    const turnTimer = window.setTimeout(() => {
      setFacingY(restFacingY);
      setIsWalking(false);
    }, durMs + 50);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(turnTimer);
    };
  }, [isSummoned, entranceMode, animator]);

  // Autonomous lively behavior: randomly walk around screen, dance, jump, or wave
  useEffect(() => {
    if (!isSummoned || reducedMotion) return;

    let actionTimer: number | null = null;
    let settleTimer: number | null = null;

    const scheduleNext = () => {
      const delay = 4500 + Math.random() * 4000;
      actionTimer = window.setTimeout(() => {
        if (
          draggingRef.current.active ||
          isThinking ||
          isListening ||
          isSpeaking
        ) {
          scheduleNext();
          return;
        }

        const roll = Math.random();
        if (roll < 0.45) {
          // Walk at a natural stride-matched speed (125 px/s) to a nearby spot
          const cur = posRef.current;
          const angle = Math.random() * Math.PI * 2;
          const stepDist = 140 + Math.random() * 180;
          const next = clampScreenPos(
            cur.left + Math.cos(angle) * stepDist,
            cur.top + Math.sin(angle) * stepDist * 0.45
          );
          const dx = next.left - cur.left;
          const dy = next.top - cur.top;
          const actualDist = Math.hypot(dx, dy);

          if (actualDist > 30) {
            const durMs = Math.max(1100, Math.min(3200, Math.round((actualDist / WALK_SPEED_PX_PER_SEC) * 1000)));
            const walkYaw = dx >= 0 ? Math.PI * 0.44 : -Math.PI * 0.44;

            setWalkDurationMs(durMs);
            setIsWalking(true);
            setFacingY(walkYaw);
            expressionController.setEmotion("happy");
            animator.setState("walking", {
              force: true,
              durationSeconds: durMs / 1000,
              returnTo: "idle",
            });
            setPos(next);

            settleTimer = window.setTimeout(() => {
              setFacingY(next.left < window.innerWidth / 2 ? 0.15 : -0.15);
              setIsWalking(false);
            }, durMs + 50);
          }
        } else if (roll < 0.68) {
          // Random dance
          expressionController.setEmotion("laughing");
          animator.setState("dancing", {
            force: true,
            durationSeconds: 2.8,
            returnTo: "idle",
          });
        } else if (roll < 0.86) {
          // Random jump
          expressionController.setEmotion("excited");
          animator.setState("jumping", {
            force: true,
            durationSeconds: 1.3,
            returnTo: "idle",
          });
        } else {
          // Friendly wave
          expressionController.setEmotion("happy");
          animator.setState("waving", {
            force: true,
            durationSeconds: 2.0,
            returnTo: "idle",
          });
        }

        scheduleNext();
      }, delay);
    };

    scheduleNext();

    return () => {
      if (actionTimer) window.clearTimeout(actionTimer);
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, [
    isSummoned,
    reducedMotion,
    isThinking,
    isListening,
    isSpeaking,
    animator,
    expressionController,
  ]);

  // Keep within viewport on window resize
  useEffect(() => {
    if (!isSummoned) return;
    const onResize = () => setPos((p) => clampScreenPos(p.left, p.top));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isSummoned]);

  // Drag-anywhere handlers
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current.active) return;
      const dx = e.clientX - draggingRef.current.startX;
      const dy = e.clientY - draggingRef.current.startY;
      setPos(
        clampScreenPos(
          draggingRef.current.origLeft + dx,
          draggingRef.current.origTop + dy
        )
      );
    };

    const onPointerUp = () => {
      draggingRef.current.active = false;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  if (!isEnabled) return null;

  return (
    <>
      {/* Fixed Bottom-Right Chat Panel & Button */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 pointer-events-none">
        <CharacterChat />

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!isSummoned) summonTufrilla();
              setIsChatOpen(!isChatOpen);
              triggerReaction("happy", "waving", 1.5);
            }}
            className="px-3.5 py-2 rounded-full bg-gray-900/90 backdrop-blur-md border border-yellow-400/40 text-white hover:border-yellow-400 shadow-xl transition-all flex items-center gap-1.5 text-xs font-semibold"
            aria-label={isChatOpen ? "Close Tufrilla chat" : "Chat with Tufrilla"}
          >
            {isChatOpen ? (
              <>
                <X className="w-3.5 h-3.5 text-yellow-400" />
                <span>Close</span>
              </>
            ) : (
              <>
                <MessageCircle className="w-3.5 h-3.5 text-yellow-400" />
                <span>Chat</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Movable Full-Body 3D Character */}
      {isSummoned && (
        <div
          className={`group fixed z-40 pointer-events-none flex flex-col items-center ${
            isWalking ? "transition-all ease-linear" : ""
          }`}
          style={{
            left: `${pos.left}px`,
            top: `${pos.top}px`,
            transitionDuration: isWalking ? `${walkDurationMs}ms` : undefined,
          }}
        >
          {/* Full-Body Character Viewport (mouse-rotatable 360°) */}
          <div className="pointer-events-auto relative w-44 h-64 sm:w-52 sm:h-80 md:w-60 md:h-96">
            {/* Status Pill */}
            {(isListening || isThinking || isSpeaking) && (
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full bg-gray-950/90 border border-yellow-400/40 text-[10px] font-semibold text-yellow-300 whitespace-nowrap shadow">
                {isListening ? "Listening…" : isThinking ? "Thinking…" : "Speaking…"}
              </div>
            )}

            {/* Loading Indicator */}
            {isLoadingModel && !modelError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-gray-900/60 backdrop-blur-sm border border-white/10">
                <div className="w-7 h-7 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin mb-1.5" />
                <span className="text-[10px] text-gray-300">Loading Tufrilla…</span>
              </div>
            )}

            {/* Error Fallback */}
            {modelError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-gray-900/85 border border-red-500/30 p-3 text-center">
                <span className="text-[11px] text-red-300 font-medium">{modelError}</span>
                <span className="text-[10px] text-gray-400 mt-1">Chat still works!</span>
              </div>
            )}

            {/* Lazy-Loaded R3F VRM Canvas */}
            <Suspense fallback={null}>
              <LazyCharacterCanvas
                modelUrl={MODEL_URL}
                expressionController={expressionController}
                animator={animator}
                lipSyncController={lipSyncController}
                facingY={facingY}
                viewAngle="front"
                viewTrigger={0}
                reducedMotion={reducedMotion}
                onLoaded={handleModelLoaded}
                onError={handleModelError}
                onInteract={() => {
                  const reactions = [
                    { emotion: "excited" as const, anim: "jumping" as const, dur: 1.3 },
                    { emotion: "happy" as const, anim: "waving" as const, dur: 1.8 },
                    { emotion: "laughing" as const, anim: "dancing" as const, dur: 2.5 },
                  ];
                  const pick = reactions[Math.floor(Math.random() * reactions.length)];
                  triggerReaction(pick.emotion, pick.anim, pick.dur);
                }}
              />
            </Suspense>
          </div>

          {/* Small Drag Icon (hidden until hover) */}
          <div className="pointer-events-auto -mt-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                draggingRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origLeft: pos.left,
                  origTop: pos.top,
                };
              }}
              className="p-1 rounded-full bg-gray-900/80 backdrop-blur-md border border-white/15 text-gray-300 hover:text-yellow-400 hover:border-yellow-400/50 shadow cursor-grab active:cursor-grabbing transition-colors"
              title="Drag to move Tufrilla"
              aria-label="Move Tufrilla"
            >
              <Move className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
