import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { observeResize } from "~/lib/observeResize";
import { type Brain, colorOf, type Kind, KINDS } from "./brain.logic";
import {
  CORE_FRAGMENT,
  CORE_VERTEX,
  HALO_FRAGMENT,
  HALO_VERTEX,
  LINK_FRAGMENT,
  LINK_VERTEX,
  NODE_FRAGMENT,
  NODE_VERTEX,
} from "./brainShaders";
import { voiceSignal, type VoicePhase } from "./voiceSignal";

const HIDDEN = 0;
const FAINT = 1;
const NORMAL = 2;
const LIT = 3;
const CHOSEN = 4;

const CORE_AT = new Vector3(0, 8, 2);
const START_AT = new Vector3(118, 52, 128);
const LABELS = 34;
const PICK_PX = 15;
const INTRO_MS = 1_900;
const FLY_MS = 900;
/** With another window in front, a slower picture saves power. */
const BACKGROUND_FRAME_MS = 80;

const VOICE_LOOKS: Record<
  VoicePhase,
  { inner: string; outer: string; power: number; flow: number }
> = {
  off: { inner: "#1c3f8f", outer: "#49a7ff", power: 0.05, flow: 0.6 },
  idle: { inner: "#1c3f8f", outer: "#5cc8ff", power: 0.14, flow: 0.8 },
  listening: { inner: "#0a6f80", outer: "#4dffe1", power: 0.3, flow: 1.3 },
  busy: { inner: "#4b2a9c", outer: "#a88bff", power: 0.3, flow: 2 },
  thinking: { inner: "#5a1f9e", outer: "#e07bff", power: 0.45, flow: 2.6 },
  speaking: { inner: "#a34a12", outer: "#ffc25c", power: 0.4, flow: 1.6 },
};

export interface SceneView {
  readonly hidden: ReadonlySet<Kind>;
  readonly selected: string | null;
  /** Notes that a search found, or null without a search. */
  readonly found: ReadonlySet<string> | null;
  /** Notes the assistant reads. */
  readonly lit: ReadonlySet<string>;
}
export interface SceneEvents {
  readonly onPick: (path: string) => void;
  readonly onCore: () => void;
}

const ease = (t: number) => 1 - (1 - t) ** 3;
const shader = (
  vertexShader: string,
  fragmentShader: string,
  uniforms: ShaderMaterial["uniforms"],
  vertexColors = false,
) =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    vertexColors,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
  });

