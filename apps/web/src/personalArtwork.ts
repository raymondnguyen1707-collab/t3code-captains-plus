import { create } from "zustand";
import { PORTRAITS } from "@t3tools/shared/threadSprites";

const themes = ["doom", "jarvis", "incursion", "wakanda"];
const backgrounds = themes.flatMap((id) => [id, id + "-thumb"]);
const limit = 32 * 1024 * 1024;
const store = "artwork";
type Pack = Map<string, Blob>;
export const useArtwork = create<{ urls: Map<string, string>; busy: boolean }>(() => ({
  urls: new Map(),
  busy: true,
}));

async function access(change?: Pack | null): Promise<Pack | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("t3code:personal-artwork", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  try {
    return await new Promise<Pack | undefined>((resolve, reject) => {
      const tx = db.transaction(store, change === undefined ? "readonly" : "readwrite");
      const data = tx.objectStore(store);
      const read = change === undefined ? data.get("current") : undefined;
      if (change === null) data.delete("current");
      else if (change) data.put(change, "current");
      tx.oncomplete = () => resolve(read?.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

function display(pack?: Pack) {
  const old = useArtwork.getState().urls;
  const urls = new Map<string, string>();
  pack?.forEach((blob, path) => urls.set(path, URL.createObjectURL(blob)));
  for (const id of backgrounds) {
    const url = urls.get(id + ".webp");
    document.documentElement.style.setProperty("--personal-" + id, url ? `url("${url}")` : null);
  }
  useArtwork.setState({ urls });
  old.forEach((url) => URL.revokeObjectURL(url));
}

async function decode(file: File) {
  if (file.size > limit) throw new Error("Archive too large");
  const { boundedZip } = await import("@t3tools/client-runtime/zip/bounded-zip");
  const entries = await boundedZip(await file.arrayBuffer(), 8 * 1024 * 1024, {
    maxEntries: 80,
    maxFileBytes: limit,
    totalLimit: limit,
  });
  const pack: Pack = new Map();
  async function add(path: string, width: number, height: number) {
    const bytes = entries.get(path)?.bytes;
    if (
      !bytes ||
      String.fromCharCode(...bytes.subarray(0, 4)) !== "RIFF" ||
      String.fromCharCode(...bytes.subarray(8, 12)) !== "WEBP" ||
      (String.fromCharCode(...bytes.subarray(12, 16)) === "VP8X" && ((bytes[20] ?? 0) & 2) !== 0)
    )
      throw new Error("Expected a static WebP");
    const blob = new Blob([bytes], { type: "image/webp" });
    const image = await createImageBitmap(blob);
    try {
      if (image.width !== width || image.height !== height)
        throw new Error("Unexpected image dimensions");
    } finally {
      image.close();
    }
    pack.set(path, blob);
  }
  for (const id of themes) {
    await add(id + ".webp", 3840, 2160);
    await add(id + "-thumb.webp", 640, 360);
  }
  for (const { icon } of PORTRAITS) await add("portraits/" + icon + ".webp", 192, 192);
  return pack;
}

export async function changeArtwork(file: File | null) {
  if (useArtwork.getState().busy) return;
  useArtwork.setState({ busy: true });
  try {
    const pack = file ? await decode(file) : null;
    await access(pack);
    display(pack ?? undefined);
  } finally {
    useArtwork.setState({ busy: false });
  }
}

export async function restoreArtwork() {
  try {
    display(await access());
  } catch {
    /* Storage is optional on ephemeral profiles. */
  } finally {
    useArtwork.setState({ busy: false });
  }
}
