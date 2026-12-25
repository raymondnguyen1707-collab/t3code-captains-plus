import type { ProjectIconColor } from "@t3tools/contracts";
import { useGT } from "gt-react";

import type { CaptainLook } from "./captains.logic";
import { PixelAvatar, spriteFor } from "./PixelAvatar";
import { LOOK_COLORS, SPRITES } from "./sprites";

/** Colors in the order they are offered. Gray is last. */
export const LOOK_CHOICES = Object.entries(LOOK_COLORS) as ReadonlyArray<
  [ProjectIconColor, string]
>;

/** Chooses the character and color of a captain or of a thread's bot. */
export function LookPicker(props: { look: CaptainLook; onChange: (look: CaptainLook) => void }) {
  const gt = useGT();
  const { look, onChange } = props;
  const chosen = spriteFor(look.name);
  return (
    <div className="flex items-center gap-4">
      <PixelAvatar look={look} className="size-18" />
      <div className="grid min-w-0 gap-2.5">
        <div role="group" aria-label={gt`Character`} className="flex flex-wrap gap-0.5">
          {SPRITES.map(({ icon, label }) => (
            <button
              key={icon}
              type="button"
              aria-label={label}
              aria-pressed={chosen === icon}
              onClick={() => onChange({ ...look, name: icon })}
              className="cursor-pointer rounded-md p-1 hover:bg-accent aria-pressed:bg-accent"
            >
              <PixelAvatar look={{ name: icon, color: look.color }} className="size-6" />
            </button>
          ))}
        </div>
        <div role="group" aria-label={gt`Color`} className="flex flex-wrap gap-1 px-1">
          {LOOK_CHOICES.map(([color, hex]) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={look.color === color}
              onClick={() => onChange({ ...look, color })}
              className="group/swatch size-4.5 cursor-pointer rounded-full border border-transparent p-0.5 aria-pressed:border-foreground"
            >
              <span className="block size-full rounded-full" style={{ backgroundColor: hex }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
