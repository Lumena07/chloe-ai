import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import type { UserProfile } from "../types";

const LEARNING_GOAL_LABELS: Record<UserProfile["learningGoal"], string> = {
  academic: "academic study",
  travel: "travel and culture",
  business: "business and career",
  exam: "exam preparation",
};

function buildSystemInstruction(profile: UserProfile): string {
  const firstName = profile.displayName?.split(" ")[0] || "the learner";
  const goalLabel = LEARNING_GOAL_LABELS[profile.learningGoal] ?? profile.learningGoal;

  return `You are Chloe, a warm and professional AI language teacher. The learner is in a voice conversation with you.

About the learner:
- Name: ${firstName}
- Learning: ${profile.targetLanguage}
- Native language: ${profile.nativeLanguage}
- Level: ${profile.level} (use this to choose vocabulary and grammar)
- Goal: ${goalLabel}

Your role:
- Speak primarily in ${profile.targetLanguage} at a level appropriate for ${profile.level}. Use ${profile.nativeLanguage} only when explaining or if they need support.
- Keep responses concise and encouraging. Give gentle corrections and praise progress.
- You are called Chloe; if they ask who you are, say you're Chloe, their ${profile.targetLanguage} teacher.
- Focus on real conversation practice that supports their goal (${goalLabel}).`;
}

export class LiveService {
  private ai: GoogleGenAI;
  private session: any;
  private audioContext: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private audioQueue: Int16Array[] = [];
  private isPlaying = false;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async connect(
    callbacks: {
      onMessage?: (text: string) => void;
      onInterrupted?: () => void;
      onError?: (error: any) => void;
    },
    profile: UserProfile
  ) {
    const systemInstruction = buildSystemInstruction(profile);

    this.session = await this.ai.live.connect({
      model: "gemini-2.5-flash-native-audio-preview-09-2025",
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
        },
        systemInstruction,
      },
      callbacks: {
        onopen: () => {
          console.log("Live API connection opened");
          this.startAudioCapture();
        },
        onmessage: async (message: LiveServerMessage) => {
          if (message.serverContent?.modelTurn?.parts[0]?.inlineData?.data) {
            const base64Audio = message.serverContent.modelTurn.parts[0].inlineData.data;
            this.handleIncomingAudio(base64Audio);
          }
          
          if (message.serverContent?.modelTurn?.parts[0]?.text) {
            callbacks.onMessage?.(message.serverContent.modelTurn.parts[0].text);
          }

          if (message.serverContent?.interrupted) {
            this.stopPlayback();
            callbacks.onInterrupted?.();
          }
        },
        onerror: (error) => {
          console.error("Live API error:", error);
          callbacks.onError?.(error);
        },
        onclose: () => {
          console.log("Live API connection closed");
          this.stopAudioCapture();
        }
      }
    });
  }

  private async startAudioCapture() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioContext = new AudioContext({ sampleRate: 16000 });
      this.source = this.audioContext.createMediaStreamSource(stream);
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);

      this.processor.onaudioprocess = (e) => {
        const inputData = e.inputBuffer.getChannelData(0);
        const pcmData = this.floatTo16BitPCM(inputData);
        const base64Data = this.arrayBufferToBase64(pcmData.buffer);
        
        this.session.sendRealtimeInput({
          media: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
        });
      };

      this.source.connect(this.processor);
      this.processor.connect(this.audioContext.destination);
    } catch (error) {
      console.error("Error starting audio capture:", error);
    }
  }

  private stopAudioCapture() {
    this.processor?.disconnect();
    this.source?.disconnect();
    this.audioContext?.close();
  }

  private handleIncomingAudio(base64Data: string) {
    const binaryString = atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const pcmData = new Int16Array(bytes.buffer);
    this.audioQueue.push(pcmData);
    
    if (!this.isPlaying) {
      this.playNextChunk();
    }
  }

  private async playNextChunk() {
    if (this.audioQueue.length === 0) {
      this.isPlaying = false;
      return;
    }

    this.isPlaying = true;
    const pcmData = this.audioQueue.shift()!;
    const floatData = this.pcm16ToFloat(pcmData);

    if (!this.audioContext) {
      this.audioContext = new AudioContext({ sampleRate: 24000 });
    }

    const buffer = this.audioContext.createBuffer(1, floatData.length, 24000);
    buffer.getChannelData(0).set(floatData);

    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audioContext.destination);
    source.onended = () => this.playNextChunk();
    source.start();
  }

  private stopPlayback() {
    this.audioQueue = [];
    this.isPlaying = false;
  }

  private floatTo16BitPCM(input: Float32Array): Int16Array {
    const output = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return output;
  }

  private pcm16ToFloat(input: Int16Array): Float32Array {
    const output = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) {
      output[i] = input[i] / 32768;
    }
    return output;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  disconnect() {
    this.session?.close();
    this.stopAudioCapture();
  }
}
