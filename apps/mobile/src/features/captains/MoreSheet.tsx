/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { NavigationTab } from "../layout/workspace/navigation-tab-order";
import { hourOf } from "./light";
import { Card, Glyph, Light, tap, useLight, Words } from "./parts";
import { useNow } from "./useNow";

const ROWS = [
  ["threads", "Mọi cuộc trò chuyện", "Tìm, ghim, xếp nhóm"],
  ["pullRequests", "Pull request", "Theo project"],
  ["issues", "Issue", "Theo project"],
  ["usage", "Hạn mức model", "Còn bao nhiêu"],
  ["settings", "Cài đặt", "Máy đang nối, giao diện"],
] as const satisfies ReadonlyArray<readonly [NavigationTab | "settings", string, string]>;

/** What the four tabs leave out, one tap away from Agents. */
export function MoreSheet(props: {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onChoose: (tab: NavigationTab | "settings") => void;
}) {
  const now = useNow();
  return (
    <Modal
      visible={props.isOpen}
      transparent
      animationType="slide"
      onRequestClose={props.onClose}
      statusBarTranslucent
    >
      <Light hour={hourOf(now)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng"
          onPress={props.onClose}
          style={StyleSheet.absoluteFill}
        />
        <MoreCard onChoose={props.onChoose} />
      </Light>
    </Modal>
  );
}

export function MoreCard(props: { readonly onChoose: (tab: NavigationTab | "settings") => void }) {
  const { palette } = useLight();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end", padding: 8 }}>
      <Card
        accessibilityViewIsModal
        style={{
          borderRadius: 44,
          padding: 24,
          paddingBottom: Math.max(18, insets.bottom),
          shadowOpacity: 0.28,
          shadowRadius: 40,
        }}
      >
        <Words kind="heading" accessibilityRole="header" style={{ marginBottom: 8 }}>
          Mở thêm
        </Words>
        {ROWS.map(([tab, title, detail]) => (
          <Pressable
            key={tab}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${detail}`}
            onPress={() => {
              tap("selection");
              props.onChoose(tab);
            }}
            style={({ pressed }) => ({
              minHeight: 54,
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              borderTopWidth: 0.5,
              borderColor: palette.line,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Words style={{ flex: 1, fontWeight: "500" }}>{title}</Words>
            <Words kind="small" tone="muted">
              {detail}
            </Words>
            <Glyph name="arrow" size={16} color={palette.muted} />
          </Pressable>
        ))}
      </Card>
    </View>
  );
}
