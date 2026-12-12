// SPDX-License-Identifier: AGPL-3.0-only
// Vimshottari Dasha：120 年週期，由月亮在命宿內已走的比例決定起點。
import {
  DASHA_YEAR_DAYS,
  DAY_MS,
  VIMSHOTTARI_ORDER,
  VIMSHOTTARI_TOTAL,
  VIMSHOTTARI_YEARS,
} from "./constants";
import type { DashaPeriod, GrahaId } from "./types";
import { nakshatraOf } from "./zodiac";

function subdivide(lord: GrahaId, start: number, durationMs: number, level: number, maxLevel: number): DashaPeriod {
  const period: DashaPeriod = { lord, level, start, end: start + durationMs, children: [] };
  if (level < maxLevel) {
    const first = VIMSHOTTARI_ORDER.indexOf(lord);
    let cursor = start;
    for (let i = 0; i < 9; i++) {
      const sub = VIMSHOTTARI_ORDER[(first + i) % 9];
      const subDuration = (durationMs * VIMSHOTTARI_YEARS[sub]) / VIMSHOTTARI_TOTAL;
      period.children.push(subdivide(sub, cursor, subDuration, level + 1, maxLevel));
      cursor += subDuration;
    }
    // 讓最後一段的結束時間與上層完全對齊，避免浮點誤差造成空隙
    period.children[8].end = period.end;
  }
  return period;
}

/**
 * @param moonLongitude 月亮的恆星黃經
 * @param birthUtc 出生時刻（UTC 毫秒）
 * @param levels 展開層數，1 到 3
 * @param yearDays 一年算幾天（365.25、360 等）
 * @returns 九段 Mahadasha，從出生時所在的那一段開始（它的 start 早於出生時刻）
 */
export function vimshottari(
  moonLongitude: number,
  birthUtc: number,
  levels = 3,
  yearDays = DASHA_YEAR_DAYS,
): DashaPeriod[] {
  const YEAR_MS = yearDays * DAY_MS;
  const nak = nakshatraOf(moonLongitude);
  const firstIndex = VIMSHOTTARI_ORDER.indexOf(nak.lord);
  const firstDuration = VIMSHOTTARI_YEARS[nak.lord] * YEAR_MS;
  let cursor = birthUtc - nak.fraction * firstDuration;
  const periods: DashaPeriod[] = [];
  for (let i = 0; i < 9; i++) {
    const lord = VIMSHOTTARI_ORDER[(firstIndex + i) % 9];
    const duration = VIMSHOTTARI_YEARS[lord] * YEAR_MS;
    periods.push(subdivide(lord, cursor, duration, 1, levels));
    cursor += duration;
  }
  return periods;
}

/** 找出指定時刻所在的各層 Dasha，由上層到下層 */
export function activeDashaPath(periods: DashaPeriod[], atUtc: number): DashaPeriod[] {
  const path: DashaPeriod[] = [];
  let level = periods;
  while (level.length > 0) {
    const hit = level.find((p) => atUtc >= p.start && atUtc < p.end);
    if (!hit) break;
    path.push(hit);
    level = hit.children;
  }
  return path;
}
