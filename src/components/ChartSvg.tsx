// SPDX-License-Identifier: AGPL-3.0-only
// 三種盤式（北印、南印、東印）的 SVG 繪製。只負責畫圖，不做任何占星計算。
"use client";

import type { Ref } from "react";
import type { ChartStyle, TermDisplay } from "@/lib/storage";
import { RASHI_EN, RASHI_SHORT_ZH, RASHI_ZH } from "@/lib/names";

type Point = [number, number];

export interface ChartItem {
  key: string;
  /** 所在星座，0 到 11 */
  rashi: number;
  text: string;
  /** 詳細盤面時標在右下的小字（度數） */
  sub?: string;
  /** 詳細盤面時標在右上的小字（指標星） */
  sup?: string;
  /** 有的話依這顆星上色 */
  grahaId?: string;
  retrograde?: boolean;
  /** point = 特殊點（AL、HL 等），用較小的灰字 */
  kind: "graha" | "lagna" | "transit" | "point";
  ariaLabel: string;
  selectable?: boolean;
}

interface Cell {
  rashi: number;
  house: number;
  points: Point[];
  /** 畫出來的外框與 points 不同時才給（points 一律是凸多邊形，用來排標記） */
  outline?: Point[];
  label: { x: number; y: number; anchor: "start" | "middle" | "end" };
}

const SIZE = 300;

// 北印盤：宮位固定、逆時針排列，第一宮在上方菱形
const NORTH: { points: Point[]; label: Point }[] = [
  { points: [[150, 0], [75, 75], [150, 150], [225, 75]], label: [150, 138] },
  { points: [[0, 0], [150, 0], [75, 75]], label: [75, 64] },
  { points: [[0, 0], [0, 150], [75, 75]], label: [62, 78] },
  { points: [[0, 150], [75, 75], [150, 150], [75, 225]], label: [137, 153] },
  { points: [[0, 150], [0, 300], [75, 225]], label: [62, 228] },
  { points: [[0, 300], [150, 300], [75, 225]], label: [75, 243] },
  { points: [[150, 150], [75, 225], [150, 300], [225, 225]], label: [150, 169] },
  { points: [[150, 300], [300, 300], [225, 225]], label: [225, 243] },
  { points: [[300, 150], [300, 300], [225, 225]], label: [238, 228] },
  { points: [[150, 150], [225, 75], [300, 150], [225, 225]], label: [163, 153] },
  { points: [[300, 0], [300, 150], [225, 75]], label: [238, 78] },
  { points: [[150, 0], [300, 0], [225, 75]], label: [225, 64] },
];

// 南印盤：星座固定、順時針排列，雙魚在左上角
const SOUTH_GRID: Point[] = [
  [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0],
];

// 東印盤：星座固定、逆時針排列，牡羊在上方中央；四個角落各由對角線分成兩個星座
const EAST: { points: Point[]; label: [number, number, "start" | "end"] }[] = [
  { points: [[100, 0], [200, 0], [200, 100], [100, 100]], label: [105, 11, "start"] },
  { points: [[0, 0], [100, 0], [100, 100]], label: [95, 11, "end"] },
  { points: [[0, 0], [0, 100], [100, 100]], label: [5, 96, "start"] },
  { points: [[0, 100], [100, 100], [100, 200], [0, 200]], label: [5, 111, "start"] },
  { points: [[0, 200], [0, 300], [100, 200]], label: [5, 211, "start"] },
  { points: [[0, 300], [100, 300], [100, 200]], label: [95, 296, "end"] },
  { points: [[100, 200], [200, 200], [200, 300], [100, 300]], label: [105, 211, "start"] },
  { points: [[200, 300], [300, 300], [200, 200]], label: [205, 296, "start"] },
  { points: [[300, 200], [300, 300], [200, 200]], label: [295, 211, "end"] },
  { points: [[200, 100], [300, 100], [300, 200], [200, 200]], label: [205, 111, "start"] },
  { points: [[300, 0], [300, 100], [200, 100]], label: [295, 96, "end"] },
  { points: [[200, 0], [300, 0], [200, 100]], label: [205, 11, "start"] },
];

