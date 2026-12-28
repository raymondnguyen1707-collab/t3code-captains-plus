/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CircleDotIcon,
  CircleIcon,
  CircleXIcon,
  FolderIcon,
  HandIcon,
  HourglassIcon,
  LocateFixedIcon,
  type LucideIcon,
  MaximizeIcon,
  MinusIcon,
  PlusIcon,
} from "lucide-react";
import {
  Fragment,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { cn } from "~/lib/utils";
import { useNowMinute } from "../../hooks/useNowMinute";
import { observeResize } from "../../lib/observeResize";
import { type Mood, PixelAvatar } from "../captains/PixelAvatar";
import { Button } from "../ui/button";
import { Toggle } from "../ui/toggle";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import type { Exchange } from "./activity.logic";
import {
  type AgentGraph,
  type AgentNode,
  type AgentTone,
  type Box,
  centerOn,
  edgePath,
  fitTeam,
  type Fold,
  FOCUS_SCALE,
  type GraphLayout,
  type GroupNode,
  isActive,
  KIND_LABEL,
  layoutGraph,
  layoutTeam,
  NODE_HEIGHT,
  TONE_LABEL,
  type Viewport,
  type Zone,
  zoomAt,
} from "./observatory.logic";
import { ModelName } from "./ModelName";

export const TONE_ICON: Record<AgentTone, LucideIcon> = {
  attention: HandIcon,
  failed: CircleXIcon,
  working: CircleDotIcon,
  waiting: HourglassIcon,
  done: CircleCheckIcon,
  idle: CircleIcon,
};
export const TONE_TEXT: Record<AgentTone, string> = {
  attention: "text-warning-foreground",
  failed: "text-destructive-foreground",
  working: "text-success-foreground",
  waiting: "text-info-foreground",
  done: "text-foreground/70",
  idle: "text-muted-foreground/70",
};
const CARD_TONE: Record<AgentTone, string> = {
  attention: "border-warning/70 shadow-[0_0_18px_-4px_var(--color-warning)]",
  failed: "border-destructive/60 shadow-[0_0_18px_-6px_var(--color-destructive)]",
  working: "border-success/60 shadow-[0_0_18px_-4px_var(--color-success)]",
  waiting: "border-info/60 shadow-[0_0_18px_-6px_var(--color-info)]",
  done: "",
  idle: "",
};
const MOOD: Record<AgentTone, Mood | undefined> = {
  attention: "attention",
  failed: undefined,
  working: "working",
  waiting: "awake",
  done: "awake",
  idle: "asleep",
};

export function StatusText({ status }: { status: AgentNode["status"] }) {
  const Glyph = TONE_ICON[status.tone];
  return (
    <span
      data-tone={status.tone}
      className={cn("inline-flex shrink-0 items-center gap-1", TONE_TEXT[status.tone])}
    >
      <Glyph aria-hidden className="size-3" />
      {TONE_LABEL[status.tone]}
    </span>
  );
}

/** What stands beside the status: the step at hand, the exact state, or the agent's job. */
function noteOf(node: AgentNode, doing: string | null, isTeam: boolean): string {
  if ((node.status.tone === "working" || node.status.tone === "waiting") && doing) return doing;
  if (node.status.label !== TONE_LABEL[node.status.tone]) return node.status.label;
  // A team zone already says that these are workers.
  return node.role || (isTeam ? "" : KIND_LABEL[node.kind]);
}

const sizeOf = (at: Box) => ({ left: at.x, top: at.y, width: at.width, height: at.height });

interface CardProps {
  readonly node: AgentNode;
  readonly at: Box;
  readonly doing: string | null;
  readonly motion: boolean;
  readonly isSelected: boolean;
  readonly isDim: boolean;
  readonly onSelect: () => void;
  readonly onHover: (isOver: boolean) => void;
}

const buttonProps = ({ node, at, isSelected, onSelect, onHover }: CardProps) =>
  ({
    type: "button",
    "data-agent-node": node.key,
    "data-agent-kind": node.kind,
    "aria-pressed": isSelected,
    onClick: onSelect,
    onPointerEnter: () => onHover(true),
    onPointerLeave: () => onHover(false),
    style: sizeOf(at),
  }) as const;

const CARD_CLASS =
  "absolute cursor-pointer border bg-card text-card-foreground outline-none transition-[opacity,border-color] hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:ring-inset";

function AgentCard(props: CardProps & { readonly isTeam: boolean; readonly hasFold: boolean }) {
  const { node } = props;
  return (
    <button
      {...buttonProps(props)}
      className={cn(
        CARD_CLASS,
        "rounded-xl px-3 text-left shadow-xs",
        CARD_TONE[node.status.tone],
        props.isSelected && "border-primary ring-2 ring-primary/40",
        props.isDim && "opacity-35",
      )}
    >
      {/* A card with subagents is taller: its own lines stay at the top. */}
      <span
        className={cn(
          "absolute top-0 left-3 flex items-center gap-2.5",
          props.hasFold ? "right-10" : "right-3",
        )}
        style={{ height: NODE_HEIGHT - 2 }}
      >
        <PixelAvatar
          look={node.look}
          mood={props.motion ? MOOD[node.status.tone] : undefined}
          className={node.kind === "subagent" ? "mx-1 size-6" : "size-8"}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-sm" dir="auto">
            {node.name}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs">
            <StatusText status={node.status} />
            <span className="min-w-0 truncate text-muted-foreground" dir="auto">
              {noteOf(node, props.doing, props.isTeam)}
            </span>
          </span>
          <ModelName slug={node.thread.modelSelection.model} />
        </span>
      </span>
    </button>
  );
}

/** Opens and closes the threads folded into a card. It lies on the card's right side. */
function FoldToggle(props: { name: string; fold: Fold; at: Box; onToggle: () => void }) {
  const Glyph = props.fold.isOpen ? ChevronDownIcon : ChevronRightIcon;
  return (
    <button
      type="button"
      aria-expanded={props.fold.isOpen}
      aria-label={`${props.fold.count} thread của ${props.name}`}
      onClick={props.onToggle}
      style={{ left: props.at.x + props.at.width - 38, top: props.at.y + props.at.height / 2 - 14 }}
      className="absolute flex h-7 w-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground text-xs tabular-nums outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {props.fold.count}
      <Glyph aria-hidden className="size-3" />
    </button>
  );
}

const CHIP_TONE: Record<AgentTone, string> = {
  attention: "border-warning",
  failed: "border-destructive",
  working: "border-success",
  waiting: "border-info",
  done: "border-border",
  idle: "border-border border-dashed",
};

/** A subagent in the card of the agent it works for. */
function SubagentChip(props: CardProps) {
  const { node } = props;
  const words = `${node.name} · ${TONE_LABEL[node.status.tone]}`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            {...buttonProps(props)}
            aria-label={words}
            className={cn(
              CARD_CLASS,
              "flex items-center justify-center rounded-lg",
              CHIP_TONE[node.status.tone],
              props.isSelected && "border-primary ring-2 ring-primary/40",
              props.isDim && "opacity-35",
            )}
          />
        }
      >
        <PixelAvatar
          look={node.look}
          mood={props.motion ? MOOD[node.status.tone] : undefined}
          className="size-4.5"
        />
      </TooltipTrigger>
      <TooltipPopup>{words}</TooltipPopup>
    </Tooltip>
  );
}

