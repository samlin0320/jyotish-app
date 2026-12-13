// SPDX-License-Identifier: AGPL-3.0-only
// 特殊度數分頁：目前做的是緊要度數（critical degrees）與曜升度數（exaltation degrees）。
"use client";

import { PointGlyph, SignGlyph } from "@/components/western/Glyph";
import { POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import { MODALITY_LABEL_ZH, formatDelta } from "./names";
import { CRITICAL_DEGREES, specialDegreeRows, type SpecialDegreeInput } from "@/western/tables/degrees";

export function SpecialDegreePanel({ points }: { points: SpecialDegreeInput[] }) {
  const rows = specialDegreeRows(points);

  return (
    <div className="stack">
      <h3 className="ct-heading">緊要度數與曜升度數</h3>

      {rows.length === 0 ? (
        <p className="muted">沒有星體落在緊要度數或曜升度數上。</p>
      ) : (
        <div className="table-wrap">
          <table className="w-table">
            <caption className="sr-only">落在特殊度數上的星體</caption>
            <thead>
              <tr>
                <th scope="col">星體</th>
                <th scope="col">位置</th>
                <th scope="col">種類</th>
                <th scope="col">度數</th>
                <th scope="col" className="num">
                  差距
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.id}-${row.critical ? "c" : "e"}`}>
                  <th scope="row">
                    <span className="w-name">
                      <PointGlyph id={row.id} />
                      <span>{POINT_ZH[row.id]}</span>
                    </span>
                  </th>
                  <td>
                    <span className="w-name">
                      <SignGlyph sign={row.sign} />
                      <span className="sr-only">{SIGN_ZH[row.sign]}</span>
                      <span className="num">{formatArc(row.degree)}</span>
                    </span>
                  </td>
                  <td>
                    {row.critical ? "緊要度數" : null}
                    {row.critical && row.exaltation ? "、" : null}
                    {row.exaltation ? "曜升度數" : null}
                  </td>
                  <td>
                    {row.critical ? (
                      <span>
                        {MODALITY_LABEL_ZH[row.critical.modality]} {row.critical.degree}°
                      </span>
                    ) : null}
                    {row.exaltation ? (
                      <span>
                        {SIGN_ZH[row.sign]} {row.exaltation.degree}°（
                        <span className="w-name">
                          <PointGlyph id={row.exaltation.id} />
                          <span>{POINT_ZH[row.exaltation.id]}</span>
                        </span>
                        ）
                      </span>
                    ) : null}
                  </td>
                  <td className="num">{row.exaltation ? formatDelta(row.exaltation.delta) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="muted small">
        緊要度數取傳統的三組：本位星座 {CRITICAL_DEGREES[0].join("、")} 度，固定星座 {CRITICAL_DEGREES[1].join("、")} 度，
        變動星座 {CRITICAL_DEGREES[2].join("、")} 度；以整數度相符為準。 曜升度數是每個星座裡某顆星的曜升點，容許度 1°。
      </p>
      <p className="muted small">
        愛占星的這一頁還列了擢升、深陷、財富、亮、煙、空、暗等度數表。這幾張表各家版本不一，手上沒有可信的出處可以對照，
        所以先不做，免得湊出一份錯的。
      </p>
    </div>
  );
}
