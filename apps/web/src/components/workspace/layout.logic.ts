/** How the panels of the workspace tile. Every position is a fraction of the workspace, 0 to 1. */
export type Axis = "x" | "y";
export type Side = "left" | "right" | "top" | "bottom";
export interface Split {
  readonly axis: Axis;
  /** The share of each child, adding up to 1. */
  readonly sizes: ReadonlyArray<number>;
  readonly children: ReadonlyArray<Layout>;
}
/** A panel id, or a row or column of layouts. */
export type Layout = string | Split;
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
/** The line between two neighbours of a split. `path` leads to the split from the root. */
export interface Divider {
  readonly path: ReadonlyArray<number>;
  readonly index: number;
  readonly axis: Axis;
  readonly rect: Rect;
  /** The length of the whole split along its axis. */
  readonly length: number;
}

export const MAX_PANELS = 6;
export const TEMPLATES = ["grid", "columns", "main"] as const;
export type Template = (typeof TEMPLATES)[number];

const WHOLE: Rect = { x: 0, y: 0, width: 1, height: 1 };
const axisOf = (side: Side): Axis => (side === "left" || side === "right" ? "x" : "y");
const isBefore = (side: Side) => side === "left" || side === "top";
const sum = (values: ReadonlyArray<number>) => values.reduce((total, value) => total + value, 0);

/** A split in its simplest form: no lone child, no split inside one of the same direction. */
function split(
  axis: Axis,
  parts: ReadonlyArray<{ readonly size: number; readonly child: Layout }>,
): Layout | null {
  const flat = parts.flatMap(({ size, child }) =>
    typeof child !== "string" && child.axis === axis
      ? child.children.map((inner, index) => ({ size: size * child.sizes[index]!, child: inner }))
      : [{ size, child }],
  );
  if (flat.length < 2) return flat[0]?.child ?? null;
  const total = sum(flat.map(({ size }) => size));
  return {
    axis,
    sizes: flat.map(({ size }) => size / total),
    children: flat.map(({ child }) => child),
  };
}
const partsOf = ({ sizes, children }: Split) =>
  children.map((child, index) => ({ size: sizes[index]!, child }));

export const idsOf = (layout: Layout | null): ReadonlyArray<string> =>
  layout === null ? [] : typeof layout === "string" ? [layout] : layout.children.flatMap(idsOf);

function mapPanels(layout: Layout, change: (id: string) => Layout | null): Layout | null {
  if (typeof layout === "string") return change(layout);
  return split(
    layout.axis,
    partsOf(layout).flatMap(({ size, child }) => {
      const next = mapPanels(child, change);
      return next === null ? [] : [{ size, child: next }];
    }),
  );
}

export const removePanel = (layout: Layout | null, id: string): Layout | null =>
  layout === null ? null : mapPanels(layout, (panel) => (panel === id ? null : panel));

export const replacePanel = (layout: Layout, id: string, next: string): Layout =>
  mapPanels(layout, (panel) => (panel === id ? next : panel)) ?? next;

export const swapPanels = (layout: Layout, a: string, b: string): Layout =>
  mapPanels(layout, (panel) => (panel === a ? b : panel === b ? a : panel)) ?? layout;

const pair = (side: Side, added: Layout, rest: Layout, share: number): Layout => {
  const parts = [
    { size: share, child: added },
    { size: 1 - share, child: rest },
  ];
  return split(axisOf(side), isBefore(side) ? parts : parts.toReversed())!;
};

/** Puts `id` on one side of `target`, which gives up half of its room. */
export const placeBeside = (layout: Layout, id: string, target: string, side: Side): Layout =>
  mapPanels(layout, (panel) => (panel === target ? pair(side, id, panel, 0.5) : panel)) ?? id;

/** Puts `id` along a whole edge of the workspace. */
export function placeAtEdge(layout: Layout | null, id: string, side: Side): Layout {
  if (layout === null) return id;
  const neighbours =
    typeof layout !== "string" && layout.axis === axisOf(side) ? layout.children.length : 1;
  return pair(side, id, layout, 1 / (neighbours + 1));
}

export function rectsOf(layout: Layout | null, room: Rect = WHOLE): ReadonlyMap<string, Rect> {
  const rects = new Map<string, Rect>();
  const visit = (node: Layout, rect: Rect) => {
    if (typeof node === "string") return void rects.set(node, rect);
    for (const [index, child] of node.children.entries())
      visit(child, childRect(node, index, rect));
  };
  if (layout !== null) visit(layout, room);
  return rects;
}
function childRect({ axis, sizes }: Split, index: number, rect: Rect): Rect {
  const start = sum(sizes.slice(0, index));
  const size = sizes[index]!;
  return axis === "x"
    ? { ...rect, x: rect.x + start * rect.width, width: size * rect.width }
    : { ...rect, y: rect.y + start * rect.height, height: size * rect.height };
}

export function dividersOf(layout: Layout | null): ReadonlyArray<Divider> {
  const dividers: Array<Divider> = [];
  const visit = (node: Layout, rect: Rect, path: ReadonlyArray<number>) => {
    if (typeof node === "string") return;
    for (const [index, child] of node.children.entries()) {
      const inner = childRect(node, index, rect);
      visit(child, inner, [...path, index]);
      if (index === node.children.length - 1) continue;
      dividers.push({
        path,
        index,
        axis: node.axis,
        length: node.axis === "x" ? rect.width : rect.height,
        rect:
          node.axis === "x"
            ? { ...inner, x: inner.x + inner.width, width: 0 }
            : { ...inner, y: inner.y + inner.height, height: 0 },
      });
    }
  };
  if (layout !== null) visit(layout, WHOLE, []);
  return dividers;
}

