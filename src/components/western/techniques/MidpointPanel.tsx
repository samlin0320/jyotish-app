// SPDX-License-Identifier: AGPL-3.0-only
// 中點：全部兩兩中點、90 度盤上的中點樹。
"use client";

import { useState } from "react";
import { PointGlyph } from "@/components/western/Glyph";
import { MIDPOINT_RELATION_ZH } from "@/western/classical/names";
import { allMidpoints, midpointTree, type MidpointInput } from "@/western/classical/midpoints";
import { POINT_ZH, formatArc, formatZodiac } from "@/western/names";
import type { PointId } from "@/western/types";

export function MidpointPanel({ points }: { points: MidpointInput[] }) {
  const [orb, setOrb] = useState(1);
  const [dial, setDial] = useState(true);
  const [selected, setSelected] = useState<PointId>(points[0]?.id ?? "sun");

  const midpoints = allMidpoints(points);
  const tree = midpointTree(selected, points, midpoints, orb, dial);
  const sorted = [...midpoints].sort((a, b) => a.longitude - b.longitude);

  return (
    <div className="stack">
      <div className="t-controls">
        <div className="field">
          <label htmlFor="mid-point">看哪顆星的中點樹</label>
          <select id="mid-point" value={selected} onChange={(e) => setSelected(e.target.value as PointId)}>
            {points.map((p) => (
              <option key={p.id} value={p.id}>
                {POINT_ZH[p.id]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="mid-orb">容許度（度）</label>
          <input
            id="mid-orb"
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
        <div className="field">
          <label htmlFor="mid-dial">用 90 度盤（合、刑、沖都算）</label>
          <input id="mid-dial" type="checkbox" checked={dial} onChange={(e) => setDial(e.target.checked)} />
        </div>
      </div>

      <h3>
        {POINT_ZH[selected]} 的中點樹
        <span className="muted small">　{tree.length} 組</span>
      </h3>
      {tree.length === 0 ? (
        <p className="muted">這個容許度之內沒有中點落在{POINT_ZH[selected]}上。</p>
      ) : (
        <div className="table-wrap">
          <table className="w-table">
            <caption className="sr-only">落在這顆星上的中點</caption>
            <thead>
              <tr>
                <th scope="col">中點</th>
                <th scope="col">中點位置</th>
                <th scope="col">關係</th>
                <th scope="col" className="num">
                  差距
                </th>
              </tr>
            </thead>
            <tbody>
              {tree.map((hit) => (
                <tr key={`${hit.midpoint.a}-${hit.midpoint.b}`}>
                  <th scope="row">
                    <span className="w-name-list">
                      <span className="w-name">
                        <PointGlyph id={hit.midpoint.a} />
                        {POINT_ZH[hit.midpoint.a]}
                      </span>
                      <span aria-hidden="true">／</span>
                      <span className="w-name">
                        <PointGlyph id={hit.midpoint.b} />
                        {POINT_ZH[hit.midpoint.b]}
                      </span>
                    </span>
                  </th>
                  <td>{formatZodiac(hit.midpoint.longitude)}</td>
                  <td>{MIDPOINT_RELATION_ZH[hit.relation]}</td>
                  <td className="num">{formatArc(hit.orb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <details className="t-details">
        <summary>全部中點（{midpoints.length} 組，依黃經排序）</summary>
        <div className="table-wrap">
          <table className="w-table">
            <caption className="sr-only">所有兩兩星體的中點</caption>
            <thead>
              <tr>
                <th scope="col">中點</th>
                <th scope="col">近中點</th>
                <th scope="col">對面</th>
                <th scope="col" className="num">
                  90 度盤
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((m) => (
                <tr key={`${m.a}-${m.b}`}>
                  <th scope="row">
                    {POINT_ZH[m.a]}／{POINT_ZH[m.b]}
                  </th>
                  <td>{formatZodiac(m.longitude)}</td>
                  <td>{formatZodiac(m.opposite)}</td>
                  <td className="num">{formatArc(m.dial)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <div className="t-notes stack">
        <p className="muted small">
          中點取「近中點」，也就是兩顆星之間較短那一段弧的正中央；它的對面點（+180°）在傳統上算同一條中點軸，
          所以一併列出。
        </p>
        <p className="muted small">
          90 度盤（dial）沿用 Witte、Ebertin 的漢堡學派做法：把黃經對 90° 取餘數，合、刑、沖三種硬相位就重疊成
          同一個位置。取消勾選時只算合與沖。中點樹依慣例不列含有這顆星自己的組合。
        </p>
      </div>
    </div>
  );
}
