/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useLocation, useNavigate } from "@tanstack/react-router";
import { ArrowUpIcon, KeyboardIcon, MicIcon, MicOffIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { buildThreadRouteParams } from "../../../threadRoutes";
import { colorOf, notesNamed } from "../../brain/brain.logic";
import { lightNotes, useBrain } from "../../brain/brainStore";
import { type VoicePhase, voiceSignal } from "../../brain/voiceSignal";
import { type Assistant, showT3Window, tellVoiceState } from "../../companion/companion";
import { useMyDay } from "../../myday/mydayStore";
import { Button } from "../../ui/button";
import { Kbd } from "../../ui/kbd";
import {
  actionsIn,
  answerNow,
  afterDistraction,
  commandOf,
  contextOf,
  isGoodbye,
  pageByHand,
  momentOf,
  objectionTo,
  SCREENS,
  type ScreenAction,
  verdictOf,
} from "../assistant.logic";
import { type Call, closeAssistant } from "../assistantStore";
import { useActions } from "../useActions";
import { chime, VOICES } from "./audio";
import { createOrb, ORB_TINTS, type Orb, type OrbPhase } from "./orb";
import { type OwnReply, useVoiceSession, voiceEngine } from "./useVoiceSession";

const LABELS: Record<OrbPhase, string> = {
  off: "",
  opening: "Đang mở micro",
  listening: "Đang nghe",
  hearing: "Đang nghe anh nói",
  transcribing: "Đang chép lời",
  thinking: "Đang suy nghĩ",
  speaking: "Đang trả lời",
  muted: "Đã tắt micro",
};
const BRAIN_PHASES: Record<OrbPhase, VoicePhase> = {
  off: "off",
  opening: "busy",
  listening: "idle",
  hearing: "listening",
  transcribing: "busy",
  thinking: "thinking",
  speaking: "speaking",
  muted: "idle",
};
/** The helper redraws its floating orb this often at most. */
const TELL_EVERY_MS = 80;
/** The helper takes the orb over, or gives it back, when another app comes to the front. */
const PLACE_EVERY_MS = 250;
const CLOSE_AFTER_MS = 1_600;
const IDEAS = ["Mở lịch hôm nay", "Việc nào đang cần anh?", "Mở News"];
const CHIP_CLASS =
  "flex max-w-60 cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/4 px-2.5 py-1 text-white/85 text-xs outline-none hover:bg-white/12 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white";
const TOOL_CLASS =
  "grid size-8 cursor-pointer place-items-center rounded-full text-white/70 outline-none hover:bg-white/12 hover:text-white focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white";

const momentNow = () => momentOf(new Date(), useMyDay.getState());
/** Blocks in which he was warned and chose to go on. One warning for each is enough. */
const overruled = new Set<string>();
const blockKey = () => `${useMyDay.getState().day}:${momentNow().block?.id}`;

function OrbCanvas(props: { readonly phase: OrbPhase; readonly level: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const orb = useRef<Orb | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- draws on a canvas at the screen's pace, outside React
  useEffect(() => {
    if (!canvas.current) return;
    orb.current = createOrb(canvas.current);
    return () => orb.current?.destroy();
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the voice to the drawing
  useEffect(() => orb.current?.set({ phase: props.phase, level: props.level }));
  return <canvas ref={canvas} aria-hidden className="size-28" />;
}

/**
 * Voice mode, over any page: an orb that shows what it does, the words both ways and a few
 * controls, at the top center where T3 Companion floats the same orb over other apps. At rest it
 * is only the orb and its state; the controls come with the pointer. It takes neither the keyboard nor the screen from the work underneath.
 */
export function VoiceStage(props: { readonly assistant: Assistant; readonly call: Call }) {
  const { call } = props;
  const brain = useBrain((state) => state.brain);
  const openPath = useBrain((state) => state.selected);
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const act = useActions();
  const [draft, setDraft] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isChoosing, setIsChoosing] = useState(false);
  /** What he asked for and was advised against. */
  const [pending, setPending] = useState<ScreenAction | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** The helper draws the orb over another app, so this window shows none. */
  const [isFloating, setIsFloating] = useState(false);
  const stage = useRef<HTMLElement>(null);

  const run = (action: ScreenAction) => {
    setFailure(null);
    // A screen is for looking at: a call from another app brings T3 up only for that.
    if ((action.do === "open" || action.do === "search") && !document.hasFocus())
      void showT3Window().catch(() => {});
    void act(action).catch(() =>
      setFailure("Em chưa làm được trên màn hình. Anh thử lại giúp em ạ."),
    );
  };
  const perform = (action: ScreenAction): OwnReply => {
    setPending(null);
    if (action.do === "page") {
      setFailure(null);
      return {
        text: action.query
          ? `Em tìm “${action.query}” trên ${action.site} rồi ạ.`
          : `Em mở ${action.site} rồi ạ.`,
        isAloud: true,
        onMac: () => act(action),
      };
    }
    setIsLeaving(true);
    run(action);
    const text =
      action.do === "open"
        ? `Em mở ${SCREENS[action.screen]} rồi ạ.`
        : action.do === "search"
          ? `Em đang tìm “${action.query}” trong Brain ạ.`
          : "Xong rồi ạ.";
    return { text, isAloud: false };
  };
  const goOn = (action: ScreenAction): OwnReply => {
    overruled.add(blockKey());
    return perform(action);
  };
  const stay = (): OwnReply => {
    setPending(null);
    setIsLeaving(true);
    return { text: "Dạ vâng, mình làm việc trước ạ.", isAloud: false };
  };
  /** Plain requests need no AI, so they open at once. */
  const replyHere = (words: string, lastAnswer: string | null): OwnReply | null => {
    setIsLeaving(false);
    if (isGoodbye(words, lastAnswer)) {
      setIsLeaving(true);
      return { text: "Dạ vâng ạ.", isAloud: false };
    }
    const action = commandOf(words);
    // Asking for the same thing again is an answer too.
    const isAgain = JSON.stringify(action) === JSON.stringify(pending);
    const verdict = pending && (isAgain ? "go" : verdictOf(words));
    if (pending && verdict) return verdict === "go" ? goOn(pending) : stay();
    setPending(null);
    if (!action) {
      const known = answerNow(words, momentNow());
      return known === null ? null : { text: known, isAloud: true };
    }
    const objection = overruled.has(blockKey()) ? null : objectionTo(action, momentNow());
    if (!objection) return perform(action);
    setPending(action);
    return { text: objection, isAloud: true };
  };
  const talk = useVoiceSession(props.assistant, replyHere, () =>
    contextOf(momentNow(), pathname, pathname.startsWith("/brain") ? openPath : null),
  );
  const { phase, level, threadRef } = talk;
  const named = brain ? notesNamed(brain, talk.work) : [];
  const lit = named.join("\n");

  const calledBy = useRef(call.from);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the conversation lasts as long as the panel
  useEffect(() => {
    const before = document.activeElement;
    const panel = stage.current;
    const voice = voiceEngine();
    // Sent back from a distraction he did not call, so the microphone stays off.
    void voice.open(calledBy.current === "user");
    chime("open");
    return () => {
      voice.close();
      chime("close");
      // The cursor goes back where it was, if it was in this panel.
      if (
        before instanceof HTMLElement &&
        before.isConnected &&
        panel?.contains(document.activeElement)
      )
        before.focus();
    };
  }, []);

  /** A press on the orb does the obvious thing for what it shows. */
  const press = () => {
    const voice = voiceEngine();
    setIsLeaving(false);
    if (phase === "muted") voice.unmute();
    else if (phase === "hearing") voice.finishNow();
    else if (phase === "thinking" || phase === "speaking" || phase === "transcribing")
      talk.stopAll();
  };
  const answered = useRef(0);
  const takeCall = useEffectEvent((id: number) => {
    if (answered.current === id) return;
    const isFirst = answered.current === 0;
    answered.current = id;
    if (call.from !== "user") {
      setPending(null);
      setIsLeaving(false);
      talk.tell(afterDistraction(call.from.site, call.from.minutes, momentNow()));
    } else if (!isFirst) press();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync, react/set-state-in-effect -- a call from outside React
  useEffect(() => takeCall(call.id), [call.id]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the 3D brain reads the voice on every frame, outside React
  useEffect(() => {
    voiceSignal.phase = BRAIN_PHASES[phase];
    voiceSignal.level = level;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- leaves the 3D brain at rest when the assistant closes
  useEffect(
    () => () => {
      voiceSignal.phase = "off";
      voiceSignal.level = 0;
      lightNotes([]);
    },
    [],
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- lights the notes the assistant reads
  useEffect(() => lightNotes(lit === "" ? [] : lit.split("\n")), [lit]);

  const caption = talk.needsUser
    ? "Em cần anh duyệt một bước trong T3 ạ."
    : talk.sentence || talk.heard;
  const tell = useEffectEvent(
    () =>
      void tellVoiceState({ phase, level, caption }).then(setIsFloating, () =>
        setIsFloating(false),
      ),
  );
  const told = useRef({ at: 0, phase: "off" as OrbPhase, caption: "" });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the orb of the helper app in step
  useEffect(() => {
    const last = told.current;
    const at = Date.now();
    const isNew = last.phase !== phase || last.caption !== caption;
    // Loudness only matters while this window is behind another app.
    if (!isNew && (document.hasFocus() || at - last.at < TELL_EVERY_MS)) return;
    told.current = { at, phase, caption };
    tell();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- which app is in front changes outside React
  useEffect(() => {
    const timer = window.setInterval(() => tell(), PLACE_EVERY_MS);
    return () => window.clearInterval(timer);
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- takes the helper's orb down
  useEffect(
    () => () => void tellVoiceState({ phase: "off", level: 0, caption: "" }).catch(() => {}),
    [],
  );

  const actions = talk.said.flatMap(actionsIn);
  const done = useRef<{ id: string | null; count: number }>({ id: null, count: 0 });
  const runNew = useEffectEvent((id: string | null, count: number) => {
    if (done.current.id !== id) done.current = { id, count: 0 };
    // The hands belong to the conversation, which reads their result.
    for (const action of actions.slice(done.current.count))
      if (action.do === "hands") {
        // A page needs no mouse: it opens at once in the default browser.
        const page = pageByHand(action.request);
        if (page) run(page);
        else talk.byHand(action.request);
      } else run(action);
    done.current.count = count;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- does what the assistant writes, while it still works
  useEffect(() => runNew(talk.askedId, actions.length), [talk.askedId, actions.length]);

  const isResting = phase === "listening" || phase === "muted";
  const canLeave = isLeaving && draft === "" && isResting;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- gets out of the way once the screen is open
  useEffect(() => {
    if (!canLeave) return;
    const timer = window.setTimeout(closeAssistant, CLOSE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [canLeave]);

  const send = (words: string) => {
    if (words.trim() === "") return;
    setDraft("");
    talk.ask(words);
  };
  const tint = ORB_TINTS[phase];
  const question = talk.heard || talk.asked;
  const isMuted = phase === "muted";
  const note = failure ?? talk.note;
  const isWorkedOn = isTyping || isChoosing;
  const hasWords = Boolean(question || talk.answer || note || pending || named.length > 0);
  return (
    <section
      ref={stage}
      aria-label="Trợ lý"
      data-voice-phase={phase}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.stopPropagation();
        closeAssistant();
      }}
      className={cn(
        "group/voice dark pointer-events-none fixed top-0 left-1/2 z-[70] flex w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 flex-col items-center text-white transition-[opacity,translate] duration-200 [-webkit-app-region:no-drag] motion-reduce:transition-none starting:-translate-y-8 starting:opacity-0",
        isFloating && "invisible",
      )}
    >
      <button
        type="button"
        onClick={press}
        aria-label={
          isMuted
            ? "Bật micro"
            : phase === "hearing"
              ? "Gửi câu vừa nói"
              : phase === "speaking" || phase === "thinking"
                ? "Ngừng trả lời"
                : "Trợ lý đang nghe"
        }
        className="pointer-events-auto -mt-2.5 -mb-5 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60"
      >
        <OrbCanvas phase={phase} level={level} />
      </button>
      <div
        style={{ boxShadow: `0 0 70px -22px ${tint}, 0 28px 56px -16px #000c` }}
        className={cn(
          "pointer-events-auto relative grid gap-2 rounded-3xl border border-white/12 bg-black/85 px-4 py-1.5 backdrop-blur-2xl transition-shadow duration-500",
          (hasWords || isWorkedOn) && "w-full py-2.5",
        )}
      >
        <p
          role="status"
          style={{ color: tint }}
          className="text-center font-medium text-2xs uppercase tracking-widest"
        >
          {talk.needsUser ? "Cần anh duyệt" : LABELS[phase]}
        </p>
        {hasWords ? (
          <div className="grid gap-2 px-2">
            {question ? (
              <p data-voice="asked" className="line-clamp-2 text-center text-sm text-white/55">
                {question}
              </p>
            ) : null}
            {phase === "speaking" && talk.sentence ? (
              <p
                data-voice="answer"
                className="text-balance text-center text-lg leading-snug wrap-anywhere"
              >
                {talk.sentence}
              </p>
            ) : talk.answer ? (
              <p
                data-voice="answer"
                className="max-h-40 overflow-y-auto whitespace-pre-line text-center text-base leading-relaxed text-white/90 wrap-anywhere"
              >
                {talk.answer}
              </p>
            ) : null}
            {note ? (
              <p
                data-voice="note"
                className={cn(
                  "text-center text-xs",
                  talk.needsUser ? "text-warning" : "text-white/65",
                )}
              >
                {note}
              </p>
            ) : null}
            {pending ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => send("Làm việc trước")}>
                  Làm việc trước
                </Button>
                <Button size="sm" variant="outline" onClick={() => send("Vẫn mở")}>
                  Vẫn mở
                </Button>
              </div>
            ) : null}
            {named.length > 0 ? (
              <ul aria-label="Note trợ lý đã đọc" className="flex flex-wrap justify-center gap-1">
                {named.slice(-3).map((path) => {
                  const note = brain!.notes[brain!.byPath.get(path)!]!;
                  return (
                    <li key={path}>
                      <button
                        type="button"
                        onClick={() => run({ do: "open", screen: "brain", detail: path })}
                        className={CHIP_CLASS}
                      >
                        <span
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ background: colorOf(note.kind) }}
                        />
                        <span className="truncate">{note.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ) : null}
        {isChoosing ? (
          <div
            role="radiogroup"
            aria-label="Giọng đọc"
            className="flex flex-wrap justify-center gap-1"
          >
            {VOICES.map((voice) => (
              <button
                key={voice.id}
                type="button"
                role="radio"
                aria-checked={talk.voiceId === voice.id}
                onClick={() => talk.setVoice(voice.id)}
                className={cn(
                  CHIP_CLASS,
                  talk.voiceId === voice.id && "border-white/60 bg-white/15",
                )}
              >
                {voice.label}
              </button>
            ))}
          </div>
        ) : null}
        {isTyping ? (
          <>
            {draft === "" && !question ? (
              <div className="flex flex-wrap justify-center gap-1.5">
                {IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => send(idea)}
                    className={CHIP_CLASS}
                  >
                    {idea}
                  </button>
                ))}
              </div>
            ) : null}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                send(draft);
              }}
              className="flex items-center gap-2 rounded-full border border-white/12 bg-black/40 py-1 pr-1 pl-4 focus-within:border-white/35"
            >
              <input
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                aria-label="Nhắn trợ lý"
                placeholder="Mở news, tìm note, giao việc…"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/45"
              />
              <Button type="submit" size="icon-xs" aria-label="Gửi" disabled={draft.trim() === ""}>
                <ArrowUpIcon />
              </Button>
            </form>
          </>
        ) : null}
        <div
          className={cn(
            "items-center gap-1 group-hover/voice:flex group-has-focus-visible/voice:flex",
            isWorkedOn ? "flex" : "hidden",
          )}
        >
          <button
            type="button"
            onClick={() => (isMuted ? voiceEngine().unmute() : voiceEngine().mute())}
            aria-label={isMuted ? "Bật micro" : "Tắt micro"}
            aria-pressed={isMuted}
            className={cn(TOOL_CLASS, isMuted && "bg-white/10 text-white")}
          >
            {isMuted ? <MicOffIcon className="size-4" /> : <MicIcon className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => setIsTyping(!isTyping)}
            aria-label="Gõ thay vì nói"
            aria-expanded={isTyping}
            className={cn(TOOL_CLASS, isTyping && "bg-white/10 text-white")}
          >
            <KeyboardIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsChoosing(!isChoosing)}
            aria-expanded={isChoosing}
            className={cn(CHIP_CLASS, "h-8 border-transparent bg-transparent")}
          >
            {VOICES.find(({ id }) => id === talk.voiceId)?.label ?? "Giọng đọc"}
          </button>
          <button
            type="button"
            onClick={() =>
              void navigate({
                to: "/$environmentId/$threadId",
                params: buildThreadRouteParams(threadRef),
              })
            }
            className={cn(CHIP_CLASS, "h-8 border-transparent bg-transparent")}
          >
            Mở thread
          </button>
          <span className="ms-auto flex items-center gap-1.5 text-white/40 text-xs">
            <Kbd>⌃ D</Kbd>
            <button
              type="button"
              onClick={closeAssistant}
              aria-label="Đóng trợ lý"
              className={TOOL_CLASS}
            >
              <XIcon className="size-4" />
            </button>
          </span>
        </div>
      </div>
    </section>
  );
}
