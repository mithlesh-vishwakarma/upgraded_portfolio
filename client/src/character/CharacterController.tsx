import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles, X } from "lucide-react";
import { useCharacter } from "./CharacterProvider";
import { CharacterVoiceControls } from "./CharacterVoiceControls";
import type { EntranceMode } from "./MovementController";

const LazyCharacterCanvas = lazy(() =>
  import("./CharacterCanvas").then((mod) => ({ default: mod.CharacterCanvas }))
);

const MODEL_URL = "/models/TufrillaVRM.vrm";

interface PagePos {
  left: number;
  top: number;
}

const CHAR_WIDTH = 224;
const CHAR_HEIGHT = 340;
const WALK_SPEED_PX_PER_SEC = 105;
const IDLE_SLEEP_MS = 15000;

function getPageBounds() {
  if (typeof window === "undefined") return { width: 1280, height: 800 };
  return {
    width: window.innerWidth,
    height: Math.max(window.innerHeight, document.documentElement.scrollHeight),
  };
}

function clampPagePos(left: number, top: number): PagePos {
  const { width, height } = getPageBounds();
  return {
    left: Math.max(-24, Math.min(width - CHAR_WIDTH + 24, left)),
    top: Math.max(-30, Math.min(height - CHAR_HEIGHT - 8, top)),
  };
}

function getEntrancePoints(mode: EntranceMode): {
  hidden: PagePos;
  peek: PagePos;
  end: PagePos;
  peekFacingY: number;
  walkFacingY: number;
  restFacingY: number;
} {
  const w = typeof window !== "undefined" ? window.innerWidth : 1280;
  const h = typeof window !== "undefined" ? window.innerHeight : 800;
  const scrollY = typeof window !== "undefined" ? window.scrollY : 0;

  if (mode === "behind-profile" && typeof document !== "undefined") {
    const el = document.getElementById("hero-profile-anchor");
    if (el) {
      const rect = el.getBoundingClientRect();
      const endPos = clampPagePos(rect.right - 48, rect.top + scrollY - 24);
      return {
        hidden: { left: rect.left - 20, top: endPos.top },
        peek: { left: rect.right - 130, top: endPos.top },
        end: endPos,
        peekFacingY: 0.25,
        walkFacingY: 1.2,
        restFacingY: -0.15,
      };
    }
  }

  switch (mode) {
    case "left-full":
    case "left-peek":
      return {
        hidden: { left: -CHAR_WIDTH, top: scrollY + h - CHAR_HEIGHT - 24 },
        peek: { left: -105, top: Math.max(80, scrollY + h - CHAR_HEIGHT - 24) },
        end:
          mode === "left-peek"
            ? { left: -32, top: Math.max(80, scrollY + h - CHAR_HEIGHT - 48) }
            : clampPagePos(24, scrollY + h - CHAR_HEIGHT - 16),
        peekFacingY: 0.32,
        walkFacingY: Math.PI * 0.44,
        restFacingY: 0.2,
      };
    case "bottom-pop":
      return {
        hidden: { left: w / 2 - CHAR_WIDTH / 2, top: scrollY + h + 40 },
        peek: { left: w / 2 - CHAR_WIDTH / 2, top: scrollY + h - 155 },
        end: clampPagePos(w / 2 - CHAR_WIDTH / 2, scrollY + h - CHAR_HEIGHT - 16),
        peekFacingY: 0,
        walkFacingY: 0,
        restFacingY: 0,
      };
    case "right-peek":
    case "right-full":
    default:
      return {
        hidden: { left: w + 20, top: scrollY + h - CHAR_HEIGHT - 24 },
        peek: { left: w - 120, top: Math.max(80, scrollY + h - CHAR_HEIGHT - 24) },
        end:
          mode === "right-peek"
            ? { left: w - CHAR_WIDTH + 32, top: Math.max(80, scrollY + h - CHAR_HEIGHT - 48) }
            : clampPagePos(w - CHAR_WIDTH - 28, scrollY + h - CHAR_HEIGHT - 16),
        peekFacingY: -0.32,
        walkFacingY: -Math.PI * 0.44,
        restFacingY: -0.2,
      };
  }
}

