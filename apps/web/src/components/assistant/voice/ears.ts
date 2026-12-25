/**
 * Pipecat's ears: Silero VAD and Smart Turn v3 in a small process on this Mac, which T3 Companion
 * keeps running. It only says when he speaks and when his sentence is finished.
 */

export type EarsEvent =
  /** A voice is heard. */
  | { readonly type: "voice" }
  /** The voice stopped about 200 ms ago. */
  | { readonly type: "quiet" }
  /** The sentence is finished, he is not only pausing. */
  | { readonly type: "end" };

export interface Ears {
  /** False while the process cannot be reached. The engine then listens by loudness. */
  readonly isReady: boolean;
  send(pcm: Float32Array): void;
  close(): void;
}

const EARS_URL = "ws://127.0.0.1:18991";
/** A quarter of a second of sound waiting means nothing is listening. */
const MOST_WAITING = 8_000;

export function eventOf(data: unknown): EarsEvent | { readonly type: "ready" } | null {
  if (typeof data !== "string") return null;
  try {
    const type = (JSON.parse(data) as { type?: unknown }).type;
    return type === "ready" || type === "voice" || type === "quiet" || type === "end"
      ? { type }
      : null;
  } catch {
    return null;
  }
}

export function int16Of(pcm: Float32Array): Int16Array<ArrayBuffer> {
  const samples = new Int16Array(pcm.length);
  for (let i = 0; i < pcm.length; i += 1) {
    samples[i] = Math.max(-1, Math.min(1, pcm[i]!)) * 32_767;
  }
  return samples;
}

export function connectEars(onEvent: (event: EarsEvent) => void, url = EARS_URL): Ears {
  let isReady = false;
  let isClosed = false;
  let socket: WebSocket | null = null;
  let again: ReturnType<typeof setTimeout> | undefined;

  const connect = () => {
    socket = new WebSocket(url);
    socket.onmessage = ({ data }: MessageEvent<unknown>) => {
      const event = eventOf(data);
      if (event?.type === "ready") isReady = true;
      else if (event) onEvent(event);
    };
    socket.onclose = () => {
      isReady = false;
      // The process restarts by itself; try again while the conversation is open.
      if (!isClosed) again = setTimeout(connect, 2_000);
    };
  };
  connect();

  return {
    get isReady() {
      return isReady;
    },
    send(pcm) {
      if (isReady && socket && socket.bufferedAmount < MOST_WAITING) socket.send(int16Of(pcm));
    },
    close() {
      isClosed = true;
      isReady = false;
      clearTimeout(again);
      socket?.close();
    },
  };
}
