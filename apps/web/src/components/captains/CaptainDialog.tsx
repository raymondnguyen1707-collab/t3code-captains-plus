import { useGT, T, Var, useMessages } from "gt-react";
import { useAtomValue } from "@effect/atom-react";
import {
  clampManagedRuntimeMode,
  type EnvironmentId,
  type ModelSelection,
  resolveEnvironmentMachineKind,
  type ThreadId,
} from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";
import { type ReactNode, useState } from "react";

import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { ThreadGroupIcon } from "../ProjectFavicon";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { useScratchProject } from "../../hooks/useScratchProject";
import { getCustomModelOptionsByInstance } from "../../modelSelection";
import { providerInstanceEntriesFor } from "../../providerInstances";
import { useProjects } from "../../state/entities";
import { useEnvironments } from "../../state/environments";
import { useManagedPolicy } from "../../state/managedPolicy";
import { providersIgnoringCheckedAtAtom } from "../../state/server";
import { ProviderModelPicker } from "../chat/ProviderModelPicker";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { cn } from "~/lib/utils";
import { captainDefaultModel } from "./defaultModel";
import {
  type Captain,
  captainAlias,
  captainTitle,
  cleanLabel,
  type CaptainLook,
  MAX_ROLE_LENGTH,
  MAX_SECTION_LENGTH,
  sectionKeyOf,
} from "./captains.logic";
import { LOOK_CHOICES, LookPicker } from "./LookPicker";
import { lookFor } from "./threadBot.logic";
import { isRoutineValid, RoutineFields, useScheduleLabel } from "./RoutineFields";
import { DEFAULT_ROUTINE, type RoutineDraft, routineSchedule } from "./routines";
import { LOOK_COLORS, PORTRAITS } from "./sprites";
import { type Starter, STARTERS } from "./starters";
import { useCaptainActions } from "./useCaptainActions";

const NO_PROJECT = "none";
const PLACE_TILE = "tile";
const PLACE_ROW = "row";
const IN_SECTION = "section:";

function Field(props: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={props.htmlFor}>{props.label}</Label>
      {props.children}
      {props.hint ? <p className="text-muted-foreground text-xs">{props.hint}</p> : null}
    </div>
  );
}

const randomLook = (): CaptainLook => {
  const portrait = PORTRAITS[Math.floor(Math.random() * PORTRAITS.length)]!;
  return { name: portrait.icon, color: portrait.color };
};

