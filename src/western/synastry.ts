// SPDX-License-Identifier: AGPL-3.0-only
// 西洋合盤：雙人相位、星體互落宮位、組合中點盤、時空中點盤（Davison）與互動次數統計。
// 純函式：不存取網路、不寫入任何儲存空間，也不依賴 React。
// 這裡只算數字，不做吉凶評分，也不產生任何關係建議。
import { birthZonedToUtc, utcToLocal, parseLocalDateTime, type LocalDateTime } from "@/core/time";
import type { BirthInput } from "@/core/types";
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { aspectBetween, findAspects, signedDifference, type AspectInput } from "./aspects";
import { computeWesternChart } from "./chart";
import { ASPECTS, GRID_POINTS } from "./constants";
import type { WesternEphemeris } from "./ephemeris";
import { cuspsAreOrdered, houseOfLongitude } from "./houses";
import type {
  Aspect,
  AspectId,
  AspectPhase,
  HouseFacts,
  Orbs,
  PointId,
  PointKind,
  PointPosition,
  WesternChart,
  WesternSettings,
} from "./types";

/** 合盤要比對的點：十大行星、北交點、上升、天頂。與本命盤的相位表同一組 */
export const SYNASTRY_POINTS: PointId[] = [...GRID_POINTS];

// ---------------------------------------------------------------------------
// 中點
// ---------------------------------------------------------------------------

/**
 * 兩個黃經的中點，取**較短弧**的那一個。
 *
 * 兩個候選中點相差 180°，較短弧的中點是落在兩點之間、距離兩邊都小於 90° 的那一個。
 * 這裡直接用 signedDifference 把差距折到 (-180, 180] 再取一半，結果自然就是較短弧：
 * 350° 與 10° 的中點是 0°，不是 180°。
 *
 * 兩點正好相差 180° 時沒有較短弧可言（兩個候選一樣遠），
 * signedDifference 回傳 +180，這個函式就固定取 a + 90°。呼叫端若在意這個情形要自己檢查。
 */
export function midpointShorterArc(a: number, b: number): number {
  return norm360(a + signedDifference(a, b) / 2);
}

/** 兩點是否正好相差 180°（容許浮點誤差）：中點有兩個候選，無法只取一個 */
export function isOppositePair(a: number, b: number, epsilon = 1e-9): boolean {
  return Math.abs(Math.abs(signedDifference(a, b)) - 180) < epsilon;
}

// ---------------------------------------------------------------------------
// 雙人相位
// ---------------------------------------------------------------------------

/**
 * 一組跨盤相位：a 是 A 盤的點，b 是 B 盤的點。
 *
 * 不能直接用 findAspects：那是同一組點內部的兩兩配對，
 * 而且 Aspect 的 a／b 都是 PointId，跨盤時兩邊會撞名（A 的太陽與 B 的太陽都是 "sun"），
 * 所以這裡自己雙層迴圈呼叫 aspectBetween，並用自己的型別把兩邊分開。
 */
export interface CrossAspect {
  /** A 盤的點 */
  a: PointId;
  /** B 盤的點 */
  b: PointId;
  type: AspectId;
  /** 相位的標準角度：0、60、90、120、180 */
  angle: number;
  /** 兩點實際的角距，0 到 180 */
  separation: number;
  /** 與標準角度的差距（絕對值，度） */
  orb: number;
  phase: AspectPhase;
}

function aspectInputs(chart: WesternChart, ids: PointId[]): AspectInput[] {
  const out: AspectInput[] = [];
  for (const id of ids) {
    const p = chart.points.find((x) => x.id === id);
    if (p) out.push({ id: p.id, longitude: p.longitude, speed: p.speed });
  }
  return out;
}

/**
 * A 盤的每個點對 B 盤的每個點的相位。
 * 回傳順序：依 ids 的順序，A 為外層、B 為內層。
 */
export function crossAspects(
  aChart: WesternChart,
  bChart: WesternChart,
  orbs: Orbs,
  ids: PointId[] = SYNASTRY_POINTS,
): CrossAspect[] {
  const left = aspectInputs(aChart, ids);
  const right = aspectInputs(bChart, ids);
  const found: CrossAspect[] = [];
  for (const a of left) {
    for (const b of right) {
      const aspect = aspectBetween(a, b, orbs);
      if (!aspect) continue;
      found.push({
        a: a.id,
        b: b.id,
        type: aspect.type,
        angle: aspect.angle,
        separation: aspect.separation,
        orb: aspect.orb,
        phase: aspect.phase,
      });
    }
  }
  return found;
}

