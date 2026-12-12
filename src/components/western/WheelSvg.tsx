// SPDX-License-Identifier: AGPL-3.0-only
// 西洋本命盤的圓盤。只負責畫圖，不做任何占星計算。
// 由外到內：星座環（星座符號與守護星）、宮位環（宮位數字）、內盤（行星、相位線）。
// 上升點固定在正左方，星座逆時針排列。
"use client";

import type { Ref } from "react";
import { MODERN_CO_RULERS, SIGN_RULERS } from "@/western/constants";
import { ASPECT_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import type { Aspect, PointId, PointPosition, WesternChart } from "@/western/types";
import { SvgGlyph, elementClass } from "./Glyph";
import { ANGLE_LABEL, POINT_GLYPHS, SIGN_GLYPHS } from "./glyphs";

const SIZE = 640;
const C = SIZE / 2;
const R_OUTER = 296;
const R_SIGN_INNER = 250;
const R_HOUSE_INNER = 226;
const R_GLYPH = 198;
const R_DEGREE = 173;
const R_DOT = 150;
const R_AXIS = 312;
/** 相鄰兩個行星符號之間至少隔幾度，擠在一起時會自動錯開 */
const MIN_GAP = 9.5;

/** 圓盤上不畫的點：下降與天底只是上升、天頂的對面，軸線已經表達了 */
const HIDDEN: PointId[] = ["dsc", "ic"];

const norm360 = (x: number) => ((x % 360) + 360) % 360;

/** 把擠在一起的角度推開，回傳每個點的顯示角度 */
function spreadAngles(items: { id: PointId; angle: number }[], minGap: number): Map<PointId, number> {
  const sorted = [...items].sort((a, b) => a.angle - b.angle);
  const n = sorted.length;
  const out = new Map<PointId, number>();
  if (n === 0) return out;
  const gap = Math.min(minGap, (360 / n) * 0.92);
  const a = sorted.map((s) => s.angle);
  for (let iter = 0; iter < 400; iter++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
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

export interface WheelSvgProps {
  chart: WesternChart;
  title: string;
  selected?: PointId | null;
  onSelect?: (id: PointId) => void;
  /** 在行星符號旁標出星座內的度數 */
  showDegrees?: boolean;
  svgRef?: Ref<SVGSVGElement>;
}

export function WheelSvg({ chart, title, selected = null, onSelect, showDegrees = false, svgRef }: WheelSvgProps) {
  // 出生時間不明時沒有上升點，改以牡羊 0° 在正左方
  const base = chart.houses ? chart.houses.ascendant : 0;
  const polar = (longitude: number, r: number): [number, number] => {
    const t = ((180 + longitude - base) * Math.PI) / 180;
    return [C + r * Math.cos(t), C - r * Math.sin(t)];
  };
  const line = (longitude: number, r1: number, r2: number) => {
    const [x1, y1] = polar(longitude, r1);
    const [x2, y2] = polar(longitude, r2);
    return { x1, y1, x2, y2 };
  };

  const shown = chart.points.filter((p) => !HIDDEN.includes(p.id));
  const display = spreadAngles(
    shown.map((p) => ({ id: p.id, angle: norm360(p.longitude - base) })),
    MIN_GAP,
  );
  const byId = new Map<PointId, PointPosition>(chart.points.map((p) => [p.id, p]));
  const dot = (id: PointId) => polar(byId.get(id)!.longitude, R_DOT);

  const involves = (a: Aspect) => selected !== null && (a.a === selected || a.b === selected);
  const maxOrb = Math.max(...Object.values(chart.meta.orbs), 1);

  const describe = (p: PointPosition) =>
    `${POINT_ZH[p.id]}，${SIGN_ZH[p.sign]} ${formatArc(p.degree)}${p.house !== null ? `，第 ${p.house} 宮` : ""}${
      p.retrograde ? "，逆行" : ""
    }`;

  return (
    <svg
      ref={svgRef}
      className="w-wheel"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="group"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* 三層底色 */}
      <circle className="w-band" cx={C} cy={C} r={R_OUTER} />
      <circle className="w-ring" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="w-disc" cx={C} cy={C} r={R_HOUSE_INNER} />

      {/* 星座環 */}
      {SIGN_GLYPHS.map((shape, sign) => {
        const mid = sign * 30 + 15;
        const [gx, gy] = polar(mid, (R_OUTER + R_SIGN_INNER) / 2);
        const [rx, ry] = polar(mid - 9.5, (R_OUTER + R_SIGN_INNER) / 2);
        const modern = MODERN_CO_RULERS[sign];
        const [mx, my] = polar(mid + 9.5, (R_OUTER + R_SIGN_INNER) / 2);
        return (
          <g key={sign}>
            <line className="w-sign-line" {...line(sign * 30, R_SIGN_INNER, R_OUTER)} />
            <g className={elementClass(sign)}>
              <title>{`${SIGN_ZH[sign]}，守護星：${POINT_ZH[SIGN_RULERS[sign]]}${modern ? `、${POINT_ZH[modern]}` : ""}`}</title>
              <SvgGlyph shape={shape} x={gx} y={gy} size={25} strokeWidth={2} />
            </g>
            <SvgGlyph className="w-ruler" shape={POINT_GLYPHS[SIGN_RULERS[sign]]!} x={rx} y={ry} size={13} strokeWidth={1.2} />
            {modern ? (
              <SvgGlyph className="w-ruler" shape={POINT_GLYPHS[modern]!} x={mx} y={my} size={13} strokeWidth={1.2} />
            ) : null}
          </g>
        );
      })}

      {/* 宮頭線與宮位數字 */}
      {chart.houses
        ? chart.houses.cusps.map((cusp, i) => {
            const next = chart.houses!.cusps[(i + 1) % 12].longitude;
            const mid = cusp.longitude + norm360(next - cusp.longitude) / 2;
            const [tx, ty] = polar(mid, (R_SIGN_INNER + R_HOUSE_INNER) / 2);
            return (
              <g key={cusp.house}>
                <line className="w-cusp" {...line(cusp.longitude, 0, R_SIGN_INNER)} />
                <text className="w-house-num" x={tx} y={ty} textAnchor="middle" dominantBaseline="central">
                  <title>{`第 ${cusp.house} 宮，宮頭 ${SIGN_ZH[cusp.sign]} ${formatArc(cusp.degree)}`}</title>
                  {cusp.house}
                </text>
              </g>
            );
          })
        : null}

      {/* 上升－下降、天頂－天底兩條軸線，穿出最外圈 */}
      {chart.houses ? (
        <g className="w-axis">
          <line {...line(chart.houses.ascendant, 0, R_AXIS)} />
          <line {...line(chart.houses.ascendant + 180, 0, R_AXIS)} />
          <line {...line(chart.houses.mc, 0, R_AXIS)} />
          <line {...line(chart.houses.mc + 180, 0, R_AXIS)} />
        </g>
      ) : null}

      <circle className="w-outline" cx={C} cy={C} r={R_OUTER} />
      <circle className="w-outline" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="w-outline" cx={C} cy={C} r={R_HOUSE_INNER} />

      {/* 相位線 */}
      <g className={selected ? "w-aspects has-selection" : "w-aspects"}>
        {chart.aspects.map((a) => {
          const [x1, y1] = dot(a.a);
          const [x2, y2] = dot(a.b);
          const strength = 1 - Math.min(1, a.orb / maxOrb);
          return (
            <line
              key={`${a.a}-${a.b}`}
              className={`w-aspect-line w-aspect-${a.type}${involves(a) ? " active" : ""}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeOpacity={0.4 + 0.6 * strength}
            >
              <title>{`${POINT_ZH[a.a]}與${POINT_ZH[a.b]}${ASPECT_ZH[a.type]}，差距 ${formatArc(a.orb)}`}</title>
            </line>
          );
        })}
      </g>

      {/* 行星與虛點 */}
      {shown.map((p) => {
        const angle = display.get(p.id)! + base;
        const [gx, gy] = polar(angle, R_GLYPH);
        const [dx, dy] = polar(p.longitude, R_DOT);
        const [lx, ly] = polar(angle, showDegrees ? R_DEGREE - 9 : R_GLYPH - 15);
        const [tx, ty] = polar(angle, R_DEGREE);
        const shape = POINT_GLYPHS[p.id];
        const isSelected = p.id === selected;
        const interactive = !!onSelect;
        return (
          <g
            key={p.id}
            className={`w-point w-point-${p.id} w-kind-${p.kind}${isSelected ? " selected" : ""}`}
            {...(interactive
              ? {
                  role: "button",
                  tabIndex: 0,
                  "aria-label": describe(p),
                  "aria-pressed": isSelected,
                  onClick: () => onSelect(p.id),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(p.id);
                    }
                  },
                }
              : { "aria-label": describe(p) })}
          >
            <line className="w-leader" x1={dx} y1={dy} x2={lx} y2={ly} />
            <circle className="w-dot" cx={dx} cy={dy} r={3} />
            <circle className="w-hit" cx={gx} cy={gy} r={16} />
            {shape ? (
              <SvgGlyph shape={shape} x={gx} y={gy} size={24} strokeWidth={isSelected ? 2.3 : 1.8} />
            ) : (
              <text className="w-angle-text" x={gx} y={gy} textAnchor="middle" dominantBaseline="central">
                {ANGLE_LABEL[p.id]}
              </text>
            )}
            {p.retrograde ? (
              <text className="w-retro" x={gx + 11} y={gy + 11} textAnchor="middle" dominantBaseline="central">
                R
              </text>
            ) : null}
            {showDegrees ? (
              <text className="w-degree" x={tx} y={ty} textAnchor="middle" dominantBaseline="central">
                {Math.floor(p.degree + 1e-9)}°
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
