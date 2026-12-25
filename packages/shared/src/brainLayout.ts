import { brainOf, type Kind } from "./brainNotes.ts";
import type { PhoneBrain } from "./phoneBrain.ts";

export interface LayoutInput {
  readonly kinds: ReadonlyArray<Kind>;
  readonly groups: ReadonlyArray<string>;
  readonly degrees: ReadonlyArray<number>;
  readonly links: ReadonlyArray<number>;
}
type Vec = readonly [number, number, number];

/** Where each kind sits, for the right half: x to the side, y up, z to the front. */
const LOBES: Record<"project" | "domain" | "knowledge" | "decision" | "inbox", Vec> = {
  project: [0.4, 0.3, 0.87],
  domain: [0.45, 0.88, -0.12],
  knowledge: [0.9, -0.38, 0.2],
  decision: [0.4, 0.12, -0.91],
  inbox: [0.35, -0.6, 0.72],
};
const CEREBRUM: { readonly center: Vec; readonly radii: Vec } = {
  center: [25, 8, 2],
  radii: [32, 39, 62],
};
const CEREBELLUM: { readonly center: Vec; readonly radii: Vec } = {
  center: [13, -31, -42],
  radii: [21, 14, 19],
};
const STEPS = 90;
const REACH = 7.5;

function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
const unit = (x: number, y: number, z: number): Vec => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};

/**
 * Places the notes on the surface of a brain. Each kind has its lobe, skills form the cerebellum and
 * agents the stem. Linked notes pull together, and close ones push apart, along that surface.
 */
