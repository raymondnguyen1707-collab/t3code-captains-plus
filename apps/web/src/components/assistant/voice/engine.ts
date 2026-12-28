/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
/**
 * One conversation by voice. The microphone stays open: Pipecat hears where a sentence ends, the
 * engine sends it to be written down, reads the answer while it arrives and stops as soon as he
 * talks over it.
 *
 * Time is counted in microphone frames, so a window behind other apps behaves the same.
 */
import {
  FRAME_MS,
  FRAME_SAMPLES,
  isEcho,
  isNoise,
  isStopWord,
  isTurnOver,
  isVoice,
  listenToRoom,
  PAUSE_MS,
  pauseAfter,
  QUIET_ROOM,
  rmsOf,
} from "./endpoint.logic";
import { type Ears, type EarsEvent } from "./ears";
import { type Speaker } from "./speaker";

export type VoicePhaseNow =
  | "off"
  | "opening"
  | "listening"
  | "hearing"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "muted";

export interface VoiceState {
  readonly phase: VoicePhaseNow;
  /** Loudness of whoever talks now, from 0 to 1. */
  readonly level: number;
  /** What he said last. */
  readonly heard: string;
  /** The sentence being read. */
  readonly sentence: string;
  readonly error: string | null;
}

export interface VoiceEvents {
  /** A sentence of his, ready for the assistant. */
  onUtterance(text: string): void;
  /** He told the assistant to be quiet. */
  onStop(): void;
  /** Nobody has said anything for a long while. */
  onIdle(): void;
}

export interface VoiceIO {
  openMicrophone(onAudio: (pcm: Float32Array) => void): Promise<() => void>;
  transcribe(pcm: Float32Array): Promise<string>;
  /** Whether the words are a whole command, which needs no long pause to end it. */
  isCommand?(heard: string): boolean;
  /** Whether answers are only shown. */
  isSilent?(): boolean;
  /** Pipecat, when it runs on this Mac. */
  openEars?(onEvent: (event: EarsEvent) => void): Ears;
}

/** Frames kept from before the voice was noticed, so that the first syllable is not lost. */
const PREROLL = 500 / FRAME_MS;
/** Frames of voice before it counts as speech, and as speech over the assistant's own voice. */
const TO_START = 80 / FRAME_MS;
const TO_BARGE_IN = 220 / FRAME_MS;
/** A turn with less voice than this was a cough or a door. */
const LEAST_VOICE = 180 / FRAME_MS;
/** Writing down starts this long into a pause, and is ready when the turn ends. */
const EARLY = 240 / FRAME_MS;
const LONGEST = 45_000 / FRAME_MS;
const IDLE = 60_000 / FRAME_MS;
/** Pipecat calls a voice after 200 ms of it, and its end 200 ms later. */
const EARS_LAG = 200 / FRAME_MS;

interface Turn {
  frames: Float32Array[];
  voiced: number;
  quiet: number;
  /** Frames there were when the last voice was heard. */
  lastVoice: number;
  /** He started while the assistant was talking. */
  readonly isOverVoice: boolean;
  /** Smart Turn heard the sentence finish. */
  isFinished: boolean;
  /** The words so far; `heard` stays null until they are written down. */
  early: { readonly frames: number; readonly text: Promise<string>; heard: string | null } | null;
}

const joined = (frames: ReadonlyArray<Float32Array>) => {
  const all = new Float32Array(frames.length * FRAME_SAMPLES);
  frames.forEach((frame, i) => all.set(frame, i * FRAME_SAMPLES));
  return all;
};

export class VoiceEngine {
  private state: VoiceState = {
    phase: "off",
    level: 0,
    heard: "",
    sentence: "",
    error: null,
  };
  private readonly listeners = new Set<() => void>();
  private events: VoiceEvents | null = null;
  private room = QUIET_ROOM;
  private turn: Turn | null = null;
  /** The turn being written down. He may still add to it. */
  private pending: Turn | null = null;
  private ears: Ears | null = null;
  private isEarsVoice = false;
  /** The last half second of sound, whether or not a turn holds it too. */
  private preroll: Float32Array[] = [];
  /** Frames since the last turn ended. */
  private sinceTurn = 0;
  private run = 0;
  private idle = 0;
  private closeMicrophone: (() => void) | null = null;
  /** 0 while closed. Every conversation gets its own, so that late results of an old one are dropped. */
  private session = 0;
  private opened = 0;
  /** Grows with every new turn of his. */
  private turnNumber = 0;
  private isAwaiting = false;
  private isTranscribing = false;
  private isMuted = false;
  /** The conversation whose microphone is being opened now, or 0. */
  private openingFor = 0;
  private rest = new Float32Array(0);
  private writing: Promise<unknown> = Promise.resolve();

  private readonly io: VoiceIO;
  private readonly speaker: Speaker;

