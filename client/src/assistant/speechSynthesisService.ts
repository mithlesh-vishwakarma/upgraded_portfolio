export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export class SpeechSynthesisService {
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private preferredVoiceName: string | null = null;

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (!isSpeechSynthesisSupported()) return [];
    return window.speechSynthesis.getVoices();
  }

  public setPreferredVoice(voiceName: string | null): void {
    this.preferredVoiceName = voiceName;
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
        voices.find((v) => /en/i.test(v.lang) && /female|aria|jenny|zira|samantha|google/i.test(v.name)) ||
        voices.find((v) => /en/i.test(v.lang)) ||
        voices[0];

      if (chosen) utterance.voice = chosen;
      utterance.pitch = 1.12;
      utterance.rate = 1.02;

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
