/**
 * Decides when somebody speaks and when a turn ends. Pipecat hears the voice; the loudness of the
 * microphone stands in while it cannot be reached.
 */

const SAMPLE_RATE = 16_000;
/** Loudness is measured over frames of 20 ms. */
export const FRAME_MS = 20;
export const FRAME_SAMPLES = (SAMPLE_RATE * FRAME_MS) / 1000;

/** The quietest speech that counts, as RMS. A silent room sits far below it. */
const LEAST_SPEECH = 0.012;
const OVER_NOISE = 3.2;
/** How much of what the loudspeaker plays may come back into the microphone. */
const ECHO_SHARE = 0.6;

export interface Room {
  /** Loudness of the room when nobody speaks. */
  readonly noise: number;
}
export const QUIET_ROOM: Room = { noise: 0.002 };

export const rmsOf = (frame: Float32Array) => {
  let energy = 0;
  for (const sample of frame) energy += sample * sample;
  return Math.sqrt(energy / Math.max(1, frame.length));
};

/**
 * Whether a frame holds a voice. `playing` is the loudness of what the assistant says at the same
 * time, so that its own words coming back do not count.
 */
export function isVoice(room: Room, rms: number, playing = 0): boolean {
  return rms >= Math.max(LEAST_SPEECH, room.noise * OVER_NOISE) + playing * ECHO_SHARE;
}

/** Follows the noise of the room: down at once, up slowly, and not at all while somebody speaks. */
export function listenToRoom(room: Room, rms: number, hasVoice: boolean): Room {
  if (hasVoice) return room;
  return { noise: rms < room.noise ? rms : room.noise + (rms - room.noise) * 0.02 };
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** A sentence that closes itself: he asked, or ended on a polite particle. */
const CLOSED =
  /(\?\s*$)|(^|\s)(ạ|nhé|nha|nhỉ|không|chưa|vậy|đi|được|rồi|thôi|luôn|giúp anh|cho anh)[.!]?\s*$/u;
/** A sentence that plainly goes on. */
const OPEN =
  /(,\s*$)|(^|\s)(ờ|ừm|ừ thì|à|thì|là|và|với|nhưng|mà|hay|hoặc|của|cho|về|để|vì|nếu|khi|rằng|cái|những|các)[.…]?\s*$/u;

export const PAUSE_MS = { command: 400, closed: 550, usual: 800, open: 1_400 } as const;
/** The longest wait while Pipecat listens but has not called the sentence finished. */
const LONGEST_PAUSE_MS = 2_000;

const lowered = (heard: string) => heard.trim().toLowerCase();
/** How long he must be quiet before the turn is his no longer, going by the words alone. */
export function pauseAfter(heard: string): number {
  const text = lowered(heard);
  if (text === "") return PAUSE_MS.usual;
  if (OPEN.test(text)) return PAUSE_MS.open;
  return CLOSED.test(text) ? PAUSE_MS.closed : PAUSE_MS.usual;
}

/**
 * Whether a pause ends his turn while Pipecat listens. `isFinished` is what Smart Turn heard in his
 * voice, `heard` the words so far, or null while they are still being written down. Either one may
 * end the turn; words that plainly go on hold it open. `isCommand`: they are a whole command.
 */
export function isTurnOver(
  silence: number,
  isFinished: boolean,
  heard: string | null,
  isCommand = false,
): boolean {
  if (silence <= 0) return false;
  if (silence >= LONGEST_PAUSE_MS) return true;
  if (heard === null) return isFinished && silence >= PAUSE_MS.open;
  const text = lowered(heard);
  // He is looking for the next word: only the longest wait ends a sentence that plainly goes on.
  if (OPEN.test(text)) return false;
  return (
    isFinished ||
    silence >= PAUSE_MS.open ||
    (isCommand && silence >= PAUSE_MS.command) ||
    (CLOSED.test(text) && silence >= PAUSE_MS.usual)
  );
}

/** What speech models write when they hear a noise and no words. */
const NOISE_WORDS = new Set([
  "quý vị ạ",
  "cảm ơn các bạn",
  "cảm ơn các bạn đã theo dõi",
  "cảm ơn các bạn đã xem video",
  "hãy subscribe cho kênh",
  "ờ",
  "ừm",
  "ạ",
  "hừm",
  "ha",
  "you",
  "thank you",
]);
export const isNoise = (heard: string) => {
  const text = plain(heard);
  // Coughs and far voices come back as a word in Chinese or Korean, which he does not speak.
  return !/[\p{Script=Latin}\p{N}]/u.test(text) || NOISE_WORDS.has(text);
};

/** Words that only mean "be quiet". They stop the voice and are not sent to the assistant. */
const STOP =
  /^(thôi|dừng|dừng lại|ngừng|ngừng lại|im|im đi|im lặng|đủ rồi|thôi được rồi|được rồi thôi|stop|khoan|khoan đã|chờ đã)( (em|nhé|nha|đã|đi|ạ))*$/u;
export const isStopWord = (heard: string) => STOP.test(plain(heard));

/** Whether what was heard is the assistant's own voice coming back from the loudspeaker. */
export function isEcho(heard: string, saying: string): boolean {
  const words = plain(heard).split(" ");
  if (words.length < 2) return false;
  const said = ` ${plain(saying)} `;
  let found = 0;
  for (let i = 0; i + 1 < words.length; i += 1) {
    if (said.includes(` ${words[i]} ${words[i + 1]} `)) found += 1;
  }
  return found / (words.length - 1) >= 0.6;
}
