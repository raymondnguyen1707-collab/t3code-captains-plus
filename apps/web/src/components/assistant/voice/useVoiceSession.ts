/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
/** Ties the voice to the assistant's thread: what he says goes there, what it writes is read. */
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  downloadEnvironmentSpeechModel,
  getEnvironmentSpeechStatus,
  prepareSpeechSynthesis,
  prewarmEnvironmentSpeech,
} from "@t3tools/client-runtime/voice-input";
import {
  downloadSpeechSynthesisModel,
  getSpeechSynthesisModels,
} from "@t3tools/client-runtime/voice-input";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { create } from "zustand";

import { newMessageId } from "~/lib/utils";
import { runEnvironmentSpeech } from "~/speech/runEnvironmentSpeech";
import { useVoiceTranscriptionDestination } from "~/speech/useEnvironmentSpeechInput";
import { useLocalStorage } from "../../../hooks/useLocalStorage";
import { getClientSettings } from "../../../hooks/useSettings";
import { useThreadShell, useTimelineVisibleTurnItems } from "../../../state/entities";
import { readPreparedConnection } from "../../../state/session";
import { threadEnvironment } from "../../../state/threads";
import { useOrchestrationCommand } from "../../../state/use-orchestration-command";
import {
  type Assistant,
  openMacApp,
  quitMacApp,
  readGeminiKey,
  readGeminiToken,
  runSkill,
  stopMac,
  workOnMac,
} from "../../companion/companion";
import {
  answerTo,
  askMessage,
  isRetrying,
  noteWithoutAnswer,
  saidSince,
  workAfter,
  writtenAfter,
} from "../../myday/voiceTurn.logic";
import {
  actionsIn,
  appNamed,
  appToQuit,
  asksToKnow,
  handsNote,
  heardAs,
  isAnyBrowser,
  isForHands,
  isForHer,
  isImpatient,
  isToForget,
  isWholeCommand,
  isWrong,
  lessonIn,
  pageByHand,
  withCostAsked,
  withoutCommands,
} from "../assistant.logic";
import { forgetLesson, forgetRecent, learn, recall } from "../lessons";
import {
  chime,
  DEFAULT_VOICE,
  localVoice,
  NO_VOICE,
  openMicrophone,
  transcribe,
  VOICE_MODEL,
} from "./audio";
import { connectEars } from "./ears";
import { VoiceEngine } from "./engine";
import { ACK, afterAck, sentencesOf } from "./sentences.logic";
import { connectGemini } from "./gemini";
import { wordsToListenFor } from "./vocabulary";
import { Speaker } from "./speaker";

/** An answer this window can give by itself, without the assistant. */
export interface OwnReply {
  readonly text: string;
  /** Read aloud when the question was spoken. */
  readonly isAloud: boolean;
  /** What to do on the Mac first. The answer is only true when it succeeds. */
  readonly onMac?: () => Promise<void>;
  /** It does something, so with the voice off success needs no words. */
  readonly isAct?: boolean;
}
interface Asked {
  readonly id: string;
  readonly text: string | null;
  readonly reply: string | null;
  readonly isSpoken: boolean;
  /** The run before this question, whose end says nothing about it. */
  readonly runBefore: string | null;
  /** The mouse and keyboard work on it, not the assistant. */
  readonly isByHand?: boolean;
  /** It went to the assistant, which takes seconds: he hears "Dạ" meanwhile. */
  readonly isSent?: boolean;
  /** It was done and he can see it, so with the voice off nothing is written. */
  readonly isSeen?: boolean;
}

const VOICE_KEY = "t3code:voice:voice:v5";

/** Where this conversation runs. The engine outlives renders and reads it as it goes. */
const target = {
  thread: EnvironmentId.make("none"),
  hearing: null as EnvironmentId | null,
  voice: DEFAULT_VOICE,
  onFallback: () => {},
};

/** The hands go on when the panel closes: the question they work on, and what the assistant has not been told. */
const hands = {
  workingOn: null as string | null,
  untold: null as string | null,
  /** While a learned skill is asked for or runs: "stop" must reach it too. */
  isInSkill: false,
  /** The browser last opened for him. No name is the default one, which a web page opens in. */
  browser: null as { name: string | null; at: number; isInFront: boolean } | null,
};

