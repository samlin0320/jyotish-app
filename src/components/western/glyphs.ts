// SPDX-License-Identifier: AGPL-3.0-only
// 占星符號的向量路徑。全部是本專案自行繪製的線條，畫在 24 × 24 的格子裡，
// 不使用字型或外部圖檔，所以在任何裝置上看起來都一樣，也不會被系統換成彩色表情符號。
import type { AspectId, PointId } from "@/western/types";

export interface GlyphShape {
  /** 只描邊的路徑 */
  stroke: string;
  /** 需要填滿的路徑（例如太陽中心的點） */
  fill?: string;
}

/** 以兩段圓弧畫出一個圓 */
function circle(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
}

const NORTH_NODE = `M7.6 16.2C3.4 10.2 6.4 4.5 12 4.5s8.6 5.7 4.4 11.7${circle(6.3, 18.3, 2.3)}${circle(17.7, 18.3, 2.3)}`;
const SOUTH_NODE = `M7.6 7.8C3.4 13.8 6.4 19.5 12 19.5s8.6-5.7 4.4-11.7${circle(6.3, 5.7, 2.3)}${circle(17.7, 5.7, 2.3)}`;

export const POINT_GLYPHS: Partial<Record<PointId, GlyphShape>> = {
  sun: { stroke: circle(12, 12, 8.2), fill: circle(12, 12, 1.5) },
  moon: { stroke: "M14.5 3.4A8.7 8.7 0 1 0 14.5 20.6A10.6 10.6 0 0 1 14.5 3.4Z" },
  mercury: { stroke: `${circle(12, 11.2, 4.1)}M7.7 3A4.3 4.3 0 0 0 16.3 3M12 15.3V22M8.8 18.7h6.4` },
  venus: { stroke: `${circle(12, 8.3, 5.3)}M12 13.6V22M8.2 17.9h7.6` },
  mars: { stroke: `${circle(9.6, 14.4, 5.6)}M13.6 10.4L20.2 3.8M14.6 3.8h5.6v5.6` },
  jupiter: { stroke: "M5 7.2C5.8 3.4 11.6 3.1 11.6 7.7C11.6 11.4 8 14 5 16.6H19.6M15.6 3.8V21" },
  saturn: {
    stroke: "M8.2 3V17M4.6 6.6h7.2M8.2 11.6C10.2 8.4 15.8 8.6 15.8 12.6C15.8 15.6 12.8 16.6 12.8 19C12.8 20.6 14.4 21.4 16 20.4",
  },
  uranus: { stroke: `M6 3.6V14M18 3.6V14M6 8.8H18M12 3.6V15.6${circle(12, 18.6, 3)}` },
  neptune: { stroke: "M5 4.6C5 13.4 19 13.4 19 4.6M12 4V21.6M8.4 17.6h7.2M3.6 6.2L5 4.4L6.4 6.2M17.6 6.2L19 4.4L20.4 6.2M10.6 5.8L12 4L13.4 5.8" },
  pluto: { stroke: "M8 21V4H12.4A4.6 4.6 0 0 1 12.4 13.2H8M8 21H17.4" },
  northNode: { stroke: NORTH_NODE },
  southNode: { stroke: SOUTH_NODE },
  lilith: { stroke: "M14.6 2.6A5.9 5.9 0 1 0 14.6 13.4A7.4 7.4 0 0 1 14.6 2.6ZM11 14.2V22M7.6 18.4h6.8" },
  fortune: { stroke: `${circle(12, 12, 8.2)}M6.2 6.2L17.8 17.8M17.8 6.2L6.2 17.8` },
};

