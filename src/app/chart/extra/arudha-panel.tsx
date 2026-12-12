// SPDX-License-Identifier: AGPL-3.0-only
// 「映射（Arudha）」分頁：AL、A2 到 A11、UL。
// 概覽：每一項所在的星座與從上升起算的宮位。
// 計算詳解：來源宮位、宮主星位置、順數的距離、落點，以及有沒有套用例外。
// 規則說明見 src/core/jyotish/arudha.ts。
"use client";

import { useState } from "react";
import { computeArudhas, type ArudhaItem, type ArudhaKey } from "@/core/jyotish/arudha";
import type { GrahaId } from "@/core/types";
import { Glyph, signShort, useTerm, type ExtraPanelProps } from "./shared";

const ARUDHA_TITLE: Record<ArudhaKey, string> = {
  AL: "Arudha Lagna：第 1 宮的映像",
  A2: "Dhana Pada：第 2 宮的映像",
  A3: "Vikrama Pada：第 3 宮的映像",
  A4: "Matri Pada：第 4 宮的映像",
  A5: "Mantra Pada：第 5 宮的映像",
  A6: "Roga Pada：第 6 宮的映像",
  A7: "Dara Pada：第 7 宮的映像",
  A8: "Mrityu Pada：第 8 宮的映像",
  A9: "Pitri Pada：第 9 宮的映像",
  A10: "Karma Pada：第 10 宮的映像",
  A11: "Labha Pada：第 11 宮的映像",
  UL: "Upapada Lagna：第 12 宮的映像",
};

type Mode = "overview" | "detail";

export function ArudhaPanel({ chart }: ExtraPanelProps) {
  const term = useTerm();
  const [mode, setMode] = useState<Mode>("overview");

  if (!chart.lagna) {
    return <p className="muted">出生時間不明，沒有上升，無法推算 Arudha。</p>;
  }

  const grahaRashi: Partial<Record<GrahaId, number>> = {};
  for (const g of chart.grahas) grahaRashi[g.id] = g.rashi;
  const items: ArudhaItem[] = computeArudhas(chart.lagna.rashi, grahaRashi);

  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          查看：
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="overview">概覽</option>
            <option value="detail">計算詳解</option>
          </select>
        </label>
        <span className="spacer" />
        <span className="muted small">本命 D1</span>
      </div>

      <div className="table-wrap data-table">
        {mode === "overview" ? (
          <table>
            <caption className="sr-only">十二個 Arudha 所在的星座與宮位</caption>
            <thead>
              <tr>
                <th scope="col">名稱</th>
                <th scope="col">星座</th>
                <th scope="col">宮</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.key}>
                  <th scope="row" title={ARUDHA_TITLE[a.key]}>
                    {a.key}
                  </th>
                  <td>{signShort(a.rashi, term)}</td>
                  <td className="num">{a.house}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table>
            <caption className="sr-only">十二個 Arudha 的計算過程</caption>
            <thead>
              <tr>
                <th scope="col">名稱</th>
                <th scope="col">來源星座</th>
                <th scope="col">主星位置</th>
                <th scope="col">順數距離</th>
                <th scope="col">落點</th>
                <th scope="col">例外</th>
                <th scope="col">結果</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.key}>
                  <th scope="row" title={ARUDHA_TITLE[a.key]}>
                    {a.key}
                  </th>
                  <td>
                    {a.sourceHouse}宮 {signShort(a.sourceRashi, term)}
                  </td>
                  <td>
                    <Glyph id={a.lord} /> {signShort(a.lordRashi, term)}
                  </td>
                  <td className="num">{a.distance}</td>
                  <td>{signShort(a.reflected, term)}</td>
                  <td>{a.exception ? <span className="tag">取第十</span> : "—"}</td>
                  <td>
                    <strong>{signShort(a.rashi, term)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="muted small">
        算法（Parashara 與 Jaimini 共通的 Arudha 規則）：從該宮的星座數到宮主星所在的星座，得到距離；再從宮主星所在的星座數同樣的距離，就是落點。
        落點如果是本宮或本宮的第七宮，改取落點起算的第十宮（表中標「取第十」）。AL 是第 1 宮的 Arudha，UL（Upapada）是第 12 宮的 Arudha。
        宮主星用固定的七曜：天蠍歸火星、水瓶歸土星，沒有採用以 Ketu、Rahu 為共同主星的做法。「宮」是從上升起算的整宮制宮位。
      </p>
    </div>
  );
}
