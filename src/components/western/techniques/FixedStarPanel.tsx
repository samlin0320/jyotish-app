// SPDX-License-Identifier: AGPL-3.0-only
// 恆星：與本命星體的合相，以及整張星表在出生時刻的位置。
"use client";

import { useState } from "react";
import { PointGlyph, SignGlyph } from "@/components/western/Glyph";
import { starConjunctions, type StarConjunctionInput, type StarPosition } from "@/western/classical/fixedStars";
import { POINT_ZH, SIGN_SHORT_ZH, formatArc } from "@/western/names";

function Position({ sign, degree }: { sign: number; degree: number }) {
  return (
    <span className="w-position">
      <SignGlyph sign={sign} />
      {SIGN_SHORT_ZH[sign]} {formatArc(degree)}
    </span>
  );
}

export function FixedStarPanel({
  positions,
  points,
}: {
  positions: StarPosition[];
  points: StarConjunctionInput[];
}) {
  const [orb, setOrb] = useState(1);
  const hits = starConjunctions(positions, points, orb);

  return (
    <div className="stack">
      <div className="t-controls">
        <div className="field">
          <label htmlFor="star-orb">合相容許度（度）</label>
          <input
            id="star-orb"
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
          容許度 {orb}° 之內共 {hits.length} 組。
        </p>
      </div>

      {hits.length === 0 ? (
        <p className="muted">這個容許度之內沒有恆星與盤上的星體同度。把容許度調大一點再看看。</p>
      ) : (
        <div className="table-wrap">
          <table className="w-table">
            <caption className="sr-only">恆星與本命星體的合相</caption>
            <thead>
              <tr>
                <th scope="col">恆星</th>
                <th scope="col">位置</th>
                <th scope="col">星體</th>
                <th scope="col" className="num">
                  差距
                </th>
              </tr>
            </thead>
            <tbody>
              {hits.map((hit) => (
                <tr key={`${hit.star.id}-${hit.point}`}>
                  <th scope="row">
                    {hit.star.nameZh ?? hit.star.name}
                    <span className="muted small t-latin">
                      {hit.star.name}　{hit.star.designation}
                    </span>
                  </th>
                  <td>
                    <Position sign={hit.position.sign} degree={hit.position.degree} />
                  </td>
                  <td>
                    <span className="w-name">
                      <PointGlyph id={hit.point} />
                      {POINT_ZH[hit.point]}
                    </span>
                  </td>
                  <td className="num">{formatArc(hit.orb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="t-details">
        <summary>整張恆星表（{positions.length} 顆，出生時刻的位置）</summary>
        <div className="table-wrap">
          <table className="w-table">
            <caption className="sr-only">恆星表在出生時刻的黃經與黃緯</caption>
            <thead>
              <tr>
                <th scope="col">恆星</th>
                <th scope="col">拜耳命名</th>
                <th scope="col" className="num">
                  星等
                </th>
                <th scope="col">黃經</th>
                <th scope="col" className="num">
                  黃緯
                </th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => (
                <tr key={p.star.id}>
                  <th scope="row">
                    {p.star.nameZh ?? p.star.name}
                    <span className="muted small t-latin">{p.star.name}</span>
                  </th>
                  <td>{p.star.designation}</td>
                  <td className="num">{p.star.magnitude.toFixed(2)}</td>
                  <td>
                    <Position sign={p.sign} degree={p.degree} />
                  </td>
                  <td className="num">
                    {p.latitude < 0 ? "−" : "+"}
                    {formatArc(Math.abs(p.latitude))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="t-notes stack">
        <p className="muted small">
          星表存的是 J2000.0 的赤經、赤緯與自行，計算時先把自行加上去，再用 IAU 1976（Lieske）的歲差三角
          轉到出生時刻的平赤道，最後用這張盤的黃赤交角換成黃經。歲差大約每 72 年 1 度。
        </p>
        <p className="muted small">
          合相只比對黃經，不看黃緯；黃緯高的恆星（例如織女一、天津四）實際上離黃道很遠，傳統上仍以黃經同度論。
          這裡不含光行差、章動與恆星視差，所以不要拿去做角秒級的比對。
        </p>
      </div>
    </div>
  );
}
