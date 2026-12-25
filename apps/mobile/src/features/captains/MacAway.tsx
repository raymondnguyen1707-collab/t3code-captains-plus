/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { useAtomValue } from "@effect/atom-react";
import { useNavigation } from "@react-navigation/native";
import { View } from "react-native";

import { environmentCatalog } from "../../connection/catalog";
import { environmentConnectionsAtom } from "../../state/presentation";
import { useRetryEnvironment } from "../connection/useRetryEnvironment";
import { Action, useLight, Words } from "./parts";
import { ASSISTANT, Bot } from "./Scene";

/** Whether no Mac answers, and a way to ask again at once. */
export function useMac() {
  const { isReady, entries } = useAtomValue(environmentCatalog.catalogValueAtom);
  const connections = useAtomValue(environmentConnectionsAtom);
  const retry = useRetryEnvironment();
  return {
    // The first try after opening the app is not a failure yet.
    isAway:
      isReady &&
      connections.every(
        ({ connectionState, connectionError }) =>
          connectionState !== "connected" &&
          (connectionState !== "connecting" || connectionError !== null),
      ),
    retry: () => {
      for (const environmentId of entries.keys()) void retry(environmentId);
    },
  };
}

/** The whole screen when nothing can be shown without the Mac. */
export function MacAway(props: { readonly onRetry: () => void }) {
  const { hour } = useLight();
  const navigation = useNavigation();
  // Nothing to reconnect to yet: he has to pair the phone first.
  const isPaired = useAtomValue(environmentCatalog.catalogValueAtom).entries.size > 0;
  return (
    <View style={{ paddingHorizontal: 8, paddingTop: 24 }}>
      <View style={{ alignItems: "center", marginBottom: 18 }}>
        <Bot
          bot={ASSISTANT}
          unit={11}
          mood="idle"
          hour={hour}
          style={{ width: 220, height: 220 }}
        />
      </View>
      <Words kind="title" accessibilityRole="header">
        {isPaired ? "Chưa nối được với máy Mac." : "Ghép iPhone với máy Mac."}
      </Words>
      <Words tone="muted" style={{ marginTop: 10, fontSize: 17, lineHeight: 24 }}>
        {isPaired
          ? "Có thể máy đang ngủ hoặc mất mạng. Các nhắc việc đã đặt trên iPhone vẫn chạy ạ."
          : "Trên máy Mac, anh mở T3 Code, vào Settings, Connections để lấy mã ạ."}
      </Words>
      <Action
        label={isPaired ? "Thử nối lại" : "Ghép máy Mac"}
        tone="strong"
        onPress={
          isPaired ? props.onRetry : () => navigation.navigate("ConnectionsNew", { mode: "direct" })
        }
        style={{ marginTop: 22, alignSelf: "flex-start", minWidth: 160 }}
      />
    </View>
  );
}