/** 從跨盤相位中找出某一組的那一筆；沒有相位時回傳 undefined */
export function findCrossAspect(list: CrossAspect[], a: PointId, b: PointId): CrossAspect | undefined {
  return list.find((x) => x.a === a && x.b === b);
}

// ---------------------------------------------------------------------------
// 星體互落宮位
// ---------------------------------------------------------------------------

export interface HouseOverlayEntry {
  /** 來源盤的點 */
  point: PointId;
  longitude: number;
  /** 落在對方盤的第幾宮，1 到 12 */
  house: number;
}

export interface HouseOverlays {
  /** A 的星體落在 B 盤的宮位；B 沒有宮位（出生時間不明）時為 null */
  aInB: HouseOverlayEntry[] | null;
  /** B 的星體落在 A 盤的宮位；A 沒有宮位時為 null */
  bInA: HouseOverlayEntry[] | null;
}

/** HouseFacts.cusps 是物件陣列，houseOfLongitude 要的是黃經陣列，中間要轉一次 */
export function cuspLongitudes(houses: HouseFacts): number[] {
  return houses.cusps.map((c) => c.longitude);
}

/** 一組點落在某張盤的哪幾宮；那張盤沒有宮位時回傳 null */
export function pointsInHousesOf(
  points: PointPosition[],
  houses: HouseFacts | null,
  ids: PointId[] = SYNASTRY_POINTS,
): HouseOverlayEntry[] | null {
  if (!houses) return null;
  const cusps = cuspLongitudes(houses);
  const out: HouseOverlayEntry[] = [];
  for (const id of ids) {
    const p = points.find((x) => x.id === id);
    if (!p) continue;
    out.push({ point: p.id, longitude: p.longitude, house: houseOfLongitude(p.longitude, cusps) });
  }
  return out;
}

/** 兩個方向的互落宮位 */
export function houseOverlays(
  aChart: WesternChart,
  bChart: WesternChart,
  ids: PointId[] = SYNASTRY_POINTS,
): HouseOverlays {
  return {
    aInB: pointsInHousesOf(aChart.points, bChart.houses, ids),
    bInA: pointsInHousesOf(bChart.points, aChart.houses, ids),
  };
}

// ---------------------------------------------------------------------------
// 組合中點盤（composite midpoint chart）
// ---------------------------------------------------------------------------

export interface CompositePoint {
  id: PointId;
  kind: PointKind;
  longitude: number;
  sign: number;
  degree: number;
  /** 兩人同名星體速度的平均值；只用來判斷逆行與相位的入相／出相 */
  speed: number;
  retrograde: boolean;
  /** 落在組合盤的第幾宮；算不出宮頭時為 null */
  house: number | null;
  /** 兩人這顆星正好相差 180°，中點有兩個候選，這裡取 A + 90° */
  ambiguous: boolean;
}

export interface CompositeChart {
  points: CompositePoint[];
  /** 兩人上升的中點；其中一人沒有上升時為 null */
  ascendant: number | null;
  mc: number | null;
  /** 由中點上升與中點天頂推出的 Porphyry 宮頭；推不出或不遞增時為 null */
  cusps: number[] | null;
  /** 宮頭是否仍依黃道順序遞增一圈。false 時不顯示宮位，畫面要標示提醒 */
  cuspsOrdered: boolean;
  /** 組合盤自己內部的相位 */
  aspects: Aspect[];
}

/**
 * Porphyry 宮頭：以上升與天頂把黃道切成四個象限，每個象限再三等分。
 * 只需要上升與天頂，在任何緯度都有定義，所以適合用來替中點推出來的軸點配宮位。
 * 回傳索引 0 = 第一宮頭。
 */
export function porphyryCusps(ascendant: number, mc: number): number[] {
  // 依黃道順序，從上升往前依序會遇到天底、下降、天頂
  const corners = [norm360(ascendant), norm360(mc + 180), norm360(ascendant + 180), norm360(mc)];
  const cusps: number[] = [];
  for (let q = 0; q < 4; q++) {
    const start = corners[q];
    const span = norm360(corners[(q + 1) % 4] - start);
    for (let k = 0; k < 3; k++) cusps.push(norm360(start + (span * k) / 3));
  }
  return cusps;
}

/**
 * 組合中點盤：兩人同名星體取較短弧的中點，上升與天頂也一樣取中點。
 *
 * 中點軸點不保證還能構成一組合理的宮位（例如中點天頂跑到中點上升與中點天底之間），
 * 所以推出宮頭後要用 cuspsAreOrdered 檢查；不遞增時 cusps 為 null、cuspsOrdered 為 false，
 * 畫面上要告訴使用者這張組合盤的宮位不可用。
 */
