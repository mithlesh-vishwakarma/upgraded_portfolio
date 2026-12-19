export type VoicePresetId =
  | "chibi-little"
  | "bubbly-kawaii"
  | "cute-anime"
  | "playful-peppy"
  | "shy-sweet"
  | "sweet-gentle"
  | "energetic"
  | "natural";

export interface VoicePreset {
  id: VoicePresetId;
  label: string;
  pitch: number;
  rate: number;
}

export const VOICE_PRESETS: Record<VoicePresetId, VoicePreset> = {
  "chibi-little": {
    id: "chibi-little",
    label: "Little Chibi Girl",
    pitch: 1.85,
    rate: 1.12,
  },
  "bubbly-kawaii": {
    id: "bubbly-kawaii",
    label: "Bubbly Kawaii",
    pitch: 1.72,
    rate: 1.16,
  },
  "cute-anime": {
    id: "cute-anime",
    label: "Cute Anime Girl",
    pitch: 1.52,
    rate: 1.08,
  },
  "playful-peppy": {
    id: "playful-peppy",
    label: "Playful & Peppy",
    pitch: 1.78,
    rate: 1.05,
  },
  "shy-sweet": {
    id: "shy-sweet",
    label: "Shy & Soft",
    pitch: 1.62,
    rate: 0.96,
  },
  "sweet-gentle": {
    id: "sweet-gentle",
    label: "Sweet & Gentle",
    pitch: 1.38,
    rate: 0.98,
  },
  energetic: {
    id: "energetic",
    label: "Energetic Cheerful",
    pitch: 1.60,
    rate: 1.15,
  },
  natural: {
    id: "natural",
    label: "Natural Female",
    pitch: 1.12,
    rate: 1.02,
  },
};

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export class SpeechSynthesisService {
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private preferredVoiceName: string | null = null;
  private presetId: VoicePresetId = "chibi-little";
  private customPitch: number | null = null;

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (!isSpeechSynthesisSupported()) return [];
    return window.speechSynthesis.getVoices();
  }

  public setPreferredVoice(voiceName: string | null): void {
    this.preferredVoiceName = voiceName;
  }

  public getPreferredVoice(): string | null {
    return this.preferredVoiceName;
  }

  public setPreset(presetId: VoicePresetId): void {
    this.presetId = presetId;
    this.customPitch = null;
  }

  public getPreset(): VoicePresetId {
    return this.presetId;
  }

  public setCustomPitch(pitch: number): void {
    this.customPitch = Math.max(0.8, Math.min(2.0, pitch));
  }

  public getEffectivePitch(): number {
    if (this.customPitch !== null) return this.customPitch;
    return (VOICE_PRESETS[this.presetId] || VOICE_PRESETS["chibi-little"]).pitch;
  }

  public speak(
    text: string,
    callbacks?: {
      onStart?: () => void;
      onBoundary?: () => void;
      onEnd?: () => void;
      onError?: (err: string) => void;
    }
  ): boolean {
    if (!isSpeechSynthesisSupported() || !text.trim()) {
      callbacks?.onEnd?.();
      return false;
    }

    this.stop();

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = this.getAvailableVoices();
      const chosen =
        (this.preferredVoiceName &&
          voices.find((v) => v.name === this.preferredVoiceName)) ||
        voices.find(
          (v) =>
            /en/i.test(v.lang) &&
            /ana|aria|jenny|sonia|natasha|zira|samantha|victoria|female|natural/i.test(v.name)
        ) ||
        voices.find((v) => /en/i.test(v.lang)) ||
        voices[0];

      const preset = VOICE_PRESETS[this.presetId] || VOICE_PRESETS["chibi-little"];
      if (chosen) utterance.voice = chosen;
      utterance.pitch = this.customPitch ?? preset.pitch;
      utterance.rate = preset.rate;

      utterance.onstart = () => callbacks?.onStart?.();
      utterance.onboundary = () => callbacks?.onBoundary?.();
      utterance.onend = () => {
        this.currentUtterance = null;
        callbacks?.onEnd?.();
      };
      utterance.onerror = () => {
        this.currentUtterance = null;
        callbacks?.onError?.("Voice playback failed.");
        callbacks?.onEnd?.();
      };

      this.currentUtterance = utterance;
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      callbacks?.onError?.("Speech synthesis unavailable.");
      callbacks?.onEnd?.();
      return false;
    }
  }

  public stop(): void {
    if (!isSpeechSynthesisSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    this.currentUtterance = null;
  }

  public isSpeaking(): boolean {
    if (!isSpeechSynthesisSupported()) return false;
    return window.speechSynthesis.speaking || this.currentUtterance !== null;
  }
}
