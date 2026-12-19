import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Bot,
  Send,
  Trash2,
  Volume2,
  Compass,
  Bell,
  Sparkles,
  Power,
} from "lucide-react";
import { useCharacter } from "../../character/CharacterProvider";
import { CharacterVoiceControls } from "../../character/CharacterVoiceControls";
import { VOICE_PRESETS, type VoicePresetId } from "../../assistant/speechSynthesisService";
import type { CompanionAnimation, CompanionEmotion } from "../../character/types";

const LazyCharacterCanvas = lazy(() =>
  import("../../character/CharacterCanvas").then((mod) => ({ default: mod.CharacterCanvas }))
);

const EMOTIONS: CompanionEmotion[] = [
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
];

const ANIMATIONS: CompanionAnimation[] = [
  "idle",
  "waving",
  "walking",
  "running",
  "jumping",
  "sitting",
  "dancing",
  "talking",
  "thinking",
  "reacting",
];

const TufrillaManager: React.FC = () => {
  const {
    isEnabled,
    setIsEnabled,
    isThinking,
    isListening,
    isSpeaking,
    interimTranscript,
    voiceError,
    messages,
    sendMessage,
    clearMessages,
    contextualEnabled,
    setContextualEnabled,
    movementEnabled,
    setMovementEnabled,
    voicePreset,
    setVoicePreset,
    voicePitch,
    setVoicePitch,
    availableVoices,
    selectedVoiceName,
    setSelectedVoiceName,
    previewVoice,
    speechSynthesisSupported,
    reducedMotion,
    expressionController,
    animator,
    lipSyncController,
    handleModelLoaded,
    handleModelError,
    triggerReaction,
    diagnostics,
  } = useCharacter();

  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking, interimTranscript]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isThinking) return;
    const text = input;
    setInput("");
    void sendMessage(text);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="w-6 h-6 text-yellow-500" />
            Tufrilla AI Companion Studio
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
            Test chat, voice styles, facial expressions, and animations from the admin panel.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsEnabled(!isEnabled)}
          className={`px-4 py-2 rounded-xl font-semibold text-xs flex items-center gap-2 transition-colors ${
            isEnabled
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
              : "bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30"
          }`}
        >
          <Power className="w-4 h-4" />
          {isEnabled ? "Companion Enabled on Site" : "Companion Hidden on Site"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Live 3D Preview + Expression & Animation Triggers */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4 flex flex-col items-center">
            <div className="w-full h-80 relative">
              <Suspense
                fallback={
                  <div className="w-full h-full flex items-center justify-center text-xs text-gray-400">
                    Loading 3D Preview…
                  </div>
                }
              >
                <LazyCharacterCanvas
                  modelUrl="/models/TufrillaVRM.vrm"
                  expressionController={expressionController}
                  animator={animator}
                  lipSyncController={lipSyncController}
                  facingY={0}
                  viewAngle="front"
                  viewTrigger={0}
                  reducedMotion={reducedMotion}
                  onLoaded={handleModelLoaded}
                  onError={handleModelError}
                />
              </Suspense>
            </div>
            <p className="text-[11px] text-gray-400 mt-2">
              Drag to rotate 360° • Scroll to zoom
            </p>
          </div>

          {/* Emotions & Animations */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 space-y-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">
                Facial Expressions
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {EMOTIONS.map((emo) => (
                  <button
                    key={emo}
                    type="button"
                    onClick={() => expressionController.setEmotion(emo)}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium bg-gray-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-yellow-400 hover:text-slate-900 transition-colors capitalize"
                  >
                    {emo}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 mb-2">
                Body Animations
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {ANIMATIONS.map((anim) => (
                  <button
                    key={anim}
                    type="button"
                    onClick={() => triggerReaction("happy", anim, 2.5)}
                    className="px-2.5 py-1 rounded-lg text-xs font-medium bg-gray-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-yellow-400 hover:text-slate-900 transition-colors capitalize"
                  >
                    {anim}
                  </button>
                ))}
              </div>
            </div>

            {/* Behavior Toggles */}
            <div className="pt-2 border-t border-gray-200 dark:border-slate-800 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMovementEnabled(!movementEnabled)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                  movementEnabled
                    ? "bg-yellow-400/15 border-yellow-400/50 text-yellow-600 dark:text-yellow-300"
                    : "border-gray-200 dark:border-slate-700 text-gray-500"
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                Autonomous Walk: {movementEnabled ? "ON" : "OFF"}
              </button>
              <button
                type="button"
                onClick={() => setContextualEnabled(!contextualEnabled)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                  contextualEnabled
                    ? "bg-yellow-400/15 border-yellow-400/50 text-yellow-600 dark:text-yellow-300"
                    : "border-gray-200 dark:border-slate-700 text-gray-500"
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                Contextual Greetings: {contextualEnabled ? "ON" : "OFF"}
              </button>
            </div>

            {diagnostics && (
              <div className="text-[11px] text-gray-500 dark:text-slate-400 pt-2 border-t border-gray-200 dark:border-slate-800">
                {diagnostics.vrmVersion} • {diagnostics.availableExpressions.length} expressions •{" "}
                {diagnostics.availableHumanBones.length} humanoid bones
              </div>
            )}
          </div>
        </div>

        {/* Right: Admin Chat & Voice Studio */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Voice Style Controls */}
          {speechSynthesisSupported && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-yellow-500" />
                  Voice Style & Cute Girl Presets
                </h3>
                <button
                  type="button"
                  onClick={previewVoice}
                  className="px-3 py-1 rounded-full bg-yellow-400 text-slate-900 font-semibold text-xs hover:bg-yellow-300 transition-colors"
                >
                  Test Voice
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(Object.keys(VOICE_PRESETS) as VoicePresetId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setVoicePreset(id)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border text-left transition-colors ${
                      voicePreset === id
                        ? "bg-yellow-400/20 border-yellow-500 text-yellow-700 dark:text-yellow-300"
                        : "bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {VOICE_PRESETS[id].label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="shrink-0 font-medium">Pitch ({voicePitch.toFixed(2)})</span>
                  <input
                    type="range"
                    min={1.0}
                    max={2.0}
                    step={0.05}
                    value={voicePitch}
                    onChange={(e) => setVoicePitch(parseFloat(e.target.value))}
                    className="flex-1 accent-yellow-500 cursor-pointer"
                  />
                </div>

                {availableVoices.length > 0 && (
                  <select
                    value={selectedVoiceName || ""}
                    onChange={(e) => setSelectedVoiceName(e.target.value || null)}
                    className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                  >
                    <option value="">Auto (Best Female English Voice)</option>
                    {availableVoices
                      .filter((v) => /en/i.test(v.lang))
                      .map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Chat Console */}
          <div className="bg-slate-900 rounded-2xl border border-slate-800 flex flex-col h-[460px] overflow-hidden">
            <div className="px-4 py-3 bg-slate-950/80 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Tufrilla AI Chat</h3>
                <p className="text-[11px] text-gray-400">
                  {isListening
                    ? "Listening..."
                    : isThinking
                    ? "Thinking..."
                    : isSpeaking
                    ? "Speaking..."
                    : "Ready"}
                </p>
              </div>
              <button
                type="button"
                onClick={clearMessages}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                title="Clear conversation"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 leading-relaxed ${
                      msg.role === "user"
                        ? "bg-yellow-400 text-slate-900 font-medium rounded-br-sm"
                        : "bg-white/10 text-gray-100 border border-white/10 rounded-bl-sm"
                    }`}
                  >
                    <p>{msg.text}</p>
                  </div>
                </div>
              ))}

              {interimTranscript && (
                <div className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl px-4 py-2 bg-yellow-400/20 border border-yellow-400/40 text-yellow-200 italic text-xs">
                    {interimTranscript}...
                  </div>
                </div>
              )}

              {isThinking && (
                <div className="flex justify-start">
                  <div className="bg-white/10 border border-white/10 rounded-2xl rounded-bl-sm px-4 py-2.5 flex items-center gap-2 text-gray-300 text-xs">
                    <Sparkles className="w-3.5 h-3.5 text-yellow-400 animate-spin" />
                    <span>Thinking...</span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {voiceError && (
              <div className="px-4 py-1.5 bg-red-500/15 border-t border-red-500/30 text-xs text-red-300">
                {voiceError}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="p-3 bg-slate-950/70 border-t border-white/10 flex items-center gap-2"
            >
              <CharacterVoiceControls />
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Talk to Tufrilla or test a command (e.g. 'jump', 'show projects')..."
                maxLength={600}
                className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-full px-4 py-2 text-sm text-white placeholder-gray-400 focus:outline-none focus:border-yellow-400/60"
              />
              <button
                type="submit"
                disabled={!input.trim() || isThinking}
                className="p-2.5 rounded-full bg-yellow-400 text-slate-900 hover:bg-yellow-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TufrillaManager;