  constructor(io: VoiceIO, speaker: Speaker) {
    this.io = io;
    this.speaker = speaker;
    speaker.onChange = () => {
      if (speaker.isActive) this.idle = 0;
      this.publish({ sentence: speaker.sentence });
    };
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  readonly snapshot = () => this.state;

  get isOpen() {
    return this.state.phase !== "off";
  }

  listenWith(events: VoiceEvents) {
    this.events = events;
  }

  private phaseNow(): VoicePhaseNow {
    if (this.session === 0) return "off";
    if (this.turn) return "hearing";
    if (this.isTranscribing) return "transcribing";
    if (this.speaker.isActive) return "speaking";
    if (this.isAwaiting) return "thinking";
    if (this.openingFor === this.session) return "opening";
    return this.isMuted ? "muted" : "listening";
  }

  private publish(patch: Partial<VoiceState> = {}) {
    const next = { ...this.state, ...patch, phase: this.phaseNow() };
    const keys = Object.keys(next) as Array<keyof VoiceState>;
    if (keys.every((key) => next[key] === this.state[key])) return;
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  async open(withMicrophone = true): Promise<void> {
    if (this.session !== 0) return;
    this.session = ++this.opened;
    this.isMuted = !withMicrophone;
    this.publish({ heard: "", sentence: "", error: null });
    if (withMicrophone) await this.listen();
  }

  private async listen(): Promise<void> {
    const session = this.session;
    if (this.closeMicrophone || this.openingFor === session) return;
    this.openingFor = session;
    this.isMuted = false;
    this.publish({ error: null });
    this.ears ??= this.io.openEars?.((event) => this.heed(event)) ?? null;
    try {
      const close = await this.io.openMicrophone((pcm) => {
        if (session === this.session && !this.isMuted) this.hear(pcm);
      });
      if (session !== this.session || this.isMuted) close();
      else this.closeMicrophone = close;
    } catch {
      if (session === this.session) {
        this.isMuted = true;
        this.publish({ error: "Em chưa mở được micro ạ." });
      }
    } finally {
      if (this.openingFor === session) this.openingFor = 0;
      this.publish();
    }
  }

  private release() {
    this.closeMicrophone?.();
    this.closeMicrophone = null;
    this.ears?.close();
    this.ears = null;
    this.isEarsVoice = false;
    this.turn = null;
    this.pending = null;
    this.preroll = [];
    this.rest = new Float32Array(0);
    this.run = 0;
    this.idle = 0;
  }

  mute() {
    if (this.session === 0) return;
    this.isMuted = true;
    this.release();
    this.speaker.resume();
    this.publish({ level: 0 });
  }

  unmute() {
    if (this.session !== 0) void this.listen();
  }

  close() {
    if (this.session === 0) return;
    this.session = 0;
    this.isAwaiting = false;
    this.isTranscribing = false;
    this.release();
    this.speaker.cancel();
    this.publish({ level: 0, heard: "", sentence: "", error: null });
  }

  /** A question went to the assistant by another way, such as the keyboard. */
  expect() {
    this.isAwaiting = true;
    this.idle = 0;
    this.speaker.cancel();
    this.publish();
  }

  /** Nothing more is coming for the last question. */
  settle() {
    this.isAwaiting = false;
    this.publish();
  }

  /** The sentences of the answer so far. Only the new ones are read. */
  answer(id: string, sentences: ReadonlyArray<string>, isDone: boolean) {
    if (this.session === 0) return;
    if (!this.io.isSilent?.()) this.speaker.read(id, sentences);
    if (isDone) this.isAwaiting = false;
    this.publish();
  }

  /** Stops the voice without closing the conversation. */
  hush() {
    this.speaker.cancel();
    this.isAwaiting = false;
    this.publish();
  }

  /** Ends his turn now, for a press on the orb. */
  finishNow() {
    if (this.turn) void this.finish();
  }

  private hear(pcm: Float32Array) {
    this.ears?.send(pcm);
    let audio = pcm;
    if (this.rest.length > 0) {
      audio = new Float32Array(this.rest.length + pcm.length);
      audio.set(this.rest);
      audio.set(pcm, this.rest.length);
    }
    let loudest = 0;
    let at = 0;
    for (; at + FRAME_SAMPLES <= audio.length; at += FRAME_SAMPLES) {
      const frame = audio.slice(at, at + FRAME_SAMPLES);
      const rms = rmsOf(frame);
      loudest = Math.max(loudest, rms);
      this.hearFrame(frame, rms);
    }
    this.rest = audio.slice(at);
    const own = this.speaker.isActive && !this.turn ? this.speaker.level() : loudest;
    this.publish({ level: Math.round(Math.min(1, own * 6) * 100) / 100 });
  }

  /** What Pipecat heard. */
  private heed(event: EarsEvent) {
    if (this.session === 0 || this.isMuted) return;
    this.isEarsVoice = event.type === "voice";
    const turn = this.turn;
    if (!turn || event.type === "voice") return;
    if (event.type === "quiet") {
      turn.quiet = Math.max(turn.quiet, EARS_LAG);
      turn.lastVoice = Math.max(1, turn.frames.length - EARS_LAG);
      if (turn.voiced >= LEAST_VOICE) this.writeEarly(turn);
    } else if (turn.quiet > 0) turn.isFinished = true;
  }

  private hearFrame(frame: Float32Array, rms: number) {
    const playing = this.speaker.isAudible ? this.speaker.level() : 0;
    const isLoud = isVoice(this.room, rms, playing);
    this.room = listenToRoom(this.room, rms, isLoud);
    const hasEars = this.ears?.isReady === true;
    const voice = hasEars ? this.isEarsVoice : isLoud;
    const turn = this.turn;
    this.preroll.push(frame);
    if (this.preroll.length > PREROLL) this.preroll.shift();
    if (!turn) {
      this.sinceTurn += 1;
      this.run = voice ? this.run + 1 : 0;
      const need = hasEars ? 1 : this.speaker.isAudible ? TO_BARGE_IN : TO_START;
      if (this.run >= need) this.begin(hasEars ? EARS_LAG : this.run);
      else if (!this.speaker.isActive && !this.isAwaiting && ++this.idle === IDLE) {
        this.events?.onIdle();
      }
      return;
    }
    turn.frames.push(frame);
    if (voice) {
      turn.voiced += 1;
      turn.quiet = 0;
      turn.isFinished = false;
      turn.lastVoice = turn.frames.length;
    } else turn.quiet += 1;

    if (!hasEars && turn.quiet === EARLY && turn.voiced >= LEAST_VOICE) this.writeEarly(turn);
    const heard = turn.early && turn.early.frames >= turn.lastVoice ? turn.early.heard : null;
    const silence = turn.quiet * FRAME_MS;
    const isOver = hasEars
      ? isTurnOver(
          silence,
          turn.isFinished,
          heard,
          heard !== null && silence >= PAUSE_MS.command && this.io.isCommand?.(heard) === true,
        )
      : silence >= pauseAfter(heard ?? "");
    if (isOver || turn.frames.length >= LONGEST) void this.finish();
  }

  private begin(voiced: number) {
    // The voice stops the moment he speaks, and goes on if it turns out to be nothing.
    this.speaker.pause();
    this.turnNumber += 1;
    // He had not finished after all: what is being written down belongs to this turn.
    const before = this.pending && this.pending.frames.length < LONGEST ? this.pending : null;
    this.pending = null;
    this.isTranscribing = false;
    // The turn before already holds the frames up to its end.
    const fresh = before ? this.preroll.slice(-this.sinceTurn) : this.preroll;
    const frames = [...(before?.frames ?? []), ...fresh];
    this.turn = {
      frames,
      voiced: (before?.voiced ?? 0) + voiced,
      quiet: 0,
      lastVoice: frames.length,
      isOverVoice: (before?.isOverVoice ?? false) || this.speaker.isActive,
      isFinished: false,
      early: null,
    };
    this.run = 0;
    this.idle = 0;
  }

  /** One recording is written down at a time. */
  private write(pcm: Float32Array): Promise<string> {
    const text = this.writing.then(() => this.io.transcribe(pcm));
    this.writing = text.catch(() => {});
    return text;
  }

  private writeEarly(turn: Turn) {
    if (turn.early && turn.early.frames >= turn.lastVoice) return;
    const early = {
      frames: turn.frames.length,
      text: this.write(joined(turn.frames)),
      heard: null as string | null,
    };
    turn.early = early;
    void early.text.then(
      (text) => {
        early.heard = text;
      },
      () => {},
    );
  }

  private async finish() {
    const turn = this.turn;
    if (!turn) return;
    this.turn = null;
    this.sinceTurn = 0;
    if (turn.voiced < LEAST_VOICE) {
      this.speaker.resume();
      this.publish();
      return;
    }
    const session = this.session;
    const number = this.turnNumber;
    this.pending = turn;
    this.isTranscribing = true;
    this.publish();
    let text: string;
    try {
      // What was written during the pause is complete when no voice came after it.
      text = await (turn.early && turn.early.frames >= turn.lastVoice
        ? turn.early.text
        : this.write(joined(turn.frames)));
    } catch {
      if (session !== this.session || number !== this.turnNumber) return;
      this.pending = null;
      this.isTranscribing = false;
      this.speaker.resume();
      this.publish({ error: "Em chưa chép được câu vừa nói. Anh nói lại giúp em ạ." });
      return;
    }
    // He went on talking while this was written down: the newer turn holds these words too.
    if (session !== this.session || number !== this.turnNumber) return;
    this.pending = null;
    this.isTranscribing = false;
    text = text.trim();
    if (isNoise(text) || (turn.isOverVoice && isEcho(text, this.speaker.text))) {
      this.speaker.resume();
      this.publish();
      return;
    }
    if (isStopWord(text) && (turn.isOverVoice || this.isAwaiting)) {
      this.speaker.cancel();
      this.isAwaiting = false;
      this.publish({ heard: text, error: null });
      this.events?.onStop();
      return;
    }
    this.speaker.cancel();
    this.isAwaiting = true;
    this.publish({ heard: text, error: null });
    this.events?.onUtterance(text);
  }
}
