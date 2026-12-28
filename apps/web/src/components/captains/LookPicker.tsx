import type { ProjectIconColor } from "@t3tools/contracts";
import { useState } from "react";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Popover, PopoverTrigger, PopoverPopup } from "../ui/popover";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { PORTRAITS, portraitByIcon } from "./portraits";
import { useGT } from "gt-react";

import type { CaptainLook } from "./captains.logic";
import { PixelAvatar } from "./PixelAvatar";
import { LOOK_COLORS } from "./sprites";

/** Colors in the order they are offered. Gray is last. */
export const LOOK_CHOICES = Object.entries(LOOK_COLORS) as ReadonlyArray<
  [ProjectIconColor, string]
>;

/** Chooses the character and color of a captain or of a thread's bot. */
export function LookPicker(props: {
  title?: string;
  look: CaptainLook;
  onChange: (look: CaptainLook) => void;
}) {
  const gt = useGT();
  const { look, onChange } = props;
  const [query, setQuery] = useState("");
  const portrait = portraitByIcon.get(look.name);
  const [colorsOpen, setColorsOpen] = useState(false);
  const [team, setTeam] = useState("");
  const filter = query.trim().toLowerCase();
  const visible = PORTRAITS.filter(
    (p) =>
      (!team || team === p.team) && (p.character + " " + p.team).toLowerCase().includes(filter),
  );
  return (
    <div className="grid min-w-0 content-start gap-3">
      <div className="flex items-center gap-3">
        <PixelAvatar look={look} className="size-14" />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <strong className="break-words text-base leading-tight">
            {props.title || portrait?.character}
          </strong>
          <span className="text-xs text-muted-foreground">{portrait?.team}</span>
        </div>
        <Popover open={colorsOpen} onOpenChange={setColorsOpen}>
          <PopoverTrigger render={<Button type="button" size="sm" variant="outline" />}>
            <span
              className="size-3 rounded-full"
              style={{ backgroundColor: LOOK_COLORS[look.color] }}
            />
            {gt`Color`}
          </PopoverTrigger>
          <PopoverPopup align="end" padding="compact">
            <div role="group" aria-label={gt`Color`} className="grid grid-cols-6 gap-1">
              {LOOK_CHOICES.map(([color, hex]) => (
                <button
                  type="button"
                  key={color}
                  aria-label={color}
                  aria-pressed={look.color === color}
                  className="size-6 cursor-pointer rounded-full border border-transparent p-1 hover:border-muted-foreground aria-pressed:border-foreground"
                  onClick={() => {
                    onChange({ ...look, color });
                    setColorsOpen(false);
                  }}
                >
                  <span className="block size-full rounded-full" style={{ backgroundColor: hex }} />
                </button>
              ))}
            </div>
          </PopoverPopup>
        </Popover>
      </div>
      <div className="grid grid-cols-2 items-center gap-2">
        <div className="min-w-0">
          <Input
            type="search"
            value={query}
            aria-label={gt`Character`}
            placeholder={gt`Search`}
            onChange={(e) => setQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
        </div>
        <Select
          value={team || "all"}
          onValueChange={(value) => setTeam(value && value !== "all" ? value : "")}
        >
          <SelectTrigger aria-label={gt`Group`}>
            <SelectValue>
              {team || gt`All`} · {visible.length}
            </SelectValue>
          </SelectTrigger>
          <SelectPopup>
            <SelectItem value="all">{gt`All`}</SelectItem>
            {Array.from(new Set(PORTRAITS.map((p) => p.team))).map((key) => (
              <SelectItem key={key} value={key}>
                {key}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>
      <div
        key={team + ":" + filter}
        role="group"
        aria-label={gt`Character`}
        data-avengers-roster=""
        className="grid grid-cols-3 content-start gap-1 overflow-y-auto overscroll-contain pe-1 sm:grid-cols-4"
      >
        {visible.length === 0 && (
          <div className="col-span-full p-4 text-center text-sm text-muted-foreground">{gt`No results`}</div>
        )}
        {visible.map(({ icon, character, color }) => {
          const selected = look.name === icon;
          const tint = selected ? look.color : color;
          return (
            <button
              key={icon}
              type="button"
              aria-label={character}
              aria-pressed={selected}
              onClick={() => onChange({ name: icon, color: tint })}
              style={{ color: LOOK_COLORS[tint] }}
              className="flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-transparent px-1 py-2 hover:bg-accent aria-pressed:border-current"
            >
              <PixelAvatar look={{ name: icon, color: tint }} className="size-11" />
              <span className="text-center text-2xs leading-tight text-foreground">
                {character}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
