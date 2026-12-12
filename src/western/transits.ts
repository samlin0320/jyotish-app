// SPDX-License-Identifier: AGPL-3.0-only
// 行運（transit）與推運（二次推運、太陽弧正向推運）的計算核心。
// 純函式：不存取網路、不讀寫任何儲存空間，星曆一律由呼叫端傳進來。
import { julianDayToUtc, utcToJulianDay } from "@/core/time";
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { aspectBetween, signedDifference, type AspectInput } from "./aspects";
import { ASPECTS, ASPECT_POINTS, MAX_ORB, PLANETS } from "./constants";
import { pointOf } from "./chart";
import type { EphemerisBody, WesternEphemeris } from "./ephemeris";
import { houseOfLongitude } from "./houses";
import type {
  AspectId,
  AspectPhase,
  Orbs,
  PlanetId,
  PointId,
  PointKind,
  WesternChart,
  WesternSettings,
} from "./types";

const DAY_MS = 86_400_000;

/**
 * 回歸年的平均長度（日）。二次推運「一日一年」的那個「年」指的是回歸年，
 * 不是日曆上的 365 或 366 天，所以閏年不會讓推運位移跳一格。
 */
export const TROPICAL_YEAR_DAYS = 365.242_19;

/** 行運的容許度預設值。行運比本命嚴格得多，差一度就差好幾天 */
export const DEFAULT_TRANSIT_ORBS: Orbs = {
  conjunction: 2,
  opposition: 2,
  trine: 2,
  square: 2,
  sextile: 1.5,
};

export type TransitTechnique = "transit" | "secondary" | "solarArc";

export const TRANSIT_TECHNIQUES: TransitTechnique[] = ["transit", "secondary", "solarArc"];

/** 行運盤畫出來的星體：十大行星與南北交點 */
export const TRANSIT_BODIES: PointId[] = [...PLANETS, "northNode", "southNode"];

/**
 * 事件清單預設掃描的行運星體：火星到冥王星，加上北交點。
 * 太陽、水星、金星走得快，一年就把所有相位走過一輪（±12 個月約一千筆），所以改成可選；
 * 月亮更極端，一個月就走完一輪。
 * 南交點的事件是北交點的鏡像（南交合＝北交沖），不重複列。
 */
export const DEFAULT_EVENT_BODIES: PointId[] = [
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
  "northNode",
];

/** 走得快的內行星與太陽，要不要納入事件清單由使用者決定 */
export const FAST_EVENT_BODIES: PointId[] = ["sun", "mercury", "venus"];

/** 依偏好決定事件清單要掃哪些行運星體 */
export function eventBodies(includeFast: boolean, includeMoon: boolean): PointId[] {
  return [
    ...DEFAULT_EVENT_BODIES,
    ...(includeFast ? FAST_EVENT_BODIES : []),
    ...(includeMoon ? (["moon"] as PointId[]) : []),
  ];
}

/** 取樣步長（日）。步長要小到不會跨過一次正相位，逆行回頭的那幾次才不會漏掉 */
const SAMPLE_STEP_DAYS: Partial<Record<PointId, number>> = {
  moon: 1 / 48,
  mercury: 0.2,
  venus: 0.25,
  sun: 0.25,
  mars: 0.5,
};

/** 木星到冥王星與交點都走得很慢，一天一格已經足夠 */
const DEFAULT_SAMPLE_STEP_DAYS = 1;

/** 二分搜尋的預設精度：一小時 */
export const DEFAULT_EVENT_TOLERANCE_DAYS = 1 / 24;

export const DEFAULT_MAX_EVENTS = 2000;

/** 行運或推運盤上的一個星體位置 */
export interface MovingPosition {
  id: PointId;
  kind: PointKind;
  /** 回歸黃經，0 到 360 */
  longitude: number;
  latitude: number;
  /**
   * 黃經速度。行運盤是每日度數；二次推運與太陽弧是「每推運日」的度數，
   * 一個推運日等於一個回歸年，所以那兩種技法讀起來就是「每年幾度」。
   */
  speed: number;
  sign: number;
  degree: number;
  /** 以本命宮頭判定的落宮；本命盤沒有宮位（出生時間不明）時為 null */
  house: number | null;
  /**
   * 是否逆行。行星與交點都依速度判定，
   * 所以交點會標成逆行（本命盤的表格只對行星標，這裡刻意不同）。
   */
  retrograde: boolean;
}

