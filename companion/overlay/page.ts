import { createOrb, ORB_TINTS, type OrbPhase } from "./orb";

const LABELS: Record<OrbPhase, string> = {
  off: "",
  opening: "Đang mở micro",
  listening: "Đang nghe",
  hearing: "Đang nghe anh nói",
  transcribing: "Đang chép lời",
  thinking: "Đang suy nghĩ",
  speaking: "Đang trả lời",
  muted: "Đã tắt micro",
};

const find = (id: string) => document.getElementById(id)!;
const orb = createOrb(find("orb") as HTMLCanvasElement);

Object.assign(window, {
  voice(state: { phase: OrbPhase; level: number; caption: string; isActing: boolean }) {
    orb.set(state);
    document.body.className = state.isActing ? "acting" : "";
    const label = find("label");
    label.textContent = LABELS[state.phase] ?? "";
    label.style.color = ORB_TINTS[state.phase] ?? "#fff";
    find("caption").textContent = state.caption;
  },
});
