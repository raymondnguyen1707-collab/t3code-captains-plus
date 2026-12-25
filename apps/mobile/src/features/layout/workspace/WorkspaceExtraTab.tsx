import { type ReactNode, useState } from "react";
import type { MainTab } from "./navigation-tab-order";
import { NativeStackScreenOptions } from "../../../native/StackHeader";
import { AgentsScreen } from "../../captains/AgentsScreen";
import { BrainScreen } from "../../captains/BrainScreen";
import { MoreSheet } from "../../captains/MoreSheet";
import { RhythmScreen } from "../../captains/RhythmScreen";
import { UsageRouteScreen } from "../../usage/UsageRouteScreen";
import { TodayScreen } from "../../today/TodayScreen";
import { WorkflowsScreen } from "../../workflows/WorkflowsScreen";
import { useSelectWorkspaceTab } from "./useSelectWorkspaceTab";

export function WorkspaceExtraTab(props: {
  readonly tab: MainTab | "usage" | "workflows";
  readonly headerTrailing?: ReactNode;
}) {
  const { tab, headerTrailing } = props;
  const selectTab = useSelectWorkspaceTab();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  return (
    <>
      <NativeStackScreenOptions options={{ headerSearchBarOptions: undefined }} />
      {tab === "today" ? (
        <TodayScreen onAgents={() => selectTab("agents")} />
      ) : tab === "agents" ? (
        <AgentsScreen onMore={() => setIsMoreOpen(true)} />
      ) : tab === "brain" ? (
        <BrainScreen />
      ) : tab === "rhythm" ? (
        <RhythmScreen />
      ) : tab === "workflows" ? (
        <WorkflowsScreen />
      ) : (
        <UsageRouteScreen workspace headerTrailing={headerTrailing} />
      )}
      <MoreSheet
        isOpen={isMoreOpen}
        onClose={() => setIsMoreOpen(false)}
        onChoose={(next) => {
          setIsMoreOpen(false);
          selectTab(next);
        }}
      />
    </>
  );
}
