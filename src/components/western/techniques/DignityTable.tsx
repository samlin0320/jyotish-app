// SPDX-License-Identifier: AGPL-3.0-only
// 尊貴分數表：每顆星一列，廟、旺、三分、界、面、陷、弱各一欄，最後加總。
"use client";

import { PointGlyph, SignGlyph } from "@/components/western/Glyph";
import {
  DIGNITY_SCORE,
  type DignityCell,
  type DignityKind,
  type DignityRow,
} from "@/western/classical/dignities";
import { DIGNITY_COLUMN_FULL_ZH, DIGNITY_COLUMN_ZH, PLANET_CHAR } from "@/western/classical/names";
import { POINT_ZH, SIGN_SHORT_ZH, formatArc } from "@/western/names";

const COLUMNS: DignityKind[] = ["domicile", "exaltation", "triplicity", "term", "face", "detriment", "fall"];

function Cell({ cell, kind }: { cell: DignityCell; kind: DignityKind }) {
  if (!cell.ruler) {
    return (
      <td className="t-dig num">
        <span className="muted" aria-label="這個星座沒有這一項">
          —
        </span>
      </td>
    );
  }
  const score = DIGNITY_SCORE[kind];
  return (
    <td className={`t-dig num${cell.isSelf ? " t-self" : ""}`}>
      <span title={`${DIGNITY_COLUMN_FULL_ZH[kind]}主星：${POINT_ZH[cell.ruler]}`}>{PLANET_CHAR[cell.ruler]}</span>
      {cell.isSelf ? (
        <b className={score > 0 ? "t-plus" : "t-minus"}>
          {score > 0 ? "+" : "−"}
          {Math.abs(score)}
        </b>
      ) : null}
    </td>
  );
}

export function DignityTable({ rows, isDayChart }: { rows: DignityRow[]; isDayChart: boolean }) {
  return (
    <div className="stack">
      <div className="table-wrap">
        <table className="w-table t-dig-table">
          <caption className="sr-only">
            每顆星在廟、旺、三分性、界、面、陷、弱七欄的主星，以及尊貴分數加總
          </caption>
          <thead>
            <tr>
              <th scope="col">星體</th>
              <th scope="col">位置</th>
              {COLUMNS.map((kind) => (
                <th key={kind} scope="col" className="num" title={DIGNITY_COLUMN_FULL_ZH[kind]}>
                  {DIGNITY_COLUMN_ZH[kind]}
                </th>
              ))}
              <th scope="col" className="num">
                總分
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">
                  <span className="w-name">
                    <PointGlyph id={row.id} />
                    {POINT_ZH[row.id]}
                  </span>
                </th>
                <td>
                  <span className="w-position">
                    <SignGlyph sign={row.sign} />
                    {SIGN_SHORT_ZH[row.sign]} {formatArc(row.degree)}
                  </span>
                </td>
                {COLUMNS.map((kind) => (
                  <Cell key={kind} cell={row[kind]} kind={kind} />
                ))}
                <td className="num">
                  {row.classical ? (
                    <b className={row.score > 0 ? "t-plus" : row.score < 0 ? "t-minus" : undefined}>{row.score}</b>
                  ) : (
                    <span className="muted">—</span>
                  )}
                  {row.peregrine ? <span className="tag t-tag">外來</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="t-notes stack">
        <p className="muted small">
          粗體與底色代表那一欄的主星就是這一列的星體本身。單字代號：日＝太陽、月＝月亮、水＝水星、金＝金星、
          火＝火星、木＝木星、土＝土星。天王星、海王星、冥王星沒有古典尊貴，只列出位置與那個位置的主星是誰。
        </p>
        <p className="muted small">
          分數採 Lilly 式加權：廟 +5、旺 +4、三分 +3、界 +2、面 +1、陷 −5、弱 −4。
          三分性只計入{isDayChart ? "晝" : "夜"}主星（這張盤是{isDayChart ? "日生盤" : "夜生盤"}）；
          共同主星（participating）另外列在下方，不計分。「外來」（peregrine）指七顆古典行星之一在這個位置
          完全沒有本質尊貴。
        </p>
        <p className="muted small">
          資料表來源：三分性用 Dorothean 晝夜主星（Ptolemy《Tetrabiblos》I.18、Lilly 尊貴表的那一組）；
          界用埃及界（Egyptian terms，Ptolemy I.21）；面用迦勒底順序，牡羊 0°–10° 起於火星。
        </p>
      </div>

      <div className="table-wrap">
        <table className="w-table">
          <caption className="sr-only">各星體所在星座的三分性共同主星</caption>
          <thead>
            <tr>
              <th scope="col">星體</th>
              <th scope="col">三分性共同主星</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((row) => row.classical)
              .map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    <span className="w-name">
                      <PointGlyph id={row.id} />
                      {POINT_ZH[row.id]}
                    </span>
                  </th>
                  <td>
                    {row.participating.ruler ? (
                      <span className={`w-name${row.participating.isSelf ? " t-self-inline" : ""}`}>
                        <PointGlyph id={row.participating.ruler} />
                        {POINT_ZH[row.participating.ruler]}
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