function ZoneArea({ zone }: { zone: Zone }) {
  return (
    <div
      data-zone={zone.name}
      style={sizeOf(zone)}
      className="pointer-events-none absolute rounded-2xl border bg-muted/40"
    >
      <h2 className="flex items-baseline gap-2 px-3 pt-2 text-sm">
        <span className="min-w-0 truncate font-medium" dir="auto">
          {zone.name}
        </span>
        <span className="text-muted-foreground text-xs tabular-nums">{zone.count}</span>
      </h2>
    </div>
  );
}

function GroupCard({ node, at, isDim }: { node: GroupNode; at: Box; isDim: boolean }) {
  return (
    <div
      style={sizeOf(at)}
      className={cn(
        "absolute flex items-center gap-2.5 rounded-xl border border-dashed bg-background px-3",
        isDim && "opacity-35",
      )}
    >
      <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 pr-7">
        <span className="block truncate font-medium text-sm" dir="auto">
          {node.name}
        </span>
        <span className="block truncate text-muted-foreground text-xs">
          {node.count} thread, chưa có captain
        </span>
      </span>
    </div>
  );
}

/** One dot that runs along a line once, when a message or a task is sent. */
function Pulse({ path }: { path: string }) {
  const dot = useRef<HTMLSpanElement>(null);
  // Runs once for each message: the Web Animation starts with the element.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A Web Animation can only start once its element exists.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const run = dot.current?.animate(
      [
        { offsetDistance: "0%", opacity: 1 },
        { offsetDistance: "100%", opacity: 1, offset: 0.9 },
        { offsetDistance: "100%", opacity: 0 },
      ],
      { duration: 1400, easing: "ease-in-out" },
    );
    return () => run?.cancel();
  }, []);
  return (
    <span
      ref={dot}
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 size-2.5 rounded-full bg-primary opacity-0"
      style={{ offsetPath: `path("${path}")` }}
    />
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;
const FRESH_MS = 5 * 60 * 1000;

interface Traffic {
  readonly from: string;
  readonly to: string;
  readonly count: number;
  readonly last: Exchange;
}

/** The last day's messages and tasks, one line for each direction between two cards. */
function trafficOf(
  exchanges: ReadonlyArray<Exchange>,
  layout: GraphLayout,
  edges: AgentGraph["edges"],
  now: number,
): Traffic[] {
  // The brief that started an agent is the line of command itself; only later messages add one.
  const delegated = new Set(edges.map((edge) => `${edge.from}>${edge.to}`));
  const found = new Map<string, Traffic>();
  for (const one of exchanges) {
    if (now - one.at > DAY_MS) break;
    if (!layout.places.has(one.from) || !layout.places.has(one.to)) continue;
    const key = `${one.from}>${one.to}`;
    if (one.kind === "delegate" && delegated.has(key)) continue;
    const known = found.get(key);
    // Newest first, so the first one seen is the last one sent.
    found.set(
      key,
      known
        ? { ...known, count: known.count + 1 }
        : { from: one.from, to: one.to, count: 1, last: one },
    );
  }
  return [...found.values()];
}

export function AgentGraphCanvas(props: {
  readonly isTeam: boolean;
  readonly motion: boolean;
  readonly graph: AgentGraph;
  readonly exchanges: ReadonlyArray<Exchange>;
  readonly doingOf: (key: string) => string | null;
  /** The agent that did the newest thing. */
  readonly latestAgent: string | null;
  readonly selected: string | null;
  readonly onSelect: (key: string | null) => void;
  readonly onOpen: (key: string) => void;
}) {
  const { graph, selected, latestAgent, isTeam } = props;
  const frame = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<Viewport>({ x: 32, y: 32, scale: 1 });
  /** The view fits the graph until the user moves it. */
  const [isFitted, setIsFitted] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The layout needs the measured size of the frame before it paints.
  useLayoutEffect(() => {
    const element = frame.current!;
    return observeResize(element, () =>
      setFrameSize({ width: element.clientWidth, height: element.clientHeight }),
    );
  }, []);

  const [folds, setFolds] = useState<ReadonlyMap<string, boolean>>(new Map());
  const layout = isTeam
    ? layoutTeam(graph, frameSize.width - 32)
    : layoutGraph(graph, { width: frameSize.width - 32, folds, selected });
  /** Whether the view is on the selected card, and the view to go back to after it. */
  const [isZoomed, setIsZoomed] = useState(false);
  const [before, setBefore] = useState<{ view: Viewport; isFitted: boolean } | null>(null);
  /** Moves the page starts glide. The user's own follow the hand. */
  const [isGliding, setIsGliding] = useState(false);
  const [wasSelected, setWasSelected] = useState<string | null>(null);
  // The selection also changes from the feed and the detail, so the view follows it from here.
  if (selected !== wasSelected) {
    setWasSelected(selected);
    setIsGliding(true);
    if (selected !== null) {
      if (wasSelected === null) setBefore({ view, isFitted });
      setIsZoomed(true);
      setIsFollowing(false);
    } else {
      setIsZoomed(false);
      if (before) {
        setView(before.view);
        setIsFitted(before.isFitted);
      }
      setBefore(null);
    }
  }

  const followed = isFollowing && latestAgent ? layout.places.get(latestAgent) : undefined;
  const target = isZoomed && selected ? layout.places.get(selected) : undefined;
  const fitted = frameSize.width > 0 ? fitTeam(layout, frameSize) : view;
  const shown: Viewport = followed
    ? centerOn(followed, frameSize, 1)
    : target
      ? centerOn(target, frameSize, FOCUS_SCALE)
      : isFitted
        ? fitted
        : view;

  /** Leaves Fit, Follow and the selected card from where the view is now. */
  const take = (change: (current: Viewport) => Viewport) => {
    setView(change(shown));
    setIsFitted(false);
    setIsFollowing(false);
    setIsZoomed(false);
    setIsGliding(false);
  };
  // The first click moves the card away, so the second lands on whatever slid under the cursor.
  const lastClicked = useRef<string | null>(null);
  const onClickCapture = (event: ReactMouseEvent) => {
    const card = (event.target as Element).closest<HTMLElement>("[data-agent-node]");
    if (event.detail >= 2 && lastClicked.current) {
      event.stopPropagation();
      props.onOpen(lastClicked.current);
    } else lastClicked.current = card?.dataset.agentNode ?? null;
  };
  const onWheel = useEffectEvent((event: WheelEvent) => {
    event.preventDefault();
    const box = frame.current!.getBoundingClientRect();
    const at = { x: event.clientX - box.left, y: event.clientY - box.top };
    take((current) =>
      event.ctrlKey || event.metaKey
        ? zoomAt(current, at, Math.exp(-event.deltaY * 0.01))
        : { ...current, x: current.x - event.deltaX, y: current.y - event.deltaY },
    );
  });
  // React's wheel listener is passive, so it cannot stop the page from zooming.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Only a listener that is not passive can cancel the scroll.
  useEffect(() => {
    const element = frame.current!;
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const zoom = (factor: number) =>
    take((current) => zoomAt(current, { x: frameSize.width / 2, y: frameSize.height / 2 }, factor));

  const drag = useRef<{ x: number; y: number; view: Viewport; hasMoved: boolean } | null>(null);
  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.button !== 0 || (event.target as Element).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, view: shown, hasMoved: false };
  };
  const onPointerMove = (event: ReactPointerEvent) => {
    const from = drag.current;
    if (!from) return;
    const x = event.clientX - from.x;
    const y = event.clientY - from.y;
    if (!from.hasMoved && Math.hypot(x, y) < 4) return;
    from.hasMoved = true;
    take(() => ({ ...from.view, x: from.view.x + x, y: from.view.y + y }));
  };
  const onPointerUp = () => {
    // A click on the empty canvas closes the open agent.
    if (drag.current && !drag.current.hasMoved) props.onSelect(null);
    drag.current = null;
  };

  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  const traffic = trafficOf(props.exchanges, layout, graph.edges, now);
  const [openedAt] = useState(() => Date.now());
  // Cards slide under a cursor at rest while the view moves to the selected one.
  const focus = isZoomed ? selected : (hovered ?? selected);
  // Cards stay readable without lines: messages show for one agent at a time.
  const lines = traffic.filter((line) => line.from === focus || line.to === focus);
  const near = new Set(focus ? [focus] : []);
  if (focus)
    for (const { from, to } of [...graph.edges, ...lines]) {
      if (from === focus) near.add(to);
      if (to === focus) near.add(from);
    }
  const pathOf = (edge: { readonly from: string; readonly to: string }) =>
    edgePath(layout.places.get(edge.from)!, layout.places.get(edge.to)!);

  return (
    <div
      ref={frame}
      data-observatory-canvas
      onClickCapture={onClickCapture}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
      className="relative min-h-0 min-w-0 flex-1 cursor-grab touch-none select-none overflow-hidden bg-background active:cursor-grabbing"
      style={{
        backgroundImage:
          "radial-gradient(color-mix(in srgb, var(--color-foreground) 14%, transparent) 1px, transparent 1px)",
        backgroundSize: `${22 * shown.scale}px ${22 * shown.scale}px`,
        backgroundPosition: `${shown.x}px ${shown.y}px`,
      }}
    >
      <div
        className={cn(
          "absolute top-0 left-0 origin-top-left",
          (isFollowing || isGliding) &&
            "motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-in-out",
        )}
        style={{
          width: layout.width,
          height: layout.height,
          transform: `translate(${shown.x}px, ${shown.y}px) scale(${shown.scale})`,
        }}
      >
        {layout.zones.map((zone) => (
          <ZoneArea key={zone.key} zone={zone} />
        ))}
        <svg
          aria-hidden
          width={layout.width}
          height={layout.height}
          // Message lines cross other cards, so they run above them.
          className="pointer-events-none absolute top-0 left-0 z-10 overflow-visible"
          fill="none"
        >
          {layout.links?.map((link) => (
            <path
              key={link}
              data-edge="org"
              d={link}
              strokeWidth={1.5}
              className="stroke-muted-foreground/70"
            />
          ))}
          {lines.map((line) => (
            <path
              key={`${line.from}>${line.to}`}
              data-edge="exchange"
              d={pathOf(line)}
              strokeWidth={now - line.last.at < FRESH_MS ? 2.5 : 1.5}
              strokeDasharray="6 5"
              className={cn(
                "stroke-primary",
                now - line.last.at < FRESH_MS ? "opacity-90" : "opacity-60",
              )}
            />
          ))}
        </svg>
        {graph.nodes.map((node) => {
          const at = layout.places.get(node.key);
          if (!at) return null;
          // Hovering over the team only draws lines: it is a list to read.
          const dim = focus !== null && !near.has(node.key) && (!isTeam || focus === selected);
          const fold = layout.folds?.get(node.key);
          const toggle = fold ? (
            <FoldToggle
              name={node.name}
              fold={fold}
              at={at}
              onToggle={() => setFolds(new Map(folds).set(node.key, !fold.isOpen))}
            />
          ) : null;
          if (node.type === "group")
            return (
              <Fragment key={node.key}>
                <GroupCard node={node} at={at} isDim={dim} />
                {toggle}
              </Fragment>
            );
          const card: CardProps = {
            node,
            at,
            doing: isActive(node.status) ? props.doingOf(node.key) : null,
            motion: props.motion,
            isSelected: node.key === selected,
            isDim: dim,
            onSelect: () => props.onSelect(node.key),
            onHover: (isOver) => setHovered(isOver ? node.key : null),
          };
          return isTeam && node.kind === "subagent" ? (
            <SubagentChip key={node.key} {...card} />
          ) : (
            <Fragment key={node.key}>
              <AgentCard {...card} isTeam={isTeam} hasFold={fold !== undefined} />
              {toggle}
            </Fragment>
          );
        })}
        {traffic
          .filter((line) => line.last.at > openedAt)
          .map((line) => (
            <Pulse key={line.last.id} path={pathOf(line)} />
          ))}
      </div>

      <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border bg-popover p-1 shadow-xs">
        <Button size="icon-xs" variant="ghost" aria-label="Thu nhỏ" onClick={() => zoom(1 / 1.25)}>
          <MinusIcon />
        </Button>
        <span className="w-10 text-center text-muted-foreground text-xs tabular-nums">
          {Math.round(shown.scale * 100)}%
        </span>
        <Button size="icon-xs" variant="ghost" aria-label="Phóng to" onClick={() => zoom(1.25)}>
          <PlusIcon />
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Vừa khung"
          onClick={() => {
            setIsFitted(true);
            setIsFollowing(false);
            setIsZoomed(false);
            setIsGliding(true);
          }}
        >
          <MaximizeIcon />
        </Button>
        <Toggle
          size="xs"
          pressed={isFollowing}
          onPressedChange={(next) => {
            setIsFollowing(next);
            setIsZoomed(false);
            setIsGliding(true);
          }}
          aria-label="Bám theo agent vừa hoạt động"
        >
          <LocateFixedIcon />
          Bám theo
        </Toggle>
      </div>
      <Legend isTeam={isTeam} />
    </div>
  );
}

const LEGEND = [
  { label: "Tổ chức", line: "stroke-muted-foreground/60", dash: undefined },
  { label: "Tin nhắn 24 giờ", line: "stroke-primary", dash: "6 5" },
] as const;

function Legend({ isTeam }: { isTeam: boolean }) {
  return (
    <div className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-3 rounded-lg border bg-popover px-2.5 py-1.5 text-muted-foreground text-xs max-sm:hidden">
      {LEGEND.filter(({ label }) => !isTeam || label !== "Tổ chức").map(({ label, line, dash }) => (
        <span key={label} className="flex items-center gap-1.5">
          <svg aria-hidden width="20" height="4">
            <path d="M0 2H20" strokeWidth="2" strokeDasharray={dash} className={line} />
          </svg>
          {label}
        </span>
      ))}
    </div>
  );
}
