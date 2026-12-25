// Copied from the fork: apps/web/src/components/assistant/voice/orb.ts. Keep the two the same.
/**
 * The orb of voice mode, drawn on a canvas. It has no imports, because T3 Companion builds the same
 * file for the orb it floats over other apps.
 */

export type OrbPhase =
  | "off"
  | "opening"
  | "listening"
  | "hearing"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "muted";

export interface OrbState {
  readonly phase: OrbPhase;
  /** Loudness of whoever talks now, from 0 to 1. */
  readonly level: number;
}

interface Mood {
  /** Two colors the light inside flows between. */
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  /** How fast it moves. */
  readonly pace: number;
  /** How far the edge wobbles when nobody talks. */
  readonly stir: number;
  /** How much the loudness moves it. */
  readonly ear: number;
  /** Strength of the arcs that circle it while it thinks. */
  readonly orbit: number;
  /** Strength of the waveform around it. */
  readonly wave: number;
}

const rgb = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255) as [
    number,
    number,
    number,
  ];

export const ORB_TINTS: Record<OrbPhase, string> = {
  off: "#5cc8ff",
  opening: "#5cc8ff",
  listening: "#47e6ff",
  hearing: "#4dffd8",
  transcribing: "#7d9bff",
  thinking: "#c07bff",
  speaking: "#ffb45c",
  muted: "#8791a3",
};

const mood = (
  from: string,
  to: string,
  pace: number,
  stir: number,
  ear: number,
  orbit = 0,
  wave = 0,
): Mood => ({ from: rgb(from), to: rgb(to), pace, stir, ear, orbit, wave });

const MOODS: Record<OrbPhase, Mood> = {
  off: mood("#1b5cff", "#47e6ff", 0.25, 0.01, 0),
  opening: mood("#1b5cff", "#47e6ff", 0.9, 0.02, 0, 0.6),
  listening: mood("#1b5cff", "#47e6ff", 0.35, 0.018, 0.08, 0, 0.35),
  hearing: mood("#0a7cff", "#4dffd8", 0.9, 0.025, 0.2, 0, 1),
  transcribing: mood("#3b3bff", "#8fb4ff", 1.4, 0.03, 0.04, 0.7),
  thinking: mood("#5a1fd6", "#ff6ad5", 1.1, 0.045, 0, 1),
  speaking: mood("#ff4d6d", "#ffd05c", 0.8, 0.03, 0.18, 0, 0.8),
  muted: mood("#2b303b", "#8791a3", 0.12, 0.008, 0),
};

const VERTEX = `attribute vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;
uniform float side, time, level, stir, ear, orbit, wave;
uniform vec3 from, to;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  return 0.55 * noise(p) + 0.3 * noise(p * 2.1) + 0.15 * noise(p * 4.3);
}

void main() {
  // From -1 to 1 across the canvas. The orb takes the middle half, the rest is for its light.
  vec2 uv = gl_FragCoord.xy / side * 2.0 - 1.0;
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  vec2 ring = vec2(cos(a), sin(a));

  float wobble = fbm(vec3(ring * 1.7, time * 0.9)) - 0.5;
  float ripple = fbm(vec3(ring * 4.0, time * 2.2)) - 0.5;
  float edge = 0.46 + level * ear * 0.35 + wobble * (stir * 2.0 + level * ear) + ripple * level * ear;

  float inside = smoothstep(edge + 0.012, edge - 0.012, r);
  vec3 color = vec3(0.0);
  float alpha = 0.0;

  // A ball of moving light, seen through its own surface.
  vec2 q = uv / edge;
  float z = sqrt(max(0.0, 1.0 - dot(q, q)));
  float turn = time * 0.35;
  vec3 p = vec3(q.x * cos(turn) - z * sin(turn), q.y, q.x * sin(turn) + z * cos(turn));
  float flow = fbm(p * 2.2 + vec3(0.0, time * 0.45, 0.0));
  float vein = fbm(p * 3.6 + flow * 2.4 - vec3(time * 0.3));
  float rim = pow(1.0 - z, 2.2);
  vec3 body = mix(from * 0.22, from, smoothstep(0.3, 0.75, flow));
  body = mix(body, to, smoothstep(0.5, 0.82, vein));
  body += to * rim * 1.15;
  body += vec3(1.0) * pow(max(0.0, dot(vec3(q, z), normalize(vec3(-0.45, 0.6, 0.66)))), 24.0) * 0.55;
  body += to * smoothstep(0.62, 0.9, vein) * (0.35 + level);
  color = body * inside;
  alpha = inside * (0.9 + 0.1 * rim);

  // Its light in the dark around it.
  float away = max(0.0, r - edge);
  float halo = exp(-away * (7.5 - level * 3.0)) * (0.5 + level * 0.45) * (1.0 - inside);
  halo *= smoothstep(1.0, 0.72, r);
  color += mix(from, to, 0.6) * halo;
  alpha += halo * 0.85;

  // Two threads of sound around it.
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    float shape = sin(a * (6.0 + k * 3.0) + time * (3.0 + k)) * 0.5
                + fbm(vec3(ring * (3.0 + k), time * 1.6 + k * 7.0)) - 0.5;
    float at = edge + 0.09 + k * 0.07 + shape * (0.015 + level * 0.11);
    float line = exp(-abs(r - at) * 150.0) * wave * (0.55 - k * 0.2) * (0.35 + level);
    color += to * line;
    alpha += line;
  }

  // Arcs that circle it while it thinks.
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float head = mod(time * (1.6 - k * 0.35) * (i == 1 ? -1.0 : 1.0) + k * 2.1, 6.28318);
    float behind = mod((i == 1 ? a - head : head - a) + 6.28318, 6.28318);
    float tail = exp(-behind * 1.5);
    float line = exp(-abs(r - (edge + 0.07 + k * 0.075)) * 120.0) * tail * orbit;
    color += mix(to, vec3(1.0), tail * tail * 0.6) * line;
    alpha += line;
  }

  alpha = clamp(alpha, 0.0, 1.0);
  gl_FragColor = vec4(min(color, vec3(alpha)), alpha);
}
`;

