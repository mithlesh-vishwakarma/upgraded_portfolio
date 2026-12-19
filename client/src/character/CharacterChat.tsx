import React, { useEffect, useRef, useState } from "react";
import {
  Maximize2,
  Minimize2,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Compass,
  Bell,
} from "lucide-react";
import { useCharacter } from "./CharacterProvider";
import { CharacterVoiceControls } from "./CharacterVoiceControls";
import { VOICE_PRESETS, type VoicePresetId } from "../assistant/speechSynthesisService";

const QUICK_PROMPTS = [
  "Who created OrdinaryCoder?",
  "Show me your projects",
  "What skills does he have?",
  "How can I contact Mithlesh?",
];

export const CharacterChat: React.FC = () => {
  const {
    isChatOpen,
    setIsChatOpen,
    isMinimized,
    setIsMinimized,
    setIsEnabled,
    isThinking,
    isListening,
    isSpeaking,
    interimTranscript,
    voiceError,
    messages,
    sendMessage,
    cancelPendingRequest,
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
  } = useCharacter();

  const [input, setInput] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking, interimTranscript]);

  // Cancel any pending stream when the chat closes or unmounts
  useEffect(() => {
    if (!isChatOpen) {
      cancelPendingRequest();
    }
    return () => {
      cancelPendingRequest();
    };
  }, [isChatOpen, cancelPendingRequest]);

  // Escape-to-close support
  useEffect(() => {
    if (!isChatOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancelPendingRequest();
        setIsChatOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isChatOpen, cancelPendingRequest, setIsChatOpen]);

  if (!isChatOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    const text = input;
    setInput("");
    void sendMessage(text);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Tufrilla AI companion chat"
      className={`pointer-events-auto flex flex-col bg-gray-900/95 backdrop-blur-xl border border-yellow-500/30 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ${
        isExpanded
          ? "w-[calc(100vw-2rem)] sm:w-[420px] h-[540px] max-h-[calc(100vh-6.5rem)]"
          : "w-[calc(100vw-2rem)] sm:w-[350px] h-[400px] max-h-[calc(100vh-6.5rem)]"
      }`}
    >
      {/* Header */}
      <div className="px-4 py-3 bg-gray-950/80 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-2.5 h-2.5 rounded-full bg-yellow-400 animate-pulse shrink-0" />
          <div className="truncate">
            <h3 className="text-sm font-bold text-white leading-tight truncate">
              Tufrilla <span className="text-yellow-400 font-normal text-xs">AI Companion</span>
            </h3>
            <p className="text-[10px] text-gray-400 leading-tight">
              {isListening
                ? "Listening..."
                : isThinking
                ? "Thinking..."
                : isSpeaking
                ? "Speaking..."
                : "Ask about OrdinaryCoder"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {speechSynthesisSupported && (
            <button
              type="button"
              onClick={() => setShowVoiceSettings(!showVoiceSettings)}
              className={`p-1.5 rounded-lg text-xs transition-colors ${
                showVoiceSettings ? "text-yellow-400 bg-yellow-400/10" : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
              title="Voice style & cute presets"
              aria-label="Voice settings"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setContextualEnabled(!contextualEnabled)}
            className={`p-1.5 rounded-lg text-xs transition-colors ${
              contextualEnabled ? "text-yellow-400 bg-yellow-400/10" : "text-gray-500 hover:text-gray-300"
            }`}
            title={contextualEnabled ? "Contextual greetings: ON" : "Contextual greetings: OFF"}
            aria-label="Toggle contextual greetings"
          >
            <Bell className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMovementEnabled(!movementEnabled)}
            className={`p-1.5 rounded-lg text-xs transition-colors ${
              movementEnabled ? "text-yellow-400 bg-yellow-400/10" : "text-gray-500 hover:text-gray-300"
            }`}
            title={movementEnabled ? "Character movement: ON" : "Character movement: OFF"}
            aria-label="Toggle character movement"
          >
            <Compass className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={clearMessages}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
            title="Clear conversation"
            aria-label="Clear conversation"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="hidden sm:inline-flex p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
            title={isExpanded ? "Compact size" : "Maximize chat"}
            aria-label={isExpanded ? "Compact size" : "Maximize chat"}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              cancelPendingRequest();
              setIsChatOpen(false);
              setIsMinimized(!isMinimized);
            }}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
            title="Minimize chat"
            aria-label="Minimize chat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Voice Style & Preset Panel */}
      {showVoiceSettings && speechSynthesisSupported && (
        <div className="px-3.5 py-2.5 bg-gray-950/90 border-b border-white/10 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-yellow-400">Voice Style</span>
            <button
              type="button"
              onClick={previewVoice}
              className="px-2.5 py-0.5 rounded-full bg-yellow-400 text-slate-900 font-semibold text-[10px] hover:bg-yellow-300 transition-colors"
            >
              Test Voice
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto pr-0.5">
            {(Object.keys(VOICE_PRESETS) as VoicePresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setVoicePreset(id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium border text-left transition-colors ${
                  voicePreset === id
                    ? "bg-yellow-400/20 border-yellow-400 text-yellow-300"
                    : "bg-white/5 border-white/10 text-gray-300 hover:border-white/25"
                }`}
              >
                {VOICE_PRESETS[id].label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-gray-300">
            <span className="shrink-0">Pitch ({voicePitch.toFixed(2)})</span>
            <input
              type="range"
              min={1.0}
              max={2.0}
              step={0.05}
              value={voicePitch}
              aria-label="Voice pitch"
              onChange={(e) => setVoicePitch(parseFloat(e.target.value))}
              className="flex-1 accent-yellow-400 cursor-pointer"
            />
          </div>
          {availableVoices.length > 0 && (
            <select
              value={selectedVoiceName || ""}
              aria-label="Preferred speech synthesis voice"
              onChange={(e) => setSelectedVoiceName(e.target.value || null)}
              className="w-full bg-gray-900 border border-white/15 rounded-lg px-2 py-1 text-[11px] text-gray-200 focus:outline-none focus:border-yellow-400/60"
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
      )}

      {/* Messages */}
      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs sm:text-sm"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                msg.role === "user"
                  ? "bg-yellow-400 text-slate-900 font-medium rounded-br-sm"
                  : "bg-white/10 text-gray-100 border border-white/10 rounded-bl-sm"
              }`}
            >
              <p>
                {msg.text}
                {msg.isStreaming && (
                  <span
                    className="inline-block w-1.5 h-3.5 ml-1 bg-yellow-400 align-middle animate-pulse rounded-sm"
                    aria-hidden="true"
                  />
                )}
              </p>
            </div>
          </div>
        ))}

        {interimTranscript && (
          <div className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl px-3.5 py-2 bg-yellow-400/20 border border-yellow-400/40 text-yellow-200 italic text-xs">
              {interimTranscript}...
            </div>
          </div>
        )}

        {isThinking && (
          <div className="flex justify-start">
            <div className="bg-white/10 border border-white/10 rounded-2xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-1.5 text-gray-300 text-xs">
              <Sparkles className="w-3.5 h-3.5 text-yellow-400 animate-spin" />
              <span>Thinking...</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts */}
      {messages.length <= 2 && (
        <div className="px-3 pb-2 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void sendMessage(prompt)}
              className="text-[11px] px-2.5 py-1 rounded-full bg-white/5 hover:bg-yellow-400/20 border border-white/10 hover:border-yellow-400/40 text-gray-300 hover:text-yellow-300 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Voice Error Banner */}
      {voiceError && (
        <div className="px-3 py-1.5 bg-red-500/15 border-t border-red-500/30 text-[11px] text-red-300">
          {voiceError}
        </div>
      )}

      {/* Input & Voice Controls */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 bg-gray-950/70 border-t border-white/10 flex items-center gap-2"
      >
        <CharacterVoiceControls />
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Tufrilla anything..."
          aria-label="Message Tufrilla"
          maxLength={600}
          className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-full px-3.5 py-2 text-xs sm:text-sm text-white placeholder-gray-400 focus:outline-none focus:border-yellow-400/60 focus:ring-1 focus:ring-yellow-400/60"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="p-2 rounded-full bg-yellow-400 text-slate-900 hover:bg-yellow-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Footer Disable Link */}
      <div className="px-3 py-1.5 bg-gray-950/90 border-t border-white/5 flex items-center justify-between text-[10px] text-gray-500">
        <span>Powered by OrdinaryCoder AI</span>
        <button
          type="button"
          onClick={() => {
            cancelPendingRequest();
            setIsEnabled(false);
          }}
          className="hover:text-red-400 transition-colors"
        >
          Hide Companion
        </button>
      </div>
    </div>
  );
};
