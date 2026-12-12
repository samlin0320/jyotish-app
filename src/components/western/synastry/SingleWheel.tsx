// SPDX-License-Identifier: AGPL-3.0-only
// 組合中點盤與 Davison 盤用的單圈圓盤。只負責畫圖，不做任何占星計算。
// 和本命盤圓盤一樣：上升在正左方、星座逆時針；宮頭可能不存在（算不出來時只畫星座環）。
"use client";

import type { Ref } from "react";
import { ASPECT_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import type { Aspect, Orbs, PointId } from "@/western/types";
import { SvgGlyph, elementClass } from "../Glyph";
import { ANGLE_LABEL, POINT_GLYPHS, SIGN_GLYPHS } from "../glyphs";
import { polarFactory, spreadAngles, type WheelMark } from "./geometry";

const SIZE = 640;
const C = SIZE / 2;
const R_OUTER = 300;
const R_SIGN_INNER = 254;
const R_HOUSE_NUM = 241;
const R_RING_INNER = 228;
const R_DEGREE = 200;
const R_GLYPH = 196;
const R_DOT = 150;
const R_LINE = 150;
const R_AXIS = 316;
const MIN_GAP = 9.5;

/** 圓盤上不畫的點：下降與天底只是上升、天頂的對面，軸線已經表達了 */
const HIDDEN: PointId[] = ["dsc", "ic"];

export interface SingleWheelProps {
  title: string;
  base: number;
  points: WheelMark[];
  cusps: number[] | null;
  axes: { ascendant: number; mc: number } | null;
  aspects: Aspect[];
  orbs: Orbs;
  selected?: PointId | null;
  onSelect?: (id: PointId) => void;
  showDegrees?: boolean;
  svgRef?: Ref<SVGSVGElement>;
}

export function SingleWheel({
  title,
  base,
  points,
  cusps,
  axes,
  aspects,
  orbs,
  selected = null,
  onSelect,
  showDegrees = false,
  svgRef,
}: SingleWheelProps) {
  const polar = polarFactory(C, base);
  const line = (longitude: number, r1: number, r2: number) => {
    const [x1, y1] = polar(longitude, r1);
    const [x2, y2] = polar(longitude, r2);
    return { x1, y1, x2, y2 };
  };
  const norm = (x: number) => ((x % 360) + 360) % 360;

  const shown = points.filter((p) => !HIDDEN.includes(p.id));
  const display = spreadAngles(
    shown.map((p) => ({ id: p.id, angle: norm(p.longitude - base) })),
    MIN_GAP,
  );
  const byId = new Map(points.map((p) => [p.id, p]));
  const maxOrb = Math.max(...Object.values(orbs), 1);
  const involves = (a: Aspect) => selected !== null && (a.a === selected || a.b === selected);

  const describe = (p: WheelMark) =>
    `${POINT_ZH[p.id]}，${SIGN_ZH[p.sign]} ${formatArc(p.degree)}${p.house !== null ? `，第 ${p.house} 宮` : ""}${
      p.retrograde ? "，逆行" : ""
    }`;

  return (
    <svg
      ref={svgRef}
      className="w-syn-wheel w-syn-single"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="group"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle className="w-syn-band" cx={C} cy={C} r={R_OUTER} />
      <circle className="w-syn-house-ring" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="w-syn-disc" cx={C} cy={C} r={R_RING_INNER} />

      {SIGN_GLYPHS.map((shape, sign) => {
        const [gx, gy] = polar(sign * 30 + 15, (R_OUTER + R_SIGN_INNER) / 2);
        return (
          <g key={sign}>
            <line className="w-syn-sign-line" {...line(sign * 30, R_SIGN_INNER, R_OUTER)} />
            <g className={elementClass(sign)}>
              <title>{SIGN_ZH[sign]}</title>
              <SvgGlyph shape={shape} x={gx} y={gy} size={25} strokeWidth={2} />
            </g>
          </g>
        );
      })}

      {cusps
        ? cusps.map((cusp, i) => {
            const span = norm(cusps[(i + 1) % 12] - cusp);
            const [tx, ty] = polar(cusp + span / 2, R_HOUSE_NUM);
            return (
              <g key={i}>
                <line className="w-syn-cusp" {...line(cusp, 0, R_SIGN_INNER)} />
                <text className="w-syn-house-num" x={tx} y={ty} textAnchor="middle" dominantBaseline="central">
                  <title>{`第 ${i + 1} 宮`}</title>
                  {i + 1}
                </text>
              </g>
            );
          })
        : null}

      {axes ? (
        <g className="w-syn-axis">
          <line {...line(axes.ascendant, 0, R_AXIS)} />
          <line {...line(axes.ascendant + 180, 0, R_AXIS)} />
          <line {...line(axes.mc, 0, R_AXIS)} />
          <line {...line(axes.mc + 180, 0, R_AXIS)} />
        </g>
      ) : null}

      <circle className="w-syn-outline" cx={C} cy={C} r={R_OUTER} />
      <circle className="w-syn-outline" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="w-syn-outline" cx={C} cy={C} r={R_RING_INNER} />

      <g className={selected ? "w-syn-aspects has-selection" : "w-syn-aspects"}>
        {aspects.map((a) => {
          const pa = byId.get(a.a);
          const pb = byId.get(a.b);
          if (!pa || !pb) return null;
          const [x1, y1] = polar(pa.longitude, R_LINE);
          const [x2, y2] = polar(pb.longitude, R_LINE);
          const strength = 1 - Math.min(1, a.orb / maxOrb);
          return (
            <line
              key={`${a.a}-${a.b}`}
              className={`w-syn-aspect-line w-aspect-${a.type}${involves(a) ? " active" : ""}`}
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

      {shown.map((p) => {
        const angle = display.get(p.id)! + base;
        const [gx, gy] = polar(angle, R_GLYPH);
        const [dx, dy] = polar(p.longitude, R_DOT);
        const [lx, ly] = polar(angle, R_GLYPH - 14);
        const [tx, ty] = polar(angle, R_DEGREE + 14);
        const shape = POINT_GLYPHS[p.id];
        const isSelected = p.id === selected;
        const interactive = !!onSelect;
        return (
          <g
            key={p.id}
            className={`w-syn-point w-syn-a w-kind-${p.kind}${isSelected ? " selected" : ""}`}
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
            <line className="w-syn-leader" x1={dx} y1={dy} x2={lx} y2={ly} />
            <circle className="w-syn-dot" cx={dx} cy={dy} r={3} />
            <circle className="w-syn-hit" cx={gx} cy={gy} r={16} />
            {shape ? (
              <SvgGlyph shape={shape} x={gx} y={gy} size={24} strokeWidth={isSelected ? 2.3 : 1.8} />
            ) : (
              <text className="w-syn-angle-text" x={gx} y={gy} textAnchor="middle" dominantBaseline="central">
                {ANGLE_LABEL[p.id]}
              </text>
            )}
            {p.retrograde ? (
              <text className="w-syn-retro" x={gx + 11} y={gy + 11} textAnchor="middle" dominantBaseline="central">
                R
              </text>
            ) : null}
            {showDegrees ? (
              <text className="w-syn-degree" x={tx} y={ty} textAnchor="middle" dominantBaseline="central">
                {Math.floor(p.degree + 1e-9)}°
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
