import { createContext } from "react";

/** Where a tab of a divided right panel is. The defaults fit a tab with a panel of its own. */
export const PanelPaneContext = createContext<{
  /** Changes when the pane moves, which its web page has to follow. */
  readonly place: string;
  /** Shortcuts act on this pane only. */
  readonly isFocused: boolean;
}>({ place: "", isFocused: true });

export const PANE_COPY = {
  below: "Chia xuống dưới",
  right: "Chia sang phải",
  hide: "Bỏ khỏi khung chia",
} as const;
