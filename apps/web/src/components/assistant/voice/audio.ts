/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
/** The microphone and the loudspeaker of the voice: what the engine needs from the browser. */
import {
  startSpeechSynthesis,
  transcribeEnvironmentPcm,
} from "@t3tools/client-runtime/voice-input";
import type { EnvironmentId, SpeechTranscriptionOptions } from "@t3tools/contracts";
import { encodeSpeechPcm16 } from "@t3tools/shared/speech";

import { chooseRecordingMicrophone } from "~/speech/browserMicrophones";
import workletUrl from "~/speech/pcmWorklet.ts?worker&url";
import { runEnvironmentSpeech } from "~/speech/runEnvironmentSpeech";
import { readPreparedConnection } from "../../../state/session";
import { HOAI_MY, sayWithHoaiMy } from "./hoaimy";
import { ACK, sayInVietnamese } from "./sentences.logic";
import type { Clip, Voice } from "./speaker";

export const VOICE_MODEL = "supertonic-3";

export interface VoiceChoice {
  readonly id: string;
  readonly label: string;
  readonly note: string;
}
/** Reads nothing: he asks, the Mac does it. */
export const NO_VOICE = "off";
/**
 * No voice, HoàiMy, then the voices of the local model that read Vietnamese well, with their pitch as measured
 * on this Mac.
 */
export const VOICES: ReadonlyArray<VoiceChoice> = [
  { id: NO_VOICE, label: "Không đọc", note: "Chỉ làm, không nói" },
  { id: HOAI_MY, label: "Hoài My", note: "Microsoft, cần mạng" },
  { id: "F1", label: "Nữ dễ thương", note: "216 Hz, mềm" },
  { id: "F2", label: "Nữ trong", note: "235 Hz, cao" },
  { id: "M3", label: "Nam trầm", note: "111 Hz, gọn" },
  { id: "M5", label: "Nam ấm", note: "111 Hz, chậm rãi" },
  { id: "M2", label: "Nam rất trầm", note: "99 Hz" },
  { id: "M4", label: "Nam sáng", note: "151 Hz, rõ nhất" },
  { id: "F3", label: "Nữ trầm", note: "190 Hz, rõ" },
  { id: "F5", label: "Nữ ấm", note: "190 Hz" },
];
export const DEFAULT_VOICE: string = NO_VOICE;
/** Reads in place of HoàiMy when Microsoft does not answer. */
const BACKUP_VOICE = "F1";

const connectionOf = (environmentId: EnvironmentId) => {
  const prepared = readPreparedConnection(environmentId);
  if (!prepared) throw new Error("Not connected to this Mac.");
  return prepared;
};

export function transcribe(
  environmentId: EnvironmentId,
  pcm: Float32Array,
  options: SpeechTranscriptionOptions,
): Promise<string> {
  const prepared = connectionOf(environmentId);
  // PCM16 halves the upload; older environments only take Float32.
  const upload = prepared.descriptor?.capabilities.voicePcm16
    ? { s16le: encodeSpeechPcm16(pcm) }
    : new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  return runEnvironmentSpeech(transcribeEnvironmentPcm(prepared, upload, options, () => true)).then(
    (result) => result.text,
  );
}

export async function openMicrophone(onAudio: (pcm: Float32Array) => void): Promise<() => void> {
  const deviceId = await chooseRecordingMicrophone().catch(() => "");
  const wanted: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
  };
  const stream = await navigator.mediaDevices
    .getUserMedia({ audio: deviceId ? { ...wanted, deviceId: { exact: deviceId } } : wanted })
    .catch((error: unknown) => {
      if (!deviceId) throw error;
      return navigator.mediaDevices.getUserMedia({ audio: wanted });
    });
  const context = new AudioContext();
  const stop = () => {
    for (const track of stream.getTracks()) track.stop();
    void context.close().catch(() => {});
  };
  try {
    await context.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(context, "t3-pcm-capture", { channelCount: 1 });
    // The worklet also reports a level as a number; the engine measures the sound itself.
    node.port.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (data instanceof Float32Array) onAudio(data);
    };
    context.createMediaStreamSource(stream).connect(node);
    node.connect(context.destination);
    await context.resume();
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- AudioWorklet MessagePorts do not accept a target origin
    node.port.postMessage("start");
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

