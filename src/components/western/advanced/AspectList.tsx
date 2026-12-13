// SPDX-License-Identifier: AGPL-3.0-only
// 進階盤種共用的相位清單。
// 本命盤那一頁用的是階梯狀的 AspectGrid，但它的樣式寫在 western.css 裡，那是另一個頁面的樣式表；
// 進階盤種不載入那份樣式，所以這裡用自己的表格，依差距由小到大排序。
"use client";

import { ASPECT_ZH, PHASE_ZH, POINT_ZH, formatArc } from "@/western/names";
import type { Aspect, PointId } from "@/western/types";

export function AspectList({
  aspects,
  caption,
  selected = null,
  onSelect,
  showPhase = true,
}: {
  aspects: Aspect[];
  caption: string;
  selected?: PointId | null;
  onSelect?: (id: PointId) => void;
  /** 入相／出相。方位角之類沒有「速度」的量不適用，設為 false 就不顯示這一欄 */
  showPhase?: boolean;
}) {
  if (aspects.length === 0) {
    return <p className="muted">在目前的容許度之下沒有相位。</p>;
  }
  const sorted = [...aspects].sort((a, b) => a.orb - b.orb);
  const name = (id: PointId) =>
    onSelect ? (
      <button type="button" className="a-link" aria-pressed={id === selected} onClick={() => onSelect(id)}>
        {POINT_ZH[id]}
      </button>
    ) : (
      POINT_ZH[id]
    );

  return (
    <div className="a-wrap">
      <table className="a-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">兩點</th>
            <th scope="col">相位</th>
            <th scope="col">差距</th>
            {showPhase ? <th scope="col">入／出相</th> : null}
          </tr>
        </thead>
        <tbody>
          {sorted.map((a) => (
            <tr
              key={`${a.a}|${a.b}|${a.type}`}
              className={selected !== null && (a.a === selected || a.b === selected) ? "selected" : undefined}
            >
              <td>
                {name(a.a)}　{name(a.b)}
              </td>
              <td>{ASPECT_ZH[a.type]}</td>
              <td className="a-num">{formatArc(a.orb)}</td>
              {showPhase ? <td>{PHASE_ZH[a.phase]}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
