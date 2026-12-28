import { msg, T, useGT, useMessages } from "gt-react";
import type { EnvironmentId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRightIcon, SlidersHorizontalIcon } from "lucide-react";
import { useId, useState } from "react";

import { useClientSettings, useUpdatePrimarySettings } from "../../hooks/useSettings";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Switch } from "../ui/switch";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import type { SectionSort } from "./captains.logic";
import { useMyDay } from "../myday/mydayStore";
import { toggled, useSidebarOptions } from "./sidebarOptions";

export const ROW_STYLES = [
  { value: "full", label: msg("Full") },
  { value: "compact", label: msg("Compact") },
  { value: "line", label: msg("One line") },
] as const;

export const SORTS: ReadonlyArray<{ readonly value: SectionSort; readonly label: string }> = [
  { value: "recent", label: msg("Recent") },
  { value: "created", label: msg("Newest") },
  { value: "name", label: msg("Name") },
];

const CAPTAIN_SIZES = [
  { value: "large", label: msg("Large") },
  { value: "small", label: msg("Small") },
  { value: "list", label: msg("List") },
] as const;

export const VIEWS = [
  { value: "inbox", label: msg("Inbox") },
  { value: "active", label: msg("Active") },
  { value: "calendar", label: msg("Calendar") },
  { value: "news", label: msg("News") },
  { value: "brain", label: msg("Brain") },
  { value: "observatory", label: msg("Agents") },
  { value: "workspace", label: msg("Workspace") },
] as const;

function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: ReadonlyArray<{ readonly value: T; readonly label: string }>;
  onChange: (value: T) => void;
}) {
  const m = useMessages();
  return (
    <div className="grid gap-1.5">
      <span className="text-muted-foreground text-xs">{props.label}</span>
      <ToggleGroup
        aria-label={props.label}
        className="w-full"
        value={[props.value]}
        onValueChange={([next]) => next && props.onChange(next as T)}
      >
        {props.options.map(({ value, label }) => (
          <ToggleGroupItem key={value} value={value} className="flex-1">
            {m(label)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function Toggle(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm">
        {props.label}
      </label>
      <Switch id={id} size="sm" checked={props.checked} onCheckedChange={props.onChange} />
    </div>
  );
}

/** Every choice about how the sidebar looks, applied as you make it. */
export function CustomizePanel(props: {
  readonly environments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
  }>;
  readonly excludedEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly onChangeEnvironmentFilter: (next: ReadonlySet<EnvironmentId>) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { options, changeOptions } = useSidebarOptions();
  const workingSection = useClientSettings((settings) => settings.sidebarWorkingShelfEnabled);
  const updateSettings = useUpdatePrimarySettings();
  const hasCompanion = useMyDay((state) => state.hasCompanion);
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const divider = <div className="h-px bg-border" />;
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label={gt`Customize sidebar`}>
        <SlidersHorizontalIcon className="size-4" />
      </PopoverTrigger>
      <PopoverPopup align="start" side="bottom" width="sm" aria-label={gt`Customize sidebar`}>
        <div className="grid gap-3.5">
          <div className="grid gap-1.5">
            <Choice
              label={gt`Threads in sections`}
              value={options.rows}
              options={ROW_STYLES}
              onChange={(rows) => changeOptions({ rows })}
            />
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                void navigate({ to: "/settings/appearance", hash: "sidebar-row-layout" });
              }}
              className="flex cursor-pointer items-center gap-1 rounded-sm text-left text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <T>Choose what each row shows</T>
              <ChevronRightIcon className="size-3" />
            </button>
          </div>
          <Choice
            label={gt`Captains`}
            value={options.captains}
            options={CAPTAIN_SIZES}
            onChange={(captains) => changeOptions({ captains })}
          />
          <Choice
            label={gt`Sort sections by`}
            value={options.sort}
            options={SORTS}
            onChange={(sort) => changeOptions({ sort })}
          />
          {divider}
          <div className="grid gap-2.5">
            <Toggle
              label={gt`Move working threads to Working`}
              checked={workingSection}
              onChange={(checked) => updateSettings({ sidebarWorkingShelfEnabled: checked })}
            />
            <Toggle
              label={gt`Keep captains' threads open`}
              checked={options.crews}
              onChange={(crews) => changeOptions({ crews })}
            />
            <Toggle
              label={gt`Give every thread a bot`}
              checked={options.bots}
              onChange={(bots) => changeOptions({ bots })}
            />
            <Toggle
              label={gt`Animate captains and bots`}
              checked={options.motion}
              onChange={(motion) => changeOptions({ motion })}
            />
            <Toggle
              label={gt`Section icons and colors`}
              checked={options.icons}
              onChange={(icons) => changeOptions({ icons })}
            />
          </div>
          {divider}
          <div className="grid gap-2.5">
            {VIEWS.filter(({ value }) => hasCompanion || value !== "brain").map(
              ({ value, label }) => (
                <Toggle
                  key={value}
                  label={gt`Show ${m(label)}`}
                  checked={!options.hiddenViews.includes(value)}
                  onChange={() =>
                    changeOptions({ hiddenViews: toggled(options.hiddenViews, value) })
                  }
                />
              ),
            )}
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                void navigate({ to: "/settings/apps" });
              }}
              className="flex cursor-pointer items-center gap-1 rounded-sm text-left text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <T>Choose and group apps</T>
              <ChevronRightIcon className="size-3" />
            </button>
          </div>
          {props.environments.length > 1 ? (
            <>
              {divider}
              <div className="grid gap-2.5">
                {props.environments.map(({ environmentId, label }) => (
                  <Toggle
                    key={environmentId}
                    label={label}
                    checked={!props.excludedEnvironmentIds.has(environmentId)}
                    onChange={(checked) => {
                      const next = new Set(props.excludedEnvironmentIds);
                      if (checked) next.delete(environmentId);
                      else next.add(environmentId);
                      props.onChangeEnvironmentFilter(next);
                    }}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
