import { DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS } from "@t3tools/contracts";
import { encodeSpeechPcmRequest } from "@t3tools/shared/speech";
import { describe, expect, it, vi } from "vite-plus/test";

import { type Ears, type EarsEvent, eventOf, int16Of } from "./ears";
import {
  FRAME_SAMPLES,
  isEcho,
  isNoise,
  isStopWord,
  isTurnOver,
  pauseAfter,
} from "./endpoint.logic";
import { VoiceEngine } from "./engine";
import { connectGemini } from "./gemini";
import { ACK, afterAck, sayInVietnamese, sentencesOf, speakable } from "./sentences.logic";
import { Speaker } from "./speaker";
import { wordsToListenFor } from "./vocabulary";

describe("the words sent with a recording", () => {
  // A request the dictionary check refuses never leaves the app, so nothing he says is heard.
  it.each([
    ["none of his own", []],
    ["his own repeating built-in ones", [{ term: "Zalo", aliases: ["du túp"] }]],
  ])("is accepted with %s", (_, personal) => {
    const options = {
      ...DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
      speechCustomWords: wordsToListenFor(personal),
    };
    expect(() => encodeSpeechPcmRequest(new Uint8Array(16), options)).not.toThrow();
  });
});

describe("when a turn ends", () => {
  it("goes by the words while Pipecat is away", () => {
    expect(pauseAfter("mở lịch cho anh nhé")).toBe(550);
    expect(pauseAfter("mở lịch hôm nay")).toBe(800);
    expect(pauseAfter("anh muốn hỏi về")).toBe(1_400);
  });

  it("trusts Pipecat, but waits when the words plainly go on", () => {
    expect(isTurnOver(0, true, "mở lịch")).toBe(false);
    expect(isTurnOver(220, true, "mở lịch hôm nay")).toBe(true);
    // The words are still on the way.
    expect(isTurnOver(220, true, null)).toBe(false);
    expect(isTurnOver(1_400, true, null)).toBe(true);
    expect(isTurnOver(1_600, true, "nhắc anh gọi khách và")).toBe(false);
    expect(isTurnOver(2_000, true, "nhắc anh gọi khách và")).toBe(true);
    // Smart Turn is unsure: closing words end it, others wait for Pipecat.
    expect(isTurnOver(800, false, "được rồi nhé")).toBe(true);
    expect(isTurnOver(1_200, false, "mở lịch hôm nay")).toBe(false);
    // With the words known and complete, it does not wait the full two seconds.
    expect(isTurnOver(1_400, false, "mở lịch hôm nay")).toBe(true);
    expect(isTurnOver(1_400, false, "nhắc anh gọi khách và")).toBe(false);
    expect(isTurnOver(2_000, false, null)).toBe(true);
    // A whole command waits for nobody.
    expect(isTurnOver(380, false, "mở youtube", true)).toBe(false);
    expect(isTurnOver(400, false, "mở youtube", true)).toBe(true);
  });

  it("knows noise, a command to be quiet and its own voice", () => {
    expect(isNoise("Ừm.")).toBe(true);
    expect(isNoise("ạ")).toBe(true);
    expect(isNoise("对。")).toBe(true);
    expect(isNoise("mở lịch")).toBe(false);
    expect(isStopWord("Thôi em nhé")).toBe(true);
    expect(isStopWord("Dừng quảng cáo lại")).toBe(false);
    expect(isEcho("hôm nay anh có ba việc", "Dạ, hôm nay anh có ba việc cần duyệt.")).toBe(true);
    expect(isEcho("mở lịch ngày mai", "Dạ, hôm nay anh có ba việc cần duyệt.")).toBe(false);
  });

  it("reads Pipecat's messages and sends it 16-bit sound", () => {
    expect(eventOf('{"type":"end","p":0.9}')).toEqual({ type: "end" });
    expect(eventOf('{"type":"other"}')).toBeNull();
    expect(eventOf("not json")).toBeNull();
    expect([...int16Of(new Float32Array([0, 1, -1, 2]))]).toEqual([0, 32_767, -32_767, 32_767]);
  });
});

describe("what is read aloud", () => {
  it("holds back the unfinished sentence and leaves out what is for the screen", () => {
    expect(sentencesOf("Dạ có ạ. Lúc ba giờ anh", false)).toEqual(["Dạ có ạ."]);
    expect(sentencesOf("Dạ có ạ. Lúc ba giờ.", true)).toEqual(["Dạ có ạ.", "Lúc ba giờ."]);
    expect(speakable("Xem **[note](a.md)** tại https://x.vn\n[mở: news]").trim()).toBe(
      "Xem note tại",
    );
  });

  it("says the first word at once, and not twice", () => {
    expect(afterAck([])).toEqual([ACK]);
    expect(afterAck(["Dạ, em mở rồi ạ.", "Xong."])).toEqual([ACK, "Em mở rồi ạ.", "Xong."]);
    expect(afterAck(["Dạ vâng ạ.", "Em làm."])).toEqual([ACK, "Em làm."]);
    expect(afterAck(["Dạo này ổn ạ."])).toEqual([ACK, "Dạo này ổn ạ."]);
  });

  it("says times and signs the Vietnamese way", () => {
    expect(sayInVietnamese("Họp 15:00, giảm 20% ngày 2/3")).toBe(
      "Họp 15 giờ, giảm 20 phần trăm ngày 2 tháng 3",
    );
  });
});

