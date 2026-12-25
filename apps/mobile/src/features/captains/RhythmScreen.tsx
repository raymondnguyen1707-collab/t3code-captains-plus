/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useIsFocused } from "@react-navigation/native";
import { clockText, lengthText } from "@t3tools/shared/dayPlan";
import type { Change } from "@t3tools/shared/phoneHabits";
import { useWindowDimensions, View } from "react-native";

import * as Dialog from "../../components/ui/Dialog";
import { RefreshControl } from "../../components/ui/RefreshControl";
import { type Today, useToday } from "../today/useToday";
import { HourRing } from "./HourRing";
import { Action, Card, useLight, Words } from "./parts";
import { hoursOf, isWorse, placesOf } from "./rhythm.logic";
import { ASSISTANT, Bot } from "./Scene";
import { Screen } from "./Screen";

const minutesText = (seconds: number) => lengthText(Math.round(seconds / 60));
const hourText = (minutes: number) => clockText(minutes % (24 * 60));

export function RhythmScreen() {
  const today = useToday(useIsFocused());
  const { width } = useWindowDimensions();
  const { status, days, answers } = today.phone;
  const own = days.find(({ day }) => day === today.day);
  const isReady = status === "ready" || own !== undefined;
  return (
    <Screen
      now={today.now}
      title={
        !isReady
          ? "Nhịp"
          : own
            ? `${minutesText(own.totalSeconds)} trên iPhone`
            : "Chưa có số liệu hôm nay"
      }
      detail={isReady ? "Cung đậm là giờ làm sâu. Rê ngón tay để xem từng giờ." : ""}
      isScrolling
      refreshControl={<RefreshControl refreshing={false} onRefresh={today.refresh} />}
    >
      {isReady ? (
        <>
          <HourRing hours={hoursOf(own, answers)} entries={today.entries} width={width - 32} />
          <Question today={today} />
          <Changes changes={today.phone.changes} />
        </>
      ) : (
        <Permission today={today} />
      )}
    </Screen>
  );
}

const ANSWERS = [
  { label: "Công việc", kind: "work" },
  { label: "Giải trí", kind: "distraction" },
  { label: "Kệ nó", kind: "neutral" },
] as const;

function Question({ today }: { readonly today: Today }) {
  const { question, answer } = today.phone;
  const app = question?.app;
  if (!question || !app) return null;
  return (
    <Card style={{ gap: 14, marginTop: 8 }}>
      <Words kind="heading" style={{ fontSize: 19 }}>
        {`Ba ngày nay anh dùng ${app.name} ${minutesText(question.secondsNow)} mỗi ngày${question.kind === "focus" ? " trong giờ làm sâu" : ""}. Để làm gì ạ?`}
      </Words>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {ANSWERS.map(({ label, kind }) => (
          <Action
            key={kind}
            label={label}
            style={{ flex: 1, paddingHorizontal: 6 }}
            onPress={() =>
              void answer(app.id, kind, label).then((isSaved) => {
                if (!isSaved) Dialog.alert("Chưa lưu được", "Anh thử lại giúp em ạ.");
              })
            }
          />
        ))}
      </View>
    </Card>
  );
}

function changeText(change: Change): { readonly title: string; readonly detail: string } {
  if (change.kind === "late")
    return {
      title: `Dùng máy tới khoảng ${hourText(change.minutesNow)}`,
      detail: `Trước đó thường dừng khoảng ${hourText(change.minutesUsual)}`,
    };
  const what = change.app?.name ?? "Cả máy";
  const usual = change.secondsUsual < 60 ? "gần như không có" : minutesText(change.secondsUsual);
  return {
    title:
      change.kind === "focus"
        ? `${what} trong giờ làm sâu`
        : `${what} ${isWorse(change) ? "nhiều hơn" : "ít hơn"}`,
    detail: `${minutesText(change.secondsNow)} mỗi ngày, trước là ${usual}`,
  };
}

