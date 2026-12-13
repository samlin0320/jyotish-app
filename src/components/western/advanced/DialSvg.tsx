// SPDX-License-Identifier: AGPL-3.0-only
// 90 度盤的圓盤。只負責畫圖，不做任何占星計算（位置與接觸由 @/western/advanced/dial 算好傳進來）。
// 整個圓周代表 90°，所以盤上 1° 等於畫面上的 4°；合、刑、沖三種硬相位會重疊在同一個位置。
// 線條、配色與排版都是自己畫的，沒有沿用任何外部素材。
"use client";

import { POINT_ZH, formatArc } from "@/western/names";
import type { PointId } from "@/western/types";
import { ANGLE_LABEL, POINT_GLYPHS } from "../glyphs";
import { SvgGlyph } from "../Glyph";

const SIZE = 640;
const C = SIZE / 2;
const R_OUTER = 300;
const R_TICK_INNER = 268;
const R_GLYPH = 236;
const R_INNER = 200;
/** 盤上 1° 等於畫面上幾度 */
const SCALE = 4;
/** 相鄰兩個符號之間至少隔幾個盤上度數，擠在一起時會自動錯開 */
const MIN_GAP = 2.2;

export interface DialPoint {
  id: PointId;
  dial: number;
  longitude: number;
}

/** 盤上位置換成畫面座標。0° 在正上方，順時針增加 */
function place(dial: number, radius: number): { x: number; y: number } {
  const angle = ((dial * SCALE - 90) * Math.PI) / 180;
  return { x: C + radius * Math.cos(angle), y: C + radius * Math.sin(angle) };
}

/** 把擠在一起的位置推開，回傳每個點的顯示位置（仍以盤上度數表示） */
function spread(points: DialPoint[]): Map<PointId, number> {
  const sorted = [...points].sort((a, b) => a.dial - b.dial);
  const out = new Map<PointId, number>();
  const n = sorted.length;
  if (n === 0) return out;
  const gap = Math.min(MIN_GAP, (90 / n) * 0.9);
  const a = sorted.map((s) => s.dial);
  for (let iter = 0; iter < 400; iter += 1) {
    let moved = false;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      if (i === j) break;
      const between = a[j] - a[i] + (j === 0 ? 90 : 0);
      if (between < gap - 1e-6) {
        const push = (gap - between) / 2;
        a[i] -= push;
        a[j] += push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  sorted.forEach((s, i) => out.set(s.id, a[i]));
  return out;
}

export function DialSvg({
  points,
  axisDial,
  title,
  selected = null,
  onSelect,
}: {
  points: DialPoint[];
  axisDial: number;
  title: string;
  selected?: PointId | null;
  onSelect?: (id: PointId) => void;
}) {
  const shown = spread(points);
  const ticks: number[] = [];
  for (let d = 0; d < 90; d += 1) ticks.push(d);

  const axisLine = (dial: number) => {
    const from = place(dial, R_INNER);
    const to = place(dial, R_OUTER);
    return { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
  };

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="a-dial"
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>
      <circle cx={C} cy={C} r={R_OUTER} className="a-dial-ring" />
      <circle cx={C} cy={C} r={R_TICK_INNER} className="a-dial-ring" />
      <circle cx={C} cy={C} r={R_INNER} className="a-dial-ring" />

      {ticks.map((d) => {
        const major = d % 5 === 0;
        const from = place(d, R_TICK_INNER);
        const to = place(d, major ? R_OUTER : R_OUTER - 9);
        return (
          <line
            key={d}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            className={major ? "a-dial-tick major" : "a-dial-tick"}
          />
        );
      })}

      {ticks
        .filter((d) => d % 5 === 0)
        .map((d) => {
          const at = place(d, (R_TICK_INNER + R_OUTER) / 2);
          return (
            <text key={d} x={at.x} y={at.y} className="a-dial-label" textAnchor="middle" dominantBaseline="middle">
              {d}°
            </text>
          );
        })}

      {/* 分析軸，以及它的 +22.5° 與 +67.5° 記號（八分之一盤的分點） */}
      <line {...axisLine(axisDial)} className="a-dial-axis" />
      {[22.5, 67.5].map((offset) => (
        <line key={offset} {...axisLine((axisDial + offset) % 90)} className="a-dial-axis sub" />
      ))}

      {points.map((p) => {
        const dial = shown.get(p.id) ?? p.dial;
        const at = place(dial, R_GLYPH);
        const foot = place(p.dial, R_INNER);
        const shape = POINT_GLYPHS[p.id];
        const label = ANGLE_LABEL[p.id];
        const active = p.id === selected;
        return (
          <g
            key={p.id}
            className={active ? "a-dial-point selected" : "a-dial-point"}
            onClick={onSelect ? () => onSelect(p.id) : undefined}
          >
            <title>{`${POINT_ZH[p.id]} 盤上 ${formatArc(p.dial)}`}</title>
            <line x1={at.x} y1={at.y} x2={foot.x} y2={foot.y} className="a-dial-stem" />
            {shape ? (
              <SvgGlyph shape={shape} x={at.x} y={at.y} size={20} />
            ) : (
              <text x={at.x} y={at.y} className="a-dial-angle" textAnchor="middle" dominantBaseline="middle">
                {label ?? POINT_ZH[p.id]}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
