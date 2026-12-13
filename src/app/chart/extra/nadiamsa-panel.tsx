// SPDX-License-Identifier: AGPL-3.0-only
// D150 的「Nadiamsa 名稱」表：上升與九曜各落在第幾號 Nadiamsa、那一號叫什麼名稱。
// 序號依本命盤的黃經查（不是分盤裡的位置）；劃分方式（等分／不等分）與名稱體系由設定決定。
// 名稱清單與數法的出處見 src/core/nadiamsaNames.ts。
"use client";

import { NADIAMSA_NAMINGS, isNadiamsaNaming, nadiamsaRows } from "@/core/nadiamsaNames";
import type { ChartFacts } from "@/core/types";
import { vargaMethodsOf } from "@/core/vargaMethods";
import { Glyph, useTerm } from "./shared";

export interface NadiamsaPanelProps {
  /** 已算好的本命盤 */
  chart: ChartFacts;
  /** D150 選用的劃分方式代號（設定裡 vargaMethods["150"] 的值）；沒給就是預設的等分 */
  methodId?: string | null;
  /** 名稱體系代號；沒給或不認得就用預設的那一套 */
  naming?: string | null;
}

export function NadiamsaPanel({ chart, methodId, naming }: NadiamsaPanelProps) {
  const term = useTerm();
  const methods = vargaMethodsOf(150);
  const method = methods.find((m) => m.id === methodId) ?? methods[0];
  const namingInfo = NADIAMSA_NAMINGS.find((n) => n.id === naming) ?? NADIAMSA_NAMINGS[0];
  const rows = nadiamsaRows(chart, method.id, isNadiamsaNaming(naming) ? naming : null);

  return (
    <section className="stack" aria-label="Nadiamsa 名稱">
      <p className="muted small">
        劃分方式：{method.label}　名稱體系：{namingInfo.label}
        <br />
        依本命盤的黃經查出所在的 Nadiamsa；編號是該名稱體系裡的序號（1 到 150）。
      </p>

      <div className="table-wrap data-table">
        <table>
          <caption className="sr-only">上升與九曜的 Nadiamsa 編號與名稱</caption>
          <thead>
            <tr>
              <th scope="col">星體</th>
              <th scope="col">編號</th>
              <th scope="col">Nadiamsa 名稱</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">
                  {row.id === "lagna" ? (
                    <>
                      <span className="glyph asc" title="上升">
                        {term === "abbr" ? "As" : "Asc"}
                      </span>
                      {term !== "abbr" ? "上升" : null}
                    </>
                  ) : (
                    <Glyph id={row.id} withName />
                  )}
                </th>
                <td className="num">{row.number}</td>
                <td>{row.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!chart.lagna ? <p className="muted small">出生時間不明，沒有上升，所以只列出行星。</p> : null}
    </section>
  );
}
