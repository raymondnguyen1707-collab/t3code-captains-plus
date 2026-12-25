/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { KINDS, suggestNotes } from "@t3tools/shared/brainNotes";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated";

import { agoText } from "./agents.logic";
import { MOTION } from "./light";
import { excerptOf, savedText } from "./note.logic";
import { Action, Card, Glass, Glyph, tap, useLight, Words } from "./parts";
import { BrainCloud } from "./Scene";
import { Screen } from "./Screen";
import { type OpenBrain, useBrain, useNoteText } from "./useBrain";
import { useNow } from "./useNow";
import { MacAway, useMac } from "./MacAway";

/** In the order of KINDS: name, color at night, color by day. */
const LOBES = [
  ["Dự án", "#4f9dff", "#1f6fd6"],
  ["Lĩnh vực", "#46d391", "#138a55"],
  ["Kiến thức", "#f5b83d", "#b27808"],
  ["Quyết định", "#f2566d", "#c9304a"],
  ["Skill", "#ad7bff", "#7a48d6"],
  ["Agent", "#3fe0e6", "#0b8b93"],
  ["Hộp thư", "#ff93dc", "#c04a9b"],
  ["Lưu trữ", "#7d8aa3", "#7d8aa3"],
] as const;
/** The five lobes that hold nearly every note. */
const CHIPS = 5;
const count = (value: number) => value.toLocaleString("vi-VN");

export function BrainScreen() {
  const now = useNow();
  const open = useBrain();
  const mac = useMac();
  if (open.state !== "open" && open.state !== "reading" && mac.isAway)
    return (
      <Screen now={now} isScrolling>
        <MacAway onRetry={mac.retry} />
      </Screen>
    );
  if (open.state !== "open")
    return (
      <Screen
        now={now}
        title="Brain"
        {...(open.state === "reading"
          ? {}
          : {
              detail:
                open.state === "loading"
                  ? "Đang lấy từ máy Mac"
                  : "Máy Mac chưa gửi Brain. Khi T3 Companion chạy, em hiện ngay ạ.",
            })}
      >
        {null}
      </Screen>
    );
  return <Cloud open={open} now={now} mac={mac} />;
}

function Cloud(props: {
  readonly open: OpenBrain;
  readonly now: Date;
  readonly mac: ReturnType<typeof useMac>;
}) {
  const { open, now, mac } = props;
  const { brain, positions, drawn } = open;
  const [lobe, setLobe] = useState(-1);
  // By path: a newer Brain numbers its notes anew.
  const [path, setPath] = useState<string | null>(null);
  const note = path === null ? undefined : brain.byPath.get(path);
  const [query, setQuery] = useState("");
  const kinds = useMemo(
    () => brain.notes.map(({ kind }) => KINDS.findIndex((one) => one.kind === kind)),
    [brain],
  );
  const inLobe = lobe < 0 ? 0 : kinds.filter((kind) => kind === lobe).length;
  const show = (index: number | null) => {
    tap("light");
    setPath(index === null ? null : brain.notes[index]!.path);
    if (index !== null) setLobe(kinds[index]!);
  };
  const counted =
    lobe < 0
      ? `${count(brain.notes.length)} note, ${count(brain.links.length / 2)} liên kết`
      : `${count(inLobe)} note`;
  const isLatest = open.isLive && !mac.isAway;
  const savedAt = open.savedAt === null ? null : new Date(open.savedAt);
  return (
    <Screen
      now={now}
      title={lobe < 0 ? "Brain" : LOBES[lobe]![0]}
      detail={isLatest ? counted : `${counted}\n${savedText(savedAt, now, mac.isAway)}`}
      trailing={mac.isAway ? <Action label="Thử nối lại" onPress={mac.retry} /> : null}
      backdrop={
        <Points
          positions={positions}
          kinds={kinds}
          links={drawn}
          lobe={lobe}
          onSelect={(index) => show(index)}
        />
      }
    >
      <View pointerEvents="box-none" style={{ flex: 1, justifyContent: "flex-end", gap: 10 }}>
        {note !== undefined ? (
          <Animated.View
            key={note}
            entering={SlideInDown.duration(MOTION.move)}
            exiting={SlideOutDown.duration(MOTION.flip)}
          >
            <NoteCard open={open} index={note} now={now} isAway={mac.isAway} onOpen={show} />
          </Animated.View>
        ) : (
          <>
            {query.trim() === "" ? (
              <Lobes
                lobe={lobe}
                onChange={(next) => {
                  tap("medium");
                  setLobe(next);
                }}
              />
            ) : (
              <Found
                notes={suggestNotes(brain, query, 5).map(({ path, title }) => ({
                  title,
                  index: brain.byPath.get(path)!,
                }))}
                onOpen={show}
              />
            )}
            <Finder query={query} onChange={setQuery} />
          </>
        )}
      </View>
    </Screen>
  );
}

