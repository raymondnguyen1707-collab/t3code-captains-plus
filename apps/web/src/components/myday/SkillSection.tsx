/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { Trash2Icon } from "lucide-react";
import { useState } from "react";

import {
  approveSkill,
  forget,
  proposeSkill,
  refuseSuggestion,
  rollBackSkill,
  type Skill,
  type SkillVersion,
  type Suggestion,
  trustSkill,
} from "../companion/memory";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { confirmForget, Section } from "./MemorySection";
import { RUNS_BEFORE_TRUST, stepsText, viewOf } from "./memory.logic";
import { askHim, change, useMemory } from "./memoryStore";

const phrasesText = ({ phrases }: SkillVersion) =>
  `Khi anh nói ${phrases.map((phrase) => `“${phrase}”`).join(" hoặc ")}`;

function SkillRow({ skill }: { readonly skill: Skill }) {
  const isAsking = useMemory((state) => state.isAsking);
  const { active, waiting, canBeTrusted, earlier } = viewOf(skill);
  const shown = active ?? waiting;
  return (
    <li className="grid gap-2 rounded-xl border bg-card p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            <span className="wrap-anywhere">{skill.name}</span>
            {active === null ? (
              <Badge variant="warning">Chờ anh duyệt</Badge>
            ) : active.trust === "trusted" ? (
              <Badge variant="success">Trợ lý tự chạy được</Badge>
            ) : (
              <Badge variant="secondary">Chạy khi anh gọi</Badge>
            )}
          </p>
          {shown ? (
            <p className="wrap-anywhere text-muted-foreground text-xs">
              {phrasesText(shown)}: {stepsText(shown.steps)}.
            </p>
          ) : null}
          {active ? (
            <p className="text-muted-foreground text-xs">
              Bản {active.n}.{" "}
              {active.bad > 0
                ? `Hỏng ${active.bad} lần gần nhất.`
                : active.trust === "approved" && !canBeTrusted
                  ? `Chạy đúng ${active.good}/${RUNS_BEFORE_TRUST} lần liền để được tự chạy.`
                  : `Chạy đúng ${active.good} lần liền.`}
            </p>
          ) : null}
        </div>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Xóa skill ${skill.name}`}
          onClick={() =>
            void confirmForget(`Xóa skill “${skill.name}”? Mọi phiên bản của skill cũng mất.`, () =>
              forget(skill.id),
            )
          }
        >
          <Trash2Icon />
        </Button>
      </div>
      {active && waiting ? (
        <p className="wrap-anywhere rounded-lg bg-muted p-2 text-xs">
          Bản {waiting.n} đang chờ duyệt. {phrasesText(waiting)}: {stepsText(waiting.steps)}.
        </p>
      ) : null}
      {waiting || canBeTrusted ? (
        <div className="flex flex-wrap gap-2">
          {waiting ? (
            <Button
              size="sm"
              disabled={isAsking}
              onClick={() => void askHim(() => approveSkill(skill.id, waiting.n))}
            >
              Duyệt bản {waiting.n}
            </Button>
          ) : null}
          {canBeTrusted ? (
            <Button
              size="sm"
              variant="outline"
              disabled={isAsking}
              onClick={() => void askHim(() => trustSkill(skill.id))}
            >
              Cho trợ lý tự chạy
            </Button>
          ) : null}
        </div>
      ) : null}
      {earlier.length > 0 ? (
        <ul className="grid gap-1 border-t pt-2">
          {earlier.map((version) => (
            <li key={version.n} className="flex items-center gap-2 text-xs">
              <span className="wrap-anywhere min-w-0 flex-1 text-muted-foreground">
                Bản {version.n}. {phrasesText(version)}: {stepsText(version.steps)}.
              </span>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => void change(() => rollBackSkill(skill.id, version.n))}
              >
                Quay lại bản {version.n}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function SuggestionRow({ suggestion }: { readonly suggestion: Suggestion }) {
  const { steps, days, times } = suggestion;
  const [isNaming, setIsNaming] = useState(false);
  const [name, setName] = useState("");
  const [phrase, setPhrase] = useState("");
  return (
    <li className="grid gap-2 rounded-xl border border-dashed p-3">
      <p className="wrap-anywhere">
        {stepsText(steps)}
        <span className="block text-muted-foreground text-xs">
          Anh đã nhờ chuỗi này {times} lần trong {days} ngày.
        </span>
      </p>
      {isNaming ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void change(() => proposeSkill(name, phrase, steps));
          }}
        >
          <Input
            aria-label="Tên skill"
            placeholder="Tên, ví dụ: Bắt đầu ngày"
            className="min-w-40 flex-1"
            maxLength={60}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            aria-label="Câu gọi"
            placeholder="Câu gọi, ví dụ: bắt đầu làm việc"
            className="min-w-40 flex-1"
            maxLength={80}
            value={phrase}
            onChange={(event) => setPhrase(event.target.value)}
          />
          <Button
            size="sm"
            type="submit"
            disabled={name.trim() === "" || phrase.trim().split(/\s+/).length < 2}
          >
            Tạo skill
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setIsNaming(true)}>
            Dùng làm skill
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void change(() => refuseSuggestion(steps))}
          >
            Đừng gợi ý nữa
          </Button>
        </div>
      )}
    </li>
  );
}

/** The skills he taught it, and repeated work that could become one. */
export function SkillSection(props: {
  readonly skills: ReadonlyArray<Skill>;
  readonly suggestions: ReadonlyArray<Suggestion>;
}) {
  const { skills, suggestions } = props;
  const isAsking = useMemory((state) => state.isAsking);
  return (
    <Section
      title="Skill"
      note="Chuỗi việc chạy bằng một câu nói. Skill chỉ mở app, mở trang và đóng app, và chỉ chạy sau khi anh duyệt."
    >
      {isAsking ? (
        <p role="status" className="rounded-xl border bg-card p-3">
          Hộp hỏi đang hiện trên màn hình. Trả lời trong 60 giây.
        </p>
      ) : null}
      {skills.length + suggestions.length === 0 ? (
        <p className="text-muted-foreground">
          Chưa có skill. Khi anh nhờ cùng một chuỗi việc trong 3 ngày khác nhau, trợ lý sẽ gợi ý ở
          đây.
        </p>
      ) : null}
      {skills.length > 0 ? (
        <ul className="grid gap-2">
          {skills.map((skill) => (
            <SkillRow key={skill.id} skill={skill} />
          ))}
        </ul>
      ) : null}
      {suggestions.length > 0 ? (
        <div className="grid gap-2">
          <h3 className="text-muted-foreground text-xs">Gợi ý</h3>
          <ul className="grid gap-2">
            {suggestions.map((suggestion) => (
              <SuggestionRow key={JSON.stringify(suggestion.steps)} suggestion={suggestion} />
            ))}
          </ul>
        </div>
      ) : null}
    </Section>
  );
}
