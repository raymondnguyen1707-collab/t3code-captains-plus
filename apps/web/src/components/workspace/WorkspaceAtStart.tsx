import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";

import { takeOpenAtStart } from "./workspaceStore";

/** Opens T3 on the workspace when it was closed there. */
export function WorkspaceAtStart() {
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const start = useEffectEvent(() => {
    if (takeOpenAtStart() && pathname === "/") void navigate({ to: "/workspace", replace: true });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- restores the page of the last session once, when the app starts
  useEffect(() => start(), []);
  return null;
}