const loud = new Float32Array(FRAME_SAMPLES).fill(0.3);
const still = new Float32Array(FRAME_SAMPLES);
/** Lets the written words and the loaded voice arrive. */
const settle = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

/** An engine with a microphone, a speech model and, if asked, Pipecat that the test drives. */
function room(
  options: {
    readonly withEars?: boolean;
    readonly isSilent?: boolean;
    readonly words?: () => string;
  } = {},
) {
  let hear: (pcm: Float32Array) => void = () => {};
  let heed: (event: EarsEvent) => void = () => {};
  const heard: string[] = [];
  const written: number[] = [];
  const ears: Ears = { isReady: true, send: () => {}, close: () => {} };
  const speaker = new Speaker({
    load: () =>
      Promise.resolve({
        play: () => new Promise<void>(() => {}),
        pause: () => {},
        resume: () => {},
        stop: () => {},
      }),
    level: () => 0,
  });
  const engine = new VoiceEngine(
    {
      openMicrophone: (onAudio) => {
        hear = onAudio;
        return Promise.resolve(() => {});
      },
      transcribe: (pcm) => {
        written.push(pcm.length / FRAME_SAMPLES);
        return Promise.resolve(options.words?.() ?? "mở lịch hôm nay");
      },
      isCommand: (words) => words === "mở youtube",
      isSilent: () => options.isSilent === true,
      ...(options.withEars
        ? {
            openEars: (onEvent: (event: EarsEvent) => void) => {
              heed = onEvent;
              return ears;
            },
          }
        : {}),
    },
    speaker,
  );
  engine.listenWith({
    onUtterance: (text) => heard.push(text),
    onStop: () => heard.push("(stop)"),
    onIdle: () => {},
  });
  const feed = async (frame: Float32Array, ms: number) => {
    for (let at = 0; at < ms; at += 20) {
      hear(frame);
      await settle();
    }
  };
  return { engine, heard, written, feed, heed: (type: EarsEvent["type"]) => heed({ type }) };
}

describe("a conversation by voice", () => {
  it("sends a sentence after a short pause when it listens by loudness", async () => {
    const { engine, heard, feed } = room();
    await engine.open();
    await feed(still, 200);
    await feed(loud, 600);
    expect(engine.snapshot().phase).toBe("hearing");
    await feed(still, 700);
    expect(heard).toEqual([]);
    await feed(still, 200);
    expect(heard).toEqual(["mở lịch hôm nay"]);
    expect(engine.snapshot().phase).toBe("thinking");
  });

  it("reads nothing with the voice off, and listens again when the work is done", async () => {
    const { engine, feed } = room({ isSilent: true });
    await engine.open();
    await feed(loud, 600);
    await feed(still, 900);
    engine.answer("a", ["Dạ, em làm ngay ạ."], false);
    expect(engine.snapshot().phase).toBe("thinking");
    engine.answer("a", ["Em mở Safari rồi ạ."], true);
    expect(engine.snapshot()).toMatchObject({ phase: "listening", sentence: "" });
  });

  it("sends as soon as Pipecat calls the sentence finished", async () => {
    const { engine, heard, feed, heed } = room({ withEars: true });
    await engine.open();
    // Loudness alone starts nothing while Pipecat listens.
    await feed(loud, 200);
    expect(engine.snapshot().phase).toBe("listening");
    heed("voice");
    await feed(loud, 600);
    await feed(still, 200);
    heed("quiet");
    await feed(still, 40);
    heed("end");
    await feed(still, 40);
    expect(heard).toEqual(["mở lịch hôm nay"]);
  });

  it("does not wait for Pipecat after a whole command", async () => {
    const { engine, heard, feed, heed } = room({ withEars: true, words: () => "mở youtube" });
    await engine.open();
    heed("voice");
    await feed(loud, 600);
    heed("quiet");
    await feed(still, 400);
    expect(heard).toEqual(["mở youtube"]);
  });

  it("keeps the first half when he goes on while it is being written down", async () => {
    const { engine, heard, written, feed, heed } = room({
      withEars: true,
      words: () => "nhắc anh gọi khách và",
    });
    await engine.open();
    heed("voice");
    await feed(loud, 600);
    heed("quiet");
    heed("end");
    await feed(still, 400);
    // The words end with "và", so it waits, and he goes on.
    await feed(still, 1_000);
    expect(heard).toEqual([]);
    heed("voice");
    await feed(loud, 600);
    heed("quiet");
    heed("end");
    await feed(still, 2_000);
    expect(heard).toEqual(["nhắc anh gọi khách và"]);
    expect(written.at(-1)).toBeGreaterThan(70);
  });

  it("stops the voice when he talks over it, and obeys a word to be quiet", async () => {
    const { engine, heard, feed, heed } = room({ withEars: true, words: () => "thôi" });
    await engine.open();
    engine.answer("a", ["Dạ, hôm nay anh có ba việc cần duyệt."], true);
    await settle();
    expect(engine.snapshot().phase).toBe("speaking");
    heed("voice");
    await feed(loud, 400);
    expect(engine.snapshot().phase).toBe("hearing");
    heed("quiet");
    heed("end");
    await feed(still, 100);
    expect(heard).toEqual(["(stop)"]);
    expect(engine.snapshot().phase).toBe("listening");
  });

  it("releases everything when it closes", async () => {
    const { engine, feed } = room({ withEars: true });
    await engine.open();
    await feed(loud, 100);
    engine.close();
    expect(engine.snapshot().phase).toBe("off");
  });
});

