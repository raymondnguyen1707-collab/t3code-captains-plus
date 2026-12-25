import { isElectron } from "~/env";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { AppGroups, arrangeApps, NO_APP_GROUPS } from "./appGroups.logic";
import { MESSAGE_APP_IDS, MESSAGE_APPS, type MessageAppId } from "./messages.logic";
import { APP_IDS, type AppId, APPS } from "./workspace.logic";

export type GroupedApp = { readonly key: string; readonly name: string } & (
  | { readonly kind: "app"; readonly app: AppId }
  | { readonly kind: "messages"; readonly app: MessageAppId }
);

const KNOWN: ReadonlyArray<GroupedApp & { readonly category: string }> = [
  // The pages of message apps need the desktop app.
  ...(isElectron
    ? MESSAGE_APP_IDS.map((app) => ({ kind: "messages" as const, app, ...MESSAGE_APPS[app] }))
    : []),
  ...APP_IDS.map((app) => ({ kind: "app" as const, app, ...APPS[app] })),
].map((entry) => ({ ...entry, key: `${entry.kind}:${entry.app}` }));
const BY_KEY = new Map<string, GroupedApp>(KNOWN.map((entry) => [entry.key, entry]));

/** The user's groups of apps, the same in every window of this device. */
export function useAppGroups() {
  const [saved, setSaved] = useLocalStorage(
    "t3code:captains:app-groups:v1",
    NO_APP_GROUPS,
    AppGroups,
  );
  const { groups, hidden } = arrangeApps(saved, KNOWN);
  return {
    groups: groups.map((group) => ({
      ...group,
      apps: group.apps.flatMap((key) => {
        const app = BY_KEY.get(key);
        return app ? [{ ...app, isHidden: hidden.includes(key) }] : [];
      }),
    })),
    isDefault: saved.groups.length === 0 && saved.hidden.length === 0,
    change: (next: (state: AppGroups) => AppGroups) =>
      setSaved((current) => next(arrangeApps(current, KNOWN))),
    reset: () => setSaved(NO_APP_GROUPS),
  };
}
export type ShownGroup = ReturnType<typeof useAppGroups>["groups"][number];
