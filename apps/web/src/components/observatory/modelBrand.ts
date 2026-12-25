import { formatModelSlugName } from "@t3tools/shared/model";

export type ModelBrand = "claude" | "openai" | "gemini" | "grok" | "kimi";

const BRANDS: ReadonlyArray<readonly [RegExp, ModelBrand]> = [
  [/^claude\b/i, "claude"],
  [/^(gpt|codex|o\d)\b/i, "openai"],
  [/^gemini\b/i, "gemini"],
  [/^grok\b/i, "grok"],
  [/^(kimi|k\d)/i, "kimi"],
];

/**
 * Who made a model, and its short name. Gateways put their own route before the slug
 * (`pati9r/xai/grok-4.7`), so only the last part counts. An unknown maker stays unnamed.
 */
export function readModel(slug: string): {
  readonly brand: ModelBrand | null;
  readonly name: string;
} {
  const last = slug.slice(slug.lastIndexOf("/") + 1);
  const brand = BRANDS.find(([pattern]) => pattern.test(last))?.[1] ?? null;
  if (brand === "claude") return { brand, name: formatModelSlugName(last).replace(/^Claude /, "") };
  if (brand === "kimi")
    return {
      brand,
      name: `Kimi ${last
        .replace(/^kimi-/i, "")
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")}`,
    };
  return { brand, name: formatModelSlugName(last) };
}
