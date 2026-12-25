/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { ArrowLeftIcon, ArrowRightIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";

import ChatMarkdown from "../ChatMarkdown";
import { readPicture } from "../companion/companion";
import { Button } from "../ui/button";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import {
  type Brain,
  colorOf,
  KINDS,
  linkNotes,
  NOTE_HREF,
  type Picture,
  splitNote,
  takePictures,
} from "./brain.logic";
import {
  closeNote,
  dropEdits,
  flushNote,
  goBack,
  goForward,
  keepMine,
  type OpenNote,
  openNote,
  setEditing,
  takeNewer,
  useBrain,
  writeNote,
} from "./brainStore";
import { NoteEditor } from "./NoteEditor";

/** The decision log alone is half a megabyte, so long notes are drawn a part at a time. */
const PART = 40_000;
const partOf = (body: string, length: number) => {
  if (body.length <= length) return body;
  const end = body.lastIndexOf("\n", length);
  return body.slice(0, end > 0 ? end : length);
};
const STATES = {
  saved: "Đã lưu",
  unsaved: "Chưa lưu",
  saving: "Đang lưu…",
  failed: "Chưa lưu được",
} as const;

function NotePicture(props: { readonly picture: Picture; readonly note: string }) {
  const { picture, note } = props;
  const [source, setSource] = useState<string | null>(null);
  const [isMissing, setIsMissing] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the companion wants its own header, which an image tag cannot send
  useEffect(() => {
    let url: string | null = null;
    let isGone = false;
    readPicture(picture.path, note)
      .then((blob) => {
        if (isGone) return;
        url = URL.createObjectURL(blob);
        setSource(url);
      })
      .catch(() => setIsMissing(true));
    return () => {
      isGone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [picture.path, note]);
  return (
    <figure className="grid gap-1">
      {source ? (
        <img src={source} alt={picture.alt} className="max-w-full rounded-lg border" />
      ) : null}
      <figcaption className="text-2xs text-muted-foreground">
        {picture.alt}
        {isMissing ? " (không tìm thấy file ảnh)" : ""}
      </figcaption>
    </figure>
  );
}

function NoteText(props: { readonly brain: Brain; readonly note: OpenNote }) {
  const { brain, note } = props;
  const [length, setLength] = useState(PART);
  const { properties, body } = splitNote(note.text);
  const part = partOf(body, length);
  const { text, pictures } = takePictures(part);
  return (
    <div
      className="min-h-0 flex-1 overflow-y-auto p-4"
      onClickCapture={(event) => {
        const href = (event.target as Element).closest("a")?.getAttribute("href");
        if (!href?.startsWith("#brain")) return;
        event.preventDefault();
        event.stopPropagation();
        if (href.startsWith(NOTE_HREF))
          void openNote(decodeURIComponent(href.slice(NOTE_HREF.length)));
      }}
    >
      {properties.length > 0 ? (
        <details className="mb-3 rounded-lg border px-3 py-2 text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            Thuộc tính ·{" "}
            {properties.find(({ key }) => key === "status")?.value ?? properties.length}
          </summary>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {properties.map(({ key, value }) => (
              <div key={key} className="contents">
                <dt className="text-muted-foreground">{key}</dt>
                <dd className="min-w-0 break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
      <ChatMarkdown
        text={linkNotes(brain, note.path, text)}
        cwd={undefined}
        parseRawHtml={false}
        className="[&_a[href^='#brain:']]:text-info [&_a[href^='#brain:']]:underline [&_a[href='#brain-missing']]:cursor-default [&_a[href='#brain-missing']]:text-muted-foreground [&_a[href='#brain-missing']]:line-through"
      />
      {pictures.length > 0 ? (
        <div className="mt-4 grid gap-3">
          {pictures.map((picture, i) => (
            // oxlint-disable-next-line react/no-array-index-key -- the same picture can show twice in one note
            <NotePicture key={`${picture.path}:${i}`} picture={picture} note={note.path} />
          ))}
        </div>
      ) : null}
      {part.length < body.length ? (
        <Button
          className="mt-4 w-full"
          size="sm"
          variant="outline"
          onClick={() => setLength(length + PART * 2)}
        >
          Hiện tiếp ({Math.round((part.length / body.length) * 100)}% đã hiện)
        </Button>
      ) : null}
    </div>
  );
}

function Links(props: {
  readonly brain: Brain;
  readonly label: string;
  readonly notes: ReadonlyArray<number>;
}) {
  const { brain, notes } = props;
  if (notes.length === 0) return null;
  const shown = notes.toSorted((a, b) => brain.degrees[b]! - brain.degrees[a]!);
  return (
    <details className="text-xs">
      <summary className="cursor-pointer py-1 text-muted-foreground">
        {props.label} <span className="tabular-nums">({notes.length})</span>
      </summary>
      <ul className="max-h-44 overflow-y-auto">
        {shown.map((i) => {
          const note = brain.notes[i]!;
          return (
            <li key={note.path}>
              <button
                type="button"
                onClick={() => void openNote(note.path)}
                className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: colorOf(note.kind) }}
                />
                <span className="truncate">{note.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** Reads and edits one note, and leads to the notes around it. */
export function NotePanel(props: { readonly brain: Brain }) {
  const { brain } = props;
  const selected = useBrain((state) => state.selected);
  const note = useBrain((state) => state.note);
  const error = useBrain((state) => state.noteError);
  const isEditing = useBrain((state) => state.isEditing);
  const hasPast = useBrain((state) => state.past.length > 0);
  const hasFuture = useBrain((state) => state.future.length > 0);
  if (selected === null) return null;
  const i = brain.byPath.get(selected);
  const about = i === undefined ? null : brain.notes[i]!;
  const canUndo = note !== null && note.text !== note.opened && isEditing;
  return (
    <aside
      aria-label="Note đang mở"
      className="flex w-[min(34rem,46%)] shrink-0 flex-col border-s bg-background max-md:w-full"
    >
      <header className="grid gap-2 border-b p-3">
        <div className="flex items-center gap-1">
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Note trước"
            disabled={!hasPast}
            onClick={() => void goBack()}
          >
            <ArrowLeftIcon />
          </Button>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Note sau"
            disabled={!hasFuture}
            onClick={() => void goForward()}
          >
            <ArrowRightIcon />
          </Button>
          <ToggleGroup
            aria-label="Cách xem"
            className="ms-1"
            value={[isEditing ? "edit" : "read"]}
            onValueChange={([value]) => {
              if (value === "read") void flushNote();
              if (value) setEditing(value === "edit");
            }}
          >
            <ToggleGroupItem value="read">Đọc</ToggleGroupItem>
            <ToggleGroupItem value="edit">Sửa</ToggleGroupItem>
          </ToggleGroup>
          <span className="flex-1" />
          {canUndo ? (
            <Button size="xs" variant="ghost" onClick={() => writeNote(note.opened)}>
              Hoàn tác
            </Button>
          ) : null}
          {note && (isEditing || note.state !== "saved") ? (
            <span className="text-2xs text-muted-foreground" role="status">
              {STATES[note.state]}
            </span>
          ) : null}
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Đóng note"
            onClick={() => void closeNote()}
          >
            <XIcon />
          </Button>
        </div>
        <div className="min-w-0">
          <h2 className="font-medium text-sm">{about?.title ?? selected}</h2>
          <p className="truncate text-2xs text-muted-foreground">
            {about ? (
              <span style={{ color: colorOf(about.kind) }}>
                {KINDS.find(({ kind }) => kind === about.kind)!.label}
              </span>
            ) : null}{" "}
            {selected}
          </p>
        </div>
        {note?.newer ? (
          <div
            className="grid gap-2 rounded-lg border border-warning/50 bg-warning/10 p-2 text-xs"
            role="alert"
          >
            File này vừa được đổi ở nơi khác trong lúc anh sửa. Bản của anh chưa được lưu.
            <div className="flex gap-1">
              <Button size="xs" variant="outline" onClick={takeNewer}>
                Dùng bản mới trên máy
              </Button>
              <Button size="xs" variant="outline" onClick={() => void keepMine()}>
                Ghi đè bằng bản của anh
              </Button>
            </div>
          </div>
        ) : null}
        {note?.state === "failed" ? (
          <div
            className="flex items-center justify-between gap-2 text-destructive text-xs"
            role="alert"
          >
            <span className="flex-1">Chưa lưu được. Kiểm tra T3 Companion.</span>
            <Button size="xs" variant="ghost" onClick={dropEdits}>
              Bỏ thay đổi
            </Button>
            <Button size="xs" variant="outline" onClick={() => void flushNote()}>
              Lưu lại
            </Button>
          </div>
        ) : null}
      </header>
      {error ? <p className="p-4 text-destructive text-sm">{error}</p> : null}
      {note === null ? (
        error === null && <p className="p-4 text-muted-foreground text-sm">Đang mở…</p>
      ) : isEditing ? (
        <NoteEditor key={note.path} brain={brain} text={note.text} />
      ) : (
        <NoteText key={note.path} brain={brain} note={note} />
      )}
      {i === undefined ? null : (
        <footer className="border-t px-3 py-1">
          <Links brain={brain} label="Được nhắc trong" notes={brain.to[i]!} />
          <Links brain={brain} label="Dẫn tới" notes={brain.from[i]!} />
        </footer>
      )}
    </aside>
  );
}