export const CharacterController: React.FC = () => {
  const {
    isEnabled,
    isSummoned,
    summonTufrilla,
    entranceMode,
    movementEnabled,
    isLoadingModel,
    modelError,
    isThinking,
    isListening,
    isSpeaking,
    messages,
    sendMessage,
    cancelPendingRequest,
    stopVoiceChat,
    interimTranscript,
    voiceError,
    reducedMotion,
    expressionController,
    animator,
    lipSyncController,
    handleModelLoaded,
    handleModelError,
    triggerReaction,
  } = useCharacter();

  const wrapperRef = useRef<HTMLDivElement>(null);
  const posRef = useRef<PagePos>({ left: 800, top: 400 });
  const [facingY, setFacingY] = useState(-0.2);
  const facingYRef = useRef(-0.2);
  const [isEntering, setIsEntering] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [walkDurationMs, setWalkDurationMs] = useState(1400);
  const [isSleeping, setIsSleeping] = useState(false);
  const [isBubbleOpen, setIsBubbleOpen] = useState(false);
  const [bubbleInput, setBubbleInput] = useState("");

  const cursorRef = useRef<{ x: number; y: number; hasMoved: boolean }>({
    x: 0,
    y: 0,
    hasMoved: false,
  });
  const isWalkingToCursorRef = useRef(false);
  const pendingFollowSinceRef = useRef<number | null>(null);
  const headBumpCooldownUntilRef = useRef<number>(0);
  const lastActivityRef = useRef<number>(performance.now());
  const isSleepingRef = useRef(false);
  const headerElRef = useRef<HTMLElement | null>(null);
  const headerBottomRef = useRef<number>(72);
  const bubbleInputRef = useRef<HTMLInputElement>(null);

  // Cache header bottom measurement instead of calling getBoundingClientRect() inside rAF
  useEffect(() => {
    const updateHeaderBottom = () => {
      const el = headerElRef.current ?? document.querySelector("header");
      headerElRef.current = el;
      headerBottomRef.current = el ? el.getBoundingClientRect().bottom : 72;
    };
    updateHeaderBottom();
    window.addEventListener("resize", updateHeaderBottom, { passive: true });
    return () => window.removeEventListener("resize", updateHeaderBottom);
  }, []);

  // Focus chat input when mini speech bubble opens
  useEffect(() => {
    if (isBubbleOpen) {
      bubbleInputRef.current?.focus();
    }
  }, [isBubbleOpen]);

  const applyDomPos = (next: PagePos) => {
    posRef.current = next;
    if (wrapperRef.current) {
      wrapperRef.current.style.left = `${next.left}px`;
      wrapperRef.current.style.top = `${next.top}px`;
    }
  };

  const wakeTimerRef = useRef<number | null>(null);

  const wakeUp = () => {
    lastActivityRef.current = performance.now();
    if (isSleepingRef.current) {
      isSleepingRef.current = false;
      setIsSleeping(false);
      // Yawn ("oh" mouth + sleepy eyes) while stretching up, then smile
      expressionController.setEmotion("sleepy");
      expressionController.setMouthVisemes({ oh: 0.78 });
      animator.setState("wakingUp", {
        force: true,
        durationSeconds: 2.2,
        returnTo: "idle",
      });
      if (wakeTimerRef.current) window.clearTimeout(wakeTimerRef.current);
      wakeTimerRef.current = window.setTimeout(() => {
        // Do not clobber active speech/lip-sync or thinking state
        if (animator.getState() === "talking" || animator.getState() === "thinking") return;
        expressionController.resetMouth();
        expressionController.setEmotion("happy");
      }, 1350);
    }
  };

  // Track global cursor in PAGE coordinates & wake up from sleep on movement
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      cursorRef.current = { x: e.pageX, y: e.pageY, hasMoved: true };
      lastActivityRef.current = performance.now();
      if (isSleepingRef.current) {
        wakeUp();
      }
    };
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      if (wakeTimerRef.current) window.clearTimeout(wakeTimerRef.current);
    };
  }, [animator, expressionController]);

  // Close mini speech bubble, cancel pending request & stop voice chat on Escape
  useEffect(() => {
    if (!isBubbleOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancelPendingRequest();
        stopVoiceChat();
        setIsBubbleOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isBubbleOpen, cancelPendingRequest, stopVoiceChat]);

  // 2-stage entrance: 1) Shyly peek from edge/profile pic -> 2) Walk out onto page
  useEffect(() => {
    if (!isSummoned) return;
    const { hidden, peek, end, peekFacingY, walkFacingY, restFacingY } =
      getEntrancePoints(entranceMode);

    lastActivityRef.current = performance.now();
    setIsEntering(true);
    setIsTransitioning(false);
    applyDomPos(hidden);
    facingYRef.current = peekFacingY;
    setFacingY(peekFacingY);
    expressionController.setEmotion("curious");
    animator.setState("peeking", {
      force: true,
      durationSeconds: 1.4,
      returnTo: "walking",
    });

    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setWalkDurationMs(550);
        setIsTransitioning(true);
        applyDomPos(peek);
      });
    });

    let turnTimer: number | null = null;
    const walkOutTimer = window.setTimeout(() => {
      const dist = Math.hypot(end.left - peek.left, end.top - peek.top);
      const durMs = Math.max(
        900,
        Math.min(2400, Math.round((dist / WALK_SPEED_PX_PER_SEC) * 1000))
      );

      setWalkDurationMs(durMs);
      setIsTransitioning(true);
      facingYRef.current = walkFacingY;
      setFacingY(walkFacingY);
      expressionController.setEmotion("happy");
      animator.setState("walking", {
        force: true,
        durationSeconds: durMs / 1000,
        returnTo: "waving",
      });
      applyDomPos(end);

      turnTimer = window.setTimeout(() => {
        facingYRef.current = restFacingY;
        setFacingY(restFacingY);
        setIsTransitioning(false);
        setIsEntering(false);
        lastActivityRef.current = performance.now();

        // Greet with a happy smile and right-hand wave on arrival (no text bubble)
        expressionController.setEmotion("happy");
        animator.setState("waving", {
          force: true,
          durationSeconds: 2.5,
          returnTo: "idle",
        });
      }, durMs + 50);
    }, 1450);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(walkOutTimer);
      if (turnTimer) window.clearTimeout(turnTimer);
    };
  }, [isSummoned, entranceMode, animator, expressionController]);

  // Smooth zero-rerender rAF cursor-following walk + idle sleep check
  useEffect(() => {
    if (!isSummoned || isEntering || reducedMotion) return;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const isBusy =
        isThinking ||
        isListening ||
        isSpeaking ||
        isBubbleOpen ||
        animator.getState() === "headHurt" ||
        animator.getState() === "wakingUp";

      // Idle sleep check after 15s of no cursor/click activity
      if (
        !isBusy &&
        !isSleepingRef.current &&
        !isWalkingToCursorRef.current &&
        now - lastActivityRef.current > IDLE_SLEEP_MS
      ) {
        isSleepingRef.current = true;
        setIsSleeping(true);
        expressionController.setEmotion("sleepy");
        animator.setState("sitting", { force: true });
      }

      if (
        movementEnabled &&
        cursorRef.current.hasMoved &&
        !isBusy &&
        !isSleepingRef.current
      ) {
        const cur = posRef.current;
        const desiredLeft = cursorRef.current.x - CHAR_WIDTH * 0.5;
        const desiredTop = cursorRef.current.y - CHAR_HEIGHT * 0.45;
        const target = clampPagePos(desiredLeft, desiredTop);

        const dx = target.left - cur.left;
        const dy = target.top - cur.top;
        const dist = Math.hypot(dx, dy);

        const startThreshold = isWalkingToCursorRef.current ? 18 : 95;

        if (dist > startThreshold) {
          if (!isWalkingToCursorRef.current) {
            if (pendingFollowSinceRef.current === null) {
              pendingFollowSinceRef.current = now;
            }
            if (now - pendingFollowSinceRef.current < 2000) {
              rafId = requestAnimationFrame(tick);
              return;
            }
            pendingFollowSinceRef.current = null;
            isWalkingToCursorRef.current = true;
            expressionController.setEmotion("happy");
            animator.setState("walking", { force: true });
          }

          const step = Math.min(dist, WALK_SPEED_PX_PER_SEC * dt);
          const nextLeft = cur.left + (dx / dist) * step;
          const nextTop = cur.top + (dy / dist) * step;

          const headerEl = headerElRef.current;
          if (!headerEl) {
            headerElRef.current = document.querySelector("header");
          }
          const headerBottom = headerBottomRef.current;
          const headScreenY = nextTop - window.scrollY + 34;

          if (dy < -0.5 && headScreenY <= headerBottom + 4 && now > headBumpCooldownUntilRef.current) {
            headBumpCooldownUntilRef.current = now + 3500;
            isWalkingToCursorRef.current = false;
            pendingFollowSinceRef.current = null;
            applyDomPos({
              left: nextLeft,
              top: nextTop + 16,
            });
            facingYRef.current = 0;
            setFacingY(0);
            expressionController.setEmotion("sad");
            animator.setState("headHurt", {
              force: true,
              durationSeconds: 2.4,
              returnTo: "idle",
            });
            rafId = requestAnimationFrame(tick);
            return;
          }

          applyDomPos({
            left: nextLeft,
            top: nextTop,
          });

          const nextYaw = dx >= 0 ? Math.PI * 0.44 : -Math.PI * 0.44;
          if (Math.abs(nextYaw - facingYRef.current) > 0.05) {
            facingYRef.current = nextYaw;
            setFacingY(nextYaw);
          }
        } else {
          pendingFollowSinceRef.current = null;
          if (isWalkingToCursorRef.current) {
            isWalkingToCursorRef.current = false;
            animator.setState("idle", { force: true });
            const restYaw = cur.left < window.innerWidth / 2 ? 0.15 : -0.15;
            facingYRef.current = restYaw;
            setFacingY(restYaw);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      isWalkingToCursorRef.current = false;
      pendingFollowSinceRef.current = null;
    };
  }, [
    isSummoned,
    isEntering,
    movementEnabled,
    reducedMotion,
    isThinking,
    isListening,
    isSpeaking,
    isBubbleOpen,
    animator,
    expressionController,
  ]);

  // Occasional playful jump/dance/wave when awake and standing near the cursor
  useEffect(() => {
    if (!isSummoned || isEntering || reducedMotion) return;

    let actionTimer: number | null = null;

    const scheduleNext = () => {
      const delay = 6500 + Math.random() * 5000;
      actionTimer = window.setTimeout(() => {
        if (
          !isWalkingToCursorRef.current &&
          !isSleepingRef.current &&
          !isBubbleOpen &&
          !isThinking &&
          !isListening &&
          !isSpeaking
        ) {
          const roll = Math.random();
          if (roll < 0.35) {
            expressionController.setEmotion("laughing");
            animator.setState("dancing", { force: true, durationSeconds: 2.6, returnTo: "idle" });
          } else if (roll < 0.7) {
            expressionController.setEmotion("excited");
            animator.setState("jumping", { force: true, durationSeconds: 1.3, returnTo: "idle" });
          } else {
            expressionController.setEmotion("happy");
            animator.setState("waving", { force: true, durationSeconds: 1.8, returnTo: "idle" });
          }
        }
        scheduleNext();
      }, delay);
    };

    scheduleNext();
    return () => {
      if (actionTimer) window.clearTimeout(actionTimer);
    };
  }, [
    isSummoned,
    isEntering,
    reducedMotion,
    isBubbleOpen,
    isThinking,
    isListening,
    isSpeaking,
    animator,
    expressionController,
  ]);

  // Keep within page bounds on resize
  useEffect(() => {
    if (!isSummoned) return;
    const onResize = () => applyDomPos(clampPagePos(posRef.current.left, posRef.current.top));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isSummoned]);

  if (!isEnabled) return null;

  // Lightweight opt-in launcher avoids auto-downloading the ~25 MB VRM on initial page load
  if (!isSummoned) {
    return (
      <button
        type="button"
        onClick={() => {
          summonTufrilla();
          setIsBubbleOpen(true);
        }}
        className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-gray-900/95 hover:bg-gray-800 border border-yellow-400/50 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:ring-offset-slate-950"
        aria-label="Launch Tufrilla AI companion"
      >
        <Bot className="w-4 h-4 text-yellow-400" />
        <span>Ask Tufrilla</span>
      </button>
    );
  }

  const latestAssistantMsg = [...messages]
    .reverse()
    .find((m) => m.role === "assistant")?.text;

  const handleBubbleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bubbleInput.trim()) return;
    const text = bubbleInput;
    setBubbleInput("");
    lastActivityRef.current = performance.now();
    // sendMessage automatically interrupts any previous in-flight request
    void sendMessage(text);
  };

  return (
    <>
      {/* Mini Speech Bubble fixed at bottom-right when clicked */}
      {isBubbleOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="Tufrilla AI companion chat"
          className="fixed bottom-4 right-4 z-50 pointer-events-auto w-[calc(100vw-2rem)] sm:w-80 bg-gray-900/95 backdrop-blur-xl border border-yellow-400/40 rounded-2xl p-3 shadow-2xl text-xs"
        >
          <div className="flex items-start justify-between gap-2 mb-2">
            <p
              aria-live="polite"
              aria-atomic="false"
              className="text-gray-100 leading-relaxed max-h-28 overflow-y-auto pr-1"
            >
              {isThinking ? (
                <span className="inline-flex items-center gap-1 text-yellow-300">
                  <Sparkles className="w-3 h-3 animate-spin" /> Thinking...
                </span>
              ) : interimTranscript ? (
                <span className="italic text-yellow-200">{interimTranscript}...</span>
              ) : isLoadingModel && !modelError ? (
                <span className="text-yellow-200">Loading 3D companion...</span>
              ) : (
                latestAssistantMsg || "Hi! Ask me anything about OrdinaryCoder."
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                cancelPendingRequest();
                stopVoiceChat();
                setIsBubbleOpen(false);
              }}
              className="p-0.5 text-gray-400 hover:text-white shrink-0 rounded focus:outline-none focus:ring-2 focus:ring-yellow-400"
              aria-label="Close speech bubble"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {modelError && (
            <p role="alert" className="text-[10px] text-amber-300 mb-1.5">
              {modelError} Chat still works!
            </p>
          )}

          {voiceError && (
            <p role="alert" className="text-[10px] text-red-300 mb-1.5">{voiceError}</p>
          )}

          <form onSubmit={handleBubbleSubmit} className="flex items-center gap-1.5">
            <CharacterVoiceControls />
            <input
              ref={bubbleInputRef}
              type="text"
              value={bubbleInput}
              onChange={(e) => setBubbleInput(e.target.value)}
              placeholder="Ask Tufrilla..."
              aria-label="Message Tufrilla"
              maxLength={600}
              className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-full px-3 py-1.5 text-xs text-white placeholder-gray-400 focus:outline-none focus:border-yellow-400/60 focus:ring-1 focus:ring-yellow-400/60"
            />
            <button
              type="submit"
              disabled={!bubbleInput.trim()}
              className="p-1.5 rounded-full bg-yellow-400 text-slate-900 hover:bg-yellow-300 disabled:opacity-40 transition-colors shrink-0 focus:outline-none focus:ring-2 focus:ring-yellow-400"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      <div
        ref={wrapperRef}
        className={`absolute z-40 pointer-events-none flex flex-col items-center overflow-visible ${
          isTransitioning ? "transition-all ease-linear" : ""
        }`}
        style={{
          left: `${posRef.current.left}px`,
          top: `${posRef.current.top}px`,
          transitionDuration: isTransitioning ? `${walkDurationMs}ms` : undefined,
        }}
      >
        {/* Full-Body 3D Character Viewport */}
        <div className="pointer-events-auto relative overflow-visible w-44 h-64 sm:w-52 sm:h-80 md:w-60 md:h-96">
          {/* Sleepy Zzz Pill near her head while sitting */}
          {isSleeping && !isBubbleOpen && (
            <div className="absolute top-[38%] left-[58%] z-20 px-2 py-0.5 rounded-full bg-gray-950/85 border border-yellow-400/30 text-[10px] font-semibold text-yellow-300 animate-pulse pointer-events-none">
              Zzz…
            </div>
          )}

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
                if (isSleepingRef.current) {
                  wakeUp();
                  setIsBubbleOpen(true);
                  return;
                }

                lastActivityRef.current = performance.now();
                triggerReaction("happy", "waving", 1.5);
                // Open/close chat bubble only — never auto-request microphone permission on avatar click
                if (!isBubbleOpen) {
                  setIsBubbleOpen(true);
                } else {
                  cancelPendingRequest();
                  stopVoiceChat();
                  setIsBubbleOpen(false);
                }
              }}
            />
          </Suspense>
        </div>
      </div>
    </>
  );
};
