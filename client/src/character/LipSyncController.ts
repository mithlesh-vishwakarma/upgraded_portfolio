import type { ExpressionController } from "./ExpressionController";
import type { VowelViseme } from "./types";

const VISEME_SEQUENCE: VowelViseme[] = ["aa", "ih", "oh", "ee", "ou", "aa", "ee"];

/**
 * Drives VRM vowel visemes (aa, ih, ou, ee, oh) smoothly during speech output.
 * Supports both real audio amplitude envelopes and Web Speech API cadence.
 */
export class LipSyncController {
  private expressionController: ExpressionController;
  private isSpeaking = false;
  private elapsed = 0;
  private amplitude = 0;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;

  constructor(expressionController: ExpressionController) {
    this.expressionController = expressionController;
  }

  public startSpeech(): void {
    this.isSpeaking = true;
    this.elapsed = 0;
    this.amplitude = 0.65;
  }

  public stopSpeech(): void {
    this.isSpeaking = false;
    this.amplitude = 0;
    this.analyser = null;
    this.dataArray = null;
    this.expressionController.resetMouth();
  }

  public attachAudioAnalyser(analyser: AnalyserNode): void {
    this.analyser = analyser;
    this.dataArray = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
  }

  public pulseWordBoundary(): void {
    if (!this.isSpeaking) return;
    this.amplitude = 0.85;
  }

  public update(delta: number, reducedMotion = false): void {
    if (!this.isSpeaking) return;

    if (reducedMotion) {
      this.expressionController.setMouthVisemes({ aa: 0.25 });
      return;
    }

    this.elapsed += Math.min(delta, 0.05);

    if (this.analyser && this.dataArray) {
      this.analyser.getByteFrequencyData(this.dataArray);
      let sum = 0;
      const len = Math.min(this.dataArray.length, 32);
      for (let i = 0; i < len; i++) {
        sum += this.dataArray[i];
      }
      this.amplitude = Math.min(1, (sum / (len * 255)) * 2.4);
    } else {
      // Smooth syllable cadence for Web Speech synthesis
      const syllableWave = 0.45 + 0.45 * Math.sin(this.elapsed * 14.5) * Math.cos(this.elapsed * 5.2);
      this.amplitude = Math.max(0.1, Math.min(0.92, syllableWave));
    }

    const idx = Math.floor(this.elapsed * 7.5) % VISEME_SEQUENCE.length;
    const primary = VISEME_SEQUENCE[idx];
    const secondary = VISEME_SEQUENCE[(idx + 1) % VISEME_SEQUENCE.length];

    this.expressionController.setMouthVisemes({
      aa: primary === "aa" ? this.amplitude * 0.85 : secondary === "aa" ? this.amplitude * 0.25 : 0,
      ih: primary === "ih" ? this.amplitude * 0.75 : secondary === "ih" ? this.amplitude * 0.2 : 0,
      ou: primary === "ou" ? this.amplitude * 0.75 : secondary === "ou" ? this.amplitude * 0.2 : 0,
      ee: primary === "ee" ? this.amplitude * 0.75 : secondary === "ee" ? this.amplitude * 0.2 : 0,
      oh: primary === "oh" ? this.amplitude * 0.8 : secondary === "oh" ? this.amplitude * 0.2 : 0,
    });
  }
}