/** 行運（或推運）星體對本命星體的相位 */
export interface CrossAspect {
  /** 外圈：行運或推運的星體 */
  moving: PointId;
  /** 內圈：本命的星體或軸點 */
  natal: PointId;
  type: AspectId;
  angle: number;
  separation: number;
  orb: number;
  /** 本命點不動，入相／出相只看外圈星體往哪裡走 */
  phase: AspectPhase;
}

export interface DerivedChart {
  technique: TransitTechnique;
  /** 目標時刻（UTC 毫秒） */
  utc: number;
  julianDay: number;
  /** 實際向星曆取位置的儒略日：行運盤等於 julianDay，二次推運為推運日 */
  sourceJulianDay: number;
  /** 出生到目標時刻經過的回歸年數；行運盤為 null */
  elapsedYears: number | null;
  /** 太陽弧（度）；行運盤為 null */
  arc: number | null;
  points: MovingPosition[];
  aspects: CrossAspect[];
  orbs: Orbs;
}

export interface TransitEvent {
  /** 正相位成立的時刻（UTC 毫秒） */
  utc: number;
  moving: PointId;
  natal: PointId;
  type: AspectId;
  angle: number;
  /** 成立時行運星體的黃經 */
  longitude: number;
  /** 成立時行運星體是否逆行 */
  retrograde: boolean;
}

export interface TransitEventSearch {
  events: TransitEvent[];
  /** 筆數達到上限而提早停止 */
  truncated: boolean;
}

export interface TransitEventOptions {
  natal: WesternChart;
  /** 搜尋區間（UTC 毫秒） */
  from: number;
  to: number;
  settings: WesternSettings;
  /** 要掃描的行運星體；省略時用 DEFAULT_EVENT_BODIES */
  bodies?: PointId[];
  /** 要比對的本命點；省略時用 ASPECT_POINTS 裡這張盤有的點 */
  natalPoints?: PointId[];
  /** 要找的相位；省略時五種都找 */
  aspects?: AspectId[];
  /** 二分搜尋的精度（日） */
  toleranceDays?: number;
  maxEvents?: number;
}

/* ---------- 位置 ---------- */

function place(
  id: PointId,
  kind: PointKind,
  state: { longitude: number; latitude: number; speed: number },
  cusps: number[] | null,
): MovingPosition {
  const longitude = norm360(state.longitude);
  return {
    id,
    kind,
    longitude,
    latitude: state.latitude,
    speed: state.speed,
    sign: rashiOf(longitude),
    degree: degreeInRashi(longitude),
    house: cusps ? houseOfLongitude(longitude, cusps) : null,
    retrograde: (kind === "planet" || kind === "node") && state.speed < 0,
  };
}

/** 本命宮頭的黃經陣列；出生時間不明時為 null */
export function natalCusps(natal: WesternChart): number[] | null {
  return natal.houses ? natal.houses.cusps.map((c) => c.longitude) : null;
}

/** 某個儒略日的十大行星與南北交點位置 */
export function movingPointsAt(
  jd: number,
  settings: WesternSettings,
  eph: WesternEphemeris,
  cusps: number[] | null = null,
): MovingPosition[] {
  const points = PLANETS.map((id) => place(id, "planet", eph.body(jd, id), cusps));
  const node = eph.body(jd, settings.node === "true" ? "trueNode" : "meanNode");
  points.push(place("northNode", "node", node, cusps));
  points.push(
    place("southNode", "node", { longitude: node.longitude + 180, latitude: -node.latitude, speed: node.speed }, cusps),
  );
  return points;
}

/* ---------- 跨盤相位 ---------- */

/**
 * 本命盤這一側拿來比對的點。
 * 速度一律當成 0：行運盤看的是「行運星體走到本命的某個度數」，本命那個度數不會動，
 * 入相／出相因此只反映外圈星體的方向。
 */
export function natalAspectInputs(natal: WesternChart, ids: PointId[] = ASPECT_POINTS): AspectInput[] {
  const inputs: AspectInput[] = [];
  for (const id of ids) {
    const p = pointOf(natal, id);
    if (p) inputs.push({ id, longitude: p.longitude, speed: 0 });
  }
  return inputs;
}

