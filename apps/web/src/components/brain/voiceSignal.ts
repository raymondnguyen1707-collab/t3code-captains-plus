export type VoicePhase = "off" | "idle" | "listening" | "busy" | "thinking" | "speaking";

/** What the voice does now. The scene reads it on every frame, so it stays outside React. */
export const voiceSignal: { phase: VoicePhase; level: number } = {
  phase: "off",
  level: 0,
};
