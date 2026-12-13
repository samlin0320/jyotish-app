// SPDX-License-Identifier: AGPL-3.0-only
// 地平占星的方位羅盤。只負責畫圖，方位角與地平高度由 @/western/advanced/localSpace 算好傳進來。
// 正北在上、正東在右，與一般地圖一致。每顆星從圓心拉出一條線，就是地平占星的「方位線」。
"use client";

import { compassName, type LocalSpacePoint } from "@/western/advanced/localSpace";
import { POINT_ZH, formatArc } from "@/western/names";
import type { PointId } from "@/western/types";
import { ANGLE_LABEL, POINT_GLYPHS } from "../glyphs";
import { SvgGlyph } from "../Glyph";

const SIZE = 640;
const C = SIZE / 2;
const R_OUTER = 290;
const R_GLYPH = 258;
const R_RING = 226;
/** 符號之間至少隔幾度 */
const MIN_GAP = 9;

const CARDINALS = [
  { azimuth: 0, label: "北" },
  { azimuth: 90, label: "東" },
  { azimuth: 180, label: "南" },
  { azimuth: 270, label: "西" },
];

function place(azimuth: number, radius: number): { x: number; y: number } {
  const angle = ((azimuth - 90) * Math.PI) / 180;
  return { x: C + radius * Math.cos(angle), y: C + radius * Math.sin(angle) };
}

/** 把擠在一起的方位推開，回傳每個點的顯示方位 */
function spread(points: LocalSpacePoint[]): Map<PointId, number> {
  const sorted = [...points].sort((a, b) => a.azimuth - b.azimuth);
  const out = new Map<PointId, number>();
  const n = sorted.length;
  if (n === 0) return out;
  const gap = Math.min(MIN_GAP, (360 / n) * 0.9);
  const a = sorted.map((s) => s.azimuth);
  for (let iter = 0; iter < 400; iter += 1) {
    let moved = false;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      if (i === j) break;
      const between = a[j] - a[i] + (j === 0 ? 360 : 0);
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

export function CompassSvg({
  points,
  title,
  selected = null,
  onSelect,
}: {
  points: LocalSpacePoint[];
  title: string;
  selected?: PointId | null;
  onSelect?: (id: PointId) => void;
}) {
  const shown = spread(points);
  const ticks: number[] = [];
  for (let a = 0; a < 360; a += 5) ticks.push(a);

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="a-dial"
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>
      <circle cx={C} cy={C} r={R_RING} className="a-dial-ring" />
      <circle cx={C} cy={C} r={R_OUTER} className="a-dial-ring" />

      {ticks.map((a) => {
        const major = a % 45 === 0;
        const from = place(a, R_OUTER - (major ? 18 : 9));
        const to = place(a, R_OUTER);
        return (
          <line
            key={a}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            className={major ? "a-dial-tick major" : "a-dial-tick"}
          />
        );
      })}

      {CARDINALS.map(({ azimuth, label }) => {
        const at = place(azimuth, R_OUTER - 34);
        return (
          <text key={label} x={at.x} y={at.y} className="a-compass-cardinal" textAnchor="middle" dominantBaseline="middle">
            {label}
          </text>
        );
      })}

      {points.map((p) => {
        const display = shown.get(p.id) ?? p.azimuth;
        const at = place(display, R_GLYPH);
        const edge = place(p.azimuth, R_RING);
        const shape = POINT_GLYPHS[p.id];
        const above = p.altitude >= 0;
        const classes = ["a-compass-point"];
        if (!above) classes.push("below");
        if (p.id === selected) classes.push("selected");
        return (
          <g key={p.id} className={classes.join(" ")} onClick={onSelect ? () => onSelect(p.id) : undefined}>
            <title>
              {`${POINT_ZH[p.id]} ${compassName(p.azimuth)} ${formatArc(p.azimuth)}、地平${above ? "上" : "下"} ${formatArc(Math.abs(p.altitude))}`}
            </title>
            <line x1={C} y1={C} x2={edge.x} y2={edge.y} className="a-compass-line" />
            {shape ? (
              <SvgGlyph shape={shape} x={at.x} y={at.y} size={20} />
            ) : (
              <text x={at.x} y={at.y} className="a-dial-angle" textAnchor="middle" dominantBaseline="middle">
                {ANGLE_LABEL[p.id] ?? POINT_ZH[p.id]}
              </text>
            )}
          </g>
        );
      })}

      <circle cx={C} cy={C} r={3} className="a-compass-hub" />
    </svg>
  );
}
