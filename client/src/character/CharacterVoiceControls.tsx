import React from "react";
import { Mic, MicOff, Square, Volume2, VolumeX, X } from "lucide-react";
import { useCharacter } from "./CharacterProvider";

export const CharacterVoiceControls: React.FC = () => {
  const {
    isListening,
    isSpeaking,
    isMuted,
    setIsMuted,
    speechRecognitionSupported,
    speechSynthesisSupported,
    startListening,
    stopListening,
    cancelListening,
    stopSpeaking,
  } = useCharacter();

  return (
    <div className="flex items-center gap-1.5">
      {speechRecognitionSupported && (
        <>
          {isListening ? (
            <>
              <button
                type="button"
                onClick={stopListening}
                className="p-2 rounded-full bg-yellow-400/25 border border-yellow-400 text-yellow-300 hover:bg-yellow-400/35 shadow-[0_0_12px_rgba(250,204,21,0.4)] transition-colors animate-pulse"
                title="Microphone on — click to mute"
                aria-label="Mute microphone"
                aria-pressed={true}
              >
                <Mic className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={cancelListening}
                className="p-2 rounded-full bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-colors"
                title="Cancel voice input"
                aria-label="Cancel voice input"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void startListening()}
              className="p-2 rounded-full bg-white/5 border border-white/10 text-gray-400 hover:text-yellow-400 hover:border-yellow-400/50 transition-colors"
              title="Microphone muted — click to speak"
              aria-label="Unmute microphone and start speaking"
              aria-pressed={false}
            >
              <MicOff className="w-4 h-4" />
            </button>
          )}
        </>
      )}

      {isSpeaking && (
        <button
          type="button"
          onClick={stopSpeaking}
          className="p-2 rounded-full bg-yellow-400/20 border border-yellow-400/50 text-yellow-400 hover:bg-yellow-400/30 transition-colors"
          title="Stop speaking"
          aria-label="Stop speaking"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
        </button>
      )}

      {speechSynthesisSupported && (
        <button
          type="button"
          onClick={() => setIsMuted(!isMuted)}
          className={`p-2 rounded-full border transition-colors ${
            isMuted
              ? "bg-white/5 border-white/10 text-gray-500 hover:text-gray-300"
              : "bg-white/5 border-white/10 text-gray-300 hover:text-yellow-400"
          }`}
          title={isMuted ? "Unmute companion voice" : "Mute companion voice"}
          aria-label={isMuted ? "Unmute companion voice" : "Mute companion voice"}
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      )}
    </div>
  );
};
