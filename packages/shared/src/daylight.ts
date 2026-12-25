import type { ThemeColors } from "./themePalettes.ts";
import { T3_CODE_DARK_THEME_COLORS, T3_CODE_LIGHT_THEME_COLORS } from "./themePalettes.ts";

/**
 * Captains Plus: ink on a neutral ground, by day and by night. The mobile app's default palette, so the
 * pages T3 Code already had match the four main screens. Its one accent, the sun, is drawn only
 * where something waits for him, so no role here uses it.
 */
const palette = (
  ground: string,
  card: string,
  ink: string,
  soft: string,
  muted: string,
  line: string,
) => ({
  canvas: ground,
  chrome: ground,
  toolbar: ground,
  toolbarForeground: ink,
  toolbarBorder: line,
  toolbarControl: card,
  toolbarControlForeground: ink,
  toolbarControlHover: card,
  surface: card,
  surfaceRaised: card,
  surfaceOverlay: card,
  text: ink,
  textMuted: muted,
  border: line,
  input: line,
  focus: ink,
  accent: ink,
  accentForeground: ground,
  secondary: soft,
  secondaryForeground: ink,
  muted: soft,
  mutedForeground: muted,
  placeholder: muted,
  secondaryLabel: muted,
  iconMuted: muted,
  update: ink,
  updateForeground: ink,
  updateSurface: soft,
  accentSurface: soft,
  accentSurfaceForeground: ink,
  messageSurface: soft,
  messageForeground: ink,
  messageAction: ink,
  messageActionForeground: ground,
  messageActionHover: muted,
  codeBackground: card,
  codeForeground: ink,
  sidebar: ground,
  sidebarForeground: ink,
  sidebarMutedForeground: muted,
  sidebarControlSurface: soft,
  sidebarRowHover: soft,
  sidebarRowActive: card,
  sidebarRowSelected: card,
  sidebarBorder: line,
  terminalBackground: ground,
  terminalForeground: ink,
  terminalCursor: ink,
});

export const DAYLIGHT_DAY: ThemeColors = {
  ...T3_CODE_LIGHT_THEME_COLORS,
  ...palette("#eceef0", "#ffffff", "#14171a", "#e0e3e6", "#535a60", "#d5d9dc"),
};
export const DAYLIGHT_NIGHT: ThemeColors = {
  ...T3_CODE_DARK_THEME_COLORS,
  ...palette("#0c0f13", "#181c21", "#f1f3f4", "#20252b", "#929aa2", "#252a30"),
};
