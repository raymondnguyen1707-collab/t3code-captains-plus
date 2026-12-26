import * as Schema from "effect/Schema";

const Group = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** App keys, first one first. */
  apps: Schema.Array(Schema.String),
  isCollapsed: Schema.Boolean,
});
export type AppGroup = typeof Group.Type;
export const AppGroups = Schema.Struct({
  groups: Schema.Array(Group),
  hidden: Schema.Array(Schema.String),
  /** Apps that start off and were added. */
  added: Schema.optionalKey(Schema.Array(Schema.String)),
  /** Sites the user added by address. */
  links: Schema.optionalKey(
    Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String, url: Schema.String })),
  ),
});
export type AppGroups = typeof AppGroups.Type;
export const NO_APP_GROUPS: AppGroups = { groups: [], hidden: [] };

/** The groups that come first when they are made. Any other follows in the order of its apps. */
const FIRST_CATEGORIES = ["Messaging", "AI Tools"];
const placeOf = (category: string) => {
  const at = FIRST_CATEGORIES.indexOf(category);
  return at === -1 ? FIRST_CATEGORIES.length : at;
};

/**
 * Every app in exactly one group. An app that is new joins the group its category made. One that
 * this build does not have keeps its place, for the build that has it.
 */
export function arrangeApps(
  saved: AppGroups,
  known: ReadonlyArray<{ readonly key: string; readonly category: string }>,
): AppGroups {
  const placed = new Set<string>();
  const groups = saved.groups.map((group) => ({
    ...group,
    apps: group.apps.filter((app) => !placed.has(app) && placed.add(app)),
  }));
  const added = known
    .filter(({ key }) => !placed.has(key))
    .toSorted((a, b) => placeOf(a.category) - placeOf(b.category));
  for (const { key, category } of added) {
    const group = groups.find(({ id }) => id === category);
    if (group) group.apps = [...group.apps, key];
    else groups.push({ id: category, name: category, apps: [key], isCollapsed: false });
  }
  return { ...saved, groups };
}

const changeGroup = (
  state: AppGroups,
  id: string,
  change: (group: AppGroup) => AppGroup,
): AppGroups => ({
  ...state,
  groups: state.groups.map((group) => (group.id === id ? change(group) : group)),
});

export const renameGroup = (state: AppGroups, id: string, name: string): AppGroups =>
  name.trim() === "" ? state : changeGroup(state, id, (group) => ({ ...group, name: name.trim() }));
export const toggleGroup = (state: AppGroups, id: string): AppGroups =>
  changeGroup(state, id, (group) => ({ ...group, isCollapsed: !group.isCollapsed }));
export const addGroup = (state: AppGroups, id: string, name: string): AppGroups => ({
  ...state,
  groups: [...state.groups, { id, name, apps: [], isCollapsed: false }],
});
/** The apps of the group go to the one before it. The last group stays. */
export function removeGroup(state: AppGroups, id: string): AppGroups {
  const at = state.groups.findIndex((group) => group.id === id);
  const heir = state.groups[at === 0 ? 1 : at - 1];
  if (at === -1 || heir === undefined) return state;
  const { apps } = state.groups[at]!;
  const moved = changeGroup(state, heir.id, (group) => ({
    ...group,
    apps: [...group.apps, ...apps],
  }));
  return { ...moved, groups: moved.groups.filter((group) => group.id !== id) };
}
export const toggleHidden = (state: AppGroups, app: string): AppGroups => ({
  ...state,
  hidden: state.hidden.includes(app)
    ? state.hidden.filter((hidden) => hidden !== app)
    : [...state.hidden, app],
});

/** Turns an app on or off, also one that starts off. */
export function toggleApp(state: AppGroups, app: string, isExtra: boolean): AppGroups {
  if (!isExtra) return toggleHidden(state, app);
  const added = state.added ?? [];
  return {
    ...state,
    hidden: state.hidden.filter((hidden) => hidden !== app),
    added: added.includes(app) ? added.filter((other) => other !== app) : [...added, app],
  };
}

export const addLink = (state: AppGroups, id: string, name: string, url: string): AppGroups => ({
  ...state,
  links: [...(state.links ?? []), { id, name: name.trim() || new URL(url).hostname, url }],
});
export const removeLink = (state: AppGroups, id: string): AppGroups => ({
  ...state,
  links: (state.links ?? []).filter((link) => link.id !== id),
});

/** Takes `from` out and puts it where `onto` is, so the others close up as they do on screen. */
function moveTo<T>(items: ReadonlyArray<T>, from: number, onto: number): ReadonlyArray<T> {
  const rest = items.toSpliced(from, 1);
  return rest.toSpliced(onto, 0, items[from]!);
}

export function moveGroup(state: AppGroups, id: string, onto: string): AppGroups {
  const from = state.groups.findIndex((group) => group.id === id);
  const to = state.groups.findIndex((group) => group.id === onto);
  return from === -1 || to === -1 || from === to
    ? state
    : { ...state, groups: moveTo(state.groups, from, to) };
}

/** Moves an app to the place of another, or to the end of a group when `onto` is a group. */
export function moveApp(
  state: AppGroups,
  app: string,
  onto: { readonly app: string } | { readonly group: string },
): AppGroups {
  const source = state.groups.find(({ apps }) => apps.includes(app));
  const target = state.groups.find((group) =>
    "app" in onto ? group.apps.includes(onto.app) : group.id === onto.group,
  );
  if (!source || !target || ("app" in onto && onto.app === app)) return state;
  if (source === target) {
    const to = "app" in onto ? source.apps.indexOf(onto.app) : source.apps.length - 1;
    return changeGroup(state, source.id, (group) => ({
      ...group,
      apps: moveTo(group.apps, group.apps.indexOf(app), to),
    }));
  }
  const at = "app" in onto ? target.apps.indexOf(onto.app) : target.apps.length;
  const without = changeGroup(state, source.id, (group) => ({
    ...group,
    apps: group.apps.filter((other) => other !== app),
  }));
  return changeGroup(without, target.id, (group) => ({
    ...group,
    apps: group.apps.toSpliced(at, 0, app),
  }));
}