/** 十二星座，索引 0 = 牡羊 */
export const SIGN_GLYPHS: GlyphShape[] = [
  // 牡羊
  { stroke: "M12 21.5V10C12 5.4 9.6 3.4 7.6 3.4C5.6 3.4 4 5 4 7C4 8.6 5 9.9 6.4 10.2M12 10C12 5.4 14.4 3.4 16.4 3.4C18.4 3.4 20 5 20 7C20 8.6 19 9.9 17.6 10.2" },
  // 金牛
  { stroke: `${circle(12, 15.2, 5.6)}M4.4 3.4C5 7.4 8.4 9.6 12 9.6S19 7.4 19.6 3.4` },
  // 雙子
  { stroke: "M5 3.8C9.2 5.8 14.8 5.8 19 3.8M5 20.2C9.2 18.2 14.8 18.2 19 20.2M9 5.2V18.8M15 5.2V18.8" },
  // 巨蟹
  { stroke: `${circle(7.2, 9.6, 2.6)}M4.6 9.2C6 4.4 14.6 3.4 20 7.2${circle(16.8, 14.4, 2.6)}M19.4 14.8C18 19.6 9.4 20.6 4 16.8` },
  // 獅子
  { stroke: `${circle(7.4, 14.6, 3)}M10.2 13.4C7.8 8 9 3.4 13 3.4C17 3.4 18 7.4 16.5 11C15 14.6 14 17.2 15 19.2C15.8 20.8 18 21 19.6 19.6` },
  // 處女
  { stroke: "M3.8 6C4.8 4.8 6.4 5 6.4 7V18M6.4 7.4C7.4 4.8 10.4 4.8 10.4 7.6V18M10.4 7.6C11.4 4.8 14.4 4.8 14.4 7.6V15.4C14.4 18.4 16 20.4 18.6 21.4M14.4 10.2C16.8 8 20 9.4 19.6 12.6C19.2 15.6 16.2 17.8 13 19.4" },
  // 天秤
  { stroke: "M4 20H20M4 15.6H9C7 13.6 6.4 11.6 7 10C7.8 7.4 10 6 12 6S16.2 7.4 17 10C17.6 11.6 17 13.6 15 15.6H20" },
  // 天蠍
  { stroke: "M3.8 6C4.8 4.8 6.4 5 6.4 7V18M6.4 7.4C7.4 4.8 10.4 4.8 10.4 7.6V18M10.4 7.6C11.4 4.8 14.4 4.8 14.4 7.6V16.6C14.4 19.2 16.6 20 19.6 18.6M17.4 16L20.2 18.3L17.6 20.9" },
  // 射手
  { stroke: "M4.6 19.4L19.4 4.6M11.4 4.6H19.4V12.6M7.4 10.6L13.4 16.6" },
  // 摩羯
  { stroke: `M4 5C5.6 5 6.6 6 7 8L9.4 17.4C9.4 10 10 5.6 12.4 5.6C14.8 5.6 15 9.6 15 13C15 17 13.6 20.4 10.6 21${circle(18, 15.2, 3)}` },
  // 水瓶
  { stroke: "M3.4 10L7 6.4L10 10L13.6 6.4L16.6 10L20.2 6.4M3.4 17L7 13.4L10 17L13.6 13.4L16.6 17L20.2 13.4" },
  // 雙魚
  { stroke: "M6 3.4C10 8 10 16 6 20.6M18 3.4C14 8 14 16 18 20.6M4.4 12H19.6" },
];

export const ASPECT_GLYPHS: Record<AspectId, GlyphShape> = {
  conjunction: { stroke: `${circle(9.4, 14.6, 5)}M13 11L20 4` },
  opposition: { stroke: `${circle(6.6, 17.4, 3.6)}${circle(17.4, 6.6, 3.6)}M9.2 14.8L14.8 9.2` },
  trine: { stroke: "M12 4.4L20.4 19.4H3.6Z" },
  square: { stroke: "M5 5H19V19H5Z" },
  sextile: { stroke: "M12 3.6V20.4M4.7 7.8L19.3 16.2M19.3 7.8L4.7 16.2" },
};

/** 軸點沒有符號，以縮寫表示 */
export const ANGLE_LABEL: Partial<Record<PointId, string>> = { asc: "Asc", mc: "MC", dsc: "Dsc", ic: "IC" };
