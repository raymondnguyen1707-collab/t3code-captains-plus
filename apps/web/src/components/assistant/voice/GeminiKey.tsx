/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useEffect, useState } from "react";

import { Button } from "../../ui/button";
import { forgetGeminiKey, readGeminiKey, saveGeminiKey } from "../../companion/companion";
import { changeGeminiKey, useGemini } from "./useVoiceSession";

const reasonOf = (error: unknown) => {
  const cause = error instanceof Error ? (error.cause as { error?: unknown } | null) : null;
  return cause?.error === "key"
    ? "Google không nhận khóa này. Anh kiểm tra lại ạ."
    : cause?.error === "offline"
      ? "Em chưa gọi được Google. Anh kiểm tra mạng ạ."
      : "Em chưa lưu được. App phụ cần bản mới nhất ạ.";
};

/** Whoever has a Gemini key can have Gemini listen. The key goes to the helper app and is not shown again. */
export function GeminiKey() {
  const { hasKey, problem } = useGemini();
  const [draft, setDraft] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the key lives in the helper app
  useEffect(() => {
    void readGeminiKey().then(
      (has) => useGemini.setState({ hasKey: has }),
      () => {},
    );
  }, []);

  const change = async (it: Promise<boolean>) => {
    setIsBusy(true);
    setFailure(null);
    try {
      await changeGeminiKey(it);
      setDraft("");
    } catch (error) {
      setFailure(reasonOf(error));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 text-center text-white/65 text-xs">
      {hasKey ? (
        <div className="flex items-center justify-center gap-2">
          <span>
            {problem
              ? `Gemini chưa nghe được, em nghe bằng máy: ${problem}`
              : "Đang nghe bằng Gemini"}
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void change(forgetGeminiKey())}
            className="cursor-pointer rounded-full border border-white/12 bg-white/4 px-2.5 py-1 text-white/85 outline-none hover:bg-white/12 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
          >
            Xóa khóa
          </button>
        </div>
      ) : (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void change(saveGeminiKey(draft));
            }}
            className="flex items-center gap-2 rounded-full border border-white/12 bg-black/40 py-1 pr-1 pl-4 focus-within:border-white/35"
          >
            <input
              type="password"
              autoComplete="off"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              aria-label="Khóa Gemini"
              placeholder="Khóa Gemini, nếu muốn Gemini nghe"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/45"
            />
            <Button type="submit" size="xs" disabled={isBusy || draft.trim() === ""}>
              Lưu
            </Button>
          </form>
          <p>Câu anh nói sẽ gửi tới Google và tính tiền vào khóa này.</p>
        </>
      )}
      {failure ? (
        <p role="alert" className="text-warning">
          {failure}
        </p>
      ) : null}
    </div>
  );
}
