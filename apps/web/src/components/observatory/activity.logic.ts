/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import type { OrchestrationV2ProjectedTurnItem, OrchestrationV2TurnItem } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";

import { cleanLabel, previewText } from "../captains/captains.logic";

/*
 * Turns runtime items into short Vietnamese lines. Fixed rules on the item type, tool and command:
 * nothing is sent to a model, and an agent's own words are quoted, not translated.
 */

type Item = OrchestrationV2TurnItem;

export type ActivityKind =
  | "command"
  | "file"
  | "search"
  | "web"
  | "message"
  | "delegate"
  | "reply"
  | "thinking"
  | "tool"
  | "plan"
  | "ask"
  | "error"
  | "system";

export type ActivityState = "running" | "failed" | "stopped" | "done";

/** A message or a task that goes from one thread to another. */
export interface Exchange {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly kind: "message" | "delegate";
  readonly text: string;
  readonly at: number;
}

export interface Activity {
  readonly id: string;
  /** The key of the thread that did it. */
  readonly agent: string;
  readonly kind: ActivityKind;
  readonly state: ActivityState;
  readonly text: string;
  /** The original words: a command, a path or a preview of a message. */
  readonly detail: string | null;
  readonly at: number;
  /** How many the same in a row this line stands for. */
  readonly count: number;
}

const MAX_DETAIL = 280;
const fileNameOf = (path: string) => path.split(/[\\/]/u).findLast((part) => part !== "") ?? path;
/** The line under a table's head. */
const TABLE_RULE = /^[ \t|:-]*-{2,}[ \t|:-]*$/gmu;
const quote = (text: string, max = MAX_DETAIL) =>
  cleanLabel(previewText(text.slice(0, 600).replace(TABLE_RULE, "")), max);

const COMMANDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^gh pr (create|merge|edit|ready)/u, "Cập nhật pull request"],
  [/^gh pr/u, "Xem pull request"],
  [/^gh (run|workflow)/u, "Xem kết quả CI"],
  [/^gh\b/u, "Gọi GitHub"],
  [/^git push/u, "Đẩy code lên remote"],
  [/^git commit/u, "Tạo commit"],
  [/^git (merge|rebase|cherry-pick)/u, "Gộp nhánh git"],
  [/^git (fetch|pull|clone)/u, "Lấy code mới từ remote"],
  [/^git worktree/u, "Quản lý worktree"],
  [/^git (add|stash|restore|checkout|switch|reset)/u, "Đổi trạng thái git"],
  [/^git\b/u, "Kiểm tra git"],
  [
    /^((npx|bunx|uvx|vp|pnpm|npm|yarn|bun)( (run|exec|dlx|-\S+))* )?(vitest|jest|pytest|playwright test|test)\b/u,
    "Chạy kiểm thử",
  ],
  [/^python3? -m (pytest|unittest)/u, "Chạy kiểm thử"],
  [
    /^((npx|vp|pnpm|npm|yarn|bun)( (run|exec|dlx|-\S+))* )?(tsc|typecheck|eslint|oxlint|ruff|lint|check|prettier)\b/u,
    "Kiểm tra lỗi code",
  ],
  [/^((npx|vp|pnpm|npm|yarn|bun)( (run|exec))* )?(vite |next )?build\b/u, "Build ứng dụng"],
  [/^(vp|pnpm|npm|yarn|bun|pip3?|uv|brew) (i|install|add|ci|sync)\b/u, "Cài thư viện"],
  [/^(vp|pnpm|npm|yarn|bun)( run)? dev\b/u, "Chạy server phát triển"],
  [/^(ffmpeg|ffprobe)\b/u, "Xử lý video/âm thanh"],
  [/^(magick|convert|sips)\b/u, "Xử lý hình ảnh"],
  [/^(sqlite3|psql|supabase)\b/u, "Truy vấn cơ sở dữ liệu"],
  [/^(curl|wget)\b/u, "Gọi địa chỉ mạng"],
  [/^(ssh|scp|rsync)\b/u, "Làm việc với máy khác"],
  [/^(vercel|wrangler|fly|railway)\b/u, "Làm việc với nơi deploy"],
  [/^(rm|trash|rmdir)\b/u, "Xóa file"],
  [/^(cp|mv|mkdir|touch|ln|chmod|tar|unzip|zip)\b/u, "Sắp xếp file"],
  [/^(rg|grep|egrep|find|fd|ag)\b/u, "Tìm trong file"],
  [/^(cat|sed|head|tail|less|bat|nl|awk|jq|wc|diff)\b/u, "Đọc file"],
  [/^(ls|tree|du|df|stat|pwd|file)\b/u, "Xem thư mục"],
  [/^(ps|pgrep|lsof|top|vm_stat|memory_pressure|uptime)\b/u, "Kiểm tra máy"],
  [/^(kill|pkill)\b/u, "Dừng tiến trình"],
  [/^(sleep|wait)\b/u, "Chờ một lúc"],
];