export function compositeChart(
  aChart: WesternChart,
  bChart: WesternChart,
  orbs: Orbs,
): CompositeChart {
  const ascendant =
    aChart.houses && bChart.houses
      ? midpointShorterArc(aChart.houses.ascendant, bChart.houses.ascendant)
      : null;
  const mc = aChart.houses && bChart.houses ? midpointShorterArc(aChart.houses.mc, bChart.houses.mc) : null;

  let cusps: number[] | null = null;
  let cuspsOrdered = false;
  if (ascendant !== null && mc !== null) {
    const candidate = porphyryCusps(ascendant, mc);
    cuspsOrdered = cuspsAreOrdered(candidate);
    if (cuspsOrdered) cusps = candidate;
  }

  const points: CompositePoint[] = [];
  for (const a of aChart.points) {
    const b = bChart.points.find((x) => x.id === a.id);
    if (!b) continue;
    const longitude = midpointShorterArc(a.longitude, b.longitude);
    const sign = rashiOf(longitude);
    const speed = (a.speed + b.speed) / 2;
    points.push({
      id: a.id,
      kind: a.kind,
      longitude,
      sign,
      degree: degreeInRashi(longitude),
      speed,
      retrograde: a.kind === "planet" && speed < 0,
      house: cusps ? houseOfLongitude(longitude, cusps) : null,
      ambiguous: isOppositePair(a.longitude, b.longitude),
    });
  }

  // 軸點的中點要蓋回 points 裡，讓圓盤與行星表用同一份數字
  const setAngle = (id: PointId, longitude: number) => {
    const i = points.findIndex((p) => p.id === id);
    const sign = rashiOf(longitude);
    const next: CompositePoint = {
      id,
      kind: "angle",
      longitude,
      sign,
      degree: degreeInRashi(longitude),
      speed: 0,
      retrograde: false,
      house: cusps ? houseOfLongitude(longitude, cusps) : null,
      ambiguous: i >= 0 ? points[i].ambiguous : false,
    };
    if (i >= 0) points[i] = next;
    else points.push(next);
  };
  if (ascendant !== null) {
    setAngle("asc", ascendant);
    setAngle("dsc", norm360(ascendant + 180));
  }
  if (mc !== null) {
    setAngle("mc", mc);
    setAngle("ic", norm360(mc + 180));
  }

  const inputs: AspectInput[] = [];
  for (const id of SYNASTRY_POINTS) {
    const p = points.find((x) => x.id === id);
    if (p) inputs.push({ id: p.id, longitude: p.longitude, speed: p.speed });
  }
  const isAngle = (id: PointId) => id === "asc" || id === "mc";
  const aspects = findAspects(inputs, orbs, (x, y) => isAngle(x) && isAngle(y));

  return { points, ascendant, mc, cusps, cuspsOrdered, aspects };
}

// ---------------------------------------------------------------------------
// 時空中點盤（Davison）
// ---------------------------------------------------------------------------

export interface DavisonSetup {
  /** 可以直接丟給 computeWesternChart 的出生資料；時刻以 UTC 表示 */
  birth: BirthInput;
  /** 兩人出生時刻的中間時刻（UTC 毫秒） */
  utc: number;
  /** 大圓中點的緯度與經度 */
  latitude: number;
  longitude: number;
  /** 兩地正好在地球的正對面，大圓中點不唯一，這裡退回經緯度的算術平均 */
  antipodal: boolean;
}

const EARTH_EPSILON = 1e-12;

/**
 * 兩個地點的大圓中點（球面中點），不是經緯度的算術平均。
 * 把兩點當成單位球面上的向量相加後再正規化；
 * 兩點正好對徑時向量和為零，中點不唯一，回傳 null。
 */
export function greatCircleMidpoint(
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number,
): { latitude: number; longitude: number } | null {
  const rad = Math.PI / 180;
  const toVec = (lat: number, lon: number) => {
    const φ = lat * rad;
    const λ = lon * rad;
    return [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)] as const;
  };
  const u = toVec(aLat, aLon);
  const v = toVec(bLat, bLon);
  const x = u[0] + v[0];
  const y = u[1] + v[1];
  const z = u[2] + v[2];
  if (Math.hypot(x, y, z) < EARTH_EPSILON) return null;
  return {
    latitude: Math.atan2(z, Math.hypot(x, y)) / rad,
    longitude: Math.atan2(y, x) / rad,
  };
}

