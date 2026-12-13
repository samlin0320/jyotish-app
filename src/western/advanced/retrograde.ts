// SPDX-License-Identifier: AGPL-3.0-only
// 行星逆行：找出留（順留、逆留）的時刻，並把一個會合週期切成
// 順行期、逆行前陰影期、逆行期、順行後陰影期四段。純函式，不碰 React 與瀏覽器 API。
import { norm360 } from "@/core/zodiac";
import { signedDifference } from "../aspects";
import type { PlanetId } from "../types";

/** 會逆行的行星。太陽與月亮永遠順行，所以不在這個清單裡 */
export type RetrogradePlanetId = Exclude<PlanetId, "sun" | "moon">;

export const RETROGRADE_PLANETS: RetrogradePlanetId[] = [
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
];

/**
 * 各行星的會合週期（日）：從一次逆行到下一次逆行大約的間隔。
 * 用來決定要往前後搜尋多久才找得到完整的週期。
 */
export const SYNODIC_DAYS: Record<RetrogradePlanetId, number> = {
  mercury: 115.88,
  venus: 583.92,
  mars: 779.94,
  jupiter: 398.88,
  saturn: 378.09,
  uranus: 369.66,
  neptune: 367.49,
  pluto: 366.73,
};

/** 取樣函式：給儒略日，回傳該行星的黃經與每日黃經速度 */
export type LongitudeSample = (julianDay: number) => { longitude: number; speed: number };

export type StationKind = "retrograde" | "direct";

export interface Station {
  kind: StationKind;
  /** 留的時刻（儒略日 UT） */
  julianDay: number;
  /** 留的那一刻的黃經 */
  longitude: number;
}

export type RetrogradePhaseKind = "direct" | "preShadow" | "retrograde" | "postShadow";

export interface RetrogradePhase {
  kind: RetrogradePhaseKind;
  startJulianDay: number;
  endJulianDay: number;
  startLongitude: number;
  endLongitude: number;
}

export interface RetrogradeCycle {
  planet: RetrogradePlanetId;
  /** 逆留：由順轉逆 */
  stationRetrograde: Station;
  /** 順留：由逆轉順 */
  stationDirect: Station;
  /** 逆行前陰影期的起點（行星順行時第一次走到「將來順留的那個度數」） */
  shadowStartJulianDay: number;
  /** 順行後陰影期的終點（行星重新走回「當初逆留的那個度數」） */
  shadowEndJulianDay: number;
}

/** 搜尋留的時刻時的取樣間隔（日）。水星的逆行只有三週左右，一天一步足夠 */
const SCAN_STEP_DAYS = 1;
/** 二分法的收斂門檻（日）：約 0.9 秒 */
const BISECTION_DAYS = 1e-5;
/** 二分法的最多次數；上面的門檻用不到這麼多次 */
const MAX_BISECTION = 60;

/** 用二分法在 [lo, hi] 內找 f 變號的位置 */
function bisect(f: (jd: number) => number, lo: number, hi: number): number {
  let a = lo;
  let b = hi;
  let fa = f(a);
  for (let i = 0; i < MAX_BISECTION && b - a > BISECTION_DAYS; i++) {
    const mid = (a + b) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (fa < 0 === fm < 0) {
      a = mid;
      fa = fm;
    } else {
      b = mid;
    }
  }
  return (a + b) / 2;
}

/**
 * 在 [fromJulianDay, toJulianDay] 之間找出所有的留。
 * 做法：用固定間隔取樣速度，速度變號的兩點之間用二分法收斂到速度為零的時刻。
 */
export function findStations(
  sample: LongitudeSample,
  fromJulianDay: number,
  toJulianDay: number,
  stepDays = SCAN_STEP_DAYS,
): Station[] {
  const stations: Station[] = [];
  let prevJd = fromJulianDay;
  let prevSpeed = sample(prevJd).speed;
  for (let jd = fromJulianDay + stepDays; jd <= toJulianDay + 1e-9; jd += stepDays) {
    const speed = sample(jd).speed;
    if (prevSpeed < 0 !== speed < 0) {
      const at = bisect((t) => sample(t).speed, prevJd, jd);
      stations.push({
        // 速度由正轉負是逆留，由負轉正是順留
        kind: prevSpeed > 0 ? "retrograde" : "direct",
        julianDay: at,
        longitude: norm360(sample(at).longitude),
      });
    }
    prevJd = jd;
    prevSpeed = speed;
  }
  return stations;
}

/**
 * 從 anchor 往某個方向找行星順行經過 target 這個度數的時刻。
 * 行星在順行段上黃經是單調遞增的，所以這一段裡只會有一個解。
 * 找不到時回傳 null。
 */
