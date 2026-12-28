import { PORTRAITS } from "./sprites";
export { PORTRAITS };
import { useTheme } from "../../hooks/useTheme";
import { resolveThemeHalf } from "../../themePalette";
import type { CaptainLook } from "./captains.logic";

const files = import.meta.glob<string>("../../assets/avengers/portraits/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});
export const portraitByIcon = new Map(
  PORTRAITS.map((p) => [
    p.icon,
    { ...p, src: files[`../../assets/avengers/portraits/${p.icon}.webp`] },
  ]),
);

const leads = new Map([
  ["avengers-doom", "castle"],
  ["avengers-jarvis", "triangle"],
  ["avengers-wakanda", "paw-print"],
  ["avengers-incursion", "wand-sparkles"],
]);
export function useAvengersLook(): CaptainLook | undefined {
  const { theme, themeHalves, resolvedTheme } = useTheme();
  const lead = leads.get(resolveThemeHalf(theme, themeHalves, resolvedTheme));
  if (!lead) return undefined;
  const hero = portraitByIcon.get(lead)!;
  return { name: hero.icon, color: hero.color };
}
