import { layoutBrain, type LayoutInput } from "./brainLayout";

self.addEventListener("message", ({ data }: MessageEvent<LayoutInput>) => {
  const positions = layoutBrain(data);
  self.postMessage(positions, { transfer: [positions.buffer] });
});
