// SPDX-License-Identifier: AGPL-3.0-only
// 階梯狀的相位表：每一格是兩個點之間的相位、差距與入相／出相。
"use client";

import { GRID_POINTS } from "@/western/constants";
import { ASPECT_ZH, PHASE_ZH, POINT_ZH, formatArc } from "@/western/names";
import type { Aspect, PointId, WesternChart } from "@/western/types";
import { AspectGlyph, PointGlyph } from "./Glyph";

const PHASE_MARK = { applying: "入", separating: "出", exact: "正" } as const;

export function AspectGrid({
  chart,
  selected,
  onSelect,
}: {
  chart: WesternChart;
  selected: PointId | null;
  onSelect: (id: PointId) => void;
}) {
  const ids = GRID_POINTS.filter((id) => chart.points.some((p) => p.id === id));
  const lookup = new Map<string, Aspect>();
  for (const a of chart.aspects) {
    lookup.set(`${a.a}|${a.b}`, a);
    lookup.set(`${a.b}|${a.a}`, a);
  }

  const header = (id: PointId, scope: "row" | "col") => (
    <th scope={scope} className={id === selected ? "selected" : undefined}>
      <button type="button" className="w-grid-head" aria-pressed={id === selected} onClick={() => onSelect(id)}>
        <PointGlyph id={id} />
        <span className="sr-only">{POINT_ZH[id]}</span>
      </button>
    </th>
  );

  return (
    <div className="table-wrap">
      <table className="w-aspect-grid">
        <caption className="sr-only">相位表：每一格是該列與該欄兩個點之間的相位</caption>
        <tbody>
          {ids.map((row, i) => (
            <tr key={row}>
              {header(row, "row")}
              {ids.slice(0, i).map((col) => {
                const a = lookup.get(`${row}|${col}`);
                const dim = selected !== null && selected !== row && selected !== col;
                if (!a) return <td key={col} className={dim ? "dim" : undefined} />;
                return (
                  <td
                    key={col}
                    className={`w-aspect-${a.type}${dim ? " dim" : ""}`}
                    title={`${POINT_ZH[row]}與${POINT_ZH[col]}：${ASPECT_ZH[a.type]}，差距 ${formatArc(a.orb)}，${PHASE_ZH[a.phase]}`}
                  >
                    <AspectGlyph type={a.type} />
                    <span className="w-grid-orb">
                      {formatArc(a.orb)}
                      <span aria-hidden="true">{PHASE_MARK[a.phase]}</span>
                    </span>
                    <span className="sr-only">
                      {ASPECT_ZH[a.type]}，{PHASE_ZH[a.phase]}
                    </span>
                  </td>
                );
              })}
              {i > 0 ? header(row, "col") : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