/** What he says this soon after a page opened is about that page. */
const ON_PAGE_MS = 60_000;
/** After this he may well use another browser, and the hands look at the screen to know. */
const BROWSER_MS = 30 * 60_000;
const BROWSER_APP = /^(?:safari|google chrome|ego( |$)|firefox|microsoft edge|brave|arc$)/i;
const sawBrowser = (name: string | null) => {
  hands.browser = { name, at: Date.now(), isInFront: true };
};
const isOnPage = () =>
  hands.browser?.isInFront === true && Date.now() - hands.browser.at < ON_PAGE_MS;
/** Brings that browser to the front, and gives its name. */
const browserInUse = async () =>
  hands.browser && Date.now() - hands.browser.at < BROWSER_MS
    ? openMacApp(hands.browser.name ?? "trình duyệt").catch(() => null)
    : null;

/** The request with where to do it: the hands see one screen and do not know what was just opened. */
async function withPlace(request: string) {
  const browser = isOnPage() ? await browserInUse() : null;
  if (!browser) return request;
  sawBrowser(browser);
  return `${request} (trang vừa mở ở ${browser}, đang ở phía trước; làm trên trang đó nếu không nói nơi khác)`;
}

const isSilent = () => target.voice === NO_VOICE;

const spokenBy = localVoice(
  () => target.thread,
  () => target.voice,
  () => target.onFallback(),
);
/** What the panel tells about Gemini. No key: the Mac listens alone. */
export const useGemini = create<{ readonly hasKey: boolean; readonly problem: string | null }>(
  () => ({ hasKey: false, problem: null }),
);
const gemini = connectGemini({
  token: async () => {
    // A helper from before this has no such page, and then there is no key either.
    const token = (await readGeminiKey().catch(() => false)) ? await readGeminiToken() : null;
    useGemini.setState({ hasKey: token !== null });
    return token;
  },
  names: () => wordsToListenFor(getClientSettings().speechCustomWords).map(({ term }) => term),
  onProblem: (problem) => useGemini.setState({ problem }),
});
/** After the key was saved or forgotten, for the conversation that is on. */
export const changeGeminiKey = async (change: Promise<boolean>) => {
  const hasKey = await change;
  useGemini.setState({ hasKey, problem: null });
  gemini.close();
  if (hasKey && voiceEngine().isOpen) gemini.open();
};

let engine: VoiceEngine | null = null;
export function voiceEngine(): VoiceEngine {
  engine ??= new VoiceEngine(
    {
      openMicrophone: async (onAudio) => {
        const close = await openMicrophone(onAudio);
        gemini.open();
        return () => {
          close();
          gemini.close();
        };
      },
      openEars: connectEars,
      transcribe: (pcm) => {
        const onMac = target.hearing
          ? transcribe(target.hearing, pcm, {
              speechLanguage: "vi",
              speechTranslateToEnglish: false,
              speechCustomWords: wordsToListenFor(getClientSettings().speechCustomWords),
              speechRemoveFillerWords: true,
              speechSilenceFiltering: true,
            })
          : Promise.reject(new Error("No place to write speech down."));
        if (!useGemini.getState().hasKey) return onMac;
        // Both listen, so that a Gemini that fails or is slow costs him no second wait.
        onMac.catch(() => {});
        return gemini.hear(pcm).catch(() => onMac);
      },
      isCommand: isWholeCommand,
      isSilent,
    },
    new Speaker(spokenBy),
  );
  return engine;
}

/** Fetches the model that writes his words down when it is gone: without it nothing he says is heard. */
async function readyToHear(hearing: EnvironmentId, say: (note: string | null) => void) {
  const prepared = readPreparedConnection(hearing);
  if (!prepared) return;
  const status = await runEnvironmentSpeech(getEnvironmentSpeechStatus(prepared));
  if (!status.supported || status.state !== "missing-model") return say(null);
  const size = (status.size / 1e9).toFixed(1).replace(".", ",");
  say(`Máy thiếu bộ chép lời nên em chưa nghe được. Em đang tải lại (${size} GB) ạ.`);
  try {
    const { cancelled } = await runEnvironmentSpeech(
      downloadEnvironmentSpeechModel(prepared, status.modelId),
    );
    if (cancelled) throw new Error("The download was cancelled.");
    say(null);
  } catch {
    say("Em chưa tải được bộ chép lời nên chưa nghe được. Anh mở Settings, mục Voice, tải lại ạ.");
  }
}

