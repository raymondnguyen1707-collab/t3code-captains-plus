/* oxlint-disable t3code/no-untranslated-copy -- This belongs to a personal fork and is Vietnamese by design. */
import { formatTokens, formatUsd, makeWindow } from "@t3tools/shared/usageFormat";
import { isModelCostUnknown, type MergedUsage } from "@t3tools/shared/usageMerge";
import { useEffect, useEffectEvent, useState } from "react";

import { useUsage } from "../../state/usage";
import { sortModelsByTokens } from "../usage/usageBreakdown";
import { PROVIDER_PRESENTATION } from "../usage/usageProviders";
import { dayKey } from "./usageClock.logic";

const REFRESH_MS = 10 * 60_000;
const MODEL_LINES = 4;

/** Today's tokens and cost on every connected machine: the figures the Usage page shows for today. */
export function useTodaySpend(now: Date) {
  const day = dayKey(now);
  const [view, setView] = useState(() => ({ day, window: makeWindow(1, now) }));
  if (view.day !== day) setView({ day, window: makeWindow(1, now) });
  const { shown, isPending, refresh } = useUsage(view.window);
  // A read scans the agents' session files, so a hidden window waits.
  const refreshWhenVisible = useEffectEvent(() => {
    if (document.visibilityState === "visible") void refresh();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- timer that rereads usage while the sidebar is open
  useEffect(() => {
    const timer = window.setInterval(() => refreshWhenVisible(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
  // Without a source the total is unknown, not zero.
  const hasSource =
    shown?.environments.some(({ summary }) => (summary?.sources.length ?? 0) > 0) ?? false;
  return {
    merged: hasSource && shown ? shown.merged : null,
    isPending,
    refresh: () => void refresh(),
  };
}

/** One short line for the sidebar. Cents go once the cost reaches $100, so it fits. */
export const spendText = (spend: MergedUsage | null) => {
  if (spend === null) return null;
  const cost = formatUsd(spend.costUsd);
  return `${formatTokens(spend.totalTokens)} token · ${spend.costUsd >= 100 ? cost.replace(/[.,]\d\d$/, "") : cost}`;
};

export function SpendDetails(props: {
  readonly spend: MergedUsage | null;
  readonly isPending: boolean;
}) {
  const { spend } = props;
  if (spend === null)
    return (
      <p className="text-muted-foreground text-xs">
        {props.isPending
          ? "Đang đọc token và chi phí hôm nay…"
          : "Chưa đọc được token và chi phí. Mở trang Usage để xem lý do."}
      </p>
    );
  const models = sortModelsByTokens(spend.models);
  const rest = models.slice(MODEL_LINES);
  const { unpricedShare } = spend.costQuality;
  return (
    <section aria-label="Token và chi phí hôm nay" className="grid grid-cols-1 gap-2">
      <dl className="grid grid-cols-2 gap-2">
        {[
          { label: "Token hôm nay", value: formatTokens(spend.totalTokens) },
          { label: "Chi phí ước tính", value: formatUsd(spend.costUsd) },
        ].map(({ label, value }) => (
          <div key={label}>
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="font-medium text-lg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <ul className="grid grid-cols-1 gap-1 text-xs tabular-nums">
        {models.slice(0, MODEL_LINES).map((model) => (
          <li key={`${model.provider}:${model.model}`} className="flex gap-3">
            <span className="min-w-0 flex-1 truncate">
              {model.model}{" "}
              <span className="text-muted-foreground">
                {PROVIDER_PRESENTATION[model.provider].label}
              </span>
            </span>
            <span className="text-muted-foreground">{formatTokens(model.totalTokens)}</span>
            <span className="w-16 text-right">
              {isModelCostUnknown(model) ? "chưa có giá" : formatUsd(model.costUsd)}
            </span>
          </li>
        ))}
        {rest.length > 0 ? (
          <li className="text-muted-foreground">và {rest.length} model khác</li>
        ) : null}
      </ul>
      <p className="text-muted-foreground text-xs">
        Tính theo giá API, gồm cả token đọc lại từ cache. Gói tháng không bị trừ theo số này.
        {unpricedShare >= 0.01
          ? ` ${Math.round(unpricedShare * 100)}% lượt gọi chưa có giá nên chưa được cộng.`
          : ""}
      </p>
    </section>
  );
}
