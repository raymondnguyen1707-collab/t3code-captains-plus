/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { CheckIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, type ReactElement, useState } from "react";

import { randomUUID } from "~/lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { addLink, removeLink, toggleApp } from "./appGroups.logic";
import { useAppGroups } from "./appGroupsStore";
import { disconnect, showMessages } from "./messagesStore";
import { LinkIcon, MessageIcon, AppIcon } from "./ViewIcon";
import { webUrlOf } from "./workspace.logic";

const ROW =
  "flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** The "+" that turns social sites or message apps on and off. */
export function AddApps(props: {
  readonly category: "Social" | "Messaging";
  readonly trigger: ReactElement;
}) {
  const { groups, change } = useAppGroups();
  const apps = groups.flatMap((group) => group.apps);
  const choices = apps.filter((app) =>
    props.category === "Messaging"
      ? app.kind === "messages"
      : app.kind === "app" && app.isPrivate === true,
  );
  const links = apps.filter((app) => app.kind === "link");
  return (
    <Popover>
      <PopoverTrigger render={props.trigger}>
        <PlusIcon className="size-4" />
      </PopoverTrigger>
      <PopoverPopup align="start" className="w-64">
        <div className="flex flex-col gap-0.5">
          {choices.map((app) => (
            <button
              key={app.key}
              type="button"
              aria-pressed={!app.isHidden}
              className={ROW}
              onClick={() => {
                change((state) => toggleApp(state, app.key, app.isExtra === true));
                if (app.kind !== "messages") return;
                if (app.isHidden) showMessages(app.app);
                else disconnect(app.app);
              }}
            >
              {app.kind === "messages" ? (
                <MessageIcon app={app.app} />
              ) : app.kind === "app" ? (
                <AppIcon app={app.app} />
              ) : null}
              <span className="min-w-0 flex-1 truncate">{app.name}</span>
              {app.isHidden ? null : <CheckIcon aria-hidden className="size-4" />}
            </button>
          ))}
          {props.category === "Social"
            ? links.map((link) => (
                <div key={link.key} className="flex items-center gap-2 px-2 py-1 text-sm">
                  <LinkIcon name={link.name} />
                  <span className="min-w-0 flex-1 truncate">{link.name}</span>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Gỡ ${link.name}`}
                    onClick={() => change((state) => removeLink(state, link.id))}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              ))
            : null}
        </div>
        {props.category === "Social" ? (
          <LinkForm onAdd={(name, url) => change((s) => addLink(s, randomUUID(), name, url))} />
        ) : null}
      </PopoverPopup>
    </Popover>
  );
}

function LinkForm(props: { readonly onAdd: (name: string, url: string) => void }) {
  const [address, setAddress] = useState("");
  const [name, setName] = useState("");
  const url = webUrlOf(address);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (url === null) return;
    props.onAdd(name, url);
    setAddress("");
    setName("");
  };
  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-1.5 border-t pt-2">
      <Input
        size="sm"
        aria-label="Link trang muốn thêm"
        placeholder="Dán link trang khác"
        value={address}
        onChange={(event) => setAddress(event.target.value)}
      />
      {address === "" ? null : (
        <>
          <Input
            size="sm"
            aria-label="Tên hiển thị"
            placeholder="Tên hiển thị (không bắt buộc)"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Button size="sm" type="submit" disabled={url === null}>
            Thêm
          </Button>
        </>
      )}
    </form>
  );
}
