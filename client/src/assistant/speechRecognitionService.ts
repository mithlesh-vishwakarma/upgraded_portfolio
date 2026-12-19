interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionConstructor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, any>;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export class SpeechRecognitionService {
  private recognition: SpeechRecognitionInstance | null = null;
  private active = false;

  public isListening(): boolean {
    return this.active;
  }

  public async requestMicPermission(): Promise<{ granted: boolean; error?: string }> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return { granted: isSpeechRecognitionSupported() };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Immediately stop tracks; we don't persist or record raw audio
      stream.getTracks().forEach((track) => track.stop());
      return { granted: true };
    } catch (err: any) {
      const msg =
        err?.name === "NotAllowedError"
          ? "Microphone permission was denied. Please allow microphone access in your browser settings."
          : "Unable to access microphone on this device.";
      return { granted: false, error: msg };
    }
  }

  public start(callbacks: {
    onInterim?: (text: string) => void;
    onResult: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  }): boolean {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      callbacks.onError("Speech recognition is not supported in this browser.");
      return false;
    }

    this.stop();

    const recognition = new Ctor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event: any) => {
      if (this.recognition !== recognition) return;
      let interim = "";
      let finalTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interim += transcript;
        }
      }
      if (interim && callbacks.onInterim) {
        callbacks.onInterim(interim.trim());
      }
      if (finalTranscript.trim()) {
        callbacks.onResult(finalTranscript.trim());
      }
    };

    recognition.onerror = (event: any) => {
      if (this.recognition !== recognition) return;
      this.active = false;
      const errCode = event?.error;
      if (errCode === "aborted") return;
      if (errCode === "not-allowed" || errCode === "service-not-allowed") {
        callbacks.onError("Microphone permission denied.");
      } else if (errCode === "no-speech") {
        callbacks.onError("No speech detected. Try speaking again.");
      } else {
        callbacks.onError("Voice recognition error. Please try typing or speaking again.");
      }
    };

    recognition.onend = () => {
      if (this.recognition !== recognition) return;
      this.active = false;
      this.recognition = null;
      callbacks.onEnd();
    };

    try {
      this.recognition = recognition;
      this.active = true;
      recognition.start();
      return true;
    } catch {
      this.active = false;
      this.recognition = null;
      callbacks.onError("Could not start speech recognition.");
      return false;
    }
  }

  public stop(): void {
    const prev = this.recognition;
    this.recognition = null;
    this.active = false;
    if (prev) {
      prev.onresult = null;
      prev.onerror = null;
      prev.onend = null;
      try {
        prev.stop();
      } catch {
        // ignore
      }
    }
  }

  public cancel(): void {
    const prev = this.recognition;
    this.recognition = null;
    this.active = false;
    if (prev) {
      prev.onresult = null;
      prev.onerror = null;
      prev.onend = null;
      try {
        prev.abort();
      } catch {
        // ignore
      }
    }
  }
}