export interface Orb {
  set(state: OrbState): void;
  destroy(): void;
}

const UNIFORMS = ["side", "time", "level", "stir", "ear", "orbit", "wave", "from", "to"] as const;

function paintWithShader(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, "at");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const where = Object.fromEntries(
    UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;

  return (time: number, level: number, now: Mood) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(where.side, canvas.width);
    gl.uniform1f(where.time, time);
    gl.uniform1f(where.level, level);
    gl.uniform1f(where.stir, now.stir);
    gl.uniform1f(where.ear, now.ear);
    gl.uniform1f(where.orbit, now.orbit);
    gl.uniform1f(where.wave, now.wave);
    gl.uniform3fv(where.from, now.from);
    gl.uniform3fv(where.to, now.to);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/** A plain glowing disc, for a window that cannot run the shader. */
function paintFlat(canvas: HTMLCanvasElement) {
  const drawing = canvas.getContext("2d");
  if (!drawing) return () => {};
  const css = ([r, g, b]: Mood["to"], alpha: number) =>
    `rgba(${r * 255},${g * 255},${b * 255},${alpha})`;
  return (_time: number, level: number, now: Mood) => {
    const half = canvas.width / 2;
    drawing.clearRect(0, 0, canvas.width, canvas.height);
    const light = drawing.createRadialGradient(half, half, 0, half, half, half);
    light.addColorStop(0, css(now.to, 1));
    light.addColorStop(0.45 + level * now.ear, css(now.from, 0.85));
    light.addColorStop(1, css(now.from, 0));
    drawing.fillStyle = light;
    drawing.fillRect(0, 0, canvas.width, canvas.height);
  };
}

const toward = (from: number, to: number, share: number) => from + (to - from) * share;

export function createOrb(canvas: HTMLCanvasElement): Orb {
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = canvas.height = Math.round((canvas.clientWidth || 208) * scale);
  const paint = paintWithShader(canvas) ?? paintFlat(canvas);
  const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let state: OrbState = { phase: "opening", level: 0 };
  let now = MOODS.opening;
  let level = 0;
  let clock = 0;
  let before = 0;
  let frame = 0;

  const draw = (stamp: number) => {
    const passed = Math.min(0.05, before === 0 ? 0.016 : (stamp - before) / 1000);
    before = stamp;
    const wanted = MOODS[state.phase];
    const share = 1 - Math.exp(-passed * 7);
    now = {
      from: now.from.map((v, i) => toward(v, wanted.from[i]!, share)) as [number, number, number],
      to: now.to.map((v, i) => toward(v, wanted.to[i]!, share)) as [number, number, number],
      pace: toward(now.pace, wanted.pace, share),
      stir: toward(now.stir, wanted.stir, share),
      ear: toward(now.ear, wanted.ear, share),
      orbit: toward(now.orbit, wanted.orbit, share),
      wave: toward(now.wave, wanted.wave, share),
    };
    // Loudness rises at once and falls softly.
    level = toward(level, state.level, 1 - Math.exp(-passed * (state.level > level ? 28 : 9)));
    if (!isStill) clock += passed * now.pace * 2;
    paint(clock, isStill ? 0 : level, now);
    frame = window.requestAnimationFrame(draw);
  };
  frame = window.requestAnimationFrame(draw);

  return {
    set(next) {
      state = next;
    },
    destroy() {
      window.cancelAnimationFrame(frame);
    },
  };
}
