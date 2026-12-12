// SPDX-License-Identifier: AGPL-3.0-only
// 返照盤的雙圈圓盤：內圈本命、外圈返照。只負責畫圖，不做任何占星計算。
// 由外到內：星座環、返照宮頭與返照星體、本命宮位環、本命星體，最內圈只放跨盤相位線，保持乾淨。
// 和本命盤的圓盤一樣：本命上升固定在正左方，星座逆時針排列。
"use client";

import type { KeyboardEvent, Ref } from "react";
import { SvgGlyph, elementClass } from "@/components/western/Glyph";
import { ANGLE_LABEL, POINT_GLYPHS, SIGN_GLYPHS } from "@/components/western/glyphs";
import { MODERN_CO_RULERS, SIGN_RULERS } from "@/western/constants";
import { ASPECT_ZH, POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import type { CrossAspect } from "@/western/returns";
import type { PointId, PointPosition, WesternChart } from "@/western/types";

const SIZE = 700;
const C = SIZE / 2;
const R_LABEL = 338;
const R_OUTER = 322;
const R_SIGN_INNER = 282;
const R_RET_GLYPH = 256;
const R_RET_TICK = 230;
const R_RING = 222;
const R_HOUSE_NUM = 206;
const R_HOUSE_INNER = 190;
const R_NAT_GLYPH = 164;
const R_NAT_TICK = 138;
const R_INNER = 130;
/** 跨盤相位線兩端的半徑：本命一端在外、返照一端在內，合相才看得出是一條線 */
const R_LINE_NAT = 126;
const R_LINE_RET = 96;

/** 相鄰兩個符號之間至少隔幾度；內圈半徑小，要隔得更開 */
const GAP_RETURN = 9.5;
const GAP_NATAL = 12;

/** 圓盤上不畫的點：下降與天底只是上升、天頂的對面，軸線已經表達了 */
const HIDDEN: PointId[] = ["dsc", "ic"];

export type WheelRing = "natal" | "return";

export interface BiWheelSelection {
  ring: WheelRing;
  id: PointId;
}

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

export interface BiWheelSvgProps {
  natal: WesternChart;
  returnChart: WesternChart;
  crossAspects: CrossAspect[];
  title: string;
  selected?: BiWheelSelection | null;
  onSelect?: (selection: BiWheelSelection) => void;
  showDegrees?: boolean;
  svgRef?: Ref<SVGSVGElement>;
}

export function BiWheelSvg({
  natal,
  returnChart,
  crossAspects,
  title,
  selected = null,
  onSelect,
  showDegrees = false,
  svgRef,
}: BiWheelSvgProps) {
  // 本命出生時間不明時沒有上升點，改以牡羊 0° 在正左方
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
  const returnShown = returnChart.points.filter((p) => !HIDDEN.includes(p.id));
  const natalAngles = spreadAngles(
    natalShown.map((p) => ({ id: p.id, angle: norm360(p.longitude - base) })),
    GAP_NATAL,
  );
  const returnAngles = spreadAngles(
    returnShown.map((p) => ({ id: p.id, angle: norm360(p.longitude - base) })),
    GAP_RETURN,
  );

  const maxOrb = Math.max(...crossAspects.map((a) => a.orb), 1);
  const isSelected = (ring: WheelRing, id: PointId) => selected?.ring === ring && selected.id === id;
  const involves = (a: CrossAspect) =>
    selected !== null &&
    ((selected.ring === "return" && a.returnPoint === selected.id) ||
      (selected.ring === "natal" && a.natalPoint === selected.id));

  const describe = (p: PointPosition, ring: WheelRing) =>
    `${ring === "natal" ? "本命" : "返照"}${POINT_ZH[p.id]}，${SIGN_ZH[p.sign]} ${formatArc(p.degree)}${
      p.house !== null ? `，返照第 ${p.house} 宮` : ""
    }${p.retrograde ? "，逆行" : ""}`;

  /** 畫一圈星體 */
  const ringOf = (
    ring: WheelRing,
    points: PointPosition[],
    angles: Map<PointId, number>,
    rGlyph: number,
    rTick: number,
    glyphSize: number,
  ) =>
    points.map((p) => {
      const angle = angles.get(p.id)! + base;
      const [gx, gy] = polar(angle, rGlyph);
      const [tx, ty] = polar(p.longitude, rTick);
      const inward = ring === "natal" ? -1 : 1;
      const [lx, ly] = polar(angle, rGlyph - inward * (glyphSize * 0.62));
      const [dx, dy] = polar(angle, rGlyph + inward * (glyphSize * 0.78));
      const shape = POINT_GLYPHS[p.id];
      const active = isSelected(ring, p.id);
      const interactive = !!onSelect;
      return (
        <g
          key={`${ring}-${p.id}`}
          className={`wr-point wr-${ring} w-point-${p.id} w-kind-${p.kind}${active ? " selected" : ""}`}
          {...(interactive
            ? {
                role: "button",
                tabIndex: 0,
                "aria-label": describe(p, ring),
                "aria-pressed": active,
                onClick: () => onSelect({ ring, id: p.id }),
                onKeyDown: (e: KeyboardEvent) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect({ ring, id: p.id });
                  }
                },
              }
            : { "aria-label": describe(p, ring) })}
        >
          <line className="wr-leader" x1={tx} y1={ty} x2={lx} y2={ly} />
          <circle className="wr-tick" cx={tx} cy={ty} r={2.6} />
          <circle className="wr-hit" cx={gx} cy={gy} r={15} />
          {shape ? (
            <SvgGlyph shape={shape} x={gx} y={gy} size={glyphSize} strokeWidth={active ? 2.3 : 1.8} />
          ) : (
            <text className="wr-angle-text" x={gx} y={gy} textAnchor="middle" dominantBaseline="central">
              {ANGLE_LABEL[p.id]}
            </text>
          )}
          {p.retrograde ? (
            <text className="wr-retro" x={gx + 10} y={gy + 10} textAnchor="middle" dominantBaseline="central">
              R
            </text>
          ) : null}
          {showDegrees ? (
            <text className="wr-degree" x={dx} y={dy} textAnchor="middle" dominantBaseline="central">
              {Math.floor(p.degree + 1e-9)}°
            </text>
          ) : null}
        </g>
      );
    });

  return (
    <svg
      ref={svgRef}
      className="wr-wheel"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="group"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* 四層底色：星座環、返照環、本命宮位環、內盤 */}
      <circle className="wr-band" cx={C} cy={C} r={R_OUTER} />
      <circle className="wr-ring-outer" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="wr-ring-inner" cx={C} cy={C} r={R_RING} />
      <circle className="wr-disc" cx={C} cy={C} r={R_HOUSE_INNER} />

      {/* 星座環 */}
      {SIGN_GLYPHS.map((shape, sign) => {
        const mid = sign * 30 + 15;
        const [gx, gy] = polar(mid, (R_OUTER + R_SIGN_INNER) / 2);
        const [rx, ry] = polar(mid - 9.5, (R_OUTER + R_SIGN_INNER) / 2);
        const modern = MODERN_CO_RULERS[sign];
        const [mx, my] = polar(mid + 9.5, (R_OUTER + R_SIGN_INNER) / 2);
        return (
          <g key={sign}>
            <line className="wr-sign-line" {...line(sign * 30, R_SIGN_INNER, R_OUTER)} />
            <g className={elementClass(sign)}>
              <title>{`${SIGN_ZH[sign]}，守護星：${POINT_ZH[SIGN_RULERS[sign]]}${modern ? `、${POINT_ZH[modern]}` : ""}`}</title>
              <SvgGlyph shape={shape} x={gx} y={gy} size={24} strokeWidth={2} />
            </g>
            <SvgGlyph className="wr-ruler" shape={POINT_GLYPHS[SIGN_RULERS[sign]]!} x={rx} y={ry} size={12} strokeWidth={1.2} />
            {modern ? (
              <SvgGlyph className="wr-ruler" shape={POINT_GLYPHS[modern]!} x={mx} y={my} size={12} strokeWidth={1.2} />
            ) : null}
          </g>
        );
      })}

      {/* 返照盤的宮頭：畫在外圈，虛線 */}
      {returnChart.houses
        ? returnChart.houses.cusps.map((cusp) => (
            <line key={`ret-${cusp.house}`} className="wr-cusp-return" {...line(cusp.longitude, R_RING, R_SIGN_INNER)}>
              <title>{`返照第 ${cusp.house} 宮頭，${SIGN_ZH[cusp.sign]} ${formatArc(cusp.degree)}`}</title>
            </line>
          ))
        : null}

      {/* 本命的宮頭線與宮位數字：畫在內圈 */}
      {natal.houses
        ? natal.houses.cusps.map((cusp, i) => {
            const next = natal.houses!.cusps[(i + 1) % 12].longitude;
            const mid = cusp.longitude + norm360(next - cusp.longitude) / 2;
            const [tx, ty] = polar(mid, R_HOUSE_NUM);
            return (
              <g key={`nat-${cusp.house}`}>
                <line className="wr-cusp-natal" {...line(cusp.longitude, R_INNER, R_RING)} />
                <text className="wr-house-num" x={tx} y={ty} textAnchor="middle" dominantBaseline="central">
                  <title>{`本命第 ${cusp.house} 宮，宮頭 ${SIGN_ZH[cusp.sign]} ${formatArc(cusp.degree)}`}</title>
                  {cusp.house}
                </text>
              </g>
            );
          })
        : null}

      {/* 本命的上升－下降、天頂－天底 */}
      {natal.houses ? (
        <g className="wr-axis-natal">
          <line {...line(natal.houses.ascendant, R_INNER, R_RING)} />
          <line {...line(natal.houses.ascendant + 180, R_INNER, R_RING)} />
          <line {...line(natal.houses.mc, R_INNER, R_RING)} />
          <line {...line(natal.houses.mc + 180, R_INNER, R_RING)} />
        </g>
      ) : null}

      {/* 返照盤的上升與天頂：穿出最外圈並標上縮寫 */}
      {returnChart.houses
        ? (
            [
              ["asc", returnChart.houses.ascendant, "AC"],
              ["dsc", returnChart.houses.ascendant + 180, "DC"],
              ["mc", returnChart.houses.mc, "MC"],
              ["ic", returnChart.houses.mc + 180, "IC"],
            ] as const
          ).map(([id, longitude, label]) => {
            const [lx, ly] = polar(longitude, R_LABEL);
            return (
              <g key={`ret-axis-${id}`} className="wr-axis-return">
                <line {...line(longitude, R_RING, R_OUTER + 10)} />
                <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central">
                  <title>{`返照${label === "AC" ? "上升" : label === "MC" ? "天頂" : label === "DC" ? "下降" : "天底"}，${formatArc(
                    longitude % 30,
                  )}`}</title>
                  {label}
                </text>
              </g>
            );
          })
        : null}

      <circle className="wr-outline" cx={C} cy={C} r={R_OUTER} />
      <circle className="wr-outline" cx={C} cy={C} r={R_SIGN_INNER} />
      <circle className="wr-outline" cx={C} cy={C} r={R_RING} />
      <circle className="wr-outline" cx={C} cy={C} r={R_HOUSE_INNER} />
      <circle className="wr-outline" cx={C} cy={C} r={R_INNER} />

      {/* 跨盤相位線：一端是本命的位置，一端是返照的位置 */}
      <g className={selected ? "wr-aspects has-selection" : "wr-aspects"}>
        {crossAspects.map((a) => {
          const nat = natal.points.find((p) => p.id === a.natalPoint);
          const ret = returnChart.points.find((p) => p.id === a.returnPoint);
          if (!nat || !ret) return null;
          const [x1, y1] = polar(nat.longitude, R_LINE_NAT);
          const [x2, y2] = polar(ret.longitude, R_LINE_RET);
          const strength = 1 - Math.min(1, a.orb / maxOrb);
          return (
            <line
              key={`${a.returnPoint}-${a.natalPoint}-${a.type}`}
              className={`wr-aspect-line w-aspect-${a.type}${involves(a) ? " active" : ""}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeOpacity={0.35 + 0.65 * strength}
            >
              <title>{`返照${POINT_ZH[a.returnPoint]}與本命${POINT_ZH[a.natalPoint]}${ASPECT_ZH[a.type]}，差距 ${formatArc(
                a.orb,
              )}`}</title>
            </line>
          );
        })}
      </g>

      {ringOf("natal", natalShown, natalAngles, R_NAT_GLYPH, R_NAT_TICK, 21)}
      {ringOf("return", returnShown, returnAngles, R_RET_GLYPH, R_RET_TICK, 23)}
    </svg>
  );
}
