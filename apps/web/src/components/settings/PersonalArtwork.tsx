import { useRef, useState } from "react";
import { T, useGT } from "gt-react";
import { changeArtwork, useArtwork } from "../../personalArtwork";
import { Button } from "../ui/button";

export function PersonalArtwork() {
  const gt = useGT();
  const input = useRef<HTMLInputElement>(null);
  const { busy, urls } = useArtwork();
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const installed = urls.size > 0;
  const apply = async (file: File | null) => {
    setConfirm(false);
    setFailed(false);
    try {
      await changeArtwork(file);
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className="col-span-full flex flex-wrap items-center gap-2 px-3 pb-2">
      <div className="min-w-44 flex-1 text-xs text-muted-foreground" role="status">
        {failed ? (
          <span className="text-destructive">
            <T>Could not save artwork. Check the ZIP contents and storage space.</T>
          </span>
        ) : busy ? (
          gt`Loading artwork…`
        ) : confirm ? (
          gt`Remove your artwork from this device?`
        ) : installed ? (
          gt`4 backgrounds and 64 portraits saved on this device`
        ) : (
          gt`Use your own backgrounds and portraits. Your ZIP stays on this device.`
        )}
      </div>
      <input
        hidden
        ref={input}
        type="file"
        accept=".zip,application/zip"
        aria-label={gt`Personal artwork ZIP`}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void apply(file);
        }}
      />
      {confirm ? (
        <>
          <Button type="button" size="sm" variant="outline" onClick={() => setConfirm(false)}>
            <T>Cancel</T>
          </Button>
          <Button type="button" size="sm" variant="destructive" onClick={() => void apply(null)}>
            <T>Remove artwork</T>
          </Button>
        </>
      ) : (
        <>
          {installed ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setFailed(false);
                setConfirm(true);
              }}
            >
              <T>Remove</T>
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            {installed ? gt`Replace artwork ZIP` : gt`Import artwork ZIP`}
          </Button>
        </>
      )}
    </div>
  );
}
