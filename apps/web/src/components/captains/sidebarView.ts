import { create } from "zustand";

export type SidebarView = "inbox" | "active" | null;

/** Which list the sidebar shows. `asked` counts the times something outside it asked for one. */
export const useSidebarView = create<{ readonly view: SidebarView; readonly asked: number }>(
  () => ({ view: null, asked: 0 }),
);
export const setSidebarView = (view: SidebarView) => useSidebarView.setState({ view });
export const showSidebarView = (view: SidebarView) =>
  useSidebarView.setState(({ asked }) => ({ view, asked: asked + 1 }));