let output: { readonly context: AudioContext; readonly meter: AnalyserNode } | null = null;
function speaker() {
  if (output) return output;
  const context = new AudioContext();
  const meter = context.createAnalyser();
  meter.fftSize = 1024;
  meter.connect(context.destination);
  return (output = { context, meter });
}

/** Two short tones that tell, without looking, that the assistant opened, heard or left. */
export function chime(kind: "open" | "heard" | "close"): void {
  const { context } = speaker();
  void context.resume();
  const notes = kind === "open" ? [520, 780] : kind === "close" ? [620, 410] : [880];
  notes.forEach((frequency, i) => {
    const tone = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + i * 0.065;
    tone.type = "sine";
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(kind === "heard" ? 0.025 : 0.05, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
    tone.connect(gain).connect(context.destination);
    tone.start(start);
    tone.stop(start + 0.16);
  });
}

function playback(buffer: AudioBuffer): Clip {
  const { context, meter } = speaker();
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  source.connect(gain).connect(meter);
  const ended = new Promise<void>((resolve) => {
    source.onended = () => resolve();
  });
  let isStarted = false;
  return {
    play: () => {
      isStarted = true;
      void context.resume();
      source.start();
      return ended;
    },
    pause: () => void context.suspend(),
    resume: () => void context.resume(),
    stop: () => {
      void context.resume();
      if (!isStarted) return;
      // A short fade, so that cutting a word off does not click.
      gain.gain.setTargetAtTime(0, context.currentTime, 0.012);
      source.stop(context.currentTime + 0.05);
    },
  };
}

/** The Mac's own voice, for when the local model cannot speak yet. */
function systemClip(sentence: string): Clip {
  const utterance = new SpeechSynthesisUtterance(sentence);
  utterance.lang = "vi-VN";
  utterance.rate = 1.08;
  utterance.voice = speechSynthesis.getVoices().find(({ lang }) => lang.startsWith("vi")) ?? null;
  return {
    play: () =>
      new Promise<void>((resolve) => {
        utterance.onend = () => resolve();
        utterance.onerror = () => resolve();
        speechSynthesis.cancel();
        speechSynthesis.speak(utterance);
      }),
    pause: () => speechSynthesis.pause(),
    resume: () => speechSynthesis.resume(),
    stop: () => speechSynthesis.cancel(),
  };
}

/** Loudness of the system voice, which cannot be measured: a steady middle value. */
const SYSTEM_LEVEL = 0.05;

export function localVoice(
  environmentId: () => EnvironmentId,
  voice: () => string,
  onFallback: () => void,
): Voice {
  let isSystem = false;
  /** The one word said before every answer, so that it never waits. */
  const ready = new Map<string, AudioBuffer>();
  const samples = new Float32Array(1024);
  return {
    load: async (sentence) => {
      const text = sayInVietnamese(sentence);
      const key = `${voice()}:${text}`;
      const kept = ready.get(key);
      if (kept) {
        isSystem = false;
        return playback(kept);
      }
      const keep = (audio: AudioBuffer) => {
        isSystem = false;
        return playback(audio);
      };
      try {
        if (voice() === HOAI_MY) {
          const sound = await sayWithHoaiMy(text).catch(() => null);
          if (sound) {
            const audio = await speaker().context.decodeAudioData(sound);
            if (sentence === ACK) ready.set(key, audio);
            return keep(audio);
          }
        }
        const prepared = connectionOf(environmentId());
        const speech = await runEnvironmentSpeech(
          startSpeechSynthesis(prepared, "local", {
            text,
            model: VOICE_MODEL,
            voice: voice() === HOAI_MY ? BACKUP_VOICE : voice(),
            speed: 1.05,
            language: "vi",
          }),
        );
        const response = await fetch(speech.url, { signal: AbortSignal.timeout(30_000) });
        if (!response.ok) throw new Error(`Voice answered ${response.status}`);
        const audio = await speaker().context.decodeAudioData(await response.arrayBuffer());
        // A stand-in is not kept, so that HoàiMy is asked again next time.
        if (sentence === ACK && voice() !== HOAI_MY) ready.set(key, audio);
        return keep(audio);
      } catch {
        isSystem = true;
        onFallback();
        return systemClip(text);
      }
    },
    level: () => {
      if (isSystem) return SYSTEM_LEVEL;
      speaker().meter.getFloatTimeDomainData(samples);
      let energy = 0;
      for (const sample of samples) energy += sample * sample;
      return Math.sqrt(energy / samples.length);
    },
  };
}
