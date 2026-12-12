// SPDX-License-Identifier: AGPL-3.0-only
// 返照盤的選擇列：盤種（太陽返照／月返照）、目標年或月，以及這段期間的每一次返照時刻。
"use client";

import { useId } from "react";
import { formatOffset } from "@/lib/format";

import type { ReturnKind, ReturnMoment, ReturnWindow } from "@/western/returns";
import { RETURN_KIND_HINT, RETURN_KIND_ZH, formatInstant, formatInstantUtc, instantOffsetMinutes } from "./labels";

const MONTHS = ["1 月", "2 月", "3 月", "4 月", "5 月", "6 月", "7 月", "8 月", "9 月", "10 月", "11 月", "12 月"];

/** 可以挑選的返照時刻：視窗之前一次、視窗之內、視窗之後一次 */
export interface MomentChoice {
  moment: ReturnMoment;
  /** 「上一次」「這個月」之類的標籤 */
  tag: string;
}

export function momentChoices(window: ReturnWindow): MomentChoice[] {
  const inside = window.kind === "solar" ? "這一年" : "這個月";
  const choices: MomentChoice[] = [];
  if (window.previous) choices.push({ moment: window.previous, tag: "上一次" });
  for (const moment of window.inWindow) choices.push({ moment, tag: inside });
  if (window.next) choices.push({ moment: window.next, tag: "下一次" });
  return choices;
}

export function ReturnControls({
  kind,
  year,
  month,
  tzId,
  window: returnWindow,
  selectedUtc,
  onKind,
  onYear,
  onMonth,
  onSelect,
}: {
  kind: ReturnKind;
  year: number;
  month: number;
  tzId: string;
  window: ReturnWindow | null;
  selectedUtc: number | null;
  onKind: (kind: ReturnKind) => void;
  onYear: (year: number) => void;
  onMonth: (month: number) => void;
  onSelect: (utc: number) => void;
}) {
  const uid = useId();
  const choices = returnWindow ? momentChoices(returnWindow) : [];
  return (
    <div className="stack wr-controls">
      <div className="wr-control-row">
        <div className="segmented" role="group" aria-label="返照種類">
          {(["solar", "lunar"] as const).map((id) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => onKind(id)}>
              {RETURN_KIND_ZH[id]}
            </button>
          ))}
        </div>

        <div className="wr-field-inline">
          <label htmlFor={`${uid}-year`}>年</label>
          <button type="button" className="button compact" aria-label="前一年" onClick={() => onYear(year - 1)}>
            −
          </button>
          <input
            id={`${uid}-year`}
            type="number"
            inputMode="numeric"
            step={1}
            min={1800}
            max={2400}
            value={year}
            onChange={(e) => {
              const v = Math.trunc(e.target.valueAsNumber);
              if (Number.isFinite(v)) onYear(v);
            }}
          />
          <button type="button" className="button compact" aria-label="後一年" onClick={() => onYear(year + 1)}>
            ＋
          </button>
        </div>

        {kind === "lunar" ? (
          <div className="wr-field-inline">
            <label htmlFor={`${uid}-month`}>月</label>
            <select id={`${uid}-month`} value={month} onChange={(e) => onMonth(Number(e.target.value))}>
              {MONTHS.map((label, i) => (
                <option key={label} value={i + 1}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <p className="muted small" style={{ margin: 0 }}>
        {RETURN_KIND_HINT[kind]}
      </p>

      {choices.length === 0 ? (
        <p className="muted" role="status">
          正在找返照時刻…
        </p>
      ) : (
        <ul className="wr-moment-list" aria-label="這段期間的返照時刻">
          {choices.map(({ moment, tag }) => {
            const active = selectedUtc !== null && Math.abs(moment.utc - selectedUtc) < 1000;
            return (
              <li key={moment.utc}>
                <button
                  type="button"
                  className={`wr-moment${active ? " active" : ""}`}
                  aria-pressed={active}
                  onClick={() => onSelect(moment.utc)}
                >
                  <span className="wr-moment-tag">{tag}</span>
                  <span className="wr-moment-time">{formatInstant(moment.utc, tzId)}</span>
                  <span className="wr-moment-zone muted">{formatOffset(instantOffsetMinutes(moment.utc, tzId))}</span>
                  <span className="wr-moment-utc muted">{formatInstantUtc(moment.utc)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