/** Loads both models while he is still drawing breath, and fetches the voice the first time. */
async function warm(hearing: EnvironmentId, say: (note: string | null) => void) {
  const prepared = readPreparedConnection(hearing);
  if (!prepared) return;
  prewarmEnvironmentSpeech(prepared, runEnvironmentSpeech, () => true);
  if (isSilent()) return;
  const catalog = await runEnvironmentSpeech(getSpeechSynthesisModels(prepared, "local"));
  const install = catalog.models.find(({ id }) => id === VOICE_MODEL)?.install;
  if (install && install.state !== "installed") {
    say("Em đang tải giọng nói mới, chỉ một lần. Trong lúc đó em dùng giọng của máy ạ.");
    await runEnvironmentSpeech(downloadSpeechSynthesisModel(prepared, VOICE_MODEL));
    return;
  }
  await runEnvironmentSpeech(prepareSpeechSynthesis(prepared, VOICE_MODEL));
  await spokenBy.load(ACK);
}

/** The Mac drops the voice after 10 quiet minutes, and loading it again takes seconds. */
const WARM_EVERY_MS = 9 * 60_000;
/** After a conversation the next one often follows; past this the memory is given back. */
const WARM_FOR_MS = 60 * 60_000;
let keeping: ReturnType<typeof setInterval> | undefined;

function keepWarm(hearing: EnvironmentId) {
  clearInterval(keeping);
  const until = Date.now() + WARM_FOR_MS;
  keeping = setInterval(() => {
    if (Date.now() > until) clearInterval(keeping);
    else void warm(hearing, () => {}).catch(() => {});
  }, WARM_EVERY_MS);
}

