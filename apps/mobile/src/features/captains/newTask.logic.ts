import { isNightAt } from "./light";

const FIRST_ROWS = 4;
const FULL_AT = 60;
/** The bot of a new thread grows from its feet up while he writes, and is whole after a sentence. */
export function builtRows(
  rows: ReadonlyArray<string>,
  promptLength: number,
): ReadonlyArray<string> {
  const part = Math.min(1, Math.max(0, promptLength) / FULL_AT);
  const missing = Math.floor((1 - part) * Math.max(0, rows.length - FIRST_ROWS));
  return rows.map((row, index) => (index < missing ? ".".repeat(row.length) : row));
}

/** The hour that fits the page's colors, which follow the phone's light or dark mode and not the sun. */
export const hourInTheme = (hour: number, isDark: boolean): number =>
  isNightAt(hour) === isDark ? hour : isDark ? 22 : 12;