function updateSplit(
  layout: Layout,
  path: ReadonlyArray<number>,
  change: (split: Split) => Split,
): Layout {
  if (typeof layout === "string") return layout;
  const [step, ...rest] = path;
  if (step === undefined) return change(layout);
  return {
    ...layout,
    children: layout.children.map((child, index) =>
      index === step ? updateSplit(child, rest, change) : child,
    ),
  };
}

/**
 * Moves a divider by `delta`, a share of its split. Only its two neighbours change, and neither
 * goes under `smallest`, unless it already was.
 */
export const moveDivider = (
  layout: Layout,
  { path, index }: Pick<Divider, "path" | "index">,
  delta: number,
  smallest: number,
): Layout =>
  updateSplit(layout, path, (node) => {
    const before = node.sizes[index]!;
    const after = node.sizes[index + 1]!;
    const least = Math.min(smallest, before, after);
    const size = Math.min(before + after - least, Math.max(least, before + delta));
    return {
      ...node,
      sizes: node.sizes.map((old, at) =>
        at === index ? size : at === index + 1 ? before + after - size : old,
      ),
    };
  });

/** Gives both neighbours of a divider the same room. */
export const centerDivider = (layout: Layout, { path, index }: Pick<Divider, "path" | "index">) =>
  updateSplit(layout, path, (node) => {
    const half = (node.sizes[index]! + node.sizes[index + 1]!) / 2;
    return {
      ...node,
      sizes: node.sizes.map((size, at) => (at === index || at === index + 1 ? half : size)),
    };
  });

const even = (axis: Axis, children: ReadonlyArray<Layout>): Layout | null =>
  split(
    axis,
    children.map((child) => ({ size: 1, child })),
  );

export function arrange(ids: ReadonlyArray<string>, template: Template): Layout | null {
  const [first, ...rest] = ids;
  if (first === undefined) return null;
  switch (template) {
    case "columns":
      return even("x", ids);
    case "main": {
      const side = even("y", rest);
      return side === null ? first : pair("left", first, side, 0.6);
    }
    case "grid": {
      const rows = ids.length <= 2 ? 1 : 2;
      const perRow = Math.ceil(ids.length / rows);
      return even(
        "y",
        Array.from({ length: rows }, (_, row) =>
          even("x", ids.slice(row * perRow, (row + 1) * perRow)),
        ).flatMap((row) => (row === null ? [] : [row])),
      );
    }
  }
}

/** Splits the largest panel across its longer side. `aspect` is the workspace's width by height. */
export function placeAnywhere(layout: Layout | null, id: string, aspect: number): Layout {
  let largest: { readonly id: string; readonly rect: Rect } | null = null;
  for (const [panel, rect] of rectsOf(layout)) {
    // Sizes that differ only by rounding count as equal, so the first panel wins.
    if (!largest || rect.width * rect.height > largest.rect.width * largest.rect.height + 1e-6)
      largest = { id: panel, rect };
  }
  if (layout === null || largest === null) return id;
  const isWide = largest.rect.width * aspect >= largest.rect.height;
  return placeBeside(layout, id, largest.id, isWide ? "right" : "bottom");
}

export type Drop =
  | { readonly kind: "edge"; readonly side: Side }
  | { readonly kind: "beside"; readonly id: string; readonly side: Side }
  | { readonly kind: "onto"; readonly id: string };

/** The outer band of a workspace that takes a whole edge, in pixels. */
const EDGE_BAND = 20;

/** Where a release at `point` lands. Both are in pixels from the corner of the workspace. */
export function dropAt(
  layout: Layout | null,
  point: { readonly x: number; readonly y: number },
  room: { readonly width: number; readonly height: number },
): Drop | null {
  if (point.x < 0 || point.y < 0 || point.x > room.width || point.y > room.height) return null;
  if (layout === null) return { kind: "edge", side: "left" };
  if (typeof layout !== "string") {
    if (point.x < EDGE_BAND) return { kind: "edge", side: "left" };
    if (point.x > room.width - EDGE_BAND) return { kind: "edge", side: "right" };
    if (point.y < EDGE_BAND) return { kind: "edge", side: "top" };
    if (point.y > room.height - EDGE_BAND) return { kind: "edge", side: "bottom" };
  }
  const x = point.x / room.width;
  const y = point.y / room.height;
  for (const [id, rect] of rectsOf(layout)) {
    const across = (x - rect.x) / rect.width;
    const down = (y - rect.y) / rect.height;
    if (across < 0 || across > 1 || down < 0 || down > 1) continue;
    const distances: ReadonlyArray<readonly [Side, number]> = [
      ["left", across],
      ["right", 1 - across],
      ["top", down],
      ["bottom", 1 - down],
    ];
    const [side, distance] = distances.reduce((near, one) => (one[1] < near[1] ? one : near));
    return distance < 0.28 ? { kind: "beside", id, side } : { kind: "onto", id };
  }
  return null;
}

/** A layout read from storage, or null when it is not one. */
export function readLayout(value: unknown): Layout | null {
  if (typeof value === "string") return value;
  if (typeof value !== "object" || value === null) return null;
  const { axis, sizes, children } = value as Record<string, unknown>;
  if ((axis !== "x" && axis !== "y") || !Array.isArray(sizes) || !Array.isArray(children))
    return null;
  if (sizes.length !== children.length) return null;
  return split(
    axis,
    children.flatMap((entry, index) => {
      const child = readLayout(entry);
      const size: unknown = sizes[index];
      return child !== null && typeof size === "number" && size > 0 && Number.isFinite(size)
        ? [{ size, child }]
        : [];
    }),
  );
}
