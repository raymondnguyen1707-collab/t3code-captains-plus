/** The most buttons a row of the sidebar has, the one for the rest included. */
export const MAX_BUTTONS = 5;

/**
 * Splits a row that is too long. The first ones in `keep` stay, in the order of `items`, and the
 * rest go behind the last button. A row that fits has no such button.
 */
export function fitRow<T>(items: ReadonlyArray<T>, keep: ReadonlyArray<T> = items) {
  if (items.length <= MAX_BUTTONS) return { row: items, more: [] };
  const kept = keep.filter((item) => items.includes(item)).slice(0, MAX_BUTTONS - 1);
  return {
    row: items.filter((item) => kept.includes(item)),
    more: items.filter((item) => !kept.includes(item)),
  };
}