const LOOKING = new Set([
  "Đọc file",
  "Tìm trong file",
  "Xem thư mục",
  "Sắp xếp file",
  "Kiểm tra git",
  "Chờ một lúc",
]);

/** Words before the command itself: a folder change, a variable or a wrapper. */
const SETUP = /^(cd|export|set|source|echo|printf|unset|true|local|test|\[)\b|^\[|^#/u;
const WRAPPER = /^((sudo|time|env|command|exec|nohup|timeout \S+|[A-Za-z_]\w*=\S*)\s+)+/u;

/** What a shell command does. The first part that does something names it. */
export function describeCommand(input: string): string {
  // Providers can wrap the command in a shell: /bin/zsh -lc "git status".
  const inner = /^\S*sh -l?c (['"])([\s\S]*)\1\s*$/u.exec(input.trim())?.[2] ?? input;
  const parts = inner
    .split(/\n|&&|\|\||;/u)
    .map((part) =>
      part
        .trim()
        .replace(/^[({]\s*/u, "")
        .replace(WRAPPER, "")
        // node_modules/.bin/vitest and /usr/bin/git are vitest and git.
        .replace(/^(\S*\/)(?=[\w.-]+(\s|$))/u, "")
        .replace(/^git -C \S+ /u, "git "),
    )
    .filter((part) => part !== "" && !SETUP.test(part));
  // Looking around usually leads up to the real work, so it names a command only on its own.
  let looking: string | null = null;
  for (const part of parts) {
    if (/^(cat|tee)\b[^|]*(>|<<)/u.test(part) || /^tee\b/u.test(part)) return "Ghi file";
    const known = COMMANDS.find(([pattern]) => pattern.test(part))?.[1];
    if (known && LOOKING.has(known)) {
      looking ??= known;
      continue;
    }
    if (known) return known;
    const script = /^(python3?|node|bash|sh|zsh|bun|deno|tsx)\s+(?:-\S+\s+)*([^\s-]\S*)/u.exec(
      part,
    );
    if (script && /\.\w+['"]?$/u.test(script[2]!))
      return `Chạy script ${fileNameOf(script[2]!.replaceAll(/['"]/gu, ""))}`;
    if (/^(python3?|node|bash|sh|zsh|bun|deno)\b/u.test(part)) return "Chạy script";
  }
  if (looking) return looking;
  const name = /^[\w.-]+/u.exec(parts[0] ?? "")?.[0];
  return name ? `Chạy lệnh ${name}` : "Chạy lệnh";
}

const TOOLS: Readonly<Record<string, readonly [ActivityKind, string]>> = {
  read: ["file", "Đọc file"],
  write: ["file", "Ghi file"],
  edit: ["file", "Sửa file"],
  toolsearch: ["tool", "Tìm công cụ phù hợp"],
  skill: ["tool", "Mở skill"],
  taskstop: ["system", "Dừng tác vụ nền"],
  askuserquestion: ["ask", "Hỏi bạn một câu"],
  monitor: ["system", "Theo dõi tác vụ nền"],
  webfetch: ["web", "Đọc trang web"],
  websearch: ["web", "Tìm trên web"],
  execute: ["tool", "Chạy code"],
  t3_thread_read: ["message", "Đọc tiến độ thread khác"],
  t3_thread_list: ["message", "Xem danh sách thread"],
  t3_thread_search: ["search", "Tìm thread liên quan"],
  t3_thread_wait: ["system", "Chờ thread khác xong"],
  t3_thread_organize: ["system", "Sắp xếp thread"],
  t3_thread_group: ["system", "Xếp nhóm thread"],
  t3_thread_update: ["system", "Đổi tên thread"],
  t3_background_wait: ["system", "Chờ tác vụ nền"],
  t3_queue: ["message", "Kiểm tra hàng đợi tin nhắn"],
  t3_pending_request: ["ask", "Xử lý yêu cầu đang chờ"],
  task_status: ["system", "Kiểm tra việc đã giao"],
  task_cancel: ["system", "Hủy việc đã giao"],
  schedule_task: ["system", "Đặt lịch chạy"],
  send_to_user: ["reply", "Gửi nội dung cho bạn"],
  request_secret: ["ask", "Xin bạn một thông tin bí mật"],
  orchestrator_capabilities: ["tool", "Xem các model có thể giao việc"],
  link_pull_request: ["system", "Gắn pull request vào thread"],
  watch_pull_request: ["system", "Theo dõi pull request"],
  catalog_search: ["search", "Tìm nguồn dữ liệu ngoài"],
  execute_sql: ["tool", "Truy vấn cơ sở dữ liệu"],
};

const SERVERS: Readonly<Record<string, string>> = {
  "linear-server": "Linear",
  supabase: "Supabase",
  treg: "treg",
  "t3-code": "T3 Code",
};

const field = (value: unknown, name: string): string | null => {
  const found =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>)[name] : null;
  return typeof found === "string" && found !== "" ? found : null;
};

/** "mcp__t3-code__t3_thread_send" is the tool "t3_thread_send" on the server "t3-code". */
const toolOf = (name: string) => {
  const parts = name.split("__");
  return { tool: parts.at(-1)!, server: parts.length > 2 ? parts[1]! : null };
};

/** The id a thread tool answered with. Codex and Claude wrap the same JSON in different ways. */
function outputId(output: unknown, name: string): string | null {
  const direct = field(output, name);
  if (direct) return direct;
  const text = typeof output === "string" ? output : JSON.stringify(output ?? "");
  return new RegExp(`${name}\\\\*"\\s*:\\s*\\\\*"([^"\\\\]+)`, "u").exec(text)?.[1] ?? null;
}

const stateOf = (item: Item): ActivityState => {
  if (item.status === "running" || item.status === "pending" || item.status === "waiting")
    return "running";
  if (item.status === "failed") return "failed";
  return item.status === "cancelled" || item.status === "interrupted" ? "stopped" : "done";
};

const timeOf = (item: Item) => DateTime.toEpochMillis(item.startedAt ?? item.updatedAt);

interface Described {
  readonly kind: ActivityKind;
  readonly text: string;
  readonly detail?: string | null;
  readonly state?: ActivityState;
}

export interface NameOf {
  (threadId: string): string | null;
}

function describeTool(item: Extract<Item, { type: "dynamic_tool" }>, nameOf: NameOf): Described {
  const { tool, server } = toolOf(item.toolName ?? "");
  // ACP agents put the target in the name: "Read /repo/package.json".
  const titled = /^(read|write|edit)\s+(.+)$/iu.exec(tool);
  if (titled) {
    const [, verb, target] = titled;
    const words = TOOLS[verb!.toLowerCase()]![1];
    const hasPath = /[/\\.]/u.test(target!);
    return {
      kind: "file",
      text: hasPath ? `${words} ${fileNameOf(target!)}` : words,
      detail: hasPath ? target! : null,
    };
  }
  const { input } = item;
  const target = field(input, "threadId");
  const whom = (target && nameOf(target)) ?? "một thread khác";
  if (tool === "t3_thread_send")
    return {
      kind: "message",
      text: `Nhắn cho ${whom}`,
      detail: quote(field(input, "message") ?? ""),
    };
  if (tool === "t3_thread_launch" || tool === "create_threads")
    return {
      kind: "delegate",
      text: "Mở thread mới để giao việc",
      detail: cleanLabel(field(input, "title") ?? "", MAX_DETAIL),
    };
  if (tool === "delegate_task")
    return {
      kind: "delegate",
      text: "Giao việc cho subagent",
      detail:
        cleanLabel(field(input, "title") ?? "", MAX_DETAIL) ?? quote(field(input, "task") ?? ""),
    };
  if (tool === "t3_thread_read" && target)
    return { kind: "message", text: `Đọc tiến độ của ${whom}` };

  const path = field(input, "file_path") ?? field(input, "path") ?? field(input, "filePath");
  const detail = cleanLabel(
    path ?? field(input, "skill") ?? field(input, "query") ?? field(input, "url") ?? "",
    MAX_DETAIL,
  );
  const known = TOOLS[tool.toLowerCase()];
  if (known) {
    const [kind, words] = known;
    return { kind, text: kind === "file" && path ? `${words} ${fileNameOf(path)}` : words, detail };
  }
  if (tool.startsWith("preview_"))
    return { kind: "web", text: "Thao tác trên trình duyệt", detail };
  if (tool.startsWith("device_")) return { kind: "tool", text: "Thao tác trên máy ảo", detail };
  const name = tool.replaceAll("_", " ").trim();
  if (name === "") return { kind: "tool", text: "Dùng một công cụ", detail };
  return {
    kind: "tool",
    text: server ? `Dùng ${SERVERS[server] ?? server}: ${name}` : `Dùng công cụ ${name}`,
    detail,
  };
}

/** One item in Vietnamese, or null for bookkeeping that says nothing about the work. */
export function describeItem(item: Item, nameOf: NameOf): Described | null {
  switch (item.type) {
    case "user_message": {
      const sender = item.senderThreadId ? nameOf(item.senderThreadId) : null;
      const from =
        sender ??
        (item.senderThreadId
          ? "một agent khác"
          : item.createdBy === "user"
            ? "bạn"
            : item.scheduledTaskId
              ? "lịch chạy"
              : "hệ thống");
      return { kind: "message", text: `Nhận tin từ ${from}`, detail: quote(item.text) };
    }
    case "assistant_message":
      if (item.streaming) return { kind: "reply", text: "Đang viết câu trả lời", state: "running" };
      return item.text.trim() === ""
        ? null
        : {
            kind: "reply",
            text: item.phase === "commentary" ? "Báo tiến độ" : "Trả lời",
            detail: quote(item.text),
          };
    case "reasoning":
      // Only worth a line while it happens.
      return stateOf(item) === "running" ? { kind: "thinking", text: "Đang suy nghĩ" } : null;
    case "command_execution":
      return {
        kind: "command",
        text: item.monitor ? "Theo dõi tiến trình nền" : describeCommand(item.input),
        detail: cleanLabel(item.description || item.input, MAX_DETAIL),
        ...(item.outputIndicatesFailure || (item.exitCode ?? 0) !== 0 ? { state: "failed" } : {}),
      };
    case "file_change": {
      const more = (item.changes?.length ?? 1) - 1;
      const operation = item.operation ?? item.changes?.[0]?.operation;
      const verb =
        operation === "create" || operation === "add"
          ? "Tạo"
          : operation === "delete"
            ? "Xóa"
            : operation === "move"
              ? "Chuyển"
              : "Sửa";
      const lines =
        item.additions === undefined && item.deletions === undefined
          ? ""
          : ` (+${item.additions ?? 0} −${item.deletions ?? 0})`;
      return {
        kind: "file",
        text: `${verb} ${fileNameOf(item.fileName)}${more > 0 ? ` và ${more} file khác` : ""}${lines}`,
        detail: item.fileName,
      };
    }
    case "file_search":
      return { kind: "search", text: "Tìm trong file", detail: item.pattern ?? null };
    case "web_search":
      return { kind: "web", text: "Tìm trên web", detail: item.patterns?.join(" · ") ?? null };
    case "todo_list": {
      const done = item.steps.filter((step) => step.status === "completed").length;
      return {
        kind: "plan",
        text: `Cập nhật kế hoạch: ${done}/${item.steps.length} bước xong`,
        detail: item.steps.find((step) => step.status === "running")?.text ?? null,
      };
    }
    case "proposed_plan":
      return { kind: "plan", text: "Đề xuất kế hoạch", detail: quote(item.markdown) };
    case "user_input_request":
      return {
        kind: "ask",
        text: stateOf(item) === "running" ? "Đang chờ bạn trả lời" : "Đã hỏi bạn",
        detail: item.questions[0]?.question ?? null,
      };
    case "approval_request":
      return {
        kind: "ask",
        text: stateOf(item) === "running" ? "Đang chờ bạn duyệt" : "Đã xin duyệt",
        detail: item.reason ?? item.prompt ?? null,
      };
    case "secret_request":
      return { kind: "ask", text: "Xin bạn một thông tin bí mật" };
    case "subagent": {
      const child = item.childThreadId ? nameOf(item.childThreadId) : null;
      const running = stateOf(item) === "running";
      return {
        kind: "delegate",
        text: `${running ? "Đang chờ" : "Nhận kết quả từ"} subagent${child ? ` ${child}` : ""}`,
        detail: quote((running ? item.progress : item.result) || item.prompt),
      };
    }
    case "thread_created":
      return {
        kind: "delegate",
        text: `Mở thread ${nameOf(item.targetThreadId) ?? "mới"}`,
        detail: item.targetModel,
      };
    case "dynamic_tool":
      return describeTool(item, nameOf);
    case "checkpoint":
      return item.files.length === 0
        ? null
        : {
            kind: "file",
            text: `Chốt thay đổi trong ${item.filesTotal?.count ?? item.files.length} file`,
          };
    case "error":
      return {
        kind: "error",
        text: item.retry ? "Gặp lỗi, đang thử lại" : "Gặp lỗi",
        detail: cleanLabel(item.failure.message, MAX_DETAIL),
        state: "failed",
      };
    case "run_interrupt_result":
      return { kind: "system", text: "Đã dừng theo yêu cầu", state: "stopped" };
    case "compaction":
      return { kind: "system", text: "Rút gọn ngữ cảnh để làm tiếp" };
    case "handoff":
      return { kind: "system", text: "Chuyển sang model khác", detail: item.toModel ?? null };
    case "notification":
      return {
        kind: "system",
        text: "Nhận thông báo",
        detail: cleanLabel(item.summary, MAX_DETAIL),
      };
    case "system_notice":
      return {
        kind: "system",
        text: "Thông báo hệ thống",
        detail: cleanLabel(item.message, MAX_DETAIL),
      };
    default:
      return null;
  }
}

type Items = ReadonlyArray<OrchestrationV2ProjectedTurnItem>;

/** The newest `limit` lines of one thread, oldest first. Repeats in a row become one line. */
export function activitiesOf(
  agent: string,
  items: Items,
  nameOf: NameOf,
  limit = 60,
): ReadonlyArray<Activity> {
  const lines: Activity[] = [];
  // From the newest, so a long thread costs no more than what shows.
  for (let index = items.length - 1; index >= 0; index--) {
    const { item, visibility } = items[index]!;
    // A fork repeats its source's items; they are not this agent's work.
    if (visibility === "inherited") continue;
    const said = describeItem(item, nameOf);
    if (!said) continue;
    const newer = lines.at(-1);
    const state = said.state ?? stateOf(item);
    if (newer && newer.text === said.text && newer.state === state && newer.kind !== "message") {
      lines[lines.length - 1] = { ...newer, id: item.id, count: newer.count + 1 };
      continue;
    }
    if (lines.length === limit) break;
    lines.push({
      id: item.id,
      agent,
      kind: said.kind,
      state,
      text: said.text,
      detail: said.detail || null,
      at: timeOf(item),
      count: 1,
    });
  }
  return lines.toReversed();
}

const RECENT_ITEMS = 400;

/**
 * The ordinal of a thread's opening message, in the two ways threads have been numbered. Its
 * `position` does not tell: the server counts that from the start of each loaded page.
 */
const FIRST_ORDINALS: ReadonlySet<number> = new Set([1, 1_000_001]);

/** Every message and task that one thread's items show, sent or received. */
export function exchangesOf(
  agent: string,
  items: Items,
  keyOf: (threadId: string) => string,
): ReadonlyArray<Exchange> {
  const found: Exchange[] = [];
  const add = (
    item: Item,
    kind: Exchange["kind"],
    from: string,
    to: string,
    text: string | null,
  ) => {
    if (from !== to)
      found.push({ id: item.id, from, to, kind, text: text ?? "", at: timeOf(item) });
  };
  for (const { item, visibility } of items.slice(-RECENT_ITEMS)) {
    if (visibility === "inherited") continue;
    if (item.type === "user_message" && item.senderThreadId)
      // A thread that opens with another agent's words was started by it.
      add(
        item,
        FIRST_ORDINALS.has(item.ordinal) ? "delegate" : "message",
        keyOf(item.senderThreadId),
        agent,
        quote(item.text),
      );
    else if (item.type === "subagent" && item.childThreadId)
      add(item, "delegate", agent, keyOf(item.childThreadId), quote(item.prompt));
    else if (item.type === "thread_created")
      add(item, "delegate", agent, keyOf(item.targetThreadId), null);
    else if (item.type === "dynamic_tool" && item.toolName && stateOf(item) !== "failed") {
      const { tool } = toolOf(item.toolName);
      const { input, output } = item;
      const target =
        tool === "t3_thread_send"
          ? field(input, "threadId")
          : tool === "t3_thread_launch"
            ? outputId(output, "threadId")
            : tool === "delegate_task"
              ? outputId(output, "childThreadId")
              : null;
      if (target)
        add(
          item,
          tool === "t3_thread_send" ? "message" : "delegate",
          agent,
          keyOf(target),
          quote(field(input, "message") ?? field(input, "title") ?? field(input, "task") ?? ""),
        );
    }
  }
  return found;
}

/** A sent message can wait in the recipient's queue before it shows there. */
const SAME_EXCHANGE_MS = 30 * 60 * 1000;

/**
 * Newest first. The sender's tool call and the recipient's message are one exchange, and so are
 * the tool call and the subagent row of one delegated task.
 */
export function mergeExchanges(all: ReadonlyArray<Exchange>): ReadonlyArray<Exchange> {
  const kept: Exchange[] = [];
  const byPair = new Map<string, Exchange[]>();
  const inOrder = all.toSorted(
    (a, b) => a.at - b.at || Number(b.kind === "delegate") - Number(a.kind === "delegate"),
  );
  for (const one of inOrder) {
    const pair = `${one.from}>${one.to}`;
    const earlier = byPair.get(pair) ?? [];
    const start = one.text.slice(0, 60);
    const repeats = earlier.some((other) => {
      if (one.at - other.at > SAME_EXCHANGE_MS) return false;
      // A new thread or task opens with one brief, whichever way it is recorded.
      if (other.kind !== one.kind) return one.at - other.at < 15_000;
      return one.kind === "delegate" || other.text.slice(0, 60) === start;
    });
    if (repeats) continue;
    byPair.set(pair, [...earlier, one]);
    kept.push(one);
  }
  return kept.toReversed();
}

/** Who started each thread: the sender of its first task. */
export function startersOf(exchanges: ReadonlyArray<Exchange>): ReadonlyMap<string, string> {
  // Newest first, so the oldest is written last.
  return new Map(
    exchanges.filter((one) => one.kind === "delegate").map((one) => [one.to, one.from] as const),
  );
}

export interface CurrentTask {
  readonly text: string | null;
  /** Where the words come from. */
  readonly source: "plan" | "message" | null;
  readonly done: number;
  readonly total: number;
}

/** What an agent was last asked to do, with its plan's progress when it keeps one. */
export function currentTask(items: Items): CurrentTask {
  let asked: string | null = null;
  let plan: Extract<Item, { type: "todo_list" }> | null = null;
  for (let index = items.length - 1; index >= 0 && asked === null; index--) {
    const { item } = items[index]!;
    if (item.type === "todo_list") plan ??= item;
    // A wake or a steer is not the task; the text it carries still beats nothing.
    else if (item.type === "user_message") asked = quote(item.text);
  }
  const step = plan?.steps.find((each) => each.status === "running")?.text;
  return {
    text: step ?? asked,
    source: step ? "plan" : asked ? "message" : null,
    done: plan?.steps.filter((each) => each.status === "completed").length ?? 0,
    total: plan?.steps.length ?? 0,
  };
}
