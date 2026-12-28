/* oxlint-disable t3code/no-untranslated-copy -- This dialog belongs to a personal fork and is Vietnamese by design. */
import { useState } from "react";

import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import type { CaptainLook } from "./captains.logic";
import { portraitByIcon } from "./portraits";
import { LookPicker } from "./LookPicker";
import { lookFor } from "./threadBot.logic";

/** Chooses a thread's bot. Without a choice, the thread's id decides. */
export function BotDialog(props: {
  readonly threadId: string;
  readonly title: string;
  readonly chosen: CaptainLook | undefined;
  readonly onChoose: (look: CaptainLook | null) => void;
  readonly onClose: () => void;
}) {
  const [look, setLook] = useState(
    props.chosen && portraitByIcon.has(props.chosen.name) ? props.chosen : lookFor(props.threadId),
  );
  const choose = (next: CaptainLook | null) => {
    props.onChoose(next);
    props.onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogPopup className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Chọn bot cho thread</DialogTitle>
          <DialogDescription>{props.title}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <LookPicker look={look} onChange={setLook} />
        </DialogPanel>
        <DialogFooter>
          {props.chosen ? (
            <Button type="button" variant="ghost" onClick={() => choose(null)}>
              Về bot tự động
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={props.onClose}>
            Hủy
          </Button>
          <Button type="button" onClick={() => choose(look)}>
            Lưu
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