export function movingAspectInputs(points: MovingPosition[]): AspectInput[] {
  return points.map((p) => ({ id: p.id, longitude: p.longitude, speed: p.speed }));
}

/** 外圈每一點對內圈每一點的相位 */
export function findCrossAspects(moving: AspectInput[], natal: AspectInput[], orbs: Orbs): CrossAspect[] {
  const out: CrossAspect[] = [];
  for (const m of moving) {
    for (const n of natal) {
      const found = aspectBetween(m, { ...n, speed: 0 }, orbs);
      if (!found) continue;
      out.push({
        moving: m.id,
        natal: n.id,
        type: found.type,
        angle: found.angle,
        separation: found.separation,
        orb: found.orb,
        phase: found.phase,
      });
    }
  }
  return out;
}

/* ---------- 推運 ---------- */

/** 出生到目標時刻之間經過幾個回歸年。一日一年法下，這個數字就是要往後推的「日數」 */
export function elapsedTropicalYears(natalUtc: number, targetUtc: number): number {
  return (targetUtc - natalUtc) / DAY_MS / TROPICAL_YEAR_DAYS;
}

/** 二次推運的儒略日：出生儒略日加上經過的回歸年數（年換日） */
export function progressedJulianDay(natalJulianDay: number, elapsedYears: number): number {
  return natalJulianDay + elapsedYears;
}

/** 太陽弧：推運太陽減本命太陽 */
export function solarArcDegrees(natalSunLongitude: number, progressedSunLongitude: number): number {
  return norm360(progressedSunLongitude - natalSunLongitude);
}

/**
 * 太陽弧正向推運：本命每一個點都加上同一個太陽弧。
 * 下降與天底只是上升、天頂的對面，不重複列出。
 */
export function directedPoints(
  natal: WesternChart,
  arc: number,
  speed: number,
  cusps: number[] | null,
): MovingPosition[] {
  return natal.points
    .filter((p) => p.id !== "dsc" && p.id !== "ic")
    .map((p) => place(p.id, p.kind, { longitude: p.longitude + arc, latitude: p.latitude, speed }, cusps));
}

/** 算出一張行運盤、二次推運盤或太陽弧盤，以及它對本命的相位 */
export function computeTransitChart(
  natal: WesternChart,
  targetUtc: number,
  technique: TransitTechnique,
  settings: WesternSettings,
  orbs: Orbs,
  eph: WesternEphemeris,
): DerivedChart {
  const cusps = natalCusps(natal);
  const julianDay = utcToJulianDay(targetUtc);
  let sourceJulianDay = julianDay;
  let elapsedYears: number | null = null;
  let arc: number | null = null;
  let points: MovingPosition[];

  if (technique === "transit") {
    points = movingPointsAt(julianDay, settings, eph, cusps);
  } else {
    elapsedYears = elapsedTropicalYears(natal.meta.utc, targetUtc);
    sourceJulianDay = progressedJulianDay(natal.meta.julianDay, elapsedYears);
    const progressedSun = eph.body(sourceJulianDay, "sun");
    const natalSun = pointOf(natal, "sun");
    arc = natalSun ? solarArcDegrees(natalSun.longitude, progressedSun.longitude) : 0;
    points =
      technique === "secondary"
        ? movingPointsAt(sourceJulianDay, settings, eph, cusps)
        : directedPoints(natal, arc, progressedSun.speed, cusps);
  }

  return {
    technique,
    utc: targetUtc,
    julianDay,
    sourceJulianDay,
    elapsedYears,
    arc,
    points,
    aspects: findCrossAspects(movingAspectInputs(points), natalAspectInputs(natal), orbs),
    orbs: { ...orbs },
  };
}

/* ---------- 重要行運的日期 ---------- */

type Reader = (jd: number) => { longitude: number; speed: number };

/** 把 PointId 換成星曆查得到的星體；查不到（軸點、虛點）時回傳 null */
function readerFor(id: PointId, settings: WesternSettings, eph: WesternEphemeris): Reader | null {
  if ((PLANETS as PointId[]).includes(id)) {
    const body = id as PlanetId;
    return (jd) => {
      const s = eph.body(jd, body);
      return { longitude: norm360(s.longitude), speed: s.speed };
    };
  }
  if (id === "northNode" || id === "southNode") {
    const body: EphemerisBody = settings.node === "true" ? "trueNode" : "meanNode";
    const shift = id === "southNode" ? 180 : 0;
    return (jd) => {
      const s = eph.body(jd, body);
      return { longitude: norm360(s.longitude + shift), speed: s.speed };
    };
  }
  return null;
}

