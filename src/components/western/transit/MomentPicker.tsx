// SPDX-License-Identifier: AGPL-3.0-only
// 行運時刻的選擇：預設現在，可以改成任意日期時間，也可以快速前後移動。
// 顯示與輸入都用本命的出生時區，和頁面上其他時間一致。
"use client";

import { useId } from "react";
import { parseLocalDateTime, utcToLocal, zonedToUtc } from "@/core/time";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

const pad = (n: number) => String(n).padStart(2, "0");

/** UTC 毫秒 → datetime-local 需要的 YYYY-MM-DDTHH:mm（指定時區的當地時間） */
export function toLocalInputValue(utc: number, tzId: string): string {
  const t = utcToLocal(utc, tzId);
  return `${String(t.year).padStart(4, "0")}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}`;
}

export function MomentPicker({
  value,
  tzId,
  onChange,
  offsetLabel,
}: {
  value: number;
  tzId: string;
  onChange: (utc: number) => void;
  offsetLabel: string;
}) {
  const id = useId();
  const shiftDays = (days: number) => onChange(value + days * DAY_MS);
  const shiftMonthsBy = (months: number) => {
    const d = new Date(value);
    d.setUTCMonth(d.getUTCMonth() + months);
    onChange(d.getTime());
  };

  return (
    <div className="t-moment">
      <label htmlFor={id}>時刻</label>
      <input
        id={id}
        type="datetime-local"
        value={toLocalInputValue(value, tzId)}
        onChange={(e) => {
          const text = e.target.value;
          if (!text) return;
          try {
            onChange(zonedToUtc(parseLocalDateTime(text.length === 16 ? text : text.slice(0, 16)), tzId).utc);
          } catch {
            // 使用者還在打字，暫時解析不出來就先不動
          }
        }}
      />
      <span className="muted small">
        {tzId}（{offsetLabel}）
      </span>
      <span className="t-moment-steps">
        <button type="button" className="button compact" onClick={() => shiftMonthsBy(-1)}>
          −1 月
        </button>
        <button type="button" className="button compact" onClick={() => shiftDays(-1)}>
          −1 日
        </button>
        <button type="button" className="button compact" onClick={() => shiftDays(1)}>
          +1 日
        </button>
        <button type="button" className="button compact" onClick={() => shiftMonthsBy(1)}>
          +1 月
        </button>
        <button
          type="button"
          className="button compact primary"
          onClick={() => onChange(Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS)}
        >
          回到現在
        </button>
      </span>
    </div>
  );
}