function cellsFor(style: ChartStyle, refRashi: number): Cell[] {
  if (style === "north") {
    return NORTH.map((c, i) => ({
      rashi: (refRashi + i) % 12,
      house: i + 1,
      points: c.points,
      label: { x: c.label[0], y: c.label[1], anchor: "middle" as const },
    }));
  }
  const houseOf = (rashi: number) => ((rashi - refRashi + 12) % 12) + 1;
  if (style === "south") {
    return SOUTH_GRID.map(([col, row], rashi) => {
      const x = col * 75;
      const y = row * 75;
      return {
        rashi,
        house: houseOf(rashi),
        points: [[x, y], [x + 75, y], [x + 75, y + 75], [x, y + 75]] as Point[],
        label: { x: x + 5, y: y + 11, anchor: "start" as const },
      };
    });
  }
  return EAST.map((c, rashi) => ({
    rashi,
    house: houseOf(rashi),
    points: c.points,
    label: { x: c.label[0], y: c.label[1], anchor: c.label[2] },
  }));
}

// 雙圈盤的外圈：寬 RING，圍在內盤外面。北印、東印每邊三格（中間一格、兩旁各一格到角落的對角線為止），
// 排列順序與內盤相同；南印每個星座對著自己那一格的外側，四個角落併給角落的星座。
const RING = 62;
const RING_HALF = 50;
const NO_LABEL = { x: -999, y: -999, anchor: "middle" as const };

function ringCellsFor(style: ChartStyle, refRashi: number): Cell[] {
  const M = RING;
  const T = SIZE + 2 * M;
  const houseOf = (rashi: number) => ((rashi - refRashi + 12) % 12) + 1;
  const rect = (x1: number, y1: number, x2: number, y2: number): Point[] => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
  if (style === "south") {
    return SOUTH_GRID.map(([col, row], rashi) => {
      const x = M + col * 75;
      const y = M + row * 75;
      const corner = (col === 0 || col === 3) && (row === 0 || row === 3);
      if (corner) {
        // 角落的星座：外框是 L 形（上下那一段加上側邊那一段），標記排在上下那一段
        const flip = ([px, py]: Point): Point => [col === 3 ? T - px : px, row === 3 ? T - py : py];
        const outline = ([[0, 0], [M + 75, 0], [M + 75, M], [M, M], [M, M + 75], [0, M + 75]] as Point[]).map(flip);
        const [a, b] = [flip([0, 0]), flip([M + 75, M])];
        const points = rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
        return { rashi, house: houseOf(rashi), points, outline, label: NO_LABEL };
      }
      const points =
        row === 0 ? rect(x, 0, x + 75, M) : row === 3 ? rect(x, T - M, x + 75, T) : col === 0 ? rect(0, y, M, y + 75) : rect(T - M, y, T, y + 75);
      return { rashi, house: houseOf(rashi), points, label: NO_LABEL };
    });
  }
  const c = T / 2;
  const w = RING_HALF;
  const shapes: Point[][] = [
    rect(c - w, 0, c + w, M),
    [[0, 0], [c - w, 0], [c - w, M], [M, M]],
    [[0, 0], [M, M], [M, c - w], [0, c - w]],
    rect(0, c - w, M, c + w),
    [[0, c + w], [M, c + w], [M, T - M], [0, T]],
    [[0, T], [M, T - M], [c - w, T - M], [c - w, T]],
    rect(c - w, T - M, c + w, T),
    [[c + w, T - M], [T - M, T - M], [T, T], [c + w, T]],
    [[T - M, c + w], [T, c + w], [T, T], [T - M, T - M]],
    rect(T - M, c - w, T, c + w),
    [[T - M, M], [T, 0], [T, c - w], [T - M, c - w]],
    [[c + w, 0], [T, 0], [T - M, M], [c + w, M]],
  ];
  return shapes.map((points, i) => {
    const rashi = style === "north" ? (refRashi + i) % 12 : i;
    return { rashi, house: houseOf(rashi), points, label: NO_LABEL };
  });
}

/** 水平線 y 與凸多邊形相交的左右範圍 */
function spanAt(points: Point[], y: number): [number, number] | null {
  const xs: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a[1] === b[1]) {
      if (Math.abs(a[1] - y) < 1e-9) xs.push(a[0], b[0]);
      continue;
    }
    const t = (y - a[1]) / (b[1] - a[1]);
    if (t >= 0 && t <= 1) xs.push(a[0] + t * (b[0] - a[0]));
  }
  if (xs.length < 2) return null;
  return [Math.min(...xs), Math.max(...xs)];
}