function Points(props: {
  readonly positions: ReadonlyArray<number>;
  readonly kinds: ReadonlyArray<number>;
  readonly links: ReadonlyArray<number>;
  readonly lobe: number;
  readonly onSelect: (index: number) => void;
}) {
  const { palette } = useLight();
  const { positions, kinds, links } = props;
  const brain = useMemo(
    () => ({
      positions: positions.map((value) => value / 1000),
      kinds,
      links,
      colors: LOBES.map(([, night, day]) => (palette.isNight ? night : day)),
    }),
    [positions, kinds, links, palette.isNight],
  );
  return (
    <BrainCloud
      accessibilityLabel="Brain dạng 3D. Dùng ô tìm để nghe từng note."
      brain={brain}
      isNight={palette.isNight}
      lobe={props.lobe}
      onSelect={({ nativeEvent }) => props.onSelect(nativeEvent.index)}
      style={StyleSheet.absoluteFill}
    />
  );
}

export function Lobes(props: { readonly lobe: number; readonly onChange: (lobe: number) => void }) {
  const { palette } = useLight();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, justifyContent: "center" }}>
      {LOBES.slice(0, CHIPS).map(([name, night, day], index) => {
        const isOn = index === props.lobe;
        return (
          <Pressable
            key={name}
            accessibilityRole="button"
            accessibilityState={{ selected: isOn }}
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => props.onChange(isOn ? -1 : index)}
            style={{
              height: 38,
              borderRadius: 19,
              paddingHorizontal: 14,
              flexDirection: "row",
              alignItems: "center",
              gap: 7,
              backgroundColor: isOn ? palette.ink : palette.card,
            }}
          >
            <View
              style={{
                width: 9,
                height: 9,
                borderRadius: 5,
                backgroundColor: palette.isNight ? night : day,
              }}
            />
            <Words kind="small" tone={isOn ? "inverse" : "ink"} style={{ fontWeight: "600" }}>
              {name}
            </Words>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Finder(props: {
  readonly query: string;
  readonly onChange: (query: string) => void;
}) {
  const { palette } = useLight();
  return (
    <Glass
      style={{
        height: 50,
        borderRadius: 25,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 18,
      }}
    >
      <Glyph name="search" size={20} color={palette.muted} />
      <TextInput
        accessibilityLabel="Tìm note trong Brain"
        placeholder="Tìm trong Brain"
        placeholderTextColor={palette.muted}
        value={props.query}
        onChangeText={props.onChange}
        clearButtonMode="while-editing"
        returnKeyType="search"
        style={{ flex: 1, height: 50, fontSize: 16, color: palette.ink }}
      />
    </Glass>
  );
}

function Found(props: {
  readonly notes: ReadonlyArray<{ readonly title: string; readonly index: number }>;
  readonly onOpen: (index: number) => void;
}) {
  return (
    <Animated.View entering={FadeIn.duration(MOTION.snap)} exiting={FadeOut.duration(MOTION.snap)}>
      <Card style={{ paddingVertical: 6 }}>
        {props.notes.length === 0 ? (
          <Words tone="muted" style={{ paddingVertical: 12 }}>
            Không có note nào khớp tên này.
          </Words>
        ) : (
          props.notes.map(({ title, index }) => (
            <NoteLink key={index} title={title} onPress={() => props.onOpen(index)} />
          ))
        )}
      </Card>
    </Animated.View>
  );
}

function NoteLink(props: { readonly title: string; readonly onPress: () => void }) {
  const { palette } = useLight();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      style={({ pressed }) => ({
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Words numberOfLines={1} style={{ flex: 1 }}>
        {props.title}
      </Words>
      <Glyph name="arrow" size={18} color={palette.muted} />
    </Pressable>
  );
}

const NEIGHBORS = 6;
function NoteCard(props: {
  readonly open: OpenBrain;
  readonly index: number;
  readonly now: Date;
  readonly isAway: boolean;
  readonly onOpen: (index: number | null) => void;
}) {
  const { open, index, now, isAway, onOpen } = props;
  const { brain } = open;
  const { path, title, modified } = brain.notes[index]!;
  const text = useNoteText(open, path);
  const near = [...new Set([...brain.from[index]!, ...brain.to[index]!])]
    .filter((other) => other !== index)
    .sort((a, b) => brain.degrees[b]! - brain.degrees[a]!)
    .slice(0, NEIGHBORS);
  const changed = agoText(new Date(modified * 1000).toISOString(), now);
  return (
    <Card style={{ height: 380, padding: 22, borderRadius: 34 }}>
      <Words kind="heading" numberOfLines={2}>
        {title}
      </Words>
      <Words kind="small" tone="muted" style={{ marginTop: 4, marginBottom: 12 }}>
        {`Sửa ${changed}, ${count(brain.degrees[index]!)} liên kết`}
      </Words>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <Words tone={text ? "ink" : "muted"}>
          {typeof text === "string"
            ? excerptOf(text)
            : isAway
              ? "Nội dung note nằm trên máy Mac. Nối lại là em mở được ạ."
              : text === undefined
                ? "Đang mở note"
                : "Chưa đọc được note này từ máy Mac."}
        </Words>
        {near.length > 0 ? (
          <Words kind="small" style={{ fontWeight: "600", marginTop: 16 }}>
            Nối tới
          </Words>
        ) : null}
        {near.map((other) => (
          <NoteLink key={other} title={brain.notes[other]!.title} onPress={() => onOpen(other)} />
        ))}
      </ScrollView>
      <Action label="Đóng" onPress={() => onOpen(null)} style={{ marginTop: 12, minHeight: 44 }} />
    </Card>
  );
}
