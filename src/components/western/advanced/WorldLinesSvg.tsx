// SPDX-License-Identifier: AGPL-3.0-only
// 地點占星的線圖：等距圓柱投影（經緯度直接當成 x、y），畫出每顆星的四條線。
//
// **這張圖沒有海岸線。** 畫海岸線要有地圖資料，而這個專案不從第三方服務取用地圖，
// 也不複製別人的圖檔，所以只畫經緯網格、赤道、南北回歸線與極圈，另外標出出生地與查詢地點。
// 要看「哪一條線經過哪個城市」，請用頁面下方的「這個地點附近的線」。
"use client";

import type { AstroLine, GeoPoint } from "@/western/advanced/astrocartography";
import { POINT_ZH } from "@/western/names";
import type { PlanetId } from "@/western/types";

const W = 720;
const H = 360;
/** 緯度畫到南北各幾度 */
const LAT_LIMIT = 90;

const x = (longitude: number) => ((longitude + 180) / 360) * W;
const y = (latitude: number) => ((LAT_LIMIT - latitude) / (2 * LAT_LIMIT)) * H;

/** 把一條線切成不跨越換日線的小段，避免畫出橫越整張圖的假線 */
function segments(points: GeoPoint[]): GeoPoint[][] {
  const out: GeoPoint[][] = [];
  let current: GeoPoint[] = [];
  for (const point of points) {
    const previous = current[current.length - 1];
    if (previous && Math.abs(point.longitude - previous.longitude) > 180) {
      out.push(current);
      current = [];
    }
    current.push(point);
  }
  if (current.length > 1) out.push(current);
  return out.filter((s) => s.length > 1);
}

const toPath = (points: GeoPoint[]) =>
  points.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.longitude).toFixed(1)} ${y(p.latitude).toFixed(1)}`).join(" ");

export function WorldLinesSvg({
  lines,
  title,
  birthplace,
  query,
  selected = null,
  onSelect,
}: {
  lines: AstroLine[];
  title: string;
  birthplace?: GeoPoint;
  query?: GeoPoint;
  selected?: PlanetId | null;
  onSelect?: (planet: PlanetId) => void;
}) {
  const meridians: number[] = [];
  for (let l = -180; l <= 180; l += 30) meridians.push(l);
  const parallels = [-90, -66.5, -45, -23.44, 0, 23.44, 45, 66.5, 90];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="a-map"
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>
      <rect x={0} y={0} width={W} height={H} className="a-map-bg" />

      {meridians.map((l) => (
        <line key={`m${l}`} x1={x(l)} y1={0} x2={x(l)} y2={H} className={l === 0 ? "a-map-grid major" : "a-map-grid"} />
      ))}
      {parallels.map((b) => (
        <line key={`p${b}`} x1={0} y1={y(b)} x2={W} y2={y(b)} className={b === 0 ? "a-map-grid major" : "a-map-grid"} />
      ))}

      {lines.map((line) => {
        const active = line.planet === selected;
        const classes = ["a-map-line", line.kind];
        if (active) classes.push("selected");
        return segments(line.points).map((segment, i) => (
          <path
            key={`${line.planet}-${line.kind}-${i}`}
            d={toPath(segment)}
            className={classes.join(" ")}
            onClick={onSelect ? () => onSelect(line.planet) : undefined}
          >
            <title>{`${POINT_ZH[line.planet]} ${KIND_ZH[line.kind]}`}</title>
          </path>
        ));
      })}

      {birthplace ? (
        <g className="a-map-mark birth">
          <circle cx={x(birthplace.longitude)} cy={y(birthplace.latitude)} r={5} />
          <title>出生地</title>
        </g>
      ) : null}
      {query ? (
        <g className="a-map-mark query">
          <circle cx={x(query.longitude)} cy={y(query.latitude)} r={5} />
          <title>查詢地點</title>
        </g>
      ) : null}

      <rect x={0} y={0} width={W} height={H} className="a-map-frame" />
    </svg>
  );
}

const KIND_ZH = { mc: "天頂線", ic: "天底線", asc: "上升線", dsc: "下降線" } as const;
