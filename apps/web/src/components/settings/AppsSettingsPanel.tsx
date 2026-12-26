/* oxlint-disable t3code/no-untranslated-copy -- This page belongs to a personal fork and is Vietnamese by design. */
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { AppWindowIcon, GripVerticalIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { appWindowsSupported, openAppWindow } from "~/appWindow";
import { cn, randomUUID } from "~/lib/utils";
import {
  addGroup,
  type AppGroups,
  removeGroup,
  renameGroup,
  toggleApp,
} from "../workspace/appGroups.logic";
import { AppGroupsDnd, groupDragId, useSortablePart } from "../workspace/AppGroupsDnd";
import { type ShownGroup, useAppGroups } from "../workspace/appGroupsStore";
import { GroupedAppIcon } from "../workspace/AppShortcuts";
import { Button } from "../ui/button";
import { DraftInput } from "../ui/draft-input";
import { Switch } from "../ui/switch";
import {
  SettingResetButton,
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "./settingsLayout";

type Change = (next: (state: AppGroups) => AppGroups) => void;

const HANDLE =
  "flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

export function AppsSettingsPanel() {
  const { groups, isDefault, change, reset } = useAppGroups();
  return (
    <SettingsPageContainer>
      <SettingsSection
        id="app-groups"
        title="Nhóm app"
        description="Kéo để đổi thứ tự hoặc chuyển app sang nhóm khác. App nhắn tin nằm ở thanh trên cùng, app khác ở sidebar. App đã tắt chỉ ẩn khỏi hai chỗ này."
        titleAction={
          isDefault ? null : (
            <SettingResetButton ariaLabel="Đặt lại nhóm app" tooltip="Đặt lại" onClick={reset} />
          )
        }
        headerAction={
          <Button
            size="sm"
            variant="outline"
            onClick={() => change((state) => addGroup(state, randomUUID(), "Nhóm mới"))}
          >
            <PlusIcon />
            Thêm nhóm
          </Button>
        }
      >
        <AppGroupsDnd
          change={change}
          renderDragged={(dragged) => (
            <span className="rounded-md bg-popover px-3 py-2 text-sm shadow-md">
              {"group" in dragged
                ? groups.find(({ id }) => id === dragged.group)?.name
                : groups.flatMap(({ apps }) => apps).find(({ key }) => key === dragged.app)?.name}
            </span>
          )}
        >
          <SortableContext
            items={groups.map(({ id }) => groupDragId(id))}
            strategy={verticalListSortingStrategy}
          >
            {groups.map((group) => (
              <GroupEditor
                key={group.id}
                group={group}
                canRemove={groups.length > 1}
                change={change}
              />
            ))}
          </SortableContext>
        </AppGroupsDnd>
      </SettingsSection>
      {appWindowsSupported ? (
        <SettingsSection id="app-windows" title="Cửa sổ">
          <SettingsRow
            title="Nhiều cửa sổ"
            description="Mỗi cửa sổ có Workspace, panel và thread riêng. Agent, bản nháp và cài đặt dùng chung. Cửa sổ còn mở lúc thoát sẽ mở lại lần sau."
            control={
              <Button size="sm" variant="outline" onClick={() => void openAppWindow()}>
                <AppWindowIcon />
                Mở cửa sổ mới
              </Button>
            }
          />
        </SettingsSection>
      ) : null}
    </SettingsPageContainer>
  );
}

function GroupEditor(props: {
  readonly group: ShownGroup;
  readonly canRemove: boolean;
  readonly change: Change;
}) {
  const { group, change } = props;
  const { ref, handle, style, isDragging, isTarget } = useSortablePart(groupDragId(group.id));
  return (
    <div
      ref={ref}
      style={style}
      className={cn("px-3 py-2", isDragging && "opacity-40", isTarget && "bg-accent")}
    >
      <div className="flex items-center gap-2">
        <button type="button" {...handle} aria-label={`Kéo nhóm ${group.name}`} className={HANDLE}>
          <GripVerticalIcon className="size-4" />
        </button>
        <DraftInput
          size="sm"
          className="max-w-60"
          aria-label={`Tên nhóm ${group.name}`}
          value={group.name}
          onCommit={(name) => change((state) => renameGroup(state, group.id, name))}
        />
        <span className="flex-1" />
        <Button
          size="icon-sm"
          variant="ghost"
          disabled={!props.canRemove}
          aria-label={`Xóa nhóm ${group.name}, giữ lại app`}
          onClick={() => change((state) => removeGroup(state, group.id))}
        >
          <Trash2Icon />
        </Button>
      </div>
      <SortableContext
        items={group.apps.map(({ key }) => key)}
        strategy={verticalListSortingStrategy}
      >
        {group.apps.length === 0 ? (
          <p className="ps-9 pt-1 text-muted-foreground text-sm">Kéo app vào đây.</p>
        ) : (
          <ul className="ps-7">
            {group.apps.map((app) => (
              <AppRow key={app.key} app={app} change={change} />
            ))}
          </ul>
        )}
      </SortableContext>
    </div>
  );
}

function AppRow({ app, change }: { app: ShownGroup["apps"][number]; change: Change }) {
  const { ref, handle, style, isDragging } = useSortablePart(app.key);
  return (
    <li
      ref={ref}
      style={style}
      className={cn("flex h-9 items-center gap-2", isDragging && "opacity-40")}
    >
      <button type="button" {...handle} aria-label={`Kéo ${app.name}`} className={HANDLE}>
        <GripVerticalIcon className="size-4" />
      </button>
      <GroupedAppIcon app={app} className={cn(app.isHidden && "opacity-50 grayscale")} />
      <span
        className={cn("min-w-0 flex-1 truncate text-sm", app.isHidden && "text-muted-foreground")}
      >
        {app.name}
      </span>
      <Switch
        size="sm"
        aria-label={`Hiện ${app.name}`}
        checked={!app.isHidden}
        onCheckedChange={() => change((state) => toggleApp(state, app.key, app.isExtra === true))}
      />
    </li>
  );
}
