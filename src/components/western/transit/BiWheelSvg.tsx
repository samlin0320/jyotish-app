// SPDX-License-Identifier: AGPL-3.0-only
// 行運／推運的雙圈圓盤：內圈本命、外圈行運或推運，中間畫兩者之間的相位線。
// 只負責畫圖，不做任何占星計算。本命上升固定在正左方，星座逆時針排列。
"use client";

import type { Ref } from "react";
import { SvgGlyph, elementClass } from "@/components/western/Glyph";
import { ANGLE_LABEL, POINT_GLYPHS, SIGN_GLYPHS } from "@/components/western/glyphs";
import { ASPECT_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import type { CrossAspect, MovingPosition } from "@/western/transits";
import type { PointId, PointPosition, WesternChart } from "@/western/types";

const SIZE = 680;
const C = SIZE / 2;
const R_OUTER = 330;
const R_SIGN_INNER = 290;
/** 外圈（行運）：符號、度數、刻度點、底線 */
const R_MOVE_GLYPH = 266;
const R_MOVE_DEGREE = 243;
const R_MOVE_DOT = 227;
const R_MOVE_INNER = 222;
/** 宮位數字環 */
const R_HOUSE_INNER = 198;
/** 內圈（本命）：符號、度數 */
const R_NATAL_GLYPH = 176;
const R_NATAL_DEGREE = 152;
/** 相位線兩端都落在這個圓上 */
const R_LINK = 134;
const R_AXIS = 344;
/** 相鄰兩個符號之間至少隔幾度 */
const MIN_GAP = 9.5;

/** 兩個圓圈都不畫下降與天底：它們只是上升、天頂的對面，軸線已經表達了 */
const HIDDEN: PointId[] = ["dsc", "ic"];

const norm360 = (x: number) => ((x % 360) + 360) % 360;

export type WheelRing = "moving" | "natal";

export interface WheelSelection {
  ring: WheelRing;
  id: PointId;
}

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

export interface BiWheelSvgProps {
  natal: WesternChart;
  moving: MovingPosition[];
  aspects: CrossAspect[];
  /** 外圈的名稱，例如「行運」，用在無障礙說明與提示文字 */
  ringLabel: string;
  title: string;
  selected?: WheelSelection | null;
  onSelect?: (selection: WheelSelection) => void;
  showDegrees?: boolean;
  maxOrb?: number;
  svgRef?: Ref<SVGSVGElement>;
}

export function BiWheelSvg({
  natal,
  moving,
  aspects,
  ringLabel,
  title,
  selected = null,
  onSelect,
  showDegrees = false,
  maxOrb = 2,
  svgRef,
}: BiWheelSvgProps) {
  // 出生時間不明時沒有上升點，改以牡羊 0° 在正左方
  const base = natal.houses ? natal.houses.ascendant : 0;
  const polar = (longitude: number, r: number): [number, number] => {
    const t = ((180 + longitude - base) * Math.PI) / 180;
    return [C + r * Math.cos(t), C - r * Math.sin(t)];
  };
  const line = (longitude: number, r1: number, r2: number) => {
    const [x1, y1] = polar(longitude, r1);
    const [x2, y2] = polar(longitude, r2);
    return { x1, y1, x2, y2 };
  };

  const natalShown = natal.points.filter((p) => !HIDDEN.includes(p.id));
  const movingShown = moving.filter((p) => !HIDDEN.includes(p.id));
  const natalAngles = spreadAngles(
    natalShown.map((p) => ({ id: p.id, angle: norm360(p.longitude - base) })),
    MIN_GAP,
  );
  const movingAngles = spreadAngles(
    movingShown.map((p) => ({ id: p.id, angle: norm360(p.longitude - base) })),
    MIN_GAP,
  );
  const natalById = new Map(natal.points.map((p) => [p.id, p]));
  const movingById = new Map(moving.map((p) => [p.id, p]));

  const isActive = (a: CrossAspect) =>
    selected !== null && (selected.ring === "moving" ? a.moving === selected.id : a.natal === selected.id);

  const describe = (p: PointPosition | MovingPosition, ring: WheelRing) =>
    `${ring === "moving" ? ringLabel : "本命"}${POINT_ZH[p.id]}，${SIGN_ZH[p.sign]} ${formatArc(p.degree)}${
      p.house !== null ? `，本命第 ${p.house} 宮` : ""
    }${p.retrograde ? "，逆行" : ""}`;

  const renderPoint = (p: PointPosition | MovingPosition, ring: WheelRing) => {
    const outer = ring === "moving";
    const angle = (outer ? movingAngles.get(p.id)! : natalAngles.get(p.id)!) + base;
    const [gx, gy] = polar(angle, outer ? R_MOVE_GLYPH : R_NATAL_GLYPH);
    const [dx, dy] = polar(p.longitude, outer ? R_MOVE_DOT : R_LINK);
    const [lx, ly] = polar(angle, outer ? R_MOVE_GLYPH + 14 : R_NATAL_GLYPH - 14);
    const [tx, ty] = polar(angle, outer ? R_MOVE_DEGREE : R_NATAL_DEGREE);
    const shape = POINT_GLYPHS[p.id];
    const isSelected = selected?.ring === ring && selected.id === p.id;
    const interactive = !!onSelect;
    return (
      <g
        key={`${ring}-${p.id}`}
        className={`t-point t-ring-${ring} w-point-${p.id} w-kind-${p.kind}${isSelected ? " selected" : ""}`}
        {...(interactive
          ? {
              role: "button",
              tabIndex: 0,
              "aria-label": describe(p, ring),
              "aria-pressed": isSelected,
              onClick: () => onSelect({ ring, id: p.id }),
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect({ ring, id: p.id });
                }
              },
            }
          : { "aria-label": describe(p, ring) })}
      >
        <line className="t-leader" x1={dx} y1={dy} x2={lx} y2={ly} />
        <circle className="t-dot" cx={dx} cy={dy} r={3} />
        <circle className="t-hit" cx={gx} cy={gy} r={16} />
        {shape ? (
          <SvgGlyph shape={shape} x={gx} y={gy} size={23} strokeWidth={isSelected ? 2.3 : 1.8} />
        ) : (
          <text className="t-angle-text" x={gx} y={gy} textAnchor="middle" dominantBaseline="central">
            {ANGLE_LABEL[p.id]}
          </text>
        )}
        {p.retrograde ? (
          <text className="t-retro" x={gx + 11} y={gy + 11} textAnchor="middle" dominantBaseline="central">
            R
          </text>
        ) : null}
        {showDegrees ? (
          <text className="t-degree" x={tx} y={ty} textAnchor="middle" dominantBaseline="central">
            {Math.floor(p.degree + 1e-9)}°
          </text>
        ) : null}
      </g>
    );
  };

  return (
    <svg
      ref={svgRef}
      className="t-wheel"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="group"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* 由外到內的四層底色：星座環、行運環、宮位環、內盤 */}
      <circle className="t-band" cx={C} cy={C} r={R_OUTER} />
      <circle className="t-outer-ring" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="t-house-ring" cx={C} cy={C} r={R_MOVE_INNER} />
      <circle className="t-disc" cx={C} cy={C} r={R_HOUSE_INNER} />

      {/* 星座環 */}
      {SIGN_GLYPHS.map((shape, sign) => {
        const [gx, gy] = polar(sign * 30 + 15, (R_OUTER + R_SIGN_INNER) / 2);
        return (
          <g key={sign}>
            <line className="t-sign-line" {...line(sign * 30, R_SIGN_INNER, R_OUTER)} />
            <g className={elementClass(sign)}>
              <title>{SIGN_ZH[sign]}</title>
              <SvgGlyph shape={shape} x={gx} y={gy} size={24} strokeWidth={2} />
            </g>
          </g>
        );
      })}

      {/* 本命的宮頭線與宮位數字 */}
      {natal.houses
        ? natal.houses.cusps.map((cusp, i) => {
            const next = natal.houses!.cusps[(i + 1) % 12].longitude;
            const mid = cusp.longitude + norm360(next - cusp.longitude) / 2;
            const [tx, ty] = polar(mid, (R_MOVE_INNER + R_HOUSE_INNER) / 2);
            return (
              <g key={cusp.house}>
                <line className="t-cusp" {...line(cusp.longitude, 0, R_MOVE_INNER)} />
                <text className="t-house-num" x={tx} y={ty} textAnchor="middle" dominantBaseline="central">
                  <title>{`本命第 ${cusp.house} 宮，宮頭 ${SIGN_ZH[cusp.sign]} ${formatArc(cusp.degree)}`}</title>
                  {cusp.house}
                </text>
              </g>
            );
          })
        : null}

      {/* 本命的上升－下降、天頂－天底兩條軸線 */}
      {natal.houses ? (
        <g className="t-axis">
          <line {...line(natal.houses.ascendant, 0, R_AXIS)} />
          <line {...line(natal.houses.ascendant + 180, 0, R_AXIS)} />
          <line {...line(natal.houses.mc, 0, R_AXIS)} />
          <line {...line(natal.houses.mc + 180, 0, R_AXIS)} />
        </g>
      ) : null}

      <circle className="t-outline" cx={C} cy={C} r={R_OUTER} />
      <circle className="t-outline" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="t-outline" cx={C} cy={C} r={R_MOVE_INNER} />
      <circle className="t-outline" cx={C} cy={C} r={R_HOUSE_INNER} />
      <circle className="t-outline t-link-circle" cx={C} cy={C} r={R_LINK} />

      {/* 外圈對內圈的相位線：兩端都落在同一個內圈上，外圈那端畫空心圈 */}
      <g className={selected ? "t-aspects has-selection" : "t-aspects"}>
        {aspects.map((a) => {
          const m = movingById.get(a.moving);
          const n = natalById.get(a.natal);
          if (!m || !n) return null;
          const [x1, y1] = polar(m.longitude, R_LINK);
          const [x2, y2] = polar(n.longitude, R_LINK);
          const strength = 1 - Math.min(1, a.orb / Math.max(maxOrb, 0.001));
          return (
            <g
              key={`${a.moving}-${a.natal}-${a.type}`}
              className={`t-aspect w-aspect-${a.type}${isActive(a) ? " active" : ""}`}
            >
              <title>{`${ringLabel}${POINT_ZH[a.moving]}與本命${POINT_ZH[a.natal]}${ASPECT_ZH[a.type]}，差距 ${formatArc(a.orb)}`}</title>
              <line
                className="t-aspect-line"
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                strokeOpacity={0.35 + 0.65 * strength}
              />
              <circle className="t-aspect-end" cx={x1} cy={y1} r={3.2} />
            </g>
          );
        })}
      </g>

      {natalShown.map((p) => renderPoint(p, "natal"))}
      {movingShown.map((p) => renderPoint(p, "moving"))}
    </svg>
  );
}
