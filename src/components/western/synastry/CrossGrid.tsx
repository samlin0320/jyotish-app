// SPDX-License-Identifier: AGPL-3.0-only
// 雙人相位的方格表：列是 A 盤的星體，欄是 B 盤的星體。
// 本命盤的相位表畫成階梯狀，因為同一張盤裡「甲對乙」與「乙對甲」是同一組相位。
// 雙人相位不是這樣：A 的太陽對 B 的月亮，和 A 的月亮對 B 的太陽是兩組不同的相位，
// 只畫一半會漏掉其中一半，所以這裡畫完整的方格。
"use client";

import { ASPECT_ZH, PHASE_ZH, POINT_ZH, formatArc } from "@/western/names";
import type { CrossAspect } from "@/western/synastry";
import type { PointId } from "@/western/types";
import { AspectGlyph, PointGlyph } from "../Glyph";
import type { SynastrySelection } from "./SynastryWheel";

const PHASE_MARK = { applying: "入", separating: "出", exact: "正" } as const;

export function CrossGrid({
  rows,
  cols,
  aspects,
  aLabel,
  bLabel,
  selected,
  onSelect,
}: {
  /** A 盤的星體（列） */
  rows: PointId[];
  /** B 盤的星體（欄） */
  cols: PointId[];
  aspects: CrossAspect[];
  aLabel: string;
  bLabel: string;
  selected: SynastrySelection | null;
  onSelect: (selection: SynastrySelection) => void;
}) {
  const lookup = new Map<string, CrossAspect>();
  for (const x of aspects) lookup.set(`${x.a}|${x.b}`, x);

  const head = (id: PointId, side: "a" | "b", scope: "row" | "col") => {
    const active = selected?.side === side && selected.id === id;
    return (
      <th scope={scope} className={active ? "selected" : undefined}>
        <button
          type="button"
          className="w-grid-head"
          aria-pressed={active}
          onClick={() => onSelect({ side, id })}
        >
          <PointGlyph id={id} />
          <span className="sr-only">
            {side === "a" ? aLabel : bLabel}的{POINT_ZH[id]}
          </span>
        </button>
      </th>
    );
  };

  return (
    <div className="table-wrap">
      <table className="w-aspect-grid w-syn-grid">
        <caption className="sr-only">
          雙人相位表：列是{aLabel}的星體，欄是{bLabel}的星體，每一格是兩者之間的相位
        </caption>
        <thead>
          <tr>
            <td className="w-syn-corner">
              <span aria-hidden="true">
                {aLabel.slice(0, 3)}↓
                <br />
                {bLabel.slice(0, 3)}→
              </span>
              <span className="sr-only">
                列為{aLabel}，欄為{bLabel}
              </span>
            </td>
            {cols.map((col) => (
              <th key={col} scope="col" className={selected?.side === "b" && selected.id === col ? "selected" : undefined}>
                <button
                  type="button"
                  className="w-grid-head"
                  aria-pressed={selected?.side === "b" && selected.id === col}
                  onClick={() => onSelect({ side: "b", id: col })}
                >
                  <PointGlyph id={col} />
                  <span className="sr-only">
                    {bLabel}的{POINT_ZH[col]}
                  </span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row}>
              {head(row, "a", "row")}
              {cols.map((col) => {
                const x = lookup.get(`${row}|${col}`);
                const dim =
                  selected !== null &&
                  !(selected.side === "a" ? selected.id === row : selected.id === col);
                if (!x) return <td key={col} className={dim ? "dim" : undefined} />;
                return (
                  <td
                    key={col}
                    className={`w-aspect-${x.type}${dim ? " dim" : ""}`}
                    title={`${aLabel}的${POINT_ZH[row]}與${bLabel}的${POINT_ZH[col]}：${ASPECT_ZH[x.type]}，差距 ${formatArc(
                      x.orb,
                    )}，${PHASE_ZH[x.phase]}`}
                  >
                    <AspectGlyph type={x.type} />
                    <span className="w-grid-orb">
                      {formatArc(x.orb)}
                      <span aria-hidden="true">{PHASE_MARK[x.phase]}</span>
                    </span>
                    <span className="sr-only">
                      {ASPECT_ZH[x.type]}，{PHASE_ZH[x.phase]}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
