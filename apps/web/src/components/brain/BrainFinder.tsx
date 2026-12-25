/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { ChevronRightIcon, FilePlusIcon, SearchIcon } from "lucide-react";
import { type RefObject, useState } from "react";

import { cn } from "~/lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";
import { Switch } from "../ui/switch";
import {
  type Brain,
  colorOf,
  type Folder,
  folderOf,
  foldersOf,
  KINDS,
  kindOf,
  type Note,
} from "./brain.logic";
import { addNote, openNote, search, setArchive, toggleKind, useBrain } from "./brainStore";

const ROW =
  "flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const ROOT_LABELS: Record<string, string> = { "@skills": "Skills", "@agents": "Agents" };

const Dot = ({ path }: { readonly path: string }) => (
  <span className="size-2 shrink-0 rounded-full" style={{ background: colorOf(kindOf(path)) }} />
);

function NoteRow(props: { readonly note: Note; readonly line?: string }) {
  const { path, title } = props.note;
  const isOpen = useBrain((state) => state.selected === path);
  return (
    <button
      type="button"
      className={cn(ROW, "items-start", isOpen && "bg-accent")}
      aria-current={isOpen ? "true" : undefined}
      onClick={() => void openNote(path)}
    >
      <span className="mt-1.5 flex">
        <Dot path={path} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{title}</span>
        {props.line === undefined ? null : (
          <span className="line-clamp-2 text-2xs text-muted-foreground">
            {props.line || folderOf(path)}
          </span>
        )}
      </span>
    </button>
  );
}

function FolderRow(props: { readonly folder: Folder; readonly depth: number }) {
  const { folder, depth } = props;
  const [isOpen, setIsOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        className={ROW}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <ChevronRightIcon
          className={cn("size-3.5 shrink-0 text-muted-foreground", isOpen && "rotate-90")}
        />
        <span className="min-w-0 flex-1 truncate">{ROOT_LABELS[folder.path] ?? folder.name}</span>
        <span className="text-2xs text-muted-foreground tabular-nums">{folder.count}</span>
      </button>
      {isOpen ? <FolderList folder={folder} depth={depth + 1} /> : null}
    </li>
  );
}
function FolderList(props: { readonly folder: Folder; readonly depth: number }) {
  const { folders, notes } = props.folder;
  return (
    <ul className={cn(props.depth > 0 && "ms-3.5 border-s ps-1")}>
      {folders.map((folder) => (
        <FolderRow key={folder.path} folder={folder} depth={props.depth} />
      ))}
      {notes.map((note) => (
        <li key={note.path}>
          <NoteRow note={note} />
        </li>
      ))}
    </ul>
  );
}

function NewNote(props: { readonly onClose: () => void }) {
  const selected = useBrain((state) => state.selected);
  const start = selected && !selected.startsWith("@") ? folderOf(selected) : "";
  const [folder, setFolder] = useState(start || "01_Inbox/Quick-Capture");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const brain = useBrain((state) => state.brain);
  const folders = [
    ...new Set(
      brain?.notes.filter(({ path }) => !path.startsWith("@")).map(({ path }) => folderOf(path)),
    ),
  ].filter((path) => path !== "" && !path.startsWith("99_Archive"));
  return (
    <form
      className="grid gap-2 rounded-lg border p-2"
      onSubmit={(event) => {
        event.preventDefault();
        void addNote(folder, title).then((problem) =>
          problem ? setError(problem) : props.onClose(),
        );
      }}
    >
      <Input
        size="sm"
        autoFocus
        aria-label="Tên note"
        placeholder="Tên note"
        value={title}
        onChange={(event) => setTitle(event.currentTarget.value)}
      />
      <Input
        size="sm"
        aria-label="Thư mục"
        list="brain-folders"
        value={folder}
        onChange={(event) => setFolder(event.currentTarget.value)}
      />
      <datalist id="brain-folders">
        {folders.map((path) => (
          <option key={path} value={path} />
        ))}
      </datalist>
      {error ? (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-1">
        <Button size="xs" variant="ghost" type="button" onClick={props.onClose}>
          Bỏ
        </Button>
        <Button size="xs" type="submit" disabled={title.trim() === ""}>
          Tạo
        </Button>
      </div>
    </form>
  );
}

function Results(props: { readonly brain: Brain }) {
  const found = useBrain((state) => state.found);
  if (!found) return <p className="px-2 text-muted-foreground text-xs">Đang tìm…</p>;
  if (found.total === 0)
    return (
      <p className="px-2 text-muted-foreground text-xs">Không có note nào chứa đủ các từ này.</p>
    );
  return (
    <>
      <p className="px-2 pb-1 text-2xs text-muted-foreground" role="status">
        {found.total} note
        {found.total > found.hits.length ? `, hiện ${found.hits.length} note đầu` : ""}
      </p>
      <ul>
        {found.hits.map(({ path, line }) => {
          const note = props.brain.notes[props.brain.byPath.get(path) ?? -1];
          return note ? (
            <li key={path}>
              <NoteRow note={note} line={line} />
            </li>
          ) : null;
        })}
      </ul>
    </>
  );
}

/** Finds notes: search over the full text, kinds to show or hide, and the folders of the vault. */
export function BrainFinder({
  searchRef,
}: {
  readonly searchRef: RefObject<HTMLInputElement | null>;
}) {
  const brain = useBrain((state) => state.brain);
  const query = useBrain((state) => state.query);
  const hidden = useBrain((state) => state.hidden);
  const withArchive = useBrain((state) => state.withArchive);
  const isReading = useBrain((state) => state.selected !== null);
  const [isAdding, setIsAdding] = useState(false);
  if (!brain) return null;
  const isSearching = query.trim().length >= 2;
  return (
    <aside
      aria-label="Tìm trong Brain"
      className={cn(
        "flex w-72 shrink-0 flex-col gap-3 border-e bg-background p-3 max-lg:w-60",
        isReading && "max-md:hidden",
      )}
    >
      <div className="flex items-center gap-1">
        <InputGroup className="min-w-0 flex-1">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            ref={searchRef}
            size="sm"
            type="search"
            aria-label="Tìm trong toàn bộ Brain"
            placeholder="Tìm trong Brain  /"
            value={query}
            onChange={(event) => void search(event.currentTarget.value)}
          />
        </InputGroup>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Note mới"
          onClick={() => setIsAdding(true)}
        >
          <FilePlusIcon />
        </Button>
      </div>
      {isAdding ? <NewNote onClose={() => setIsAdding(false)} /> : null}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Loại note hiện trên bản đồ">
        {KINDS.filter(({ kind }) => kind !== "archive").map(({ kind, label, color }) => (
          <button
            key={kind}
            type="button"
            aria-pressed={!hidden.has(kind)}
            onClick={() => toggleKind(kind)}
            className={cn(
              "flex cursor-pointer items-center gap-1.5 rounded-full border px-2 py-0.5 text-2xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              hidden.has(kind) && "text-muted-foreground line-through opacity-60",
            )}
          >
            <span className="size-2 rounded-full" style={{ background: color }} />
            {label}
            <span className="text-muted-foreground tabular-nums">
              {brain.notes.reduce((count, note) => count + (note.kind === kind ? 1 : 0), 0)}
            </span>
          </button>
        ))}
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-2 text-xs">
        Kèm Archive
        <Switch checked={withArchive} onCheckedChange={(isOn) => void setArchive(isOn)} />
      </label>
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto">
        {isSearching ? (
          <Results brain={brain} />
        ) : (
          <FolderList folder={foldersOf(brain.notes)} depth={0} />
        )}
      </div>
    </aside>
  );
}
