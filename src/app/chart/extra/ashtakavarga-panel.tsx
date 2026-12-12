// SPDX-License-Identifier: AGPL-3.0-only
// 「八分點（Ashtakavarga）」分頁：上升與七曜各自的 Bhinnashtakavarga，以及七曜總計的 Sarvashtakavarga。
// 計算在 @/core/jyotish/ashtakavarga（BPHS 的 Parashara 貢獻表）。
// 版面比照參考網站的同名分頁：「概述」以宮位為欄（第 1 宮起），「貢獻明細」挑一個對象、以星座為欄列出每個來源給不給點。
"use client";

import { useState } from "react";
import {
  SAV_TOTAL,
  SOURCES,
  ashtakavargaOf,
  type AshtakavargaResult,
  type AshtakavargaTarget,
} from "@/core/jyotish/ashtakavarga";
import { GRAHA_TABLE_ZH } from "@/lib/names";
import { Glyph, signShort, useTerm, type ExtraPanelProps } from "./shared";

type Mode = "overview" | "detail";

const HOUSES = Array.from({ length: 12 }, (_, i) => i);
const RASHIS = HOUSES;
/** 列的順序：上升在最前，接著七曜 */
const ROW_ORDER: AshtakavargaTarget[] = ["lagna", "sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

function SourceLabel({ id, withName = false }: { id: AshtakavargaTarget; withName?: boolean }) {
  if (id === "lagna") {
    return (
      <>
        <span className="glyph asc" title="上升">
          As
        </span>
        {withName ? "上升" : null}
      </>
    );
  }
  return <Glyph id={id} withName={withName} />;
}

const BOLD = { fontWeight: 700 } as const;

function Overview({ result }: { result: AshtakavargaResult }) {
  const term = useTerm();
  const lagna = result.positions.lagna;
  const rashiOfHouse = (h: number) => (lagna + h) % 12;
  const byTarget = new Map(result.bav.map((row) => [row.target, row]));
  return (
    <div className="table-wrap data-table">
      <table>
        <caption className="sr-only">八分點概述：各星在第 1 到第 12 宮的點數</caption>
        <thead>
          <tr>
            <th scope="col">名稱／宮</th>
            {HOUSES.map((h) => (
              <th scope="col" key={h}>
                {h + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">星座</th>
            {HOUSES.map((h) => (
              <td key={h} className="muted">
                {signShort(rashiOfHouse(h), term)}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row" style={BOLD} title={`合計 ${result.savTotal} 點`}>
              七曜總計
            </th>
            {HOUSES.map((h) => (
              <td className="num" key={h} style={BOLD}>
                {result.sav[rashiOfHouse(h)]}
              </td>
            ))}
          </tr>
          {ROW_ORDER.map((target) => {
            const row = byTarget.get(target)!;
            return (
              <tr key={target}>
                <th scope="row" title={`合計 ${row.total} 點`}>
                  <SourceLabel id={target} withName />
                </th>
                {HOUSES.map((h) => {
                  const rashi = rashiOfHouse(h);
                  return (
                    <td
                      className="num"
                      key={h}
                      style={result.positions[target] === rashi ? BOLD : undefined}
                      title={result.positions[target] === rashi ? "自己所在的宮" : undefined}
                    >
                      {row.points[rashi]}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Detail({ result }: { result: AshtakavargaResult }) {
  const term = useTerm();
  const [target, setTarget] = useState<AshtakavargaTarget>("sun");
  const row = result.bav.find((r) => r.target === target)!;
  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          評分對象：
          <select value={target} onChange={(e) => setTarget(e.target.value as AshtakavargaTarget)}>
            {SOURCES.map((id) => (
              <option key={id} value={id}>
                {id === "lagna" ? "上升" : GRAHA_TABLE_ZH[id]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="table-wrap data-table">
        <table>
          <caption className="sr-only">貢獻明細：每個來源在各星座給不給點，1 表示給一點</caption>
          <thead>
            <tr>
              <th scope="col">來源</th>
              {RASHIS.map((rashi) => (
                <th scope="col" key={rashi}>
                  {signShort(rashi, term)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SOURCES.map((source) => {
              const marks: number[] = RASHIS.map((rashi) => (row.contributors[rashi].includes(source) ? 1 : 0));
              return (
                <tr key={source}>
                  <th scope="row" title={`合計 ${marks.reduce((a, b) => a + b, 0)} 點`}>
                    <SourceLabel id={source} withName />
                  </th>
                  {marks.map((m, rashi) => (
                    <td
                      className={m ? "num" : "num muted"}
                      key={rashi}
                      style={result.positions[source] === rashi ? BOLD : undefined}
                      title={result.positions[source] === rashi ? "這個來源自己所在的星座" : undefined}
                    >
                      {m}
                    </td>
                  ))}
                </tr>
              );
            })}
            <tr>
              <th scope="row" style={BOLD} title={`合計 ${row.total} 點`}>
                BAV
              </th>
              {RASHIS.map((rashi) => (
                <td className="num" key={rashi} style={BOLD}>
                  {row.points[rashi]}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AshtakavargaPanel({ chart }: ExtraPanelProps) {
  const [mode, setMode] = useState<Mode>("overview");
  const result = ashtakavargaOf(chart);
  if (!result) {
    return (
      <p className="notice" role="note">
        出生時間不明，沒有上升星座。上升是八分點的八個參照點之一，所以這一項無法計算。
      </p>
    );
  }

  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          查看：
          <select value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
            <option value="overview">概述</option>
            <option value="detail">貢獻明細</option>
          </select>
        </label>
        <span className="spacer" />
        <span className="muted small">本命 D1・Parashara</span>
      </div>
      {mode === "overview" ? <Overview result={result} /> : <Detail result={result} />}
      <p className="muted small">
        {mode === "overview"
          ? `欄是從上升起算的第 1 到第 12 宮。「七曜總計」是 Sarvashtakavarga（太陽到土星相加，固定 ${SAV_TOTAL} 點）；上升那一列另外列出，不計入總計。粗體是該星自己所在的宮；游標停在列名上可看該列合計。`
          : "每一列是一個來源（七曜與上升），1 表示它在這個星座給評分對象一點；最後一列是評分對象在各星座的點數。粗體是來源自己所在的星座。"}
        貢獻表依 Brihat Parashara Hora Shastra 第 66 章。
      </p>
    </div>
  );
}