export function layoutBrain({ kinds, groups, degrees, links }: LayoutInput): Float32Array {
  const count = kinds.length;
  const random = randomFrom(7);
  const at = new Float32Array(count * 3);
  const home = new Float32Array(count * 3);
  const side = new Int8Array(count);
  const depth = new Float32Array(count);

  const sizes = new Map<string, number>();
  groups.forEach((group) => sizes.set(group, (sizes.get(group) ?? 0) + 1));
  const load = new Map<string, number>();
  const places = new Map<
    string,
    { readonly side: 1 | -1; readonly toward: Vec; readonly spread: number }
  >();
  const placed = new Map<Kind, number>();
  const kindOfGroup = new Map(groups.map((group, i) => [group, kinds[i]!]));
  for (const [group, size] of [...sizes].sort((a, b) => b[1] - a[1])) {
    const kind = kindOfGroup.get(group)!;
    if (!(kind in LOBES)) continue;
    // Each group goes whole to the lighter half.
    const half = (load.get(`${kind}1`) ?? 0) <= (load.get(`${kind}-1`) ?? 0) ? 1 : -1;
    load.set(kind + half, (load.get(kind + half) ?? 0) + size);
    const rank = placed.get(kind) ?? 0;
    placed.set(kind, rank + 1);
    const lobe = LOBES[kind as keyof typeof LOBES];
    const turn = rank * 2.4;
    const tilt = rank < 2 ? 0.12 : Math.min(0.62, 0.2 * Math.sqrt(rank));
    places.set(group, {
      side: half,
      toward: unit(
        lobe[0] + tilt * Math.cos(turn),
        lobe[1] + tilt * Math.sin(turn),
        lobe[2] + tilt * Math.cos(turn + 1.9),
      ),
      spread: Math.min(0.85, 0.05 * Math.sqrt(size)),
    });
  }

  /** Puts a point back on the surface it belongs to. */
  const settle = (i: number) => {
    const kind = kinds[i]!;
    const o = i * 3;
    if (kind === "agent") return;
    const half = side[i]!;
    const { center, radii } = kind === "skill" ? CEREBELLUM : CEREBRUM;
    let x = (at[o]! - center[0] * half) / radii[0];
    let y = (at[o + 1]! - center[1]) / radii[1];
    let z = (at[o + 2]! - center[2]) / radii[2];
    [x, y, z] = unit(x, y, z);
    const fold =
      kind === "archive"
        ? 1.3
        : 1 + 0.035 * Math.sin(z * 13 + y * 7 * half) * Math.sin(y * 11 - x * 9) - depth[i]!;
    at[o] = center[0] * half + x * radii[0] * fold;
    at[o + 1] = center[1] + y * radii[1] * fold * (y < 0 && kind !== "skill" ? 0.82 : 1);
    at[o + 2] = center[2] + z * radii[2] * fold;
    // The cleft between the halves.
    if (at[o]! * half < 2.5) at[o] = half * (2.5 + random() * 1.5);
  };

  let stem = 0;
  for (let i = 0; i < count; i += 1) {
    const o = i * 3;
    const kind = kinds[i]!;
    // Hubs sit a little deeper, so their links fan out under the surface.
    depth[i] = 0.2 * Math.min(1, degrees[i]! / 80) + 0.1 * random() ** 2;
    const place = places.get(groups[i]!);
    side[i] = place?.side ?? (random() < 0.5 ? 1 : -1);
    if (kind === "agent") {
      // The two busiest, AGENTS and INDEX, come last by path and belong on top.
      const down = 1 - stem / 9;
      stem += 1;
      at.set(
        [4.5 * Math.cos(stem * 2.4), -40 - 24 * down, -16 - 9 * down + 4.5 * Math.sin(stem * 2.4)],
        o,
      );
      home.set(at.subarray(o, o + 3), o);
      continue;
    }
    const { center, radii } = kind === "skill" ? CEREBELLUM : CEREBRUM;
    const blur = place?.spread ?? 2;
    const toward = place?.toward ?? [0, 0, 0];
    const [x, y, z] = unit(
      toward[0] + blur * (random() + random() - 1),
      toward[1] + blur * (random() + random() - 1),
      toward[2] + blur * (random() + random() - 1),
    );
    at.set(
      [(center[0] + x * radii[0]) * side[i]!, center[1] + y * radii[1], center[2] + z * radii[2]],
      o,
    );
    settle(i);
    home.set(at.subarray(o, o + 3), o);
  }

  const push = new Float32Array(count * 3);
  for (let step = 0; step < STEPS; step += 1) {
    const heat = 1 - step / STEPS;
    push.fill(0);
    for (let l = 0; l < links.length; l += 2) {
      const a = links[l]!;
      const b = links[l + 1]!;
      const pull = 0.05 / Math.sqrt(Math.max(1, Math.min(degrees[a]!, degrees[b]!)));
      for (let k = 0; k < 3; k += 1) {
        const gap = (at[b * 3 + k]! - at[a * 3 + k]!) * pull;
        push[a * 3 + k]! += gap / Math.sqrt(degrees[a]!);
        push[b * 3 + k]! -= gap / Math.sqrt(degrees[b]!);
      }
    }
    const cells = new Map<number, number[]>();
    const cell = (x: number, y: number, z: number) => (x + 64) * 16384 + (y + 64) * 128 + z + 64;
    for (let i = 0; i < count; i += 1) {
      const key = cell(
        Math.floor(at[i * 3]! / REACH),
        Math.floor(at[i * 3 + 1]! / REACH),
        Math.floor(at[i * 3 + 2]! / REACH),
      );
      const list = cells.get(key);
      if (list) list.push(i);
      else cells.set(key, [i]);
    }
    for (let i = 0; i < count; i += 1) {
      const o = i * 3;
      const cx = Math.floor(at[o]! / REACH);
      const cy = Math.floor(at[o + 1]! / REACH);
      const cz = Math.floor(at[o + 2]! / REACH);
      for (let n = 0; n < 27; n += 1) {
        const near = cells.get(
          cell(cx + (n % 3) - 1, cy + (Math.floor(n / 3) % 3) - 1, cz + Math.floor(n / 9) - 1),
        );
        if (!near) continue;
        for (const j of near) {
          if (j === i) continue;
          const dx = at[o]! - at[j * 3]!;
          const dy = at[o + 1]! - at[j * 3 + 1]!;
          const dz = at[o + 2]! - at[j * 3 + 2]!;
          const gap = Math.hypot(dx, dy, dz) + 0.01;
          if (gap > REACH) continue;
          const force = (0.22 * (1 - gap / REACH)) / gap;
          push[o]! += dx * force;
          push[o + 1]! += dy * force;
          push[o + 2]! += dz * force;
        }
      }
    }
    for (let i = 0; i < count; i += 1) {
      if (kinds[i] === "agent") continue;
      for (let k = i * 3; k < i * 3 + 3; k += 1)
        at[k]! += Math.max(-3, Math.min(3, push[k]!)) * (0.35 + heat) + (home[k]! - at[k]!) * 0.03;
      settle(i);
    }
  }
  return at;
}

/** The Brain with its notes placed, as the Mac hands it to the phone. */
export function phoneBrainOf(
  graph: {
    readonly version: string;
    readonly nodes: PhoneBrain["notes"];
    readonly links: ReadonlyArray<number>;
  },
  root: string,
): PhoneBrain {
  const { notes, degrees, links } = brainOf(graph.version, graph.nodes, graph.links);
  const placed = layoutBrain({
    kinds: notes.map(({ kind }) => kind),
    groups: notes.map(({ group }) => group),
    degrees,
    links,
  });
  let reach = 1;
  for (const value of placed) reach = Math.max(reach, Math.abs(value));
  return {
    version: graph.version,
    root,
    notes: graph.nodes,
    links,
    positions: Array.from(placed, (value) => Math.round((value / reach) * 1000)),
  };
}