function crossingOf(
  sample: LongitudeSample,
  target: number,
  anchorJulianDay: number,
  maxDays: number,
  direction: 1 | -1,
  stepDays = SCAN_STEP_DAYS,
): number | null {
  const diff = (jd: number) => signedDifference(target, sample(jd).longitude);
  let prevJd = anchorJulianDay;
  let prevDiff = diff(prevJd);
  for (let d = stepDays; d <= maxDays; d += stepDays) {
    const jd = anchorJulianDay + direction * d;
    const value = diff(jd);
    if (prevDiff < 0 !== value < 0) {
      const lo = Math.min(prevJd, jd);
      const hi = Math.max(prevJd, jd);
      return bisect(diff, lo, hi);
    }
    prevJd = jd;
    prevDiff = value;
  }
  return null;
}

/**
 * 把留配成一個個會合週期，並補上兩段陰影期的邊界。
 * 只有「逆留在前、順留在後」而且兩端的陰影期都找得到的週期才會列入。
 */
export function retrogradeCycles(
  sample: LongitudeSample,
  planet: RetrogradePlanetId,
  fromJulianDay: number,
  toJulianDay: number,
  stepDays = SCAN_STEP_DAYS,
): RetrogradeCycle[] {
  const stations = findStations(sample, fromJulianDay, toJulianDay, stepDays);
  const cycles: RetrogradeCycle[] = [];
  // 陰影期的長度和逆行期差不多，給一整個會合週期的餘裕
  const searchDays = SYNODIC_DAYS[planet];
  for (let i = 0; i + 1 < stations.length; i++) {
    const first = stations[i];
    const second = stations[i + 1];
    if (first.kind !== "retrograde" || second.kind !== "direct") continue;
    const shadowStart = crossingOf(sample, second.longitude, first.julianDay, searchDays, -1, stepDays);
    const shadowEnd = crossingOf(sample, first.longitude, second.julianDay, searchDays, 1, stepDays);
    if (shadowStart === null || shadowEnd === null) continue;
    cycles.push({
      planet,
      stationRetrograde: first,
      stationDirect: second,
      shadowStartJulianDay: shadowStart,
      shadowEndJulianDay: shadowEnd,
    });
  }
  return cycles;
}

/**
 * 把相鄰的週期攤平成一條不間斷的階段序列：
 * 逆行前陰影期 → 逆行期 → 順行後陰影期 →（到下一個週期的陰影期為止的）順行期 → …
 * 第一個週期之前與最後一個週期之後的順行期沒有完整的兩端，所以不產生。
 */
export function phasesOf(sample: LongitudeSample, cycles: RetrogradeCycle[]): RetrogradePhase[] {
  const lonAt = (jd: number) => norm360(sample(jd).longitude);
  const phases: RetrogradePhase[] = [];
  cycles.forEach((cycle, index) => {
    const previous = cycles[index - 1];
    if (previous) {
      // 順行期：上一個週期的陰影期結束，到這一個週期的陰影期開始。
      // 起訖度數要重新取樣，不能沿用留的度數。
      phases.push({
        kind: "direct",
        startJulianDay: previous.shadowEndJulianDay,
        endJulianDay: cycle.shadowStartJulianDay,
        startLongitude: lonAt(previous.shadowEndJulianDay),
        endLongitude: lonAt(cycle.shadowStartJulianDay),
      });
    }
    phases.push({
      kind: "preShadow",
      startJulianDay: cycle.shadowStartJulianDay,
      endJulianDay: cycle.stationRetrograde.julianDay,
      startLongitude: cycle.stationDirect.longitude,
      endLongitude: cycle.stationRetrograde.longitude,
    });
    phases.push({
      kind: "retrograde",
      startJulianDay: cycle.stationRetrograde.julianDay,
      endJulianDay: cycle.stationDirect.julianDay,
      startLongitude: cycle.stationRetrograde.longitude,
      endLongitude: cycle.stationDirect.longitude,
    });
    phases.push({
      kind: "postShadow",
      startJulianDay: cycle.stationDirect.julianDay,
      endJulianDay: cycle.shadowEndJulianDay,
      startLongitude: cycle.stationDirect.longitude,
      endLongitude: cycle.stationRetrograde.longitude,
    });
  });
  return phases;
}

/** 某個時刻落在哪一段；落在序列之外時回傳 -1 */
export function phaseIndexAt(phases: RetrogradePhase[], julianDay: number): number {
  return phases.findIndex((p) => julianDay >= p.startJulianDay && julianDay < p.endJulianDay);
}

/** 階段進度，0 到 1 */
export function phaseProgress(phase: RetrogradePhase, julianDay: number): number {
  const span = phase.endJulianDay - phase.startJulianDay;
  if (!(span > 0)) return 0;
  const done = (julianDay - phase.startJulianDay) / span;
  return Math.min(1, Math.max(0, done));
}

/** 這一段裡行星是不是在逆行 */
export function isRetrogradePhase(kind: RetrogradePhaseKind): boolean {
  return kind === "retrograde";
}
