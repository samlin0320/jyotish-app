// SPDX-License-Identifier: AGPL-3.0-only
// 黃道釋放（Zodiacal Releasing）：從福點或精神點起算的時間主星。
//
// 採用的流派：Vettius Valens《Anthology》第四卷所載、現代希臘化占星（Schmidt、Brennan 一系）通行的算法。
// - 起點是那個阿拉伯點所在的星座，之後依黃道順序一個星座換一個星座。
// - 每個星座的長度等於它古典守護星的「小年」：牡羊／天蠍 15、金牛／天秤 8、雙子／處女 20、
//   巨蟹 25、獅子 19、射手／雙魚 12、摩羯 27、水瓶 30。
// - 第一層（主）以「年」為單位，第二層（次）在同一段主期裡以「月」為單位，由主期的星座起算。
// - 解縛（loosing of the bond）：走完十二個星座一圈之後，不回到起點，而是跳到起點的對宮再往下走。
// - 曆法用希臘化傳統的概略年：一年 360 日、一個月 30 日。第二層的最後一段會被主期的結尾截斷。
import { rashiOf } from "@/core/zodiac";
import { SIGN_RULERS } from "@/western/constants";
import type { PlanetId } from "@/western/types";

const DAY_MS = 86_400_000;
/** 希臘化傳統的概略月：30 日 */
export const RELEASING_MONTH_DAYS = 30;
/** 希臘化傳統的概略年：360 日 */
export const RELEASING_YEAR_DAYS = 360;

/** 各星座的小年數，索引 0 = 牡羊 */
export const SIGN_MINOR_YEARS: readonly number[] = [15, 8, 20, 25, 19, 20, 8, 15, 12, 27, 30, 12];

/**
 * 釋放的星座順序：依黃道順序走，走滿一圈之後解縛跳到該圈起點的對宮。
 * 回傳第 index 段的星座與它是不是解縛後的第一段。
 */
export function releasingSignAt(startSign: number, index: number): { sign: number; loosing: boolean } {
  let circuitStart = ((startSign % 12) + 12) % 12;
  let remaining = index;
  let loosing = false;
  while (remaining >= 12) {
    remaining -= 12;
    circuitStart = (circuitStart + 6) % 12;
    loosing = true;
  }
  return { sign: (circuitStart + remaining) % 12, loosing: loosing && remaining === 0 };
}

export interface ReleasingPeriod {
  sign: number;
  /** 這個星座的古典守護星 */
  ruler: PlanetId;
  startUtc: number;
  endUtc: number;
  /** 原本應有的長度（主期為年、次期為月） */
  length: number;
  /** 被上一層的結尾截斷 */
  truncated: boolean;
  /** 解縛後的第一段 */
  loosing: boolean;
}

export interface ReleasingLevel1 extends ReleasingPeriod {
  /** 這一段主期底下的次期 */
  sub: ReleasingPeriod[];
}

/** 某一段主期底下的次期；次期以 30 日為一個月，最後一段會被主期的結尾截斷 */
export function subPeriodsOf(startSign: number, startUtc: number, endUtc: number): ReleasingPeriod[] {
  const periods: ReleasingPeriod[] = [];
  let cursor = startUtc;
  for (let index = 0; cursor < endUtc && index < 240; index += 1) {
    const { sign, loosing } = releasingSignAt(startSign, index);
    const months = SIGN_MINOR_YEARS[sign];
    const full = cursor + months * RELEASING_MONTH_DAYS * DAY_MS;
    const stop = Math.min(full, endUtc);
    periods.push({
      sign,
      ruler: SIGN_RULERS[sign],
      startUtc: cursor,
      endUtc: stop,
      length: months,
      truncated: stop < full,
      loosing,
    });
    cursor = stop;
  }
  return periods;
}

/**
 * 從某個黃經（福點或精神點）起算的黃道釋放。
 * birthUtc 是出生時刻，untilUtc 是要排到哪一刻為止（含該刻所在的那一段主期）。
 */
export function zodiacalReleasing(longitude: number, birthUtc: number, untilUtc: number): ReleasingLevel1[] {
  const startSign = rashiOf(longitude);
  const periods: ReleasingLevel1[] = [];
  let cursor = birthUtc;
  for (let index = 0; cursor < untilUtc && index < 48; index += 1) {
    const { sign, loosing } = releasingSignAt(startSign, index);
    const years = SIGN_MINOR_YEARS[sign];
    const endUtc = cursor + years * RELEASING_YEAR_DAYS * DAY_MS;
    periods.push({
      sign,
      ruler: SIGN_RULERS[sign],
      startUtc: cursor,
      endUtc,
      length: years,
      truncated: false,
      loosing,
      sub: subPeriodsOf(sign, cursor, endUtc),
    });
    cursor = endUtc;
  }
  return periods;
}

export interface ActiveReleasing {
  level1: ReleasingLevel1 | null;
  level2: ReleasingPeriod | null;
}

/** 某一刻正在走的主期與次期 */
export function activeReleasing(periods: ReleasingLevel1[], atUtc: number): ActiveReleasing {
  const level1 = periods.find((p) => atUtc >= p.startUtc && atUtc < p.endUtc) ?? null;
  const level2 = level1 ? (level1.sub.find((p) => atUtc >= p.startUtc && atUtc < p.endUtc) ?? null) : null;
  return { level1, level2 };
}
