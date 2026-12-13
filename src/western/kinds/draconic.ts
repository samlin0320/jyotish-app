// SPDX-License-Identifier: AGPL-3.0-only
// 龍首盤（draconic chart）：整張本命盤轉到「北交點＝牡羊 0°」。
// 宮頭跟著一起轉，所以每個點的落宮與本命盤完全相同，只有星座與度數換了。
// 純函式：不碰網路、不碰儲存空間。
import { norm360 } from "@/core/zodiac";
import type { Orbs, WesternChart } from "../types";
import { buildDerivedChart, mapChartLongitudes } from "./derive";

/** 本命北交點的黃經；本命盤沒有交點時回傳 null */
export function northNodeLongitude(natal: WesternChart): number | null {
  const node = natal.points.find((p) => p.id === "northNode");
  return node ? node.longitude : null;
}

/** 龍首黃經：本命黃經減掉本命北交點的黃經 */
export function draconicLongitude(longitude: number, nodeLongitude: number): number {
  return norm360(longitude - nodeLongitude);
}

/**
 * 算出一張龍首盤。
 * 速度沿用本命：這裡的旋轉量是出生那一刻固定下來的角度，不是一個會動的參考系，
 * 所以逆行標記與本命盤一致。
 */
export function computeDraconicChart(natal: WesternChart, orbs: Orbs): WesternChart | null {
  const nodeLongitude = northNodeLongitude(natal);
  if (nodeLongitude === null) return null;
  const { points, houses } = mapChartLongitudes(natal, (l) => draconicLongitude(l, nodeLongitude), {
    moveHouses: true,
  });
  return buildDerivedChart({
    points,
    houses,
    orbs,
    natal,
    utc: natal.meta.utc,
    julianDay: natal.meta.julianDay,
  });
}
