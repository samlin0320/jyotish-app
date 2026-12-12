// SPDX-License-Identifier: AGPL-3.0-only
// 合盤的雙圈圓盤：內圈 A、外圈 B，中間畫兩人之間的相位線。
// 只負責畫圖，不做任何占星計算。畫法與本命盤圓盤一致：內圈的上升在正左方，星座逆時針排列。
"use client";

import type { Ref } from "react";
import { ASPECT_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import type { CrossAspect } from "@/western/synastry";
import type { Orbs, PointId } from "@/western/types";
import { SvgGlyph, elementClass } from "../Glyph";
import { ANGLE_LABEL, POINT_GLYPHS, SIGN_GLYPHS } from "../glyphs";
import { polarFactory, spreadAngles, type WheelMark } from "./geometry";

const SIZE = 680;
const C = SIZE / 2;
const R_OUTER = 328;
const R_SIGN_INNER = 292;
const R_B_DEGREE = 286;
const R_B_GLYPH = 264;
const R_B_DOT = 242;
const R_RING_OUTER = 238;
const R_HOUSE_NUM = 225;
const R_RING_INNER = 212;
const R_A_DEGREE = 206;
const R_A_GLYPH = 184;
const R_A_DOT = 162;
/** 雙人相位線畫在這個半徑上，兩個人的點都投影到同一圈，線條才看得出角度 */
const R_LINE = 156;
const R_AXIS = 344;
const MIN_GAP = 9.5;

export type SynastrySide = "a" | "b";

export interface SynastrySelection {
  side: SynastrySide;
  id: PointId;
}

export interface SynastryWheelProps {
  title: string;
  /** 擺在正左方的黃經，通常是 A 的上升 */
  base: number;
  /** 內圈（A）的星體 */
  inner: WheelMark[];
  /** 外圈（B）的星體 */
  outer: WheelMark[];
  /** 內圈那張盤的宮頭黃經；沒有宮位時為 null */
  cusps: number[] | null;
  /** 內圈的上升與天頂，用來畫軸線；沒有宮位時為 null */
  axes: { ascendant: number; mc: number } | null;
  /** 雙人相位：a 是內圈的點，b 是外圈的點 */
  aspects: CrossAspect[];
  orbs: Orbs;
  /** 兩個人的名稱，用於輔助說明文字 */
  innerLabel: string;
  outerLabel: string;
  selected?: SynastrySelection | null;
  onSelect?: (selection: SynastrySelection) => void;
  showDegrees?: boolean;
  svgRef?: Ref<SVGSVGElement>;
}

export function SynastryWheel({
  title,
  base,
  inner,
  outer,
  cusps,
  axes,
  aspects,
  orbs,
  innerLabel,
  outerLabel,
  selected = null,
  onSelect,
  showDegrees = false,
  svgRef,
}: SynastryWheelProps) {
  const polar = polarFactory(C, base);
  const line = (longitude: number, r1: number, r2: number) => {
    const [x1, y1] = polar(longitude, r1);
    const [x2, y2] = polar(longitude, r2);
    return { x1, y1, x2, y2 };
  };

  const norm = (x: number) => ((x % 360) + 360) % 360;
  const innerAngles = spreadAngles(
    inner.map((p) => ({ id: p.id, angle: norm(p.longitude - base) })),
    MIN_GAP,
  );
  const outerAngles = spreadAngles(
    outer.map((p) => ({ id: p.id, angle: norm(p.longitude - base) })),
    MIN_GAP,
  );
  const innerById = new Map(inner.map((p) => [p.id, p]));
  const outerById = new Map(outer.map((p) => [p.id, p]));

  const maxOrb = Math.max(...Object.values(orbs), 1);
  const involves = (x: CrossAspect) =>
    selected !== null &&
    ((selected.side === "a" && x.a === selected.id) || (selected.side === "b" && x.b === selected.id));

  const describe = (side: SynastrySide, p: WheelMark) =>
    `${side === "a" ? innerLabel : outerLabel}的${POINT_ZH[p.id]}，${SIGN_ZH[p.sign]} ${formatArc(p.degree)}${
      p.house !== null ? `，落在${innerLabel}的第 ${p.house} 宮` : ""
    }${p.retrograde ? "，逆行" : ""}`;

  const renderRing = (side: SynastrySide, marks: WheelMark[]) => {
    const angles = side === "a" ? innerAngles : outerAngles;
    const rGlyph = side === "a" ? R_A_GLYPH : R_B_GLYPH;
    const rDot = side === "a" ? R_A_DOT : R_B_DOT;
    const rDegree = side === "a" ? R_A_DEGREE : R_B_DEGREE;
    const label = side === "a" ? innerLabel : outerLabel;
    return marks.map((p) => {
      const angle = angles.get(p.id)! + base;
      const [gx, gy] = polar(angle, rGlyph);
      const [dx, dy] = polar(p.longitude, rDot);
      const [lx, ly] = polar(angle, side === "a" ? rGlyph + 13 : rGlyph - 13);
      const [tx, ty] = polar(angle, rDegree);
      const shape = POINT_GLYPHS[p.id];
      const isSelected = selected?.side === side && selected.id === p.id;
      const interactive = !!onSelect;
      return (
        <g
          key={`${side}-${p.id}`}
          className={`w-syn-point w-syn-${side} w-kind-${p.kind}${isSelected ? " selected" : ""}`}
          {...(interactive
            ? {
                role: "button",
                tabIndex: 0,
                "aria-label": describe(side, p),
                "aria-pressed": isSelected,
                onClick: () => onSelect({ side, id: p.id }),
                onKeyDown: (e: React.KeyboardEvent) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect({ side, id: p.id });
                  }
                },
              }
            : { "aria-label": describe(side, p) })}
        >
          <line className="w-syn-leader" x1={dx} y1={dy} x2={lx} y2={ly} />
          <circle className="w-syn-dot" cx={dx} cy={dy} r={3} />
          <circle className="w-syn-hit" cx={gx} cy={gy} r={16} />
          {shape ? (
            <SvgGlyph shape={shape} x={gx} y={gy} size={23} strokeWidth={isSelected ? 2.3 : 1.8} />
          ) : (
            <text className="w-syn-angle-text" x={gx} y={gy} textAnchor="middle" dominantBaseline="central">
              {ANGLE_LABEL[p.id]}
            </text>
          )}
          <title>{`${label}　${POINT_ZH[p.id]}　${SIGN_ZH[p.sign]} ${formatArc(p.degree)}`}</title>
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
    });
  };

  return (
    <svg
      ref={svgRef}
      className="w-syn-wheel"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="group"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* 由外到內：星座環、外圈（B）、宮位環、內圈（A） */}
      <circle className="w-syn-band" cx={C} cy={C} r={R_OUTER} />
      <circle className="w-syn-outer-ring" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="w-syn-house-ring" cx={C} cy={C} r={R_RING_OUTER} />
      <circle className="w-syn-disc" cx={C} cy={C} r={R_RING_INNER} />

      {/* 星座環 */}
      {SIGN_GLYPHS.map((shape, sign) => {
        const [gx, gy] = polar(sign * 30 + 15, (R_OUTER + R_SIGN_INNER) / 2);
        return (
          <g key={sign}>
            <line className="w-syn-sign-line" {...line(sign * 30, R_SIGN_INNER, R_OUTER)} />
            <g className={elementClass(sign)}>
              <title>{SIGN_ZH[sign]}</title>
              <SvgGlyph shape={shape} x={gx} y={gy} size={24} strokeWidth={2} />
            </g>
          </g>
        );
      })}

      {/* 內圈那張盤的宮頭與宮位數字 */}
      {cusps
        ? cusps.map((cusp, i) => {
            const span = ((cusps[(i + 1) % 12] - cusp) % 360 + 360) % 360;
            const [tx, ty] = polar(cusp + span / 2, R_HOUSE_NUM);
            return (
              <g key={i}>
                <line className="w-syn-cusp" {...line(cusp, 0, R_RING_OUTER)} />
                <text className="w-syn-house-num" x={tx} y={ty} textAnchor="middle" dominantBaseline="central">
                  <title>{`${innerLabel}的第 ${i + 1} 宮`}</title>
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
      <circle className="w-syn-outline" cx={C} cy={C} r={R_RING_OUTER} />
      <circle className="w-syn-outline" cx={C} cy={C} r={R_RING_INNER} />

      {/* 雙人相位線 */}
      <g className={selected ? "w-syn-aspects has-selection" : "w-syn-aspects"}>
        {aspects.map((x) => {
          const pa = innerById.get(x.a);
          const pb = outerById.get(x.b);
          if (!pa || !pb) return null;
          const [x1, y1] = polar(pa.longitude, R_LINE);
          const [x2, y2] = polar(pb.longitude, R_LINE);
          const strength = 1 - Math.min(1, x.orb / maxOrb);
          return (
            <line
              key={`${x.a}-${x.b}`}
              className={`w-syn-aspect-line w-aspect-${x.type}${involves(x) ? " active" : ""}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeOpacity={0.4 + 0.6 * strength}
            >
              <title>{`${innerLabel}的${POINT_ZH[x.a]}與${outerLabel}的${POINT_ZH[x.b]}${
                ASPECT_ZH[x.type]
              }，差距 ${formatArc(x.orb)}`}</title>
            </line>
          );
        })}
      </g>

      {renderRing("a", inner)}
      {renderRing("b", outer)}
    </svg>
  );
}

