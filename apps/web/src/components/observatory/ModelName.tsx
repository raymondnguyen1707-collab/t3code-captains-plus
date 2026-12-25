/* oxlint-disable shadcn/no-arbitrary-values -- Brand marks keep their own colors, like the ones in Icons.tsx. */
import { CpuIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { ClaudeAI, type Icon, OpenAI } from "../Icons";
import { type ModelBrand, readModel } from "./modelBrand";

// Gemini, Grok and Kimi marks from Lobe Icons (MIT).
const Gemini: Icon = ({ className, ...props }) => (
  <svg viewBox="0 0 24 24" {...props} className={cn("fill-[#3186ff]", className)}>
    <path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" />
  </svg>
);
const Grok: Icon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" {...props}>
    <path d="M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815" />
  </svg>
);
const Kimi: Icon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path
      className="fill-[#1783ff]"
      d="M21.846 0a1.923 1.923 0 110 3.846H20.15a.226.226 0 01-.227-.226V1.923C19.923.861 20.784 0 21.846 0z"
    />
    <path d="M11.065 11.199l7.257-7.2c.137-.136.06-.41-.116-.41H14.3a.164.164 0 00-.117.051l-7.82 7.756c-.122.12-.302.013-.302-.179V3.82c0-.127-.083-.23-.185-.23H3.186c-.103 0-.186.103-.186.23V19.77c0 .128.083.23.186.23h2.69c.103 0 .186-.102.186-.23v-3.25c0-.069.025-.135.069-.178l2.424-2.406a.158.158 0 01.205-.023l6.484 4.772a7.677 7.677 0 003.453 1.283c.108.012.2-.095.2-.23v-3.06c0-.117-.07-.212-.164-.227a5.028 5.028 0 01-2.027-.807l-5.613-4.064c-.117-.078-.132-.279-.028-.381z" />
  </svg>
);

const LOGOS: Readonly<Record<ModelBrand, Icon>> = {
  claude: ClaudeAI,
  openai: OpenAI,
  gemini: Gemini,
  grok: Grok,
  kimi: Kimi,
};

/** The maker's logo and the short name, and on request the full slug with its route. */
export function ModelName(props: {
  readonly slug: string;
  readonly hasRoute?: boolean;
  readonly className?: string;
}) {
  const { slug, className } = props;
  const { brand, name } = readModel(slug);
  const Logo = brand ? LOGOS[brand] : CpuIcon;
  return (
    <span
      data-model-brand={brand ?? "unknown"}
      className={cn("flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs", className)}
    >
      <Logo aria-hidden className="size-3 shrink-0" />
      <span className="min-w-0 truncate">
        {props.hasRoute && slug !== name ? `${name} · ${slug}` : name}
      </span>
    </span>
  );
}