/**
 * 相位成立時行運星體該走到的黃經。
 * 合相與對分相各只有一個，六分、四分、三分相在本命點的兩側各一個。
 */
export function aspectTargets(natalLongitude: number, angle: number): number[] {
  if (angle === 0 || angle === 180) return [norm360(natalLongitude + angle)];
  return [norm360(natalLongitude + angle), norm360(natalLongitude - angle)];
}

/** 二分搜尋：在 [lo, hi] 之間逼近「行運星體正好落在 target」的儒略日 */
function refine(read: Reader, target: number, lo: number, hi: number, fLo: number, tolerance: number): number {
  let a = lo;
  let b = hi;
  let fa = fLo;
  while (b - a > tolerance) {
    const mid = (a + b) / 2;
    const fm = signedDifference(target, read(mid).longitude);
    if (fm === 0) return mid;
    if (fa * fm < 0) {
      b = mid;
    } else {
      a = mid;
      fa = fm;
    }
  }
  return (a + b) / 2;
}

/**
 * 和 refine 一樣用二分搜尋，但回傳的是夾住目標的區間的後端：
 * 那一刻行運星體已經越過 target（順行在它前面、逆行在它後面），距離不超過 tolerance 的行程。
 * 進宮事件用這個，那一刻的星盤才會確實顯示在新的一宮。
 */
function refinePast(read: Reader, target: number, lo: number, hi: number, fLo: number, tolerance: number): number {
  let a = lo;
  let b = hi;
  let fa = fLo;
  while (b - a > tolerance) {
    const mid = (a + b) / 2;
    const fm = signedDifference(target, read(mid).longitude);
    if (fm === 0 || fa * fm < 0) {
      b = mid;
    } else {
      a = mid;
      fa = fm;
    }
  }
  return b;
}

/** 進宮時刻的精度上限：一分鐘。宮頭是一條明確的界線，差一小時月亮就走了半度 */
const INGRESS_TOLERANCE_DAYS = 1 / 1440;

/**
 * 找出區間內行運星體與本命星體形成正相位的時刻。
 *
 * 做法：先把每顆行運星的黃經在整個區間取樣一次（同一組取樣重複用在所有本命點上），
 * 再看相鄰兩次取樣之間「黃經減目標度數」有沒有變號。變號就表示中間跨過一次正相位，
 * 用二分搜尋逼近到 toleranceDays。逆行回頭時同一個目標度數會被跨過三次，
 * 這三次會落在三個不同的區間，所以自然就會得到三筆。
 */
