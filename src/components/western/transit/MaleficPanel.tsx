// SPDX-License-Identifier: AGPL-3.0-only
// 凶星凶宮：把這張本命盤依規則判定的結果列出來，讓人看得到每一項是怎麼來的。
"use client";

import { PointGlyph } from "@/components/western/Glyph";
import { pointOf } from "@/western/chart";
import { MALEFIC_HOUSES, housesRuledBy, type HouseRoles, type MaleficReport } from "@/western/malefic";
import { DIGNITY_WESTERN_ZH, HOUSE_SYSTEM_SHORT, POINT_ZH, SIGN_ZH } from "@/western/names";
import type { PlanetId, WesternChart } from "@/western/types";
import { houseNoteZh, reasonsZh } from "./maleficNames";

function names(ids: PlanetId[]): string {
  return ids.length === 0 ? "沒有" : ids.map((id) => POINT_ZH[id]).join("、");
}

export function MaleficPanel({
  report,
  roles,
  natal,
}: {
  report: MaleficReport;
  /** 各宮宮主星；出生時間不明時為 null */
  roles: HouseRoles | null;
  natal: WesternChart;
}) {
  const mars = pointOf(natal, "mars");
  const saturn = pointOf(natal, "saturn");

  return (
    <details className="t-malefic" open>
      <summary>凶星凶宮（這張本命盤）</summary>
      <div className="stack t-malefic-body">
        {report.planets.length === 0 ? (
          <p style={{ margin: 0 }}>依下面的規則，這張盤沒有判定為凶星的本命星。</p>
        ) : (
          <ul className="t-malefic-list" aria-label="這張盤的凶星">
            {report.planets.map((p) => {
              const ruled = housesRuledBy(roles, p.id);
              return (
                <li key={p.id}>
                  <span className="w-name t-malefic-name">
                    <PointGlyph id={p.id} />
                    <span>{POINT_ZH[p.id]}</span>
                  </span>
                  <span>
                    {reasonsZh(p.reasons)}
                    {ruled.length > 0 ? <span className="muted">　守護第 {ruled.join("、")} 宮</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <div className="table-wrap">
          <table className="w-table t-malefic-table">
            <caption className="sr-only">凶星的判定依據</caption>
            <tbody>
              {report.eighthSign === null ? (
                <tr>
                  <th scope="row">第八宮</th>
                  <td>出生時間不明，沒有宮位，規則 1、1-1、2 無法判定。</td>
                </tr>
              ) : (
                <>
                  <tr>
                    <th scope="row">1. 八宮主（整宮制）</th>
                    <td>
                      第八宮是{SIGN_ZH[report.eighthSign]}，八宮主是
                      {report.eighthRulers
                        .map((r) => `${POINT_ZH[r.planet]}（${r.naturalMalefic ? "本身是凶星" : "本身不是凶星"}）`)
                        .join("、")}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">
                      1-1. 落在第八宮的星（{report.occupantSystem ? HOUSE_SYSTEM_SHORT[report.occupantSystem] : "—"}）
                    </th>
                    <td>
                      {report.occupantCuspSign === null
                        ? "—"
                        : `八宮宮頭在${SIGN_ZH[report.occupantCuspSign]}；宮內：${names(report.occupants)}`}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">2. 八宮主飛到的星座與旁星</th>
                    <td>
                      {report.eighthRulers.map((r) => (
                        <div key={r.planet}>
                          {POINT_ZH[r.planet]}在{SIGN_ZH[r.sign]}，同星座：{names(r.beside)}
                        </div>
                      ))}
                    </td>
                  </tr>
                </>
              )}
              <tr>
                <th scope="row">3. 火星、土星</th>
                <td>
                  {[mars, saturn]
                    .filter((p) => p !== undefined)
                    .map((p) => {
                      const d = report.debilities.find((x) => x.planet === p.id);
                      return `${POINT_ZH[p.id]}在${SIGN_ZH[p.sign]}${
                        d ? `，${DIGNITY_WESTERN_ZH[d.state]}` : "，沒有落陷或入弱"
                      }`;
                    })
                    .join("；")}
                </td>
              </tr>
              {roles ? (
                <>
                  <tr>
                    <th scope="row">命主星</th>
                    <td>
                      {names(roles.chartRulers)}（第一宮在{SIGN_ZH[roles.cuspSigns[0]]}）
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">凶宮主星</th>
                    <td>
                      {MALEFIC_HOUSES.map((h) => (
                        <div key={h}>
                          第 {h} 宮 {houseNoteZh(h)}（{SIGN_ZH[roles.cuspSigns[h - 1]]}）：{names(roles.rulers[h - 1])}
                        </div>
                      ))}
                    </td>
                  </tr>
                </>
              ) : null}
            </tbody>
          </table>
        </div>

        <p className="muted small" style={{ margin: 0 }}>
          判定方式：八宮主（整宮制）、落在第八宮的星（不等宮制 Placidus）、和八宮主同星座的星，
          再加上落陷或入弱的火星（天秤、金牛、巨蟹）與土星（巨蟹、獅子、牡羊），符合任何一條就是凶星。
          宮主星先看古典守護星（水星看雙子與處女、金星看金牛與天秤），火星的星座另加冥王星、木星的星座加海王星、土星的星座加天王星。
          凶宮是第 3 宮(死亡順序1)、第 6 宮 疾病宮(死亡順序2)、第 8 宮 危險宮(死亡順序3)、第 12 宮 因果宮(死亡順序4)；命主星與凶宮主星用頁面目前的宮位制。
        </p>
      </div>
    </details>
  );
}
