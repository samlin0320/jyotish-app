// SPDX-License-Identifier: AGPL-3.0-only
// 阿拉伯點：七個傳統點的位置與公式，加上自訂「A + B − C」。
"use client";

import { useState } from "react";
import { SignGlyph } from "@/components/western/Glyph";
import { LOT_BUILTIN_TERM_ZH, LOT_LATIN, LOT_TERM_ZH, LOT_ZH } from "@/western/classical/names";
import {
  LOT_TERMS,
  computeCustomLot,
  type BuiltinTermId,
  type LotPositions,
  type LotResult,
  type LotTermId,
} from "@/western/classical/lots";
import { SIGN_SHORT_ZH, formatArc } from "@/western/names";

function Position({ sign, degree }: { sign: number; degree: number }) {
  return (
    <span className="w-position">
      <SignGlyph sign={sign} />
      {SIGN_SHORT_ZH[sign]} {formatArc(degree)}
    </span>
  );
}

function Formula({ b, c }: { b: BuiltinTermId; c: BuiltinTermId }) {
  return (
    <span className="t-formula">
      上升 + {LOT_BUILTIN_TERM_ZH[b]} − {LOT_BUILTIN_TERM_ZH[c]}
    </span>
  );
}

export function LotsTable({
  lots,
  positions,
  isDayChart,
}: {
  lots: LotResult[];
  positions: LotPositions;
  isDayChart: boolean;
}) {
  const [a, setA] = useState<LotTermId>("asc");
  const [b, setB] = useState<LotTermId>("fortune");
  const [c, setC] = useState<LotTermId>("saturn");
  const [reverse, setReverse] = useState(true);

  const custom = computeCustomLot({ a, b, c, reverseAtNight: reverse }, positions, isDayChart, lots);

  return (
    <div className="stack">
      <div className="table-wrap">
        <table className="w-table">
          <caption className="sr-only">阿拉伯點的位置與公式</caption>
          <thead>
            <tr>
              <th scope="col">點</th>
              <th scope="col">位置</th>
              <th scope="col" className="num">
                宮位
              </th>
              <th scope="col">公式</th>
            </tr>
          </thead>
          <tbody>
            {lots.map((lot) => (
              <tr key={lot.id}>
                <th scope="row">
                  {LOT_ZH[lot.id]}
                  <span className="muted small t-latin">{LOT_LATIN[lot.id]}</span>
                </th>
                <td>
                  <Position sign={lot.sign} degree={lot.degree} />
                </td>
                <td className="num">{lot.house ?? "—"}</td>
                <td>
                  <Formula b={lot.add} c={lot.subtract} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="card stack" aria-label="自訂阿拉伯點">
        <h3>自訂「A + B − C」</h3>
        <div className="t-lot-form">
          {(
            [
              ["A", a, setA],
              ["B", b, setB],
              ["C", c, setC],
            ] as [string, LotTermId, (v: LotTermId) => void][]
          ).map(([label, value, set]) => (
            <div className="field" key={label}>
              <label htmlFor={`lot-${label}`}>{label}</label>
              <select id={`lot-${label}`} value={value} onChange={(e) => set(e.target.value as LotTermId)}>
                {LOT_TERMS.map((term) => (
                  <option key={term} value={term}>
                    {LOT_TERM_ZH[term]}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <div className="field">
            <label htmlFor="lot-reverse">夜生盤互換 B、C</label>
            <input
              id="lot-reverse"
              type="checkbox"
              checked={reverse}
              onChange={(e) => setReverse(e.target.checked)}
            />
          </div>
        </div>
        <p role="status">
          {custom ? (
            <>
              <span className="t-formula">
                {LOT_TERM_ZH[custom.a]} + {LOT_TERM_ZH[custom.b]} − {LOT_TERM_ZH[custom.c]}
              </span>
              {" ＝ "}
              <Position sign={custom.sign} degree={custom.degree} />
            </>
          ) : (
            <span className="muted">這個組合算不出來（缺少其中一項的位置）。</span>
          )}
        </p>
        <p className="muted small">
          這張盤是{isDayChart ? "日生盤" : "夜生盤"}。勾選「夜生盤互換」時，夜生盤會自動把 B 與 C 對調，
          這是傳統上大部分阿拉伯點的處理方式；想固定公式就把它取消。
        </p>
      </section>

      <div className="t-notes stack">
        <p className="muted small">
          前九個點取 Paulus Alexandrinus《Introductory Matters》第 23 章與 Vettius Valens 的希臘化傳統，
          其餘多數取 Al-Biruni《The Book of Instruction in the Elements of the Art of Astrology》的阿拉伯點表。
          每個點都是「上升 + B − C」；夜生盤只有部分的點互換 B 與 C，不是全部，表上的公式已經是這張盤實際用的那一個。
        </p>
        <p className="muted small">
          擢升點的晝夜不是互換，而是日生盤用太陽與牡羊 19°、夜生盤用月亮與金牛 3°。
          物質點與危難點要用到第 2、8 宮宮頭所在星座的守護星，所以出生時間不明時算不出來。
          背叛點用到海王星，找不到古典出處，是由公開示範盤的數值反推的。
        </p>
        <p className="muted small">福點與本命盤那一頁用的是同一段程式，數值一致。</p>
      </div>
    </div>
  );
}