describe("Gemini as the ears", () => {
  class Line {
    static all: Line[] = [];
    sent: Array<Record<string, any>> = [];
    isClosed = false;
    onopen: () => void = () => {};
    onclose: (event: { reason: string }) => void = () => {};
    onmessage: (event: { data: string }) => void = () => {};
    constructor(readonly answers: ReadonlyArray<object | null>) {
      Line.all.push(this);
      queueMicrotask(() => this.onopen());
    }
    send(text: string) {
      const message = JSON.parse(text) as Record<string, any>;
      this.sent.push(message);
      const count = this.sent.filter((it) => it.realtimeInput?.activityEnd).length;
      const args = message.realtimeInput?.activityEnd ? this.answers[count - 1] : null;
      if (message.setup) this.tell({ setupComplete: {} });
      if (args) this.tell({ toolCall: { functionCalls: [{ id: "1", name: "heard", args }] } });
    }
    tell(message: object) {
      this.onmessage({ data: JSON.stringify(message) });
    }
    close() {
      this.isClosed = true;
    }
  }
  const withAnswers = (...answers: Array<object | null>) => {
    Line.all = [];
    const problems: Array<string | null> = [];
    const gemini = connectGemini({
      token: async () => "auth_tokens/a",
      names: () => ["Safari"],
      onProblem: (problem) => problems.push(problem),
      connect: () => new Line(answers) as unknown as WebSocket,
    });
    return { gemini, problems };
  };
  const sound = new Float32Array(40_000);

  it("sends the whole sentence between its two marks and gives back his words", async () => {
    const { gemini } = withAnswers(
      { words: "mở Safari", isForAssistant: true },
      { words: "hôm nay trời đẹp", isForAssistant: false },
    );
    expect(await gemini.hear(sound)).toBe("mở Safari");
    expect(await gemini.hear(sound)).toBe("");
    expect(Line.all).toHaveLength(1);
    const kinds = Line.all[0]!.sent.map((it) => Object.keys(it.realtimeInput ?? it)[0]);
    const once = ["activityStart", "audio", "audio", "activityEnd", "toolResponse"];
    expect(kinds).toEqual(["setup", ...once, ...once]);
  });

  it("gives up on a silent line and does not take its late answer for the next sentence", async () => {
    vi.useFakeTimers();
    try {
      const { gemini } = withAnswers(null);
      const first = expect(gemini.hear(sound)).rejects.toThrow("too long");
      await vi.advanceTimersByTimeAsync(3_000);
      await first;
      const silent = Line.all[0]!;
      expect(silent.isClosed).toBe(true);
      const second = expect(gemini.hear(sound)).rejects.toThrow("too long");
      await vi.advanceTimersByTimeAsync(100);
      silent.tell({ toolCall: { functionCalls: [{ id: "1", args: { words: "câu cũ" } }] } });
      await vi.advanceTimersByTimeAsync(3_000);
      await second;
    } finally {
      vi.useRealTimers();
    }
  });

  it("starts a new session before the old sentences cost more than the new one", async () => {
    const { gemini } = withAnswers(...Array.from({ length: 12 }, () => ({ words: "mở Safari" })));
    for (let i = 0; i < 13; i += 1) await gemini.hear(sound);
    expect(Line.all).toHaveLength(2);
    expect(Line.all[0]!.isClosed).toBe(true);
  });
});
