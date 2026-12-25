/**
 * The Brain as the Mac writes it for the phone. The Mac also places the notes: that takes seconds
 * on an engine without JIT, which the phone's is.
 */
export interface PhoneBrain {
  readonly version: string;
  /** The folder that holds the vault and the agents' skills. */
  readonly root: string;
  readonly notes: ReadonlyArray<
    readonly [path: string, title: string, modified: number, size: number]
  >;
  /** Pairs of note numbers, from and to. */
  readonly links: ReadonlyArray<number>;
  /** x, y, z per note in thousandths, within -1000...1000. */
  readonly positions: ReadonlyArray<number>;
}

const isNumbers = (value: unknown): value is ReadonlyArray<number> =>
  Array.isArray(value) && value.every((one) => Number.isInteger(one));

/** Null for a file that is missing, cut off or of another shape. Checked by hand: it is half a megabyte. */
export function parsePhoneBrain(text: string): PhoneBrain | null {
  let value: Partial<Record<keyof PhoneBrain, unknown>> | null;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { version, root, notes, links, positions } = value;
  const isWhole =
    typeof version === "string" &&
    typeof root === "string" &&
    Array.isArray(notes) &&
    notes.every(
      (note) =>
        Array.isArray(note) &&
        typeof note[0] === "string" &&
        typeof note[1] === "string" &&
        typeof note[2] === "number",
    ) &&
    isNumbers(links) &&
    links.length % 2 === 0 &&
    links.every((note) => note >= 0 && note < notes.length) &&
    isNumbers(positions) &&
    positions.length === notes.length * 3;
  return isWhole ? { version, root, notes: notes as PhoneBrain["notes"], links, positions } : null;
}

/** The links worth drawing: a sample, since all of them would hide the notes. */
export function drawnLinks({ links, positions }: Pick<PhoneBrain, "links" | "positions">) {
  const drawn: number[] = [];
  let seed = 7;
  for (let i = 0; i < links.length; i += 2) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const a = links[i]! * 3;
    const b = links[i + 1]! * 3;
    const length =
      Math.hypot(
        positions[a]! - positions[b]!,
        positions[a + 1]! - positions[b + 1]!,
        positions[a + 2]! - positions[b + 2]!,
      ) / 1000;
    if (length > 0.02 && seed / 2 ** 32 < (length < 0.22 ? 0.5 : 0.05))
      drawn.push(links[i]!, links[i + 1]!);
  }
  return drawn;
}
