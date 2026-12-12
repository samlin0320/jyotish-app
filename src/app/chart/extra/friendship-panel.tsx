// SPDX-License-Identifier: AGPL-3.0-only
// 「敵友」分頁：七曜之間的自然關係、暫時關係與複合關係五級。
// 計算在 @/core/jyotish/friendship（BPHS 的 Naisargika、Tatkalika、Panchadha Maitri）。
// 版面比照參考網站的同名分頁：「概述」是 7×7 的複合關係表，「關係來源」挑一顆星看它對其餘六星的兩層關係。
"use client";

import { useState, type CSSProperties } from "react";
import {
  SEVEN_IDS,
  friendshipOf,
  type CompoundRelation,
  type FriendshipResult,
  type NaturalRelation,
  type SevenId,
  type TemporalRelation,
} from "@/core/jyotish/friendship";
import { GRAHA_TABLE_ZH } from "@/lib/names";
import { Glyph, type ExtraPanelProps } from "./shared";

type Mode = "overview" | "source";

/** 概述表的行列順序：日、月、水、金、火、木、土 */
const OVERVIEW_ORDER: SevenId[] = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];

const COMPOUND_ZH: Record<CompoundRelation, string> = {
  great_friend: "至友",
  friend: "友",
  neutral: "中立",
  enemy: "敵",
  great_enemy: "至敵",
};
const NATURAL_ZH: Record<NaturalRelation, string> = { friend: "友", neutral: "中立", enemy: "敵" };
const TEMPORAL_ZH: Record<TemporalRelation, string> = { friend: "友", enemy: "敵" };

/** 五級的底色：友系綠、敵系紅橙，中立不上色。用半透明色，深淺色主題都看得清楚 */
const COMPOUND_STYLE: Record<CompoundRelation, CSSProperties | undefined> = {
  great_friend: { background: "rgba(34, 160, 90, 0.28)", fontWeight: 700 },
  friend: { background: "rgba(34, 160, 90, 0.13)" },
  neutral: undefined,
  enemy: { background: "rgba(230, 140, 40, 0.18)" },
  great_enemy: { background: "rgba(220, 60, 60, 0.26)", fontWeight: 700 },
};

function cellOf(result: FriendshipResult, of: SevenId, toward: SevenId) {
  return result.rows[SEVEN_IDS.indexOf(of)][SEVEN_IDS.indexOf(toward)];
}

function Overview({ result }: { result: FriendshipResult }) {
  return (
    <div className="table-wrap data-table">
      <table>
        <caption className="sr-only">複合敵友表：每一列是主星怎麼看各欄的對星</caption>
        <thead>
          <tr>
            <th scope="col">主星／對星</th>
            {OVERVIEW_ORDER.map((id) => (
              <th scope="col" key={id}>
                <Glyph id={id} withName />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {OVERVIEW_ORDER.map((of) => (
            <tr key={of}>
              <th scope="row">
                <Glyph id={of} withName />
              </th>
              {OVERVIEW_ORDER.map((toward) => {
                const cell = cellOf(result, of, toward);
                if (!cell) {
                  return (
                    <td key={toward} className="muted">
                      －
                    </td>
                  );
                }
                return (
                  <td
                    key={toward}
                    style={COMPOUND_STYLE[cell.compound]}
                    title={`自然：${NATURAL_ZH[cell.natural]}；暫時：${TEMPORAL_ZH[cell.temporal]}（第 ${cell.place} 宮）`}
                  >
                    {COMPOUND_ZH[cell.compound]}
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

function Source({ result }: { result: FriendshipResult }) {
  const [of, setOf] = useState<SevenId>("sun");
  const others = SEVEN_IDS.filter((id) => id !== of);
  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          從誰的角度看：
          <select value={of} onChange={(e) => setOf(e.target.value as SevenId)}>
            {SEVEN_IDS.map((id) => (
              <option key={id} value={id}>
                {GRAHA_TABLE_ZH[id]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="table-wrap data-table">
        <table>
          <caption className="sr-only">{GRAHA_TABLE_ZH[of]}對其餘六星的自然、暫時與複合關係</caption>
          <thead>
            <tr>
              <th scope="col">行星／宮距</th>
              <th scope="col">自然／暫時</th>
              <th scope="col">複合</th>
            </tr>
          </thead>
          <tbody>
            {others.map((toward) => {
              const cell = cellOf(result, of, toward)!;
              return (
                <tr key={toward}>
                  <th scope="row">
                    <Glyph id={toward} withName /> ／ H{cell.place}
                  </th>
                  <td>
                    {NATURAL_ZH[cell.natural]}／{TEMPORAL_ZH[cell.temporal]}
                  </td>
                  <td style={COMPOUND_STYLE[cell.compound]}>{COMPOUND_ZH[cell.compound]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FriendshipPanel({ chart }: ExtraPanelProps) {
  const [mode, setMode] = useState<Mode>("overview");
  const result = friendshipOf(chart);

  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          查看：
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="overview">概述</option>
            <option value="source">關係來源</option>
          </select>
        </label>
        <span className="spacer" />
        <span className="muted small">本命 D1</span>
      </div>
      {mode === "overview" ? <Overview result={result} /> : <Source result={result} />}
      <p className="muted small">
        {mode === "overview"
          ? "複合敵友關係分五級：至友、友、中立、敵、至敵。每一列是主星怎麼看各欄的對星（關係不一定對稱）。"
          : "宮距 H 是對星從主星所在星座起算的第幾宮；落在第 2、3、4、10、11、12 宮是暫時友，其餘是暫時敵。自然關係與暫時關係合成右欄的複合關係。"}
        規則依 Brihat Parashara Hora Shastra；Rahu、Ketu 沒有公認的自然敵友表，不列入。
      </p>
    </div>
  );
}
