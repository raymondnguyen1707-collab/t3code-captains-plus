import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";

import { writeLocalStorageValue } from "../../hooks/useLocalStorage";
import { buildThreadRouteParams } from "../../threadRoutes";
import { openNote, refreshBrain, search } from "../brain/brainStore";
import { showSidebarView } from "../captains/sidebarView";
import { openMacPage } from "../companion/companion";
import { markDone, openDay, useMyDay } from "../myday/mydayStore";
import { NEWS_TOPIC_KEY, Topic } from "../news/news.logic";
import { MESSAGE_APP_IDS } from "../workspace/messages.logic";
import { APP_IDS, PAGE_IDS } from "../workspace/workspace.logic";
import { showMessages } from "../workspace/messagesStore";
import { open as openPanel, openApp } from "../workspace/workspaceStore";
import { type ScreenAction, SETTINGS_PAGES } from "./assistant.logic";
import { closeAssistant } from "./assistantStore";

const one = <T extends string>(known: ReadonlyArray<T>, name: string | null) =>
  known.find((entry) => entry === name);

/** Does on screen what the user or the assistant asked for. */
export function useActions() {
  const navigate = useNavigate();
  const open = async ({ screen, detail }: Extract<ScreenAction, { do: "open" }>) => {
    switch (screen) {
      case "inbox":
      case "active":
        return showSidebarView(screen);
      case "calendar":
      case "observatory":
      case "usage":
        return navigate({ to: `/${screen}` });
      case "workspace": {
        // "studio" or "calendar" is something to show there, and "thread <id>" an agent.
        const [name = null, threadId] = detail?.split(" ") ?? [];
        const app = one(APP_IDS, name);
        const messages = one(MESSAGE_APP_IDS, name);
        if (messages) return showMessages(messages);
        const page = one(PAGE_IDS, name);
        const { assistant } = useMyDay.getState();
        if (app) openApp(app);
        else if (page) openPanel({ kind: "page", page });
        else if (name === "thread" && threadId && assistant)
          openPanel({
            kind: "thread",
            environmentId: EnvironmentId.make(assistant.environmentId),
            threadId: ThreadId.make(threadId),
          });
        return navigate({ to: "/workspace" });
      }
      case "news": {
        const topic = one(Topic.literals, detail);
        if (topic) writeLocalStorageValue<Topic, Topic>(NEWS_TOPIC_KEY, topic, "ai", Topic);
        return navigate({ to: "/news" });
      }
      case "brain": {
        await navigate({ to: "/brain" });
        if (detail) await openNote(detail);
        return;
      }
      case "day":
        return openDay(one(["today", "focus", "routine", "memory"], detail) ?? "today");
      case "settings":
        return navigate({ to: `/settings/${one(SETTINGS_PAGES, detail) ?? "general"}` });
      case "thread": {
        const { assistant } = useMyDay.getState();
        if (!assistant || !detail) return;
        return navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams({
            environmentId: EnvironmentId.make(assistant.environmentId),
            threadId: ThreadId.make(detail),
          }),
        });
      }
    }
  };
  return async (action: ScreenAction): Promise<void> => {
    switch (action.do) {
      case "open":
        return open(action);
      case "search":
        await navigate({ to: "/brain" });
        await refreshBrain();
        return search(action.query);
      case "done":
        return markDone(action.id, action.isDone);
      case "page":
        return openMacPage(action.url);
      case "close":
        return closeAssistant();
    }
  };
}
