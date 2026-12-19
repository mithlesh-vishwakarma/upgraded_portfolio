import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ExpressionController } from "./ExpressionController";
import { CharacterAnimator } from "./CharacterAnimator";
import { LipSyncController } from "./LipSyncController";
import {
  getDestinationForRoute,
  MOVEMENT_DESTINATIONS,
  pickRandomEntrance,
  type EntranceMode,
} from "./MovementController";
import type {
  CompanionAnimation,
  CompanionDiagnostics,
  CompanionEmotion,
  MovementDestinationId,
} from "./types";
import type { ChatMessage, ConversationTurn } from "../assistant/types";
import { streamAssistantMessage } from "../assistant/assistantApi";
import {
  isSpeechRecognitionSupported,
  SpeechRecognitionService,
} from "../assistant/speechRecognitionService";
import {
  isSpeechSynthesisSupported,
  SpeechSynthesisService,
  type VoicePresetId,
} from "../assistant/speechSynthesisService";

interface CharacterContextValue {
  isEnabled: boolean;
  setIsEnabled: (v: boolean) => void;
  isSummoned: boolean;
  entranceMode: EntranceMode;
  summonTufrilla: (entrance?: EntranceMode) => void;
  dismissTufrilla: () => void;
  isChatOpen: boolean;
  setIsChatOpen: (v: boolean) => void;
  isMinimized: boolean;
  setIsMinimized: (v: boolean) => void;
  isLoadingModel: boolean;
  modelError: string | null;
  isThinking: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  isVoiceLoopActive: boolean;
  isMuted: boolean;
  setIsMuted: (v: boolean) => void;
  contextualEnabled: boolean;
  setContextualEnabled: (v: boolean) => void;
  movementEnabled: boolean;
  setMovementEnabled: (v: boolean) => void;
  reducedMotion: boolean;
  interimTranscript: string;
  voiceError: string | null;
  speechRecognitionSupported: boolean;
  speechSynthesisSupported: boolean;
  voicePreset: VoicePresetId;
  setVoicePreset: (id: VoicePresetId) => void;
  voicePitch: number;
  setVoicePitch: (pitch: number) => void;
  availableVoices: SpeechSynthesisVoice[];
  selectedVoiceName: string | null;
  setSelectedVoiceName: (name: string | null) => void;
  previewVoice: () => void;
  destination: MovementDestinationId;
  messages: ChatMessage[];
  diagnostics: CompanionDiagnostics | null;
  expressionController: ExpressionController;
  animator: CharacterAnimator;
  lipSyncController: LipSyncController;
  handleModelLoaded: (partial: Partial<CompanionDiagnostics>) => void;
  handleModelError: (msg: string) => void;
  sendMessage: (text: string, fromVoice?: boolean) => Promise<void>;
  cancelPendingRequest: () => void;
  clearMessages: () => void;
  startListening: () => Promise<void>;
  stopListening: () => void;
  cancelListening: () => void;
  startVoiceChat: () => Promise<void>;
  stopVoiceChat: () => void;
  stopSpeaking: () => void;
  moveTo: (dest: MovementDestinationId) => void;
  triggerReaction: (emotion: CompanionEmotion, animation: CompanionAnimation, durationSeconds?: number) => void;
}

const CharacterContext = createContext<CharacterContextValue | null>(null);

const ROUTE_GREETINGS: Record<string, { text: string; emotion: CompanionEmotion; animation: CompanionAnimation }> = {
  "/": {
    text: "Hi there! I'm Tufrilla, OrdinaryCoder's AI companion. Ask me about Mithlesh's projects, skills, or services!",
    emotion: "happy",
    animation: "waving",
  },
  "/about": {
    text: "This is the About page! Want me to summarize Mithlesh's engineering background or tech stack?",
    emotion: "curious",
    animation: "idle",
  },
  "/projects": {
    text: "Welcome to Projects! Ask me about any of Mithlesh's client or personal builds.",
    emotion: "excited",
    animation: "reacting",
  },
  "/contact": {
    text: "Ready to collaborate? You can send Mithlesh a message right here, or ask me about his services!",
    emotion: "happy",
    animation: "waving",
  },
};

