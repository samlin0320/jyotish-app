// SPDX-License-Identifier: AGPL-3.0-only
// 映點與反映點：互成映點的星體對，以及每顆星的映點位置。
"use client";

import { useState } from "react";
import { PointGlyph, SignGlyph } from "@/components/western/Glyph";
import { antisciaRows, findAntiscia, type AntisciaInput } from "@/western/classical/antiscia";
import { ANTISCIA_KIND_ZH } from "@/western/classical/names";
import { POINT_ZH, SIGN_SHORT_ZH, formatArc, formatZodiac } from "@/western/names";

function Position({ sign, degree }: { sign: number; degree: number }) {
  return (
    <span className="w-position">
      <SignGlyph sign={sign} />
      {SIGN_SHORT_ZH[sign]} {formatArc(degree)}
    </span>
  );
}

export function AntisciaPanel({ points }: { points: AntisciaInput[] }) {
  const [orb, setOrb] = useState(1);
  const pairs = findAntiscia(points, orb);
  const rows = antisciaRows(points);

  return (
    <div className="stack">
      <div className="t-controls">
        <div className="field">
          <label htmlFor="antiscia-orb">容許度（度）</label>
          <input
            id="antiscia-orb"
            type="number"
            min={0}
            max={5}
            step={0.5}
            value={orb}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) setOrb(Math.min(5, Math.max(0, v)));
            }}
          />
        </div>
        <p className="muted small" role="status">
          容許度 {orb}° 之內共 {pairs.length} 組。
        </p>
      </div>

      {pairs.length === 0 ? (
        <p className="muted">這個容許度之內沒有互成映點的星體。</p>
      ) : (
        <div className="table-wrap">
          <table className="w-table">
            <caption className="sr-only">互成映點或反映點的星體對</caption>
            <thead>
              <tr>
                <th scope="col">星體</th>
                <th scope="col">種類</th>
                <th scope="col">映點位置</th>
                <th scope="col">落在</th>
                <th scope="col" className="num">
                  差距
                </th>
              </tr>
            </thead>
            <tbody>
              {pairs.map((pair) => (
                <tr key={`${pair.a}-${pair.b}-${pair.kind}`}>
                  <th scope="row">
                    <span className="w-name">
                      <PointGlyph id={pair.a} />
                      {POINT_ZH[pair.a]}
                    </span>
                  </th>
                  <td>{ANTISCIA_KIND_ZH[pair.kind]}</td>
                  <td>{formatZodiac(pair.target)}</td>
                  <td>
                    <span className="w-name">
                      <PointGlyph id={pair.b} />
                      {POINT_ZH[pair.b]}
                    </span>
                  </td>
                  <td className="num">{formatArc(pair.orb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="table-wrap">
        <table className="w-table">
          <caption className="sr-only">每顆星的映點與反映點位置</caption>
          <thead>
            <tr>
              <th scope="col">星體</th>
              <th scope="col">本位</th>
              <th scope="col">映點</th>
              <th scope="col">反映點</th>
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
                <td>{formatZodiac(row.longitude)}</td>
                <td>
                  <Position sign={row.antiscionSign} degree={row.antiscionDegree} />
                </td>
                <td>
                  <Position sign={row.contraSign} degree={row.contraDegree} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="t-notes stack">
        <p className="muted small">
          映點（antiscion）以 0° 巨蟹—0° 摩羯這條至點軸鏡射：映點 = 180° − 黃經。一對映點離至點軸等距，
          等於「同一個日照長度的另一邊」。反映點（contra-antiscion）改以 0° 牡羊—0° 天秤的分點軸鏡射，
          也就是映點的對面。
        </p>
        <p className="muted small">
          映點關係是互相的：A 的映點落在 B 上時，B 的映點也一定落在 A 上，所以每一組只列一次。
          採用 William Lilly 一系的傳統定義。
        </p>
      </div>
    </div>
  );
}
