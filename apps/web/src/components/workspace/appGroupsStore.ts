import { isElectron } from "~/env";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { AppGroups, arrangeApps, NO_APP_GROUPS } from "./appGroups.logic";
import { MESSAGE_APP_IDS, MESSAGE_APPS, type MessageAppId } from "./messages.logic";
import { APP_IDS, type AppId, APPS } from "./workspace.logic";

export type GroupedApp = {
  readonly key: string;
  readonly name: string;
  readonly isExtra?: boolean;
  readonly isPrivate?: boolean;
} & (
  | { readonly kind: "app"; readonly app: AppId }
  | { readonly kind: "link"; readonly id: string; readonly url: string }
  | { readonly kind: "messages"; readonly app: MessageAppId }
);

const KNOWN: ReadonlyArray<GroupedApp & { readonly category: string }> = [
  // The pages of message apps need the desktop app.
  ...(isElectron
    ? MESSAGE_APP_IDS.map((app) => ({ kind: "messages" as const, app, ...MESSAGE_APPS[app] }))
    : []),
  ...APP_IDS.map((app) => ({ kind: "app" as const, app, ...APPS[app] })),
].map((entry) => ({ ...entry, key: `${entry.kind}:${entry.app}` }));

/** The known apps and the sites the user added. */
const knownWith = (state: AppGroups): typeof KNOWN => [
  ...KNOWN,
  ...(state.links ?? []).map((link) => ({
    kind: "link" as const,
    ...link,
    key: `link:${link.id}`,
    category: "Social",
  })),
];

/** The user's groups of apps, the same in every window of this device. */
export function useAppGroups() {
  const [saved, setSaved] = useLocalStorage(
    "t3code:captains:app-groups:v1",
    NO_APP_GROUPS,
    AppGroups,
  );
  const known = knownWith(saved);
  const byKey = new Map<string, GroupedApp>(known.map((entry) => [entry.key, entry]));
  const { groups, hidden, added = [] } = arrangeApps(saved, known);
  return {
    groups: groups.map((group) => ({
      ...group,
      apps: group.apps.flatMap((key) => {
        const app = byKey.get(key);
        const isOff = app?.isExtra === true && !added.includes(key);
        return app ? [{ ...app, isHidden: isOff || hidden.includes(key) }] : [];
      }),
    })),
    isDefault: saved.groups.length === 0 && saved.hidden.length === 0,
    change: (next: (state: AppGroups) => AppGroups) =>
      setSaved((current) => next(arrangeApps(current, knownWith(current)))),
    // The order and the groups start over. What the user added stays.
    reset: () =>
      setSaved(({ added, links }) => ({
        ...NO_APP_GROUPS,
        ...(added ? { added } : {}),
        ...(links ? { links } : {}),
      })),
  };
}
export type ShownGroup = ReturnType<typeof useAppGroups>["groups"][number];