function Changes({ changes }: { readonly changes: ReadonlyArray<Change> }) {
  if (changes.length === 0)
    return (
      <Words tone="muted" style={{ marginTop: 26, paddingHorizontal: 8 }}>
        Chưa thấy gì khác thường lệ. Em so ba ngày gần nhất với hai tuần trước đó ạ.
      </Words>
    );
  return (
    <View style={{ marginTop: 26, paddingHorizontal: 8 }}>
      <Words kind="heading" accessibilityRole="header">
        Khác với thường lệ
      </Words>
      {changes.slice(0, 3).map((change) => (
        <ChangeRow key={changeText(change).title} change={change} />
      ))}
      <Words kind="small" tone="muted" style={{ marginTop: 14 }}>
        Chấm đặc là ba ngày nay, vòng rỗng là hai tuần trước đó.
      </Words>
    </View>
  );
}

export function ChangeRow({ change }: { readonly change: Change }) {
  const { palette } = useLight();
  const { title, detail } = changeText(change);
  const { now, usual } = placesOf(change);
  const color = isWorse(change) ? palette.sun : palette.ink;
  return (
    <View style={{ paddingVertical: 16, borderBottomWidth: 0.5, borderColor: palette.line }}>
      <Words kind="strong" style={{ fontSize: 18 }}>
        {title}
      </Words>
      <Words kind="small" tone="muted" style={{ marginTop: 3 }}>
        {detail}
      </Words>
      <View style={{ height: 16, marginTop: 12, marginRight: 16, justifyContent: "center" }}>
        <View style={{ height: 2, marginRight: -16, backgroundColor: palette.fill }} />
        <View
          style={{
            position: "absolute",
            left: `${Math.min(now, usual) * 100}%`,
            width: `${Math.abs(now - usual) * 100}%`,
            marginLeft: 8,
            height: 4,
            borderRadius: 2,
            backgroundColor: color,
          }}
        />
        <View
          style={{
            position: "absolute",
            left: `${usual * 100}%`,
            marginLeft: 3,
            width: 10,
            height: 10,
            borderRadius: 5,
            borderWidth: 2,
            borderColor: palette.muted,
            backgroundColor: palette.bg,
          }}
        />
        <View
          style={{
            position: "absolute",
            left: `${now * 100}%`,
            width: 16,
            height: 16,
            borderRadius: 8,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
}

function Permission({ today }: { readonly today: Today }) {
  const { hour } = useLight();
  const { status, ask } = today.phone;
  const words = {
    ask: "Để em thấy anh dùng điện thoại thế nào.",
    denied: "iOS đang chặn quyền Thời gian sử dụng.",
    unsupported: "Bản app này chưa đọc được Thời gian sử dụng.",
  };
  return (
    <View style={{ paddingHorizontal: 8 }}>
      <Bot
        bot={ASSISTANT}
        unit={13}
        mood="attention"
        hour={hour}
        style={{ height: 260, marginHorizontal: -24 }}
      />
      {status === null ? null : (
        <>
          <Words kind="title">{words[status === "ready" ? "ask" : status]}</Words>
          <Words tone="muted" style={{ fontSize: 17, lineHeight: 24, marginTop: 10 }}>
            {status === "unsupported"
              ? "Cần bản ký riêng bằng tài khoản Apple Developer. Các phần khác vẫn chạy bình thường."
              : "Em đọc app nào, bao lâu, giờ nào, không đọc nội dung. Số liệu chỉ nằm trên iPhone và máy Mac của anh."}
          </Words>
          {status === "ask" ? (
            <Action
              label="Cho phép"
              tone="strong"
              style={{ marginTop: 24, minHeight: 56, borderRadius: 28 }}
              onPress={() =>
                void ask().catch(() =>
                  Dialog.alert(
                    "Chưa bật được",
                    "iOS từ chối quyền Thời gian sử dụng cho bản app này ạ.",
                  ),
                )
              }
            />
          ) : status === "denied" ? (
            <Words tone="muted" style={{ marginTop: 16 }}>
              Anh bật lại trong Cài đặt, mục Thời gian sử dụng.
            </Words>
          ) : null}
        </>
      )}
    </View>
  );
}
