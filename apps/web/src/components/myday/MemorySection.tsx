import type { ReactNode } from "react";

import { requestConfirmDialog } from "../../confirmDialog";
import { change } from "./memoryStore";

export function Section(props: {
  readonly title: string;
  readonly note: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      className="grid gap-3 border-t pt-5 first:border-t-0 first:pt-0"
      aria-label={props.title}
    >
      <div>
        <h2 className="font-semibold">{props.title}</h2>
        <p className="text-muted-foreground text-xs">{props.note}</p>
      </div>
      {props.children}
    </section>
  );
}

export const confirmForget = async (question: string, work: () => Promise<unknown>) => {
  if (await requestConfirmDialog(question, { variant: "destructive" })) await change(work);
};
