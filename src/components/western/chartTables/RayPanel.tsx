// SPDX-License-Identifier: AGPL-3.0-only
// 「光線」分頁：圍攻、傳遞光線、收集光線，附上參與星體與圍攻容許度兩個選項。
"use client";

import { useId, useState } from "react";
import { ASPECT_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import {
  BESIEGE_ORB_MODES,
  RAY_BODY_SETS,
  rayReport,
  type BesiegeOrbMode,
  type RayBodySet,
  type RayInput,
} from "@/western/tables/rays";
import type { Orbs, PlanetId } from "@/western/types";
import { PointGlyph, SignGlyph } from "../Glyph";
import { BESIEGE_ORB_MODE_ZH, RAY_BODY_SET_ZH } from "./names";

function Name({ id }: { id: PlanetId }) {
  return (
    <span className="w-name">
      <PointGlyph id={id} />
      <span>{POINT_ZH[id]}</span>
    </span>
  );
}

function Position({ longitude }: { longitude: number }) {
  const sign = Math.floor((((longitude % 360) + 360) % 360) / 30) % 12;
  const degree = (((longitude % 360) + 360) % 360) - sign * 30;
  return (
    <span className="w-name">
      <SignGlyph sign={sign} />
      <span className="sr-only">{SIGN_ZH[sign]}</span>
      <span className="num">{formatArc(degree)}</span>
    </span>
  );
}

export function RayPanel({ points, orbs }: { points: RayInput[]; orbs: Orbs }) {
  const [bodySet, setBodySet] = useState<RayBodySet>("classical7");
  const [orbMode, setOrbMode] = useState<BesiegeOrbMode>("aspect");
  const base = useId();
  const report = rayReport(points, orbs, bodySet, orbMode);
  const empty =
    report.besiegements.length === 0 && report.translations.length === 0 && report.collections.length === 0;

  return (
    <div className="stack">
      <div className="t-controls">
        <div className="field">
          <label htmlFor={`${base}-set`}>光線：參與的星體</label>
          <select id={`${base}-set`} value={bodySet} onChange={(e) => setBodySet(e.target.value as RayBodySet)}>
            {RAY_BODY_SETS.map((id) => (
              <option key={id} value={id}>
                {RAY_BODY_SET_ZH[id]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${base}-orb`}>圍攻：容許度</label>
          <select id={`${base}-orb`} value={orbMode} onChange={(e) => setOrbMode(e.target.value as BesiegeOrbMode)}>
            {BESIEGE_ORB_MODES.map((id) => (
              <option key={id} value={id}>
                {BESIEGE_ORB_MODE_ZH[id]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {empty ? (
        <p className="muted">在目前的選項下沒有圍攻、傳遞光線或收集光線。</p>
      ) : (
        <ul className="ct-feature-list">
          {report.besiegements.map((row) => (
            <li key={`b-${row.target}-${row.after.id}-${row.before.id}`}>
              <Name id={row.target} />
              <Position longitude={row.targetLongitude} />
              <span>被</span>
              <Name id={row.after.id} />
              <span className={`muted w-aspect-${row.after.type}`}>（{row.after.angle}°）</span>
              <span>和</span>
              <Name id={row.before.id} />
              <span className={`muted w-aspect-${row.before.type}`}>（{row.before.angle}°）</span>
              <strong>圍攻</strong>
            </li>
          ))}
          {report.translations.map((row) => (
            <li key={`t-${row.by}-${row.from}-${row.to}`}>
              <Name id={row.by} />
              <span>把光線從</span>
              <Name id={row.from} />
              <span className={`muted w-aspect-${row.fromAspect}`}>（{ASPECT_ZH[row.fromAspect]}）</span>
              <span>向</span>
              <Name id={row.to} />
              <span className={`muted w-aspect-${row.toAspect}`}>（{ASPECT_ZH[row.toAspect]}）</span>
              <strong>傳遞</strong>
            </li>
          ))}
          {report.collections.map((row) => (
            <li key={`c-${row.to}`}>
              <Name id={row.to} />
              <span>從</span>
              {row.from.map((id, index) => (
                <span key={id} className="w-name">
                  {index > 0 ? <span>、</span> : null}
                  <Name id={id} />
                </span>
              ))}
              <strong>收集光線</strong>
            </li>
          ))}
        </ul>
      )}

      <p className="muted small">
        圍攻看的是目標前後兩側各有一道別的星投來的相位光線；前後各有多道時，每一種組合各列一列。
        傳遞光線取 William Lilly 的說法：走得比兩端都快的那一顆，正在離開其中一邊、同時正在接近另一邊。
        收集光線是兩顆以上的星同時正在接近同一顆。
      </p>
    </div>
  );
}