export function useVoiceSession(
  assistant: Assistant,
  /** Tried first for every question, with the answer before it. */
  replyHere: (words: string, lastAnswer: string | null) => OwnReply | null,
  contextNow: () => string,
) {
  const voice = voiceEngine();
  const state = useSyncExternalStore(voice.subscribe, voice.snapshot);
  const threadRef = scopeThreadRef(
    EnvironmentId.make(assistant.environmentId),
    ThreadId.make(assistant.threadId),
  );
  const thread = useThreadShell(threadRef);
  const items = useTimelineVisibleTurnItems(threadRef);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn);
  const interruptTurn = useOrchestrationCommand(threadEnvironment.interruptTurn, {
    reportFailure: false,
  });
  const [chosenVoice, setVoice] = useLocalStorage<string, string>(
    VOICE_KEY,
    DEFAULT_VOICE,
    Schema.String,
  );
  const destination = useVoiceTranscriptionDestination();
  const hearing = destination.environmentId ?? destination.localDefaultEnvironmentId ?? null;
  const [asked, setAsked] = useState<Asked | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** Why nothing he says can be written down now. */
  const [deafNote, setDeafNote] = useState<string | null>(null);

  const run = thread?.latestRun ?? null;
  const isWaiting = asked !== null && asked.reply === null;
  const isByHand = asked?.isByHand === true;
  const isRunOver =
    !isByHand && run !== null && run.runId !== asked?.runBefore && run.completedAt !== null;
  const isWorking = isWaiting && !isRunOver;
  const isUnfinished = isWaiting && isRunOver && run.status !== "completed";
  const written = isWaiting ? writtenAfter(items, asked.id) : "";
  const finalAnswer = isUnfinished
    ? null
    : isWaiting
      ? answerTo(items, asked.id)
      : (asked?.reply ?? null);
  const answer =
    !asked || isUnfinished || (asked.isSeen && chosenVoice === NO_VOICE)
      ? null
      : (finalAnswer ?? (withoutCommands(written).trim() || null));
  const said = isWaiting ? saidSince(items, asked.id) : [];

  const interrupt = () => {
    if (hands.workingOn !== null) {
      hands.workingOn = null;
      return stopMac().catch(() => {});
    }
    if (hands.isInSkill) void stopMac().catch(() => {});
    if (!thread || !isWorking) return Promise.resolve();
    return interruptTurn({
      environmentId: thread.environmentId,
      input: { threadId: thread.id },
    });
  };

  /**
   * Does it on the Mac and tells how it went, without a turn of the assistant. Gives back whether
   * it is done, or null when it was stopped or added to a run.
   */
  const workByHand = async (words: string, isSpoken: boolean, isFromAssistant = false) => {
    if (hands.workingOn !== null) {
      // A run is on: the words go into it, and its own answer still comes.
      await workOnMac(withCostAsked(words)).catch(() =>
        setNote("Em chưa thêm được câu đó. Anh nói lại giúp em ạ."),
      );
      return null;
    }
    const id = newMessageId();
    hands.workingOn = id;
    setAsked({ id, text: words, reply: null, isSpoken, runBefore: null, isByHand: true });
    // The assistant has said something like it already.
    if (isSpoken && !isFromAssistant) voice.answer(id, ["Dạ, em làm ngay ạ."], false);
    const request = await withPlace(words);
    if (hands.workingOn !== id) {
      setAsked((now) => (now?.id === id ? { ...now, reply: "Em dừng rồi ạ." } : now));
      return null;
    }
    const { isDone, text } = await workOnMac(withCostAsked(request)).catch(() => ({
      isDone: false,
      text: "Em chưa gọi được phần điều khiển máy.",
    }));
    hands.untold = handsNote(words, `${isDone ? "xong" : "chưa xong"}: ${text}`);
    if (hands.workingOn !== id) {
      setAsked((now) => (now?.id === id ? { ...now, reply: "Em dừng rồi ạ." } : now));
      return null;
    }
    hands.workingOn = null;
    const reply = isDone ? text || "Xong rồi ạ." : `Chưa xong: ${text || "em chưa làm được ạ."}`;
    const isSeen = isDone && !asksToKnow(words);
    setAsked({ id, text: words, reply, isSpoken, runBefore: null, isByHand: true, isSeen });
    // An answer of its own: what he says during the run silences the one before.
    if (isSpoken) voice.answer(newMessageId(), sentencesOf(reply, true), true);
    else voice.settle();
    return isDone;
  };

  /**
   * Gives back other words to try, when these are a name that was written down wrongly or a sentence
   * learned before. `learnedAs` is that sentence on the second try, whose words are a command.
   */
  const attempt = useEffectEvent(async (words: string, isSpoken: boolean, learnedAs?: string) => {
    const text = words.trim();
    if (text === "") return;
    // Asking why it takes so long must not stop the work and start it over.
    const isBusy = isWorking || hands.workingOn !== null || hands.isInSkill;
    if (isBusy && isImpatient(text)) {
      if (isSpoken) voice.answer(newMessageId(), ["Dạ, em vẫn đang làm ạ."], false);
      return;
    }
    const isTalk = isSpoken && learnedAs === undefined && !isForHer(text, isBusy, answer);
    // Talk in the room must not stop the work. The engine goes on waiting for its answer.
    if (isTalk && isBusy) {
      setNote(`Em đang làm nên bỏ qua “${text}”. Nếu anh nói với em, anh thêm “em ơi” ở đầu ạ.`);
      return;
    }
    setNote(null);
    const heardAt = performance.now();
    const waited = () => Math.round(performance.now() - heardAt);
    const id = newMessageId();
    const runBefore = thread?.latestRun?.runId ?? null;
    const forgotten = isToForget(text) || isWrong(text) ? forgetRecent() : null;
    const own =
      forgotten !== null && isToForget(text)
        ? { text: `Em quên câu “${forgotten}” rồi ạ.`, isAloud: true }
        : replyHere(text, answer);
    setAsked({
      id,
      text,
      reply: own && !own.onMac ? own.text : null,
      isSpoken,
      runBefore,
      isSeen: own?.isAct === true,
    });
    /** Tells what was just done on the Mac, and the assistant with its next question. */
    const tellDone = async (reply: string, isDone = true) => {
      hands.untold = handsNote(text, reply);
      setAsked({ id, text, reply, isSpoken, runBefore, isSeen: isDone });
      if (isSpoken) voice.answer(id, [reply], true);
      else voice.settle();
      await interrupt();
    };
    if (own?.onMac) {
      const isDone = await own.onMac().then(
        () => true,
        () => false,
      );
      if (isDone) sawBrowser(null);
      await tellDone(isDone ? own.text : "Chưa xong: em chưa mở được trang đó ạ.", isDone);
      return;
    }
    if (own) {
      await interrupt();
      if (isSpoken && own.isAloud) voice.answer(id, sentencesOf(own.text, true), true);
      else voice.settle();
      return;
    }
    if (hands.workingOn !== null && isForHands(text, true)) {
      await workByHand(text, isSpoken);
      return;
    }
    hands.isInSkill = true;
    const skill = await runSkill(text, waited()).catch(() => null);
    hands.isInSkill = false;
    if (skill?.name) {
      await tellDone(skill.text, skill.isDone);
      return;
    }
    const app = appNamed(text);
    const opened = app === null ? null : await openMacApp(app, waited()).catch(() => null);
    if (opened !== null) {
      if (BROWSER_APP.test(opened)) sawBrowser(opened);
      else if (hands.browser) hands.browser.isInFront = false;
      await tellDone(`Em mở ${opened} rồi ạ.`);
      return;
    }
    const toQuit = appToQuit(text);
    const leaving = toQuit !== null && isAnyBrowser(toQuit) ? await browserInUse() : toQuit;
    const quit = leaving === null ? null : await quitMacApp(leaving, waited()).catch(() => null);
    if (quit?.name) {
      if (quit.isClosed && BROWSER_APP.test(quit.name)) hands.browser = null;
      await tellDone(
        quit.isClosed
          ? `Em đóng ${quit.name} rồi ạ.`
          : `Em đã bảo ${quit.name} đóng, nhưng nó chưa đóng hẳn. Anh xem nó có hỏi gì không ạ.`,
        quit.isClosed,
      );
      return;
    }
    // Only now: an app that is really called that goes first.
    const meant = heardAs(text);
    if (meant !== null && learnedAs === undefined) return { words: meant };
    const lesson = learnedAs === undefined ? recall(text) : null;
    if (lesson) return { words: lesson.command, learnedAs: lesson.said };
    if (learnedAs !== undefined || isForHands(text, false, isOnPage())) {
      await interrupt();
      const isDone = await workByHand(text, isSpoken);
      // It no longer works that way: the assistant works it out again next time.
      if (isDone === false && learnedAs !== undefined) forgetLesson(learnedAs);
      return;
    }
    // No skill, app or learned sentence is called that either.
    if (isTalk) {
      setAsked(asked);
      voice.settle();
      setNote(`Em bỏ qua “${text}”. Nếu anh nói với em, anh thêm “em ơi” ở đầu ạ.`);
      return;
    }
    if (thread === null) {
      voice.settle();
      setNote("Em chưa nối được với thread của mình. Anh kiểm tra kết nối T3 rồi thử lại ạ.");
      return;
    }
    // A new question replaces the one still being worked on.
    await interrupt();
    const context = [contextNow(), hands.untold].filter((line) => line !== null).join("\n");
    hands.untold = null;
    setAsked((now) => (now?.id === id ? { ...now, isSent: true } : now));
    const sent = await startTurn({
      environmentId: thread.environmentId,
      input: {
        threadId: thread.id,
        message: {
          messageId: id,
          role: "user",
          text: askMessage(text, isSpoken, context, !isSilent()),
          attachments: [],
        },
        modelSelection: thread.modelSelection,
        runtimeMode: thread.runtimeMode,
        interactionMode: thread.interactionMode,
      },
    });
    if (sent._tag === "Failure") {
      voice.settle();
      setNote(`Em chưa gửi được câu “${text}”. Anh thử lại ạ.`);
    }
  });

  const submit = useEffectEvent(async (words: string, isSpoken: boolean) => {
    const meant = await attempt(words, isSpoken);
    if (!meant) return;
    const learned = await attempt(meant.words, isSpoken, meant.learnedAs);
    if (learned) await attempt(learned.words, isSpoken, learned.learnedAs);
  });

  const stop = useEffectEvent(() => void interrupt());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the engine, which outlives renders, where to work
  useEffect(() => {
    target.thread = EnvironmentId.make(assistant.environmentId);
    target.hearing = hearing;
    target.voice = chosenVoice;
    target.onFallback = () => setNote("Giọng mới chưa chạy được, em tạm dùng giọng của máy ạ.");
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens to the engine, which is outside React
  useEffect(() => {
    voice.listenWith({
      onUtterance: (text) => {
        chime("heard");
        void submit(text, true);
      },
      onStop: () => stop(),
      onIdle: () => voice.mute(),
    });
  }, [voice]);

  // Reads the answer sentence by sentence as it is written.
  const spokenId = isWaiting && asked.isSpoken && !isByHand ? asked.id : null;
  const isEnded = isWaiting && isRunOver;
  const cut = spokenId ? sentencesOf(written, isEnded) : [];
  const sentences = asked?.isSent ? afterAck(cut) : cut;
  const spoken = sentences.join("\n");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the written sentences to the loudspeaker
  useEffect(() => {
    if (spokenId) voice.answer(spokenId, spoken === "" ? [] : spoken.split("\n"), isEnded);
    else if (isEnded) voice.settle();
  }, [voice, spokenId, spoken, isEnded]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads the models on the Mac
  useEffect(() => {
    if (!hearing) return;
    clearInterval(keeping);
    void readyToHear(hearing, setDeafNote).catch(() => {});
    void warm(hearing, setNote).catch(() => {});
    return () => keepWarm(hearing);
  }, [hearing]);

  const lesson = asked?.isSpoken && asked.text ? lessonIn(asked.text, said.join("\n")) : null;
  const keepLesson = useEffectEvent(() => {
    if (lesson) learn(lesson);
  });
  // What the hands were given is kept by `byHand`, once they are done.
  const isHandedOver = said
    .flatMap(actionsIn)
    .some((action) => action.do === "hands" && pageByHand(action.request) === null);
  const learnedId =
    lesson !== null && !isHandedOver && isEnded && run?.status === "completed"
      ? (asked?.id ?? null)
      : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the turn ends on the server, and only a finished one is worth keeping
  useEffect(() => {
    if (learnedId !== null) keepLesson();
  }, [learnedId]);

  const needsUser =
    isWorking && (thread?.hasPendingApprovals === true || thread?.hasPendingUserInput === true);
  const isUnanswered = isEnded && finalAnswer === null;

  return {
    ...state,
    threadRef,
    askedId: asked?.id ?? null,
    asked: asked?.text ?? null,
    answer,
    /** What the assistant did for this question, as text that names the notes it read. */
    work: asked ? workAfter(items, asked.id) : "",
    /** Finished messages of the assistant for this question, with the commands in them. */
    said,
    needsUser,
    note:
      deafNote ??
      state.error ??
      (!hearing
        ? "Chưa chọn nơi chuyển lời nói. Mở Settings, mục Voice ạ."
        : needsUser
          ? "Em cần anh duyệt một bước, anh mở thread xem giúp em ạ."
          : isWorking && !isByHand && isRetrying(items, asked.id)
            ? "Máy chủ AI đang lỗi, em đang tự thử lại. Anh chờ em chút ạ."
            : isUnanswered
              ? noteWithoutAnswer(run?.status, said)
              : note),
    voiceId: chosenVoice,
    setVoice: (id: string) => {
      setVoice(id);
      target.voice = id;
      voice.hush();
      voice.answer(newMessageId(), ["Dạ, em sẽ nói bằng giọng này ạ."], true);
    },
    /** Does what the assistant wrote in `[máy: …]`, and reads the result if he spoke. */
    byHand: (request: string) =>
      void workByHand(request, asked?.isSpoken ?? false, true).then((isDone) => {
        if (isDone && lesson) learn(lesson);
      }),
    /** A page the assistant asked for has opened. */
    openedPage: () => sawBrowser(null),
    /** Typed words: the answer shows and is not read. */
    ask: (words: string) => {
      voice.expect();
      void submit(words, false);
    },
    /** Says something nobody asked for. */
    tell: (text: string, isAloud = false) => {
      const id = newMessageId();
      setAsked({ id, text: null, reply: text, isSpoken: false, runBefore: null });
      if (isAloud) voice.answer(id, sentencesOf(text, true), true);
    },
    stopAll: () => {
      voice.hush();
      void interrupt();
    },
  };
}
