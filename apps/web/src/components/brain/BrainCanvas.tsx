/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { HomeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "../ui/button";
import { type Brain } from "./brain.logic";
import type { LayoutInput } from "./brainLayout";
import { BrainScene } from "./BrainScene";
import { openNote, useBrain } from "./brainStore";

function placeNotes(brain: Brain, onPlaced: (places: Float32Array<ArrayBuffer>) => void) {
  const worker = new Worker(new URL("./brainLayout.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.addEventListener("message", ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => {
    onPlaced(data);
    worker.terminate();
  });
  const input: LayoutInput = {
    kinds: brain.notes.map(({ kind }) => kind),
    groups: brain.notes.map(({ group }) => group),
    degrees: brain.degrees,
    links: brain.links,
  };
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker has no origin to name
  worker.postMessage(input);
  return () => worker.terminate();
}

/** The brain in 3D. Drag turns it, the wheel zooms, a click on a note opens it. */
export function BrainCanvas(props: { readonly onCore: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<BrainScene | null>(null);
  const [isPlain, setIsPlain] = useState(false);
  const [isPlaced, setIsPlaced] = useState(false);
  const brain = useBrain((state) => state.brain);
  const hidden = useBrain((state) => state.hidden);
  const selected = useBrain((state) => state.selected);
  const found = useBrain((state) => state.found);
  const lit = useBrain((state) => state.lit);
  const { onCore } = props;
  const core = useRef(onCore);
  const placed = useRef<{ shape: string; places: Float32Array<ArrayBuffer> } | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the scene keeps one listener, which calls the newest handler
  useEffect(() => {
    core.current = onCore;
  }, [onCore]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- owns the WebGL scene for as long as the canvas is mounted
  useEffect(() => {
    let made: BrainScene;
    try {
      made = new BrainScene(host.current!, canvas.current!, labels.current!, {
        onPick: (path) => void openNote(path),
        onCore: () => core.current(),
      });
    } catch {
      // oxlint-disable-next-line react/set-state-in-effect -- only the attempt tells whether this window can draw in 3D
      setIsPlain(true);
      return;
    }
    setScene(made);
    return () => made.dispose();
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a worker places the notes, then the scene draws them
  useEffect(() => {
    if (!scene || !brain) return;
    // Agents edit notes all day. Only new notes or links move anything.
    const shape = `${brain.notes.map(({ path }) => path).join("\n")}\n${brain.links.join()}`;
    if (placed.current?.shape === shape) return scene.setBrain(brain, placed.current.places);
    return placeNotes(brain, (places) => {
      placed.current = { shape, places };
      scene.setBrain(brain, places);
      setIsPlaced(true);
    });
  }, [scene, brain]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the scene what to stress
  useEffect(() => {
    scene?.setView({
      hidden,
      selected,
      lit,
      found: found && new Set(found.hits.map(({ path }) => path)),
    });
  }, [scene, hidden, selected, lit, found]);

  return (
    <div
      ref={host}
      // Light adds up on a dark ground only, so this stays dark in every theme.
      style={{ background: "radial-gradient(ellipse at center, #0d1630, #070b18 55%, #03050b)" }}
      className="dark relative min-w-0 flex-1 overflow-hidden text-white"
    >
      <canvas
        ref={canvas}
        className="absolute inset-0 size-full touch-none outline-none"
        aria-label="Bản đồ 3D của Brain. Danh sách bên trái có đủ các note này."
        role="img"
      />
      <div
        ref={labels}
        className="pointer-events-none absolute inset-0 overflow-hidden *:pointer-events-auto"
      />
      {isPlain || !isPlaced ? (
        <p className="absolute inset-x-0 top-1/2 text-center text-sm text-white/70" role="status">
          {isPlain
            ? "Cửa sổ này không vẽ được 3D. Anh vẫn tìm, đọc và sửa note ở hai bên."
            : "Đang dựng Brain…"}
        </p>
      ) : null}
      <div className="absolute right-3 bottom-3 z-1 flex gap-1">
        <Button
          size="icon-sm"
          variant="outline"
          aria-label="Phóng to"
          onClick={() => scene?.zoom(0.7)}
        >
          <PlusIcon />
        </Button>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label="Thu nhỏ"
          onClick={() => scene?.zoom(1.4)}
        >
          <MinusIcon />
        </Button>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label="Về toàn cảnh"
          onClick={() => scene?.home()}
        >
          <HomeIcon />
        </Button>
      </div>
    </div>
  );
}