export function findTransitEvents(options: TransitEventOptions, eph: WesternEphemeris): TransitEventSearch {
  const {
    natal,
    from,
    to,
    settings,
    bodies = DEFAULT_EVENT_BODIES,
    natalPoints,
    aspects,
    toleranceDays = DEFAULT_EVENT_TOLERANCE_DAYS,
    maxEvents = DEFAULT_MAX_EVENTS,
  } = options;

  const events: TransitEvent[] = [];
  const jdFrom = utcToJulianDay(from);
  const jdTo = utcToJulianDay(to);
  if (!(jdTo > jdFrom)) return { events, truncated: false };

  const targets = natalAspectInputs(natal, natalPoints ?? ASPECT_POINTS);
  const defs = aspects ? ASPECTS.filter((d) => aspects.includes(d.id)) : ASPECTS;
  let truncated = false;

  for (const bodyId of bodies) {
    if (truncated) break;
    const read = readerFor(bodyId, settings, eph);
    if (!read) continue;

    // 這顆星在整個區間的軌跡，只取樣一次
    const step = SAMPLE_STEP_DAYS[bodyId] ?? DEFAULT_SAMPLE_STEP_DAYS;
    const samples: { jd: number; longitude: number }[] = [];
    for (let i = 0; ; i++) {
      const jd = Math.min(jdFrom + i * step, jdTo);
      samples.push({ jd, longitude: read(jd).longitude });
      if (jd >= jdTo) break;
    }

    for (const natalPoint of targets) {
      if (truncated) break;
      for (const def of defs) {
        if (truncated) break;
        for (const target of aspectTargets(natalPoint.longitude, def.angle)) {
          for (let i = 0; i + 1 < samples.length; i++) {
            const f0 = signedDifference(target, samples[i].longitude);
            const f1 = signedDifference(target, samples[i + 1].longitude);
            // 取樣點剛好落在正相位上
            if (f0 === 0) {
              const state = read(samples[i].jd);
              events.push({
                utc: julianDayToUtc(samples[i].jd),
                moving: bodyId,
                natal: natalPoint.id,
                type: def.id,
                angle: def.angle,
                longitude: state.longitude,
                retrograde: state.speed < 0,
              });
              continue;
            }
            // 兩端都離目標不遠才算真的跨過去；這樣可以排除 ±180 接縫造成的假變號
            if (!(f0 * f1 < 0 && Math.abs(f0) < 90 && Math.abs(f1) < 90)) continue;
            const jd = refine(read, target, samples[i].jd, samples[i + 1].jd, f0, toleranceDays);
            const state = read(jd);
            events.push({
              utc: julianDayToUtc(jd),
              moving: bodyId,
              natal: natalPoint.id,
              type: def.id,
              angle: def.angle,
              longitude: state.longitude,
              retrograde: state.speed < 0,
            });
            if (events.length >= maxEvents) {
              truncated = true;
              break;
            }
          }
          if (truncated) break;
        }
      }
    }
  }

  events.sort((a, b) => a.utc - b.utc || a.moving.localeCompare(b.moving) || a.natal.localeCompare(b.natal));
  return { events, truncated };
}

/* ---------- 行運星進入本命宮位的日期 ---------- */

export interface HouseIngress {
  /** 行運星跨過本命宮頭的時刻（UTC 毫秒） */
  utc: number;
  moving: PointId;
  /** 進入的宮位（1–12） */
  house: number;
  /** 離開的宮位（1–12） */
  fromHouse: number;
  /** 跨過去時行運星體的黃經，也就是那個宮頭的度數 */
  longitude: number;
  /** 往回走跨過宮頭（行星逆行退回前一宮；月交點本來就往回走） */
  backward: boolean;
  /** 跨過去時行運星體是否逆行 */
  retrograde: boolean;
}

export interface HouseIngressSearch {
  events: HouseIngress[];
  /** 筆數達到上限而提早停止 */
  truncated: boolean;
}

export interface HouseIngressOptions {
  natal: WesternChart;
  from: number;
  to: number;
  settings: WesternSettings;
  bodies?: PointId[];
  toleranceDays?: number;
  maxEvents?: number;
}

/**
 * 找出區間內行運星體跨過本命宮頭的時刻。宮頭用這張本命盤目前的宮位制；
 * 出生時間不明（沒有宮位）時回傳空的結果。
 *
 * 做法和 findTransitEvents 相同：每顆星在整個區間取樣一次，看相鄰兩次取樣之間
 * 「黃經減宮頭度數」有沒有變號，再用二分搜尋逼近。由負變正是順著黃道走進下一宮，
 * 由正變負是往回走、退回前一宮；逆行回頭時同一個宮頭會被跨過三次，三次都會列出。
 * 回傳的時刻是剛跨過去之後（最多晚一分鐘），所以那一刻行運星已經在新的一宮。
 */