/** Creates a captain, edits `captain`, or makes a captain of `promote`. */
export function CaptainDialog(props: {
  readonly captain: Captain | null;
  /** An ordinary thread that becomes a captain. */
  readonly promote: EnvironmentThreadShell | null;
  readonly section: string | null;
  readonly sections: ReadonlyArray<string>;
  readonly tileCount: number;
  readonly initialEnvironmentId: EnvironmentId | null;
  readonly onClose: () => void;
  readonly onCreated: (environmentId: EnvironmentId, threadId: ThreadId) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { captain, promote: promoted } = props;
  const isNew = captain === null && promoted === null;
  const { create, edit, promote } = useCaptainActions();
  const environments = useEnvironments().environments.filter(
    (entry) => entry.connection.phase === "connected" && entry.serverConfig !== null,
  );
  const [environmentId, setEnvironmentId] = useState(props.initialEnvironmentId);
  const environment =
    environments.find((entry) => entry.environmentId === environmentId) ?? environments[0];

  const [name, setName] = useState(captainAlias((captain?.thread ?? promoted)?.title ?? ""));
  const [role, setRole] = useState(captain?.role ?? "");
  const [job, setJob] = useState("");
  const [look, setLook] = useState<CaptainLook>(() =>
    captain
      ? PORTRAITS.some((p) => p.icon === captain.look.name)
        ? captain.look
        : lookFor(captain.thread.id)
      : randomLook(),
  );
  const [routine, setRoutine] = useState<RoutineDraft | null>(null);
  const labelOf = useScheduleLabel();
  const initialSection = captain ? captain.section : props.section;
  const [place, setPlace] = useState(
    initialSection !== null
      ? `${IN_SECTION}${initialSection}`
      : (captain ? captain.tile : props.tileCount < 3)
        ? PLACE_TILE
        : PLACE_ROW,
  );
  const [projectId, setProjectId] = useState(NO_PROJECT);
  const [picked, setPicked] = useState<ModelSelection | null>(null);
  const [busy, setBusy] = useState(false);

  const { scratchWorkspaceRootFor } = useScratchProject();
  const canSkipProject =
    environment !== undefined && scratchWorkspaceRootFor(environment.environmentId) !== null;
  const allProjects = useProjects();
  const projects = allProjects.filter(
    (project) =>
      project.environmentId === environment?.environmentId &&
      !project.isScratch &&
      project.archivedAt == null,
  );
  const project = projects.find((candidate) => candidate.id === projectId) ?? null;

  const settingsId = environment?.environmentId ?? ("" as EnvironmentId);
  const settings = useEnvironmentSettings(settingsId);
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(settingsId));
  const policy = useManagedPolicy(settingsId);
  const entries = providerInstanceEntriesFor(providers, settings, project?.id ?? null);
  const selection =
    picked && entries.some((entry) => entry.instanceId === picked.instanceId && entry.enabled)
      ? picked
      : captainDefaultModel(settings, project, entries);

  const startFrom = (starter: Starter) => {
    setName(starter.name.charAt(0).toUpperCase() + starter.name.slice(1));
    setRole(starter.role);
    setLook(starter.look);
    setJob(starter.job);
    setRoutine(starter.routine);
  };

  const cleanName = captainTitle(look.name, name);
  const ready =
    !busy &&
    cleanName !== null &&
    (!isNew ||
      (environment !== undefined &&
        selection !== null &&
        job.trim().length > 0 &&
        (routine === null || isRoutineValid(routine)) &&
        (project !== null || canSkipProject)));

  const submit = async () => {
    if (!ready || cleanName === null) return;
    const traits = {
      name: cleanName,
      role: role.trim(),
      look,
      tile: place === PLACE_TILE,
      section: place.startsWith(IN_SECTION) ? place.slice(IN_SECTION.length) : null,
    };
    setBusy(true);
    if (captain) {
      if (await edit(captain, traits)) props.onClose();
      else setBusy(false);
      return;
    }
    if (promoted) {
      const home = environments.find((entry) => entry.environmentId === promoted.environmentId);
      const place = allProjects.find(
        (candidate) =>
          candidate.id === promoted.projectId && candidate.environmentId === promoted.environmentId,
      );
      const made = await promote(promoted, traits, {
        job: job.trim(),
        machine: home?.label ?? "this machine",
        project: place && !place.isScratch ? place.title : null,
      });
      if (made) props.onClose();
      else setBusy(false);
      return;
    }
    if (!environment || !selection) return;
    const threadId = await create({
      ...traits,
      job: job.trim(),
      environmentId: environment.environmentId,
      machine: environment.label,
      project,
      modelSelection: selection,
      routine: routine && { draft: routine, label: labelOf(routineSchedule(routine)) },
      runtimeMode:
        clampManagedRuntimeMode(policy, settings.defaultRuntimeMode) ?? settings.defaultRuntimeMode,
    });
    if (threadId === null) {
      setBusy(false);
      return;
    }
    props.onClose();
    props.onCreated(environment.environmentId, threadId);
  };

  const placeLabel = (value: string) =>
    value === PLACE_TILE
      ? "Top, as a big tile"
      : value === PLACE_ROW
        ? "Top, as a row"
        : value.slice(IN_SECTION.length);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) props.onClose();
      }}
    >
      <DialogPopup className="md:max-w-5xl">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {captain
                ? gt`Edit captain`
                : promoted
                  ? gt`Make this thread a captain`
                  : gt`New captain`}
            </DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <fieldset
              disabled={busy}
              className="grid min-w-0 items-start gap-5 md:grid-cols-2 md:gap-6"
            >
              <div className="min-w-0 border-b pb-5 md:sticky md:top-0 md:border-e md:border-b-0 md:pe-6 md:pb-0">
                <LookPicker title={cleanName ?? ""} look={look} onChange={setLook} />
              </div>
              <div className="grid min-w-0 gap-4">
                {isNew ? (
                  <div role="group" aria-label={gt`Start from`} className="flex flex-wrap gap-1.5">
                    {STARTERS.map((starter) => (
                      <button
                        key={starter.name}
                        type="button"
                        aria-pressed={job === starter.job}
                        onClick={() => startFrom(starter)}
                        className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border py-1 ps-1.5 pe-2.5 text-xs outline-none hover:bg-accent focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-foreground/40 aria-pressed:bg-accent"
                      >
                        {m(starter.label)}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={gt`Name`} htmlFor="captain-name">
                    <Input
                      id="captain-name"
                      dir="auto"
                      autoFocus
                      maxLength={80}
                      placeholder={STARTERS[0] && m(STARTERS[0].label)}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </Field>
                  <Field label={gt`Subtitle`} htmlFor="captain-role">
                    <Input
                      id="captain-role"
                      dir="auto"
                      maxLength={MAX_ROLE_LENGTH}
                      placeholder={gt`Campaigns and launches`}
                      value={role}
                      onChange={(event) => setRole(event.target.value)}
                    />
                  </Field>
                </div>
                {captain ? null : (
                  <Field label={isNew ? gt`Job` : gt`Job (optional)`} htmlFor="captain-job">
                    <Textarea
                      id="captain-job"
                      dir="auto"
                      rows={4}
                      placeholder={gt`The one thing this captain owns, and what good looks like.`}
                      value={job}
                      onChange={(event) => setJob(event.target.value)}
                    />
                    {promoted ? (
                      <p className="text-muted-foreground text-xs">
                        <T>
                          With a job, the thread is told how to run a crew, schedules and the
                          sidebar.
                        </T>
                      </p>
                    ) : null}
                  </Field>
                )}
                {isNew ? (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={gt`Machine`} htmlFor="captain-machine">
                        <Select
                          value={environment?.environmentId ?? ""}
                          onValueChange={(next) => {
                            setEnvironmentId(next as EnvironmentId);
                            setProjectId(NO_PROJECT);
                            setPicked(null);
                          }}
                        >
                          <SelectTrigger id="captain-machine">
                            <SelectValue>
                              {environment?.label ?? gt`No machine connected`}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectPopup>
                            {environments.map((entry) => (
                              <SelectItem
                                key={entry.environmentId}
                                value={entry.environmentId}
                                label={entry.label}
                              >
                                <span className="flex items-center gap-2">
                                  <EnvironmentMachineIcon
                                    kind={resolveEnvironmentMachineKind(entry.serverConfig)}
                                    className="size-4"
                                  />
                                  {entry.label}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectPopup>
                        </Select>
                      </Field>
                      <Field
                        label={gt`Project`}
                        htmlFor="captain-project"
                        {...(project === null &&
                        STARTERS.some((starter) => starter.needsProject && starter.job === job)
                          ? { hint: gt`Pick the project it looks after.` }
                          : {})}
                      >
                        <Select
                          value={project?.id ?? NO_PROJECT}
                          onValueChange={(next) => setProjectId(next ?? NO_PROJECT)}
                        >
                          <SelectTrigger id="captain-project">
                            <SelectValue>
                              {project?.title ?? gt`No project, own folder`}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectPopup>
                            <SelectItem value={NO_PROJECT} disabled={!canSkipProject}>
                              <T>No project, own folder</T>
                            </SelectItem>
                            {projects.map((candidate) => (
                              <SelectItem key={candidate.id} value={candidate.id}>
                                {candidate.title}
                              </SelectItem>
                            ))}
                          </SelectPopup>
                        </Select>
                      </Field>
                    </div>
                    <Field label={gt`Model`}>
                      {environment && selection ? (
                        <div className="flex">
                          <ProviderModelPicker
                            environmentId={environment.environmentId}
                            disabled={busy}
                            activeInstanceId={selection.instanceId}
                            model={selection.model}
                            lockedProvider={null}
                            instanceEntries={entries}
                            modelOptionsByInstance={getCustomModelOptionsByInstance(
                              settings,
                              providers,
                              selection.instanceId,
                              selection.model,
                            )}
                            isComposerOwned={false}
                            onInstanceModelChange={(instanceId, model) =>
                              setPicked(createModelSelection(instanceId, model))
                            }
                          />
                        </div>
                      ) : (
                        <p className="text-destructive text-sm">
                          <T>No signed-in agent on this machine.</T>
                        </p>
                      )}
                    </Field>
                    <Field label={gt`Routine`} htmlFor="captain-routine">
                      <RoutineFields
                        id="captain-routine"
                        none
                        value={routine}
                        fallback={DEFAULT_ROUTINE}
                        onChange={setRoutine}
                      />
                    </Field>
                  </>
                ) : null}
                <Field label={gt`Show in`} htmlFor="captain-place">
                  <Select value={place} onValueChange={(next) => next && setPlace(next)}>
                    <SelectTrigger id="captain-place">
                      <SelectValue>{placeLabel(place)}</SelectValue>
                    </SelectTrigger>
                    <SelectPopup>
                      {[
                        PLACE_TILE,
                        PLACE_ROW,
                        ...props.sections.map((name) => `${IN_SECTION}${name}`),
                      ].map((value) => (
                        <SelectItem key={value} value={value}>
                          {placeLabel(value)}
                        </SelectItem>
                      ))}
                    </SelectPopup>
                  </Select>
                </Field>
                {captain ? (
                  <p className="text-muted-foreground text-xs">
                    <T>To change the job itself, tell the captain in its chat.</T>
                  </p>
                ) : isNew && environment && !settings.threadGroupsEnabled ? (
                  <p className="text-muted-foreground text-xs">
                    <T>
                      This turns on Thread groups (Settings → Labs) on{" "}
                      <Var>{environment.label}</Var>, which keeps a captain's threads under it.
                    </T>
                  </p>
                ) : null}
              </div>
            </fieldset>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={props.onClose}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" disabled={!ready}>
              {captain
                ? gt`Save`
                : busy
                  ? gt`Working…`
                  : promoted
                    ? gt`Make captain`
                    : gt`Create captain`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

const SECTION_ICONS = [
  "rocket",
  "telescope",
  "handshake",
  "flask-conical",
  "megaphone",
  "clapperboard",
  "palette",
  "code",
  "bug",
  "wrench",
  "chart-column",
  "wallet",
  "graduation-cap",
  "heart",
  "house",
  "star",
  "zap",
];

/** Creates a section, or edits the name, icon and color of `current`. */
export function SectionDialog(props: {
  readonly current: { readonly name: string; readonly icon: CaptainLook | undefined } | null;
  readonly taken: ReadonlyArray<string>;
  readonly onSubmit: (name: string, icon: CaptainLook | undefined) => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const { current } = props;
  const [name, setName] = useState(current?.name ?? "");
  const [icon, setIcon] = useState(current?.icon);
  const color = icon?.color ?? "blue";
  const clean = cleanLabel(name, MAX_SECTION_LENGTH);
  const duplicate =
    clean !== null &&
    sectionKeyOf(clean) !== sectionKeyOf(current?.name ?? "") &&
    props.taken.some((name) => sectionKeyOf(name) === sectionKeyOf(clean));
  const icons =
    icon && !SECTION_ICONS.includes(icon.name) ? [icon.name, ...SECTION_ICONS] : SECTION_ICONS;
  const swatch =
    "cursor-pointer rounded-md outline-none focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogPopup className="sm:max-w-sm">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (clean === null || duplicate) return;
            props.onSubmit(clean, icon);
            props.onClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{current === null ? gt`New section` : gt`Edit section`}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <div
              className="mb-4 flex h-8 items-center gap-2"
              style={{ color: icon ? LOOK_COLORS[color] : undefined }}
            >
              {icon ? (
                <ThreadGroupIcon icon={{ kind: "lucide", ...icon }} className="size-4 shrink-0" />
              ) : null}
              <span className="truncate font-semibold text-xs uppercase tracking-widest" dir="auto">
                {clean ?? gt`Section`}
              </span>
              <span className="h-px flex-1 bg-current opacity-30" />
            </div>
            <Input
              aria-label={gt`Section name`}
              dir="auto"
              autoFocus
              maxLength={MAX_SECTION_LENGTH}
              placeholder={gt`Growth`}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            {duplicate ? (
              <p className="text-destructive text-xs">
                <T>That section already exists.</T>
              </p>
            ) : null}
            <div role="group" aria-label={gt`Icon`} className="grid grid-cols-9 gap-1">
              <button
                type="button"
                aria-pressed={icon === undefined}
                aria-label={gt`No icon`}
                onClick={() => setIcon(undefined)}
                className={cn(swatch, "h-8 text-xs aria-pressed:bg-accent hover:bg-accent")}
              >
                <T>None</T>
              </button>
              {icons.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  aria-label={entry.replaceAll("-", " ")}
                  aria-pressed={icon?.name === entry}
                  onClick={() => setIcon({ name: entry, color })}
                  className={cn(
                    swatch,
                    "flex h-8 items-center justify-center aria-pressed:bg-accent hover:bg-accent",
                  )}
                >
                  <ThreadGroupIcon
                    icon={{ kind: "lucide", name: entry, color }}
                    className="size-4"
                  />
                </button>
              ))}
            </div>
            <div role="group" aria-label={gt`Color`} className="flex flex-wrap gap-1.5">
              {LOOK_CHOICES.map(([entry, hex]) => (
                <button
                  key={entry}
                  type="button"
                  aria-label={entry}
                  aria-pressed={icon?.color === entry}
                  onClick={() => setIcon({ name: icon?.name ?? SECTION_ICONS[0]!, color: entry })}
                  className="size-4.5 cursor-pointer rounded-full p-0.5 outline-none ring-foreground focus-visible:ring-inset focus-visible:ring-2 aria-pressed:ring-inset aria-pressed:ring-1"
                >
                  <span className="block size-full rounded-full" style={{ backgroundColor: hex }} />
                </button>
              ))}
            </div>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" disabled={clean === null || duplicate}>
              {current === null ? gt`Create section` : gt`Save`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