const ROW_HEIGHT = 17;

/**
 * 在多邊形內安排 count 個標記的位置：把多邊形切成一列一列，
 * 先用最寬的幾列，再把標記平均分配進去。這樣三角形、菱形、方形都適用。
 */
function layout(cell: Cell, count: number, unit: number, labelWidth: number, strict = false): Point[] | null {
  if (count === 0) return [];
  const ys = cell.points.map((p) => p[1]);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const rowCount = Math.max(1, Math.floor((maxY - minY - 6) / ROW_HEIGHT));
  const firstBaseline = minY + (maxY - minY - rowCount * ROW_HEIGHT) / 2 + 11;
  const centerY = (minY + maxY) / 2;

  const rows: { y: number; lo: number; hi: number; cap: number; used: number }[] = [];
  for (let i = 0; i < rowCount; i++) {
    const y = firstBaseline + i * ROW_HEIGHT;
    const top = spanAt(cell.points, y - 10);
    const bottom = spanAt(cell.points, y + 3);
    if (!top || !bottom) continue;
    let lo = Math.max(top[0], bottom[0]) + 3;
    let hi = Math.min(top[1], bottom[1]) - 3;
    // 避開星座標示
    if (Math.abs(y - cell.label.y) < 11) {
      const { x, anchor } = cell.label;
      const a = anchor === "start" ? x - 2 : anchor === "end" ? x - labelWidth : x - labelWidth / 2;
      const b = a + labelWidth + 2;
      if (a - lo >= hi - b) hi = Math.min(hi, a);
      else lo = Math.max(lo, b);
    }
    const cap = Math.floor((hi - lo) / unit);
    if (cap > 0) rows.push({ y, lo, hi, cap, used: 0 });
  }
  if (strict && rows.reduce((sum, row) => sum + row.cap, 0) < count) return null;
  if (rows.length === 0) {
    const cx = cell.points.reduce((s, p) => s + p[0], 0) / cell.points.length;
    return Array.from({ length: count }, () => [cx, centerY] as Point);
  }

  // 一列放得下時，用最靠近圖形重心的那一列，星才不會貼在邊框上
  const centroidY = cell.points.reduce((sum, p) => sum + p[1], 0) / cell.points.length;
  const single = rows
    .filter((row) => row.cap >= count)
    .sort((a, b) => Math.abs(a.y - 4 - centroidY) - Math.abs(b.y - 4 - centroidY))[0];
  if (single) {
    const mid = (single.lo + single.hi) / 2;
    return Array.from({ length: count }, (_, j) => [mid + (j - (count - 1) / 2) * unit, single.y] as Point);
  }

  const byWidth = [...rows].sort((a, b) => b.cap - a.cap || Math.abs(a.y - centerY) - Math.abs(b.y - centerY));
  const chosen: typeof rows = [];
  let total = 0;
  for (const row of byWidth) {
    chosen.push(row);
    total += row.cap;
    if (total >= count) break;
  }
  for (let i = 0; i < count; i++) {
    let best = chosen[0];
    for (const row of chosen) if (row.cap - row.used > best.cap - best.used) best = row;
    best.used++;
  }
  chosen.sort((a, b) => a.y - b.y);

  const out: Point[] = [];
  for (const row of chosen) {
    const mid = (row.lo + row.hi) / 2;
    const step = Math.min(unit, (row.hi - row.lo) / Math.max(row.used, 1));
    for (let j = 0; j < row.used; j++) out.push([mid + (j - (row.used - 1) / 2) * step, row.y]);
  }
  return out;
}