/** Draws the brain. React hands it notes and what to stress; the frame loop does the rest. */
export class BrainScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(46, 1, 1, 1200);
  private readonly controls: OrbitControls;
  private readonly isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly shared = {
    uTime: { value: 0 },
    uWave: { value: 0 },
    uIntro: { value: 0 },
    uCore: { value: CORE_AT },
    uDim: { value: 1 },
  };
  private readonly nodeScale = { value: 1 };
  private readonly coreUniforms = {
    uTime: this.shared.uTime,
    uPower: { value: 0.1 },
    uFlow: { value: 1 },
    uAlpha: { value: 0.5 },
    uInner: { value: new Color(VOICE_LOOKS.off.inner) },
    uOuter: { value: new Color(VOICE_LOOKS.off.outer) },
  };
  private readonly core = new Group();
  private readonly rings = new Group();
  private readonly ringMaterial = new LineBasicMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  private nodes: Points<BufferGeometry, ShaderMaterial> | null = null;
  private links: LineSegments<BufferGeometry, ShaderMaterial> | null = null;
  private brain: Brain | null = null;
  private places = new Float32Array();
  private states = new Uint8Array();
  private view: SceneView = { hidden: new Set(), selected: null, found: null, lit: new Set() };
  private labels: ReadonlyArray<HTMLButtonElement> = [];
  private labelled: ReadonlyArray<number> = [];
  private hovered = -1;
  private pointer: { x: number; y: number } | null = null;
  private pressed: { x: number; y: number } | null = null;
  private introAt = 0;
  private flight: { at: number; from: [Vector3, Vector3]; to: [Vector3, Vector3] } | null = null;
  private restUntil = 0;
  private level = 0;
  private frame = 0;
  private last = 0;
  private readonly stopWatching: () => void;

  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly layer: HTMLElement,
    private readonly events: SceneEvents,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.camera.position.copy(START_AT);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 24;
    this.controls.maxDistance = 420;
    this.controls.zoomToCursor = true;
    this.controls.autoRotateSpeed = 0.45;
    this.controls.addEventListener("start", this.rest);
    this.buildCore();
    this.buildLabels();
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointerup", this.onUp);
    this.stopWatching = observeResize(host, this.resize);
    this.resize();
    this.frame = requestAnimationFrame(this.tick);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.stopWatching();
    this.controls.dispose();
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerleave", this.onLeave);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointerup", this.onUp);
    this.layer.replaceChildren();
    this.scene.traverse((child) => {
      if (
        child instanceof Mesh ||
        child instanceof Points ||
        child instanceof LineSegments ||
        child instanceof LineLoop
      ) {
        child.geometry.dispose();
        (child.material as ShaderMaterial).dispose();
      }
    });
    this.renderer.dispose();
  }

  setBrain(brain: Brain, places: Float32Array<ArrayBuffer>) {
    const isFirst = this.brain === null;
    for (const old of [this.nodes, this.links]) {
      if (!old) continue;
      this.scene.remove(old);
      old.geometry.dispose();
      old.material.dispose();
    }
    this.brain = brain;
    this.places = places;
    this.states = new Uint8Array(brain.notes.length);
    this.hovered = -1;
    const tints = new Map(KINDS.map(({ kind }) => [kind, new Color(colorOf(kind))]));

    const colors = new Float32Array(brain.notes.length * 3);
    const sizes = new Float32Array(brain.notes.length);
    const seeds = new Float32Array(brain.notes.length);
    brain.notes.forEach((note, i) => {
      tints.get(note.kind)!.toArray(colors, i * 3);
      sizes[i] = 1.7 + Math.min(6, Math.sqrt(brain.degrees[i]!) * 0.5);
      seeds[i] = (i * 0.618) % 1;
    });
    const points = new BufferGeometry()
      .setAttribute("position", new BufferAttribute(places, 3))
      .setAttribute("color", new BufferAttribute(colors, 3))
      .setAttribute("aSize", new BufferAttribute(sizes, 1))
      .setAttribute("aSeed", new BufferAttribute(seeds, 1))
      .setAttribute("aState", new BufferAttribute(new Float32Array(brain.notes.length), 1));
    this.nodes = new Points(
      points,
      shader(NODE_VERTEX, NODE_FRAGMENT, { ...this.shared, uScale: this.nodeScale }, true),
    );

    const ends = brain.links.length;
    const line = {
      position: new Float32Array(ends * 3),
      color: new Float32Array(ends * 3),
      along: new Float32Array(ends),
      seed: new Float32Array(ends),
    };
    for (let e = 0; e < ends; e += 1) {
      const note = brain.links[e]!;
      line.position.set(places.subarray(note * 3, note * 3 + 3), e * 3);
      line.color.set(colors.subarray(note * 3, note * 3 + 3), e * 3);
      line.along[e] = e % 2;
      line.seed[e] = ((e >> 1) * 0.618) % 1;
    }
    this.links = new LineSegments(
      new BufferGeometry()
        .setAttribute("position", new BufferAttribute(line.position, 3))
        .setAttribute("color", new BufferAttribute(line.color, 3))
        .setAttribute("aAlong", new BufferAttribute(line.along, 1))
        .setAttribute("aSeed", new BufferAttribute(line.seed, 1))
        .setAttribute("aState", new BufferAttribute(new Float32Array(ends), 1)),
      shader(LINK_VERTEX, LINK_FRAGMENT, this.shared, true),
    );
    for (const drawn of [this.links, this.nodes]) {
      drawn.frustumCulled = false;
      this.scene.add(drawn);
    }
    if (isFirst) this.introAt = performance.now();
    this.paint();
  }

  setView(view: SceneView) {
    const isMoved = view.selected !== this.view.selected;
    const isSearching = view.found !== null && this.view.found === null;
    this.view = view;
    this.paint();
    if (isMoved && view.selected !== null) this.flyTo(view.selected);
    // From afar every match can be seen.
    else if (isSearching) this.home();
  }

  flyTo(path: string) {
    const i = this.brain?.byPath.get(path);
    if (i === undefined) return;
    const target = new Vector3().fromArray(this.places, i * 3);
    const away = target.clone().sub(CORE_AT).normalize();
    this.fly(
      target
        .clone()
        .addScaledVector(away, 96)
        .add(new Vector3(0, 10, 0)),
      target,
    );
  }

  home() {
    this.fly(START_AT.clone(), CORE_AT.clone());
  }

  zoom(by: number) {
    const to = this.camera.position
      .clone()
      .sub(this.controls.target)
      .multiplyScalar(by)
      .add(this.controls.target);
    this.fly(to, this.controls.target.clone());
  }

  private fly(position: Vector3, target: Vector3) {
    this.rest();
    if (this.isStill) {
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      return;
    }
    this.flight = {
      at: performance.now(),
      from: [this.camera.position.clone(), this.controls.target.clone()],
      to: [position, target],
    };
  }

  private readonly rest = () => {
    this.flight = null;
    this.restUntil = performance.now() + 12_000;
  };

  private buildCore() {
    const alpha = this.coreUniforms;
    const ball = new Mesh(
      new IcosahedronGeometry(1, 28),
      shader(CORE_VERTEX, CORE_FRAGMENT, alpha),
    );
    const halo = new Mesh(new PlaneGeometry(58, 58), shader(HALO_VERTEX, HALO_FRAGMENT, alpha));
    const circle = Array.from({ length: 160 }, (_, i) => {
      const turn = (i / 160) * Math.PI * 2;
      return new Vector3(Math.cos(turn), Math.sin(turn), 0);
    });
    for (let i = 0; i < 4; i += 1) {
      const ring = new LineLoop(new BufferGeometry().setFromPoints(circle), this.ringMaterial);
      ring.rotation.set(i * 0.9, i * 0.65, 0);
      ring.scale.setScalar(1.45 + i * 0.17);
      this.rings.add(ring);
    }
    this.core.add(ball, this.rings);
    this.core.position.copy(CORE_AT);
    halo.position.copy(CORE_AT);
    this.scene.add(halo, this.core);
    this.controls.target.copy(CORE_AT);
  }

  private buildLabels() {
    this.labels = Array.from({ length: LABELS }, () => {
      const label = document.createElement("button");
      label.type = "button";
      // The list on the left offers the same notes to the keyboard.
      label.tabIndex = -1;
      label.ariaHidden = "true";
      label.className =
        "absolute top-0 left-0 max-w-56 cursor-pointer truncate rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-2xs text-white/85 will-change-transform hover:bg-black/85 hover:text-white";
      label.style.visibility = "hidden";
      label.addEventListener(
        "click",
        () => label.dataset.path && this.events.onPick(label.dataset.path),
      );
      return label;
    });
    this.layer.replaceChildren(...this.labels);
  }

  /** Decides how strongly each note and link shows, and which notes carry a name. */
  private paint() {
    const { brain, nodes, links } = this;
    if (!brain || !nodes || !links) return;
    const { hidden, found, lit, selected } = this.view;
    const chosen = selected === null ? -1 : (brain.byPath.get(selected) ?? -1);
    const near = new Set(chosen < 0 ? [] : [...brain.from[chosen]!, ...brain.to[chosen]!]);
    const isFocused = chosen >= 0 || found !== null || lit.size > 0;
    brain.notes.forEach(({ kind, path }, i) => {
      this.states[i] =
        i === chosen
          ? CHOSEN
          : hidden.has(kind)
            ? HIDDEN
            : near.has(i) || lit.has(path) || found?.has(path)
              ? LIT
              : isFocused
                ? FAINT
                : NORMAL;
    });
    const nodeStates = nodes.geometry.getAttribute("aState");
    this.states.forEach((state, i) => nodeStates.setX(i, state));
    nodeStates.needsUpdate = true;
    const linkStates = links.geometry.getAttribute("aState");
    for (let e = 0; e < brain.links.length; e += 2) {
      const a = brain.links[e]!;
      const b = brain.links[e + 1]!;
      const weaker = Math.min(this.states[a]!, this.states[b]!);
      const isOwn =
        a === chosen ||
        b === chosen ||
        (lit.has(brain.notes[a]!.path) && lit.has(brain.notes[b]!.path));
      const state =
        weaker === HIDDEN ? HIDDEN : isOwn ? LIT : Math.min(weaker, isFocused ? FAINT : NORMAL);
      linkStates.setX(e, state);
      linkStates.setX(e + 1, state);
    }
    linkStates.needsUpdate = true;

    const byDegree = (list: Iterable<number>) =>
      [...list]
        .filter((i) => this.states[i] !== HIDDEN)
        .toSorted((a, b) => brain.degrees[b]! - brain.degrees[a]!);
    const all = brain.notes.map((_, i) => i);
    this.labelled = isFocused
      ? [
          ...(chosen >= 0 ? [chosen] : []),
          ...byDegree(all.filter((i) => this.states[i] === LIT)),
        ].slice(0, LABELS - 1)
      : KINDS.flatMap(({ kind }) =>
          byDegree(all.filter((i) => brain.notes[i]!.kind === kind)).slice(0, 4),
        );
  }

  private readonly resize = () => {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.nodeScale.value =
      ((height * this.renderer.getPixelRatio()) /
        (2 * Math.tan((this.camera.fov * Math.PI) / 360))) *
      0.92;
  };

  private readonly spot = new Vector3();
  /** Where a point shows, in pixels, or null behind the camera. */
  private project(at: Vector3): { x: number; y: number; far: number } | null {
    const far = at.distanceTo(this.camera.position);
    const seen = at.project(this.camera);
    if (seen.z > 1) return null;
    return {
      x: ((seen.x + 1) / 2) * this.host.clientWidth,
      y: ((1 - seen.y) / 2) * this.host.clientHeight,
      far,
    };
  }

  private noteAt(x: number, y: number): number {
    if (!this.brain) return -1;
    let best = -1;
    let score = Infinity;
    for (let i = 0; i < this.states.length; i += 1) {
      if (this.states[i] === HIDDEN) continue;
      const seen = this.project(this.spot.fromArray(this.places, i * 3));
      if (!seen) continue;
      const gap = Math.hypot(seen.x - x, seen.y - y);
      // Between two close notes the front one wins, unless only one of them stands out.
      const rank = gap + seen.far * 0.06 + (this.states[i] === FAINT ? 10 : 0);
      if (gap < PICK_PX && rank < score) {
        best = i;
        score = rank;
      }
    }
    return best;
  }
  private isOnCore(x: number, y: number) {
    const seen = this.project(this.spot.copy(CORE_AT));
    if (!seen) return false;
    const radius =
      (this.core.scale.x * this.host.clientHeight) /
      (2 * seen.far * Math.tan((this.camera.fov * Math.PI) / 360));
    return Math.hypot(seen.x - x, seen.y - y) < radius;
  }

  private readonly onMove = (event: PointerEvent) => {
    this.pointer = { x: event.offsetX, y: event.offsetY };
  };
  private readonly onLeave = () => {
    this.pointer = null;
  };
  private readonly onDown = (event: PointerEvent) => {
    this.pressed = { x: event.offsetX, y: event.offsetY };
  };
  private readonly onUp = ({ offsetX: x, offsetY: y }: PointerEvent) => {
    const start = this.pressed;
    this.pressed = null;
    if (!start || Math.hypot(x - start.x, y - start.y) > 4) return;
    if (voiceSignal.phase !== "off" && this.isOnCore(x, y)) return this.events.onCore();
    const note = this.noteAt(x, y);
    if (note >= 0) this.events.onPick(this.brain!.notes[note]!.path);
    else if (this.isOnCore(x, y)) this.events.onCore();
  };

  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    if (!document.hasFocus() && now - this.last < BACKGROUND_FRAME_MS) return;
    const passed = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.isStill) this.shared.uTime.value += passed;
    this.shared.uIntro.value =
      this.introAt === 0
        ? 0
        : this.isStill
          ? 1
          : ease(Math.min(1, (now - this.introAt) / INTRO_MS));

    if (this.flight) {
      const part = Math.min(1, (now - this.flight.at) / FLY_MS);
      const { from, to } = this.flight;
      this.camera.position.lerpVectors(from[0], to[0], ease(part));
      this.controls.target.lerpVectors(from[1], to[1], ease(part));
      if (part === 1) this.flight = null;
    }
    this.controls.autoRotate =
      !this.isStill && now > this.restUntil && this.view.selected === null && this.hovered < 0;
    this.controls.update(passed);

    this.moveCore(passed);
    if (this.pressed === null) this.hover();
    this.placeLabels();
    this.renderer.render(this.scene, this.camera);
  };

  private moveCore(passed: number) {
    const { phase } = voiceSignal;
    const look = VOICE_LOOKS[phase];
    const time = this.shared.uTime.value;
    // The Mac's voice reports no loudness, so its beat is drawn, not measured.
    const heard =
      phase === "listening"
        ? Math.min(1, voiceSignal.level * 1.6)
        : phase === "speaking"
          ? 0.35 + 0.35 * Math.abs(Math.sin(time * 5.3) * Math.sin(time * 2.1 + 1))
          : 0;
    this.level += (heard - this.level) * Math.min(1, passed * 12);
    const soft = Math.min(1, passed * 3.5);
    const { uPower, uFlow, uAlpha, uInner, uOuter } = this.coreUniforms;
    uPower.value += (look.power + this.level * 0.75 - uPower.value) * Math.min(1, passed * 9);
    uFlow.value = look.flow;
    uInner.value.lerp(new Color(look.inner), soft);
    uOuter.value.lerp(new Color(look.outer), soft);
    uAlpha.value +=
      ((phase !== "off" ? 1 : this.view.selected === null ? 0.8 : 0.22) - uAlpha.value) * soft;
    const size = (phase === "off" ? 9 : 14) * (1 + 0.16 * this.level);
    this.core.scale.setScalar(this.core.scale.x + (size - this.core.scale.x) * soft);
    this.ringMaterial.color.copy(uOuter.value);
    this.ringMaterial.opacity = 0.5 * uAlpha.value + 0.4 * this.level;
    this.rings.children.forEach((ring, i) => {
      ring.rotation.z += passed * (0.25 + 0.2 * i) * look.flow;
      ring.rotation.x += passed * 0.13 * look.flow * (i % 2 ? 1 : -1);
    });
    const isWaving = phase === "listening" || phase === "speaking" || phase === "thinking";
    this.shared.uWave.value +=
      ((isWaving ? 0.45 + this.level : 0) - this.shared.uWave.value) * soft;
    this.shared.uDim.value += ((phase === "off" ? 1 : 0.55) - this.shared.uDim.value) * soft;
  }

  private hover() {
    this.hovered = this.pointer ? this.noteAt(this.pointer.x, this.pointer.y) : -1;
    const isTarget =
      this.hovered >= 0 || (this.pointer && this.isOnCore(this.pointer.x, this.pointer.y));
    this.canvas.style.cursor = isTarget ? "pointer" : "grab";
  }

  private placeLabels() {
    const { brain } = this;
    if (!brain) return;
    const wanted =
      this.hovered >= 0
        ? [this.hovered, ...this.labelled.filter((i) => i !== this.hovered)]
        : this.labelled;
    const taken: Array<{ x: number; y: number }> = [];
    this.labels.forEach((label, n) => {
      const i = wanted[n];
      const seen =
        i === undefined || this.shared.uIntro.value < 0.98
          ? null
          : this.project(this.spot.fromArray(this.places, i * 3));
      const isPinned = i === this.hovered || this.states[i ?? 0] === CHOSEN;
      const isFar =
        seen &&
        !isPinned &&
        this.view.selected === null &&
        seen.far > this.camera.position.distanceTo(CORE_AT) + 8;
      const isCrowded =
        seen &&
        !isPinned &&
        taken.some(({ x, y }) => Math.abs(x - seen.x) < 150 && Math.abs(y - seen.y) < 22);
      if (!seen || isFar || isCrowded) {
        label.style.visibility = "hidden";
        return;
      }
      taken.push(seen);
      const note = brain.notes[i!]!;
      if (label.dataset.path !== note.path) {
        label.dataset.path = note.path;
        label.textContent = note.title;
        label.style.borderColor = `${colorOf(note.kind)}66`;
      }
      label.style.visibility = "visible";
      label.style.zIndex = isPinned ? "2" : "1";
      label.style.transform = `translate(${(seen.x + 9).toFixed(1)}px, ${(seen.y - 10).toFixed(1)}px)`;
    });
  }
}