export function findHouseIngresses(options: HouseIngressOptions, eph: WesternEphemeris): HouseIngressSearch {
  const {
    natal,
    from,
    to,
    settings,
    bodies = DEFAULT_EVENT_BODIES,
    toleranceDays = DEFAULT_EVENT_TOLERANCE_DAYS,
    maxEvents = DEFAULT_MAX_EVENTS,
  } = options;

  const events: HouseIngress[] = [];
  const cusps = natalCusps(natal);
  const jdFrom = utcToJulianDay(from);
  const jdTo = utcToJulianDay(to);
  if (!cusps || !(jdTo > jdFrom)) return { events, truncated: false };
  let truncated = false;

  const push = (bodyId: PointId, jd: number, index: number, backward: boolean, read: Reader) => {
    const state = read(jd);
    // 宮頭 index（0 起算）是第 index+1 宮的起點：順著走進第 index+1 宮，往回走退回它的前一宮
    const ahead = index + 1;
    const behind = index === 0 ? 12 : index;
    events.push({
      utc: julianDayToUtc(jd),
      moving: bodyId,
      house: backward ? behind : ahead,
      fromHouse: backward ? ahead : behind,
      longitude: state.longitude,
      backward,
      retrograde: state.speed < 0,
    });
    if (events.length >= maxEvents) truncated = true;
  };

  for (const bodyId of bodies) {
    if (truncated) break;
    const read = readerFor(bodyId, settings, eph);
    if (!read) continue;

    const step = SAMPLE_STEP_DAYS[bodyId] ?? DEFAULT_SAMPLE_STEP_DAYS;
    const samples: { jd: number; longitude: number }[] = [];
    for (let i = 0; ; i++) {
      const jd = Math.min(jdFrom + i * step, jdTo);
      samples.push({ jd, longitude: read(jd).longitude });
      if (jd >= jdTo) break;
    }

    for (let index = 0; index < cusps.length && !truncated; index++) {
      const target = norm360(cusps[index]);
      for (let i = 0; i + 1 < samples.length && !truncated; i++) {
        const f0 = signedDifference(target, samples[i].longitude);
        const f1 = signedDifference(target, samples[i + 1].longitude);
        if (f0 === 0) {
          // 取樣點剛好落在宮頭上：方向看當時的速度
          push(bodyId, samples[i].jd, index, read(samples[i].jd).speed < 0, read);
          continue;
        }
        if (!(f0 * f1 < 0 && Math.abs(f0) < 90 && Math.abs(f1) < 90)) continue;
        const tolerance = Math.min(toleranceDays, INGRESS_TOLERANCE_DAYS);
        const jd = refinePast(read, target, samples[i].jd, samples[i + 1].jd, f0, tolerance);
        push(bodyId, jd, index, f0 > 0, read);
      }
    }
  }

  events.sort((a, b) => a.utc - b.utc || a.moving.localeCompare(b.moving) || a.house - b.house);
  return { events, truncated };
}

/* ---------- 偏好設定（純函式部分） ---------- */

export interface TransitPrefs {
  technique: TransitTechnique;
  orbs: Orbs;
  /** 事件清單往前、往後各看幾個月 */
  monthsBefore: number;
  monthsAfter: number;
  /** 事件清單是否納入太陽、水星、金星 */
  includeFast: boolean;
  /** 事件清單是否納入月亮 */
  includeMoon: boolean;
  /** 在圓盤上標出度數 */
  showDegrees: boolean;
}

export const MAX_TRANSIT_MONTHS = 60;

export const DEFAULT_TRANSIT_PREFS: TransitPrefs = {
  technique: "transit",
  orbs: DEFAULT_TRANSIT_ORBS,
  monthsBefore: 12,
  monthsAfter: 12,
  includeFast: false,
  includeMoon: false,
  showDegrees: false,
};

/** 把儲存的內容整理成合法的設定；看不懂的欄位一律用預設值 */
export function sanitizeTransitPrefs(input: unknown): TransitPrefs {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const orbsIn = (src.orbs && typeof src.orbs === "object" ? src.orbs : {}) as Record<string, unknown>;
  const orbs = { ...DEFAULT_TRANSIT_ORBS };
  for (const { id } of ASPECTS) {
    const v = orbsIn[id];
    if (typeof v === "number" && Number.isFinite(v)) orbs[id] = Math.min(MAX_ORB, Math.max(0, v));
  }
  const months = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.min(MAX_TRANSIT_MONTHS, Math.max(1, Math.round(value)))
      : fallback;
  return {
    technique: TRANSIT_TECHNIQUES.includes(src.technique as TransitTechnique)
      ? (src.technique as TransitTechnique)
      : DEFAULT_TRANSIT_PREFS.technique,
    orbs,
    monthsBefore: months(src.monthsBefore, DEFAULT_TRANSIT_PREFS.monthsBefore),
    monthsAfter: months(src.monthsAfter, DEFAULT_TRANSIT_PREFS.monthsAfter),
    includeFast: src.includeFast === true,
    includeMoon: src.includeMoon === true,
    showDegrees: src.showDegrees === true,
  };
}

/** 把一個 UTC 時刻往前或往後移幾個月（用於事件清單的區間） */
export function shiftMonths(utc: number, months: number): number {
  const d = new Date(utc);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.getTime();
}
