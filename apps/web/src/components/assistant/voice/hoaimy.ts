/**
 * HoàiMy, the Vietnamese voice of Microsoft. A small process on this Mac, the one that runs the
 * ears, sends the sentence to Microsoft and answers with its MP3.
 */
export const HOAI_MY = "hoaimy";

const HOAI_MY_URL = "ws://127.0.0.1:18992";
/** The process gives up after 5.5 seconds. */
const LONGEST_WAIT_MS = 7_000;

export function sayWithHoaiMy(text: string, url = HOAI_MY_URL): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    const end = () => {
      clearTimeout(late);
      socket.close();
      // Nothing happens when the sound has arrived already.
      reject(new Error("HoàiMy did not answer."));
    };
    const late = setTimeout(end, LONGEST_WAIT_MS);
    socket.onopen = () => socket.send(text);
    socket.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (data instanceof ArrayBuffer && data.byteLength > 0) resolve(data);
      end();
    };
    socket.onclose = end;
  });
}