function formatLocalDateTime(t: LocalDateTime): string {
  const pad = (n: number, width = 2) => String(Math.abs(n)).padStart(width, "0");
  return `${t.year < 0 ? "-" : ""}${pad(t.year, 4)}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(
    t.minute,
  )}:${pad(t.second)}`;
}

/** 出生資料換成 UTC 毫秒 */
function birthToUtc(birth: BirthInput): number {
  return birthZonedToUtc(parseLocalDateTime(birth.localDateTime), birth.tzId, birth.ignoreDst === true).utc;
}

/**
 * Davison 盤的出生資料：兩人出生時刻的中間時刻，加上兩地的大圓中點。
 *
 * 時刻一律以 UTC 表示（tzId 為 "UTC"）：地理中點落在哪個時區是沒有意義的問題，
 * 而星曆只看 UTC，所以這樣不影響任何計算結果，畫面上註明時刻是 UTC 即可。
 *
 * 其中一人出生時間不明時回傳 null：那時中間時刻本身就沒有意義。
 */
export function davisonSetup(a: BirthInput, b: BirthInput): DavisonSetup | null {
  if (a.timePrecision === "unknown" || b.timePrecision === "unknown") return null;
  // 四捨五入到秒：出生資料只帶到秒，中間時刻落在半秒上時不要產生無法表示的字串
  const utc = Math.round((birthToUtc(a) + birthToUtc(b)) / 2000) * 1000;
  const mid = greatCircleMidpoint(a.latitude, a.longitude, b.latitude, b.longitude);
  const antipodal = mid === null;
  const latitude = mid ? mid.latitude : (a.latitude + b.latitude) / 2;
  const longitude = mid ? mid.longitude : (a.longitude + b.longitude) / 2;
  return {
    birth: {
      localDateTime: formatLocalDateTime(utcToLocal(utc, "UTC")),
      timePrecision: a.timePrecision === "approx" || b.timePrecision === "approx" ? "approx" : "exact",
      tzId: "UTC",
      latitude,
      longitude,
    },
    utc,
    latitude,
    longitude,
    antipodal,
  };
}

export interface DavisonResult {
  setup: DavisonSetup;
  chart: WesternChart;
}

/** 直接重用本命盤的排盤函式，排一張真正的 Davison 盤 */
export function davisonChart(
  a: BirthInput,
  b: BirthInput,
  settings: WesternSettings,
  eph: WesternEphemeris,
): DavisonResult | null {
  const setup = davisonSetup(a, b);
  if (!setup) return null;
  return { setup, chart: computeWesternChart(setup.birth, settings, eph) };
}

// ---------------------------------------------------------------------------
// 互動次數統計
// ---------------------------------------------------------------------------

export interface TouchCount {
  point: PointId;
  count: number;
}

export interface SynastryStats {
  total: number;
  byType: Record<AspectId, number>;
  byPhase: Record<AspectPhase, number>;
  /** A 盤各點被 B 盤觸及的次數，由多到少 */
  aTouched: TouchCount[];
  /** B 盤各點被 A 盤觸及的次數，由多到少 */
  bTouched: TouchCount[];
}

function tally(ids: PointId[], pick: (x: CrossAspect) => PointId, list: CrossAspect[]): TouchCount[] {
  const counts = new Map<PointId, number>(ids.map((id) => [id, 0]));
  for (const x of list) {
    const id = pick(x);
    if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
  }
  // 次數相同時依 ids 的固定順序排，結果才穩定
  const order = new Map<PointId, number>(ids.map((id, i) => [id, i]));
  return [...counts]
    .map(([point, count]) => ({ point, count }))
    .sort((x, y) => y.count - x.count || order.get(x.point)! - order.get(y.point)!);
}

/**
 * 只數數字：各類相位各有幾組、入相出相各有幾組、哪些星體被對方觸及得最多。
 * 這裡刻意不做吉凶評分，也不產生任何關係上的建議。
 */
export function interactionStats(list: CrossAspect[], ids: PointId[] = SYNASTRY_POINTS): SynastryStats {
  const byType = {} as Record<AspectId, number>;
  for (const { id } of ASPECTS) byType[id] = 0;
  const byPhase: Record<AspectPhase, number> = { applying: 0, separating: 0, exact: 0 };
  for (const x of list) {
    byType[x.type] += 1;
    byPhase[x.phase] += 1;
  }
  return {
    total: list.length,
    byType,
    byPhase,
    aTouched: tally(ids, (x) => x.a, list),
    bTouched: tally(ids, (x) => x.b, list),
  };
}
