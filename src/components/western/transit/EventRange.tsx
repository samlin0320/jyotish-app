// SPDX-License-Identifier: AGPL-3.0-only
// 日期清單的期間：可以自己指定開始與結束的日期，也可以改回「跟著上方的時刻」。
"use client";

import { useId, useState } from "react";
import {
  MAX_RANGE_YEARS,
  localDate,
  resolveDateRange,
  yearsRange,
  type DateRange,
  type RangeProblem,
} from "@/western/eventRange";

const PROBLEM_ZH: Record<RangeProblem, string> = {
  format: "請把開始與結束的日期都填好。",
  order: "結束日期要在開始日期之後。",
  tooLong: `期間最長 ${MAX_RANGE_YEARS} 年，請縮短。`,
};

export function EventRange({
  tzId,
  shown,
  custom,
  relativeHint,
  onApply,
}: {
  tzId: string;
  /** 目前清單實際涵蓋的起訖日期 */
  shown: DateRange;
  /** 使用者自訂的期間；null 代表跟著上方的時刻 */
  custom: DateRange | null;
  /** 跟著時刻時的說明，例如「往前 12 個月、往後 12 個月」 */
  relativeHint: string;
  onApply: (range: DateRange | null) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<DateRange>(shown);
  const [problem, setProblem] = useState<RangeProblem | null>(null);

  const apply = (range: DateRange) => {
    const resolved = resolveDateRange(range, tzId);
    if (!resolved.ok) {
      setProblem(resolved.problem);
      return;
    }
    setProblem(null);
    setDraft(range);
    onApply(range);
  };
  const thisYear = () => Number(localDate(Date.now(), tzId).slice(0, 4));

  return (
    <form
      className="t-range"
      aria-label="期間"
      onSubmit={(event) => {
        event.preventDefault();
        apply(draft);
      }}
    >
      <div className="t-range-row">
        <label htmlFor={`${id}-from`}>期間</label>
        <input
          id={`${id}-from`}
          type="date"
          aria-label="開始日期"
          value={draft.from}
          onChange={(e) => setDraft({ ...draft, from: e.target.value })}
        />
        <span>到</span>
        <input
          type="date"
          aria-label="結束日期"
          value={draft.to}
          onChange={(e) => setDraft({ ...draft, to: e.target.value })}
        />
        <button type="submit" className="button compact primary">
          套用
        </button>
      </div>
      <div className="t-range-row">
        <span className="muted small">快速指定</span>
        <button type="button" className="button compact" onClick={() => apply(yearsRange(thisYear()))}>
          今年
        </button>
        <button type="button" className="button compact" onClick={() => apply(yearsRange(thisYear() + 1))}>
          明年
        </button>
        <button type="button" className="button compact" onClick={() => apply(yearsRange(thisYear(), 3))}>
          今年起 3 年
        </button>
        <button type="button" className="button compact" onClick={() => apply(yearsRange(thisYear(), 8))}>
          今年起 8 年
        </button>
        {custom ? (
          <button
            type="button"
            className="button compact"
            onClick={() => {
              setProblem(null);
              onApply(null);
            }}
          >
            改回跟著時刻
          </button>
        ) : null}
      </div>
      {problem ? (
        <p className="error-box" role="alert" style={{ margin: 0 }}>
          {PROBLEM_ZH[problem]}
        </p>
      ) : null}
      <p className="muted small" style={{ margin: 0 }} role="status">
        目前列出 {shown.from.replaceAll("-", "/")} 到 {shown.to.replaceAll("-", "/")}
        {custom ? "（自己指定的期間）" : `（跟著上方的時刻，${relativeHint}）`}。
      </p>
    </form>
  );
}