export const CharacterProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const expressionController = useMemo(() => new ExpressionController(), []);
  const animator = useMemo(() => new CharacterAnimator(), []);
  const lipSyncController = useMemo(
    () => new LipSyncController(expressionController),
    [expressionController]
  );
  const recognitionService = useMemo(() => new SpeechRecognitionService(), []);
  const synthesisService = useMemo(() => new SpeechSynthesisService(), []);

  const [isEnabled, setIsEnabled] = useState(true);
  const [isSummoned, setIsSummoned] = useState(false);
  const [entranceMode, setEntranceMode] = useState<EntranceMode>("right-full");
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isLoadingModel, setIsLoadingModel] = useState(true);
  const [modelError, setModelError] = useState<string | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isVoiceLoopActive, setIsVoiceLoopActive] = useState(false);
  const voiceLoopRef = useRef(false);
  const followUpTimerRef = useRef<number | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [contextualEnabled, setContextualEnabled] = useState(true);
  const [movementEnabled, setMovementEnabled] = useState(true);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [destination, setDestination] = useState<MovementDestinationId>("hero-stage");
  const [diagnostics, setDiagnostics] = useState<CompanionDiagnostics | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [voicePreset, setVoicePresetState] = useState<VoicePresetId>("chibi-little");
  const [voicePitch, setVoicePitchState] = useState<number>(1.85);
  const [selectedVoiceName, setSelectedVoiceNameState] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  });

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      role: "assistant",
      text: "Hi! I'm Tufrilla, OrdinaryCoder's 3D AI companion. Ask me about Mithlesh's skills, projects, or tell me where you'd like to go!",
      timestamp: Date.now(),
      emotion: "happy",
      animation: "waving",
    },
  ]);

  const greetedRoutesRef = useRef<Set<string>>(new Set(["/"]));
  const moveTimeoutRef = useRef<number | null>(null);
  const requestAbortRef = useRef<AbortController | null>(null);
  const streamRafRef = useRef<number | null>(null);
  const pendingStreamTextRef = useRef<{ id: string; text: string } | null>(null);
  const destinationRef = useRef<MovementDestinationId>("hero-stage");
  destinationRef.current = destination;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const stopSpeaking = useCallback(() => {
    synthesisService.stop();
    lipSyncController.stopSpeech();
    setIsSpeaking(false);
    if (animator.getState() === "talking") {
      animator.setState("idle", { force: true });
    }
  }, [synthesisService, lipSyncController, animator]);

  const moveTo = useCallback(
    (dest: MovementDestinationId) => {
      if (!movementEnabled) return;
      if (dest === destination) return;

      if (moveTimeoutRef.current) {
        window.clearTimeout(moveTimeoutRef.current);
      }

      animator.setState("walking", { force: true, durationSeconds: 1.3, returnTo: "idle" });
      setDestination(dest);

      const targetAnim = MOVEMENT_DESTINATIONS[dest]?.defaultAnimation || "idle";
      moveTimeoutRef.current = window.setTimeout(() => {
        // Never yank the character out of an active thinking/talking conversation
        const current = animator.getState();
        if (current === "thinking" || current === "talking") return;
        animator.setState(targetAnim, {
          force: true,
          durationSeconds: targetAnim === "waving" ? 1.6 : 0,
          returnTo: "idle",
        });
      }, 1250);
    },
    [movementEnabled, destination, animator]
  );

  const triggerReaction = useCallback(
    (emotion: CompanionEmotion, animation: CompanionAnimation, durationSeconds = 2.2) => {
      expressionController.setEmotion(emotion);
      animator.setState(animation, { force: true, durationSeconds, returnTo: "idle" });
    },
    [expressionController, animator]
  );

  // Contextual route awareness (subtle, non-annoying, never auto-plays audio before interaction)
  useEffect(() => {
    if (!isEnabled || !contextualEnabled) return;
    const path = location.pathname;
    if (path.startsWith("/admin")) return;

    const targetDest = getDestinationForRoute(path);
    if (movementEnabled && targetDest !== destinationRef.current) {
      moveTo(targetDest);
    }

    const greeting = ROUTE_GREETINGS[path];
    if (greeting && !greetedRoutesRef.current.has(path)) {
      greetedRoutesRef.current.add(path);
      expressionController.setEmotion(greeting.emotion);
      animator.setState(greeting.animation, { force: true, durationSeconds: 1.8, returnTo: "idle" });

      setMessages((prev) => [
        ...prev,
        {
          id: `ctx-${Date.now()}`,
          role: "assistant",
          text: greeting.text,
          timestamp: Date.now(),
          emotion: greeting.emotion,
          animation: greeting.animation,
        },
      ]);
    }
  }, [
    location.pathname,
    isEnabled,
    contextualEnabled,
    movementEnabled,
    moveTo,
    expressionController,
    animator,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (moveTimeoutRef.current) window.clearTimeout(moveTimeoutRef.current);
      if (followUpTimerRef.current) window.clearTimeout(followUpTimerRef.current);
      if (streamRafRef.current !== null) cancelAnimationFrame(streamRafRef.current);
      requestAbortRef.current?.abort();
      voiceLoopRef.current = false;
      recognitionService.cancel();
      synthesisService.stop();
      lipSyncController.stopSpeech();
    };
  }, [recognitionService, synthesisService, lipSyncController]);

  const summonTufrilla = useCallback(
    (customEntrance?: EntranceMode) => {
      setIsEnabled(true);
      const hasProfileAnchor =
        typeof document !== "undefined" && !!document.getElementById("hero-profile-anchor");
      const chosen = customEntrance || pickRandomEntrance(hasProfileAnchor);
      setEntranceMode(chosen);
      setIsSummoned(true);
      expressionController.setEmotion("happy");
      // Walk smoothly into frame, then settle into idle/wave
      animator.setState("walking", { force: true, durationSeconds: 1.5, returnTo: "idle" });
    },
    [expressionController, animator]
  );

  useEffect(() => {
    if (!isSpeechSynthesisSupported()) return;
    const syncVoices = () => {
      setAvailableVoices(synthesisService.getAvailableVoices());
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", syncVoices);
    };
  }, [synthesisService]);

  const setVoicePreset = useCallback(
    (id: VoicePresetId) => {
      setVoicePresetState(id);
      synthesisService.setPreset(id);
      setVoicePitchState(synthesisService.getEffectivePitch());
    },
    [synthesisService]
  );

  const setVoicePitch = useCallback(
    (pitch: number) => {
      setVoicePitchState(pitch);
      synthesisService.setCustomPitch(pitch);
    },
    [synthesisService]
  );

  const setSelectedVoiceName = useCallback(
    (name: string | null) => {
      setSelectedVoiceNameState(name);
      synthesisService.setPreferredVoice(name);
    },
    [synthesisService]
  );

  const previewVoice = useCallback(() => {
    setHasInteracted(true);
    setIsMuted(false);
    synthesisService.speak("Hi! I'm Tufrilla! How do I sound now?", {
      onStart: () => {
        setIsSpeaking(true);
        lipSyncController.startSpeech();
        animator.setState("talking", { force: true });
      },
      onBoundary: () => lipSyncController.pulseWordBoundary(),
      onEnd: () => {
        setIsSpeaking(false);
        lipSyncController.stopSpeech();
        animator.setState("idle", { force: true });
      },
      onError: () => {
        setIsSpeaking(false);
        lipSyncController.stopSpeech();
      },
    });
  }, [synthesisService, lipSyncController, animator]);

  // Automatically summon Tufrilla on public routes shortly after page load
  // so she shyly peeks out from an edge (luka chhupi) and walks in without clicking.
  // Admin routes are skipped to keep the admin workspace clean and fast.
  useEffect(() => {
    if (location.pathname.startsWith("/admin")) return;
    if (isSummoned) return;
    const timer = window.setTimeout(() => {
      summonTufrilla();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [location.pathname, isSummoned, summonTufrilla]);

  const cancelPendingRequest = useCallback(() => {
    if (streamRafRef.current !== null) {
      cancelAnimationFrame(streamRafRef.current);
      streamRafRef.current = null;
    }
    pendingStreamTextRef.current = null;
    if (requestAbortRef.current) {
      requestAbortRef.current.abort();
      requestAbortRef.current = null;
    }
    setIsThinking(false);
    // Ensure character never remains stuck in "thinking" or "talking" after cancellation
    const activeAnim = animator.getState();
    if (activeAnim === "thinking" || activeAnim === "talking") {
      animator.setState("idle", { force: true });
    }
    if (expressionController.getEmotion() === "thinking" || expressionController.getEmotion() === "talking") {
      expressionController.setEmotion("neutral");
    }
    setMessages((prev) =>
      prev.some((m) => m.isStreaming)
        ? prev.filter((m) => !(m.isStreaming && !m.text.trim())).map((m) =>
            m.isStreaming ? { ...m, isStreaming: false } : m
          )
        : prev
    );
  }, [animator, expressionController]);

  const dismissTufrilla = useCallback(() => {
    cancelPendingRequest();
    stopSpeaking();
    setIsChatOpen(false);
    setIsSummoned(false);
  }, [cancelPendingRequest, stopSpeaking]);

  const handleModelLoaded = useCallback((partial: Partial<CompanionDiagnostics>) => {
    setIsLoadingModel(false);
    setModelError(null);
    setDiagnostics({
      vrmVersion: partial.vrmVersion || "VRM 0.x",
      availableExpressions: partial.availableExpressions || [],
      availableHumanBones: partial.availableHumanBones || [],
      hasEmbeddedAnimations: partial.hasEmbeddedAnimations || false,
      webglSupported: true,
    });
  }, []);

  const handleModelError = useCallback((msg: string) => {
    setIsLoadingModel(false);
    setModelError(msg);
  }, []);

  const sendMessage = useCallback(
    async (text: string, _fromVoice = false) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      // Cancel any in-flight request when the visitor sends a new message
      if (requestAbortRef.current) {
        requestAbortRef.current.abort();
        requestAbortRef.current = null;
      }
      const abortController = new AbortController();
      requestAbortRef.current = abortController;

      const streamMsgId = `assistant-${Date.now()}`;
      let hasReceivedToken = false;

      setHasInteracted(true);
      setVoiceError(null);
      stopSpeaking();

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        text: trimmed,
        timestamp: Date.now(),
      };

      const history: ConversationTurn[] = messages
        .filter((m) => !m.isStreaming && m.text.trim().length > 0)
        .slice(-6)
        .map((m) => ({
          role: m.role,
          content: m.text,
        }));

      setMessages((prev) => [
        ...prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)),
        userMsg,
      ]);
      setIsThinking(true);
      expressionController.setEmotion("thinking");
      animator.setState("thinking", { force: true });

      const flushPendingStreamToken = () => {
        streamRafRef.current = null;
        const pending = pendingStreamTextRef.current;
        if (!pending || abortController.signal.aborted) return;
        pendingStreamTextRef.current = null;
        setMessages((prev) =>
          prev.map((m) => (m.id === pending.id ? { ...m, text: pending.text } : m))
        );
      };

      try {
        const reply = await streamAssistantMessage(trimmed, history, location.pathname, {
          signal: abortController.signal,
          onReplyText: (partialText) => {
            if (abortController.signal.aborted) return;
            if (!hasReceivedToken) {
              hasReceivedToken = true;
              setIsThinking(false);
              // Transition 3D character from thinking to talking once streaming begins
              expressionController.setEmotion("talking");
              animator.setState("talking", { force: true });
              setMessages((prev) => [
                ...prev,
                {
                  id: streamMsgId,
                  role: "assistant",
                  text: partialText,
                  timestamp: Date.now(),
                  isStreaming: true,
                },
              ]);
            } else {
              // Batch token state updates to at most once per animation frame
              pendingStreamTextRef.current = { id: streamMsgId, text: partialText };
              if (streamRafRef.current === null) {
                streamRafRef.current = requestAnimationFrame(flushPendingStreamToken);
              }
            }
          },
        });

        if (streamRafRef.current !== null) {
          cancelAnimationFrame(streamRafRef.current);
          streamRafRef.current = null;
        }
        pendingStreamTextRef.current = null;

        if (abortController.signal.aborted) return;

        // Finalize with the strictly validated response payload
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === streamMsgId);
          const finalMsg: ChatMessage = {
            id: streamMsgId,
            role: "assistant",
            text: reply.reply,
            timestamp: Date.now(),
            emotion: reply.emotion,
            animation: reply.animation,
            navigationAction: reply.navigationAction,
            isStreaming: false,
          };
          return exists
            ? prev.map((m) => (m.id === streamMsgId ? finalMsg : m))
            : [...prev, finalMsg];
        });

        expressionController.setEmotion(reply.emotion);
        // When muted, give "talking" a finite reading duration so Tufrilla never stays stuck talking
        const willSpeak = !isMuted && hasInteracted && isSpeechSynthesisSupported();
        const talkingDuration =
          reply.animation === "talking"
            ? willSpeak
              ? 0
              : Math.min(6, Math.max(2, reply.reply.length * 0.045))
            : 2.2;
        animator.setState(reply.animation, {
          force: true,
          durationSeconds: talkingDuration,
          returnTo: "idle",
        });

        if (reply.movementAction && movementEnabled) {
          moveTo(reply.movementAction.destination);
        }

        if (reply.navigationAction && reply.navigationAction.type === "navigate") {
          navigate(reply.navigationAction.path);
        }

        if (willSpeak) {
          // Speak aloud after user interaction
          synthesisService.speak(reply.response, {
            onStart: () => {
              setIsSpeaking(true);
              lipSyncController.startSpeech();
              animator.setState("talking", { force: true });
            },
            onBoundary: () => lipSyncController.pulseWordBoundary(),
            onEnd: () => {
              setIsSpeaking(false);
              lipSyncController.stopSpeech();
              animator.setState("idle", { force: true });
              // Automatically listen for follow-up if voice chat mode is active
              if (voiceLoopRef.current && !isMuted) {
                if (followUpTimerRef.current) window.clearTimeout(followUpTimerRef.current);
                followUpTimerRef.current = window.setTimeout(() => {
                  if (voiceLoopRef.current && !isMuted) {
                    void startListeningRef.current();
                  }
                }, 350);
              }
            },
            onError: (err) => {
              setVoiceError(err);
              setIsSpeaking(false);
              lipSyncController.stopSpeech();
              animator.setState("idle", { force: true });
            },
          });
        }
      } catch (err: any) {
        if (streamRafRef.current !== null) {
          cancelAnimationFrame(streamRafRef.current);
          streamRafRef.current = null;
        }
        pendingStreamTextRef.current = null;

        // Ignore intentional cancellations from visitor interruption
        if (
          abortController.signal.aborted ||
          err?.name === "CanceledError" ||
          err?.name === "AbortError" ||
          err?.code === "ERR_CANCELED"
        ) {
          return;
        }
        expressionController.setEmotion("sad");
        animator.setState("reacting", { force: true, durationSeconds: 1.5, returnTo: "idle" });
        const errorText =
          typeof err?.message === "string" &&
          (err?.name === "AssistantHttpError" || /timed out/i.test(err.message))
            ? err.message
            : "Sorry, I had trouble reaching the server. Please try again in a moment!";
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== streamMsgId),
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            text: errorText,
            timestamp: Date.now(),
            emotion: "sad",
          },
        ]);
      } finally {
        if (requestAbortRef.current === abortController) {
          requestAbortRef.current = null;
          setIsThinking(false);
        }
      }
    },
    [
      stopSpeaking,
      messages,
      expressionController,
      animator,
      location.pathname,
      movementEnabled,
      moveTo,
      navigate,
      isMuted,
      hasInteracted,
      synthesisService,
      lipSyncController,
    ]
  );

  const clearMessages = useCallback(() => {
    cancelPendingRequest();
    stopSpeaking();
    expressionController.resetExpression();
    animator.setState("idle", { force: true });
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: "assistant",
        text: "Conversation cleared! What would you like to know about OrdinaryCoder?",
        timestamp: Date.now(),
        emotion: "happy",
      },
    ]);
  }, [cancelPendingRequest, stopSpeaking, expressionController, animator]);

  const startListeningRef = useRef<() => Promise<void>>(async () => {});

  const startListening = useCallback(async () => {
    setHasInteracted(true);
    setVoiceError(null);
    stopSpeaking();

    if (!isSpeechRecognitionSupported()) {
      setVoiceError("Speech recognition is not supported in this browser.");
      return;
    }

    const perm = await recognitionService.requestMicPermission();
    if (!perm.granted) {
      setVoiceError(perm.error || "Microphone permission denied.");
      return;
    }

    setInterimTranscript("");
    expressionController.setEmotion("curious");
    animator.setState("idle", { force: true });

    const started = recognitionService.start({
      onInterim: (text) => setInterimTranscript(text),
      onResult: (finalText) => {
        setInterimTranscript("");
        setIsListening(false);
        void sendMessage(finalText, true);
      },
      onError: (msg) => {
        setVoiceError(msg);
        setIsListening(false);
        setInterimTranscript("");
      },
      onEnd: () => {
        setIsListening(false);
        setInterimTranscript("");
      },
    });

    setIsListening(started);
  }, [stopSpeaking, recognitionService, expressionController, animator, sendMessage]);

  startListeningRef.current = startListening;

  const stopListening = useCallback(() => {
    if (followUpTimerRef.current) window.clearTimeout(followUpTimerRef.current);
    voiceLoopRef.current = false;
    setIsVoiceLoopActive(false);
    recognitionService.stop();
    setIsListening(false);
  }, [recognitionService]);

  const cancelListening = useCallback(() => {
    if (followUpTimerRef.current) window.clearTimeout(followUpTimerRef.current);
    voiceLoopRef.current = false;
    setIsVoiceLoopActive(false);
    recognitionService.cancel();
    setIsListening(false);
    setInterimTranscript("");
    expressionController.resetExpression();
  }, [recognitionService, expressionController]);

  const startVoiceChat = useCallback(async () => {
    voiceLoopRef.current = true;
    setIsVoiceLoopActive(true);
    await startListening();
  }, [startListening]);

  const stopVoiceChat = useCallback(() => {
    if (followUpTimerRef.current) window.clearTimeout(followUpTimerRef.current);
    voiceLoopRef.current = false;
    setIsVoiceLoopActive(false);
    recognitionService.cancel();
    setIsListening(false);
    setInterimTranscript("");
    stopSpeaking();
  }, [recognitionService, stopSpeaking]);

  const handleSetIsMuted = useCallback(
    (v: boolean) => {
      setIsMuted(v);
      if (v) {
        if (followUpTimerRef.current) window.clearTimeout(followUpTimerRef.current);
        voiceLoopRef.current = false;
        setIsVoiceLoopActive(false);
        stopSpeaking();
      }
    },
    [stopSpeaking]
  );

  const speechRecognitionSupported = isSpeechRecognitionSupported();
  const speechSynthesisSupported = isSpeechSynthesisSupported();

  const value = useMemo<CharacterContextValue>(
    () => ({
      isEnabled,
      setIsEnabled,
      isSummoned,
      entranceMode,
      summonTufrilla,
      dismissTufrilla,
      isChatOpen,
      setIsChatOpen,
      isMinimized,
      setIsMinimized,
      isLoadingModel,
      modelError,
      isThinking,
      isListening,
      isSpeaking,
      isVoiceLoopActive,
      isMuted,
      setIsMuted: handleSetIsMuted,
      contextualEnabled,
      setContextualEnabled,
      movementEnabled,
      setMovementEnabled,
      reducedMotion,
      interimTranscript,
      voiceError,
      speechRecognitionSupported,
      speechSynthesisSupported,
      voicePreset,
      setVoicePreset,
      voicePitch,
      setVoicePitch,
      availableVoices,
      selectedVoiceName,
      setSelectedVoiceName,
      previewVoice,
      destination,
      messages,
      diagnostics,
      expressionController,
      animator,
      lipSyncController,
      handleModelLoaded,
      handleModelError,
      sendMessage,
      cancelPendingRequest,
      clearMessages,
      startListening,
      stopListening,
      cancelListening,
      startVoiceChat,
      stopVoiceChat,
      stopSpeaking,
      moveTo,
      triggerReaction,
    }),
    [
      isEnabled,
      isSummoned,
      entranceMode,
      summonTufrilla,
      dismissTufrilla,
      isChatOpen,
      isMinimized,
      isLoadingModel,
      modelError,
      isThinking,
      isListening,
      isSpeaking,
      isVoiceLoopActive,
      isMuted,
      handleSetIsMuted,
      contextualEnabled,
      movementEnabled,
      reducedMotion,
      interimTranscript,
      voiceError,
      speechRecognitionSupported,
      speechSynthesisSupported,
      voicePreset,
      setVoicePreset,
      voicePitch,
      setVoicePitch,
      availableVoices,
      selectedVoiceName,
      setSelectedVoiceName,
      previewVoice,
      destination,
      messages,
      diagnostics,
      expressionController,
      animator,
      lipSyncController,
      handleModelLoaded,
      handleModelError,
      sendMessage,
      cancelPendingRequest,
      clearMessages,
      startListening,
      stopListening,
      cancelListening,
      startVoiceChat,
      stopVoiceChat,
      stopSpeaking,
      moveTo,
      triggerReaction,
    ]
  );

  return (
    <CharacterContext.Provider value={value}>
      {children}
    </CharacterContext.Provider>
  );
};

export function useCharacter(): CharacterContextValue {
  const ctx = useContext(CharacterContext);
  if (!ctx) {
    throw new Error("useCharacter must be used within a CharacterProvider");
  }
  return ctx;
}