export interface ChartSvgProps {
  chartStyle: ChartStyle;
  /** 第一宮所在的星座 */
  refRashi: number;
  items: ChartItem[];
  termDisplay: TermDisplay;
  title: string;
  centerLabel?: string;
  /** 被選取的星發出 Drishti 的星座 */
  aspectedRashis?: number[];
  selectedKey?: string | null;
  onSelect?: (key: string) => void;
  svgRef?: Ref<SVGSVGElement>;
  /** 純示意用（例如盤式範例）：不讓輔助科技逐一讀出盤面內容 */
  decorative?: boolean;
  /** 詳細盤面：每顆星旁邊標出度數與指標星（放不下的宮會自動改回只標名稱） */
  detail?: boolean;
  /** 依火、土、風、水替每個星座上淺色底 */
  elementTint?: boolean;
  /** 雙圈盤：有給的話在內盤外面多畫一圈，把這些標記依星座放進外圈 */
  outerItems?: ChartItem[];
  /** 每一格的數字改標宮位（1 = 第一宮），星座另外用符號標在旁邊 */
  houseNumbers?: boolean;
}

// 星座符號後面接 U+FE0E，要求用文字字形而不是彩色表情符號
const RASHI_GLYPH = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"].map((g) => g + String.fromCharCode(0xfe0e));

const ELEMENT_CLASS = ["el-fire", "el-earth", "el-air", "el-water"];

// 詳細盤面的名稱寬度估計（14px 字級），用來決定旁邊小字的起點
const CHAR_WIDTH: Record<string, number> = { M: 12.4, A: 9, V: 8.6, R: 8.4, K: 8.4, S: 7.6, J: 5.4, s: 6, c: 6.6 };

function nameWidthOf(text: string, termDisplay: TermDisplay): number {
  if (termDisplay === "zh") return 14.5;
  if (termDisplay === "glyph" && text !== "Asc") return 13;
  return [...text].reduce((sum, ch) => sum + (CHAR_WIDTH[ch] ?? 7.8), 0);
}

