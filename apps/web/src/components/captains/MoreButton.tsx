/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { EllipsisIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { Menu, MenuItem, MenuPopup, MenuShortcut, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export interface MoreItem {
  readonly key: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly shortcut?: string | undefined;
  readonly isOpen: boolean;
  readonly isResting?: boolean;
  readonly onOpen: () => void;
}

/** The last button of a full row: a menu of what did not fit. It takes the look of the open one. */
export function MoreButton(props: {
  readonly label: string;
  readonly items: ReadonlyArray<MoreItem>;
}) {
  const open = props.items.find(({ isOpen }) => isOpen);
  return (
    <Menu>
      <SharedTooltipTrigger
        side="bottom"
        label={props.label}
        render={
          <MenuTrigger
            render={
              <button
                type="button"
                aria-label={open ? `${props.label}, đang mở ${open.label}` : props.label}
                className={cn(
                  "flex h-8 min-w-6 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-transparent px-1.5 text-sidebar-muted-foreground text-xs outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-sidebar-row-hover",
                  open &&
                    "border-primary/40 bg-primary/12 text-sidebar-foreground hover:bg-primary/16",
                )}
              />
            }
          >
            {open?.icon ?? <EllipsisIcon aria-hidden className="size-4 shrink-0" />}
            <span className="hidden min-w-0 truncate @min-[20rem]:inline">
              {open?.label ?? "Thêm"}
            </span>
          </MenuTrigger>
        }
      />
      <MenuPopup align="end">
        {props.items.map((item) => (
          <MenuItem
            key={item.key}
            aria-current={item.isOpen ? "page" : undefined}
            onClick={item.onOpen}
          >
            {item.icon}
            <span className={cn(item.isResting && !item.isOpen && "opacity-50")}>{item.label}</span>
            {item.shortcut ? <MenuShortcut>{item.shortcut}</MenuShortcut> : null}
          </MenuItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}
