/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useRef, useState } from "react";

import { cn } from "~/lib/utils";
import { type Brain, openLink, suggestNotes } from "./brain.logic";
import { flushNote, writeNote } from "./brainStore";

/** The note as plain Markdown. It saves by itself. `[[` offers notes to link. */
export function NoteEditor(props: { readonly brain: Brain; readonly text: string }) {
  const { brain, text } = props;
  const field = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(0);
  const [choice, setChoice] = useState(0);
  const link = openLink(text, cursor);
  const offers = link ? suggestNotes(brain, link.query) : [];
  const active = Math.min(choice, offers.length - 1);

  const insert = (path: string) => {
    if (!link || !field.current) return;
    const target = path.replace(/\.md$/u, "");
    const after = text.slice(cursor);
    const added = `${target}${after.startsWith("]]") ? "" : "]]"}`;
    const end = link.at + target.length + 2;
    writeNote(text.slice(0, link.at) + added + after);
    setCursor(end);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(end, end);
    });
  };
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <textarea
        ref={field}
        autoFocus
        spellCheck={false}
        aria-label="Nội dung note"
        className="min-h-0 flex-1 resize-none bg-transparent p-4 font-mono text-xs leading-5 outline-none"
        value={text}
        onChange={(event) => {
          setCursor(event.currentTarget.selectionStart);
          setChoice(0);
          writeNote(event.currentTarget.value);
        }}
        onSelect={(event) => setCursor(event.currentTarget.selectionStart)}
        onBlur={() => void flushNote()}
        onKeyDown={(event) => {
          if (event.key === "s" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void flushNote();
          }
          if (offers.length === 0 || event.nativeEvent.isComposing) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setChoice(
              (active + (event.key === "ArrowDown" ? 1 : offers.length - 1)) % offers.length,
            );
          } else if (event.key === "Enter" || event.key === "Tab") {
            event.preventDefault();
            insert(offers[active]!.path);
          } else if (event.key === "Escape") {
            event.stopPropagation();
            setCursor(-1);
          }
        }}
      />
      {offers.length > 0 ? (
        <ul
          aria-label="Note để liên kết"
          className="absolute inset-x-3 bottom-3 rounded-lg border bg-popover p-1 shadow-lg"
        >
          {offers.map((note, i) => (
            <li key={note.path}>
              <button
                type="button"
                // Keeps the cursor in the text, so the link lands where it was typed.
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => insert(note.path)}
                className={cn(
                  "w-full min-w-0 cursor-pointer truncate rounded-md px-2 py-1 text-left text-xs hover:bg-accent",
                  i === active && "bg-accent",
                )}
              >
                {note.title} <span className="text-2xs text-muted-foreground">{note.path}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