export function ChartSvg({
  chartStyle,
  refRashi,
  items,
  termDisplay,
  title,
  centerLabel,
  aspectedRashis = [],
  selectedKey = null,
  onSelect,
  svgRef,
  decorative = false,
  detail = false,
  elementTint = false,
  outerItems,
  houseNumbers = false,
}: ChartSvgProps) {
  const ring = outerItems ? ringCellsFor(chartStyle, refRashi) : null;
  const total = ring ? SIZE + 2 * RING : SIZE;
  const inset = ring ? RING : 0;
  const cells = cellsFor(chartStyle, refRashi);
  const glyphs = termDisplay === "glyph";
  const unit = glyphs ? 19 : termDisplay === "zh" ? 18 : 23;
  // 詳細盤面：名稱用大字，右邊上下兩行小字
  const nameWidth = glyphs ? 14 : termDisplay === "zh" ? 15 : 24;
  const detailUnit = nameWidth + 21;
  const selectedRashi = items.find((i) => i.key === selectedKey)?.rashi ?? null;

  const signLabel = (rashi: number) =>
    chartStyle === "north" ? String(rashi + 1) : termDisplay === "zh" ? RASHI_SHORT_ZH[rashi] : RASHI_EN[rashi].slice(0, 3);
  const labelWidth = (chartStyle === "north" ? 14 : 22) + (houseNumbers ? 12 : 0);

  return (
    <svg
      ref={svgRef}
      className="chart-svg"
      viewBox={`-1 -1 ${total + 2} ${total + 2}`}
      {...(decorative ? { "aria-hidden": true } : { role: "group", "aria-label": title })}
      xmlns="http://www.w3.org/2000/svg"
    >
      {ring && outerItems ? (
        <g className="ring">
          <rect className="frame" x={0} y={0} width={total} height={total} />
          {ring.map((cell) => {
            const inCell = outerItems.filter((i) => i.rashi === cell.rashi);
            const spots = layout(cell, inCell.length, unit, 0)!;
            const classes = ["region", "ring-cell"];
            if (elementTint) classes.push(ELEMENT_CLASS[cell.rashi % 4]);
            const points = (cell.outline ?? cell.points).map((p) => p.join(",")).join(" ");
            return (
              <g key={cell.rashi}>
                <polygon className={classes.join(" ")} points={points}>
                  <title>{`外圈：${RASHI_ZH[cell.rashi]}，內盤第 ${cell.house} 宮`}</title>
                </polygon>
                <polygon className="grid" points={points} />
                {inCell.map((item, i) => {
                  const [x, y] = spots[i];
                  const cls = [
                    item.kind === "lagna" ? "lagna-mark" : "graha",
                    "outer",
                    glyphs && item.kind !== "lagna" ? "glyph" : "",
                    item.grahaId ? `g-${item.grahaId}` : "",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <g key={item.key}>
                      <text className={cls} x={x} y={y} textAnchor="middle" aria-label={item.ariaLabel}>
                        {item.text}
                      </text>
                      {item.retrograde ? (
                        <line className="retro-line" x1={x - unit / 2 + 3} y1={y + 2.6} x2={x + unit / 2 - 3} y2={y + 2.6} />
                      ) : null}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
      ) : null}
      <g transform={`translate(${inset} ${inset})`}>
      <rect className="frame" x={0} y={0} width={SIZE} height={SIZE} />
      {cells.map((cell) => {
        const inCell = items.filter((i) => i.rashi === cell.rashi);
        const detailSpots = detail ? layout(cell, inCell.length, detailUnit, labelWidth, true) : null;
        const detailed = detailSpots !== null;
        const spots = detailSpots ?? layout(cell, inCell.length, unit, labelWidth)!;
        const classes = ["region"];
        if (elementTint) classes.push(ELEMENT_CLASS[cell.rashi % 4]);
        if (aspectedRashis.includes(cell.rashi)) classes.push("aspected");
        else if (selectedRashi === cell.rashi) classes.push("selected");
        return (
          <g key={cell.rashi}>
            <polygon className={classes.join(" ")} points={cell.points.map((p) => p.join(",")).join(" ")} />
            <polygon className="grid" points={cell.points.map((p) => p.join(",")).join(" ")} />
            <text className="sign-num" x={cell.label.x} y={cell.label.y} textAnchor={cell.label.anchor}>
              <title>{`${RASHI_ZH[cell.rashi]}，第 ${cell.house} 宮`}</title>
              {houseNumbers ? (
                <>
                  {cell.house}
                  <tspan className="sign-mini" dx={2}>
                    {chartStyle === "north" ? RASHI_GLYPH[cell.rashi] : signLabel(cell.rashi)}
                  </tspan>
                </>
              ) : (
                signLabel(cell.rashi)
              )}
            </text>
            {inCell.map((item, i) => {
              const [x, y] = spots[i];
              const interactive = !!onSelect && item.selectable !== false;
              const left = x - detailUnit / 2 + 1;
              const nameEnd = left + nameWidthOf(item.text, termDisplay);
              const cls = [
                item.kind === "lagna" ? "lagna-mark" : "graha",
                item.kind === "transit" ? "transit" : "",
                item.kind === "point" ? "point-mark" : "",
                glyphs && item.kind !== "lagna" && item.kind !== "point" ? "glyph" : "",
                item.grahaId ? `g-${item.grahaId}` : "",
                detailed && item.kind !== "point" ? "big" : "",
                item.key === selectedKey ? "selected" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <g key={item.key}>
                <text
                  className={cls}
                  x={detailed ? left : x}
                  y={y}
                  textAnchor={detailed ? "start" : "middle"}
                  {...(interactive
                    ? {
                        role: "button",
                        tabIndex: 0,
                        "aria-label": item.ariaLabel,
                        "aria-pressed": item.key === selectedKey,
                        onClick: () => onSelect(item.key),
                        onKeyDown: (e: React.KeyboardEvent) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelect(item.key);
                          }
                        },
                      }
                    : { "aria-label": item.ariaLabel })}
                >
                  {item.text}
                </text>
                {detailed && item.sup ? (
                  <text className="detail-text" x={nameEnd + 2.5} y={y - 6.5} aria-hidden="true">
                    {item.sup}
                  </text>
                ) : null}
                {detailed && item.sub ? (
                  <text className="detail-text" x={nameEnd + 2.5} y={y + 0.5} aria-hidden="true">
                    {item.sub}
                  </text>
                ) : null}
                {item.retrograde ? (
                  detailed ? (
                    <line className="retro-line" x1={left} y1={y + 3.2} x2={nameEnd} y2={y + 3.2} />
                  ) : (
                    <line className="retro-line" x1={x - unit / 2 + 3} y1={y + 2.6} x2={x + unit / 2 - 3} y2={y + 2.6} />
                  )
                ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      {centerLabel && chartStyle !== "north" ? (
        <text className="center-label" x={150} y={154} textAnchor="middle">
          {centerLabel}
        </text>
      ) : null}
      </g>
    </svg>
  );
}
