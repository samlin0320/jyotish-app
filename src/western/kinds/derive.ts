// SPDX-License-Identifier: AGPL-3.0-only
// 衍生盤的共用組裝器：把「一組黃經＋一組宮頭」拼成一張標準的 WesternChart，
// 這樣圓盤、星體表、相位表那些既有元件就能原封不動地畫衍生盤。
// 純函式：不碰網路、不碰儲存空間，星曆由呼叫端傳進來。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import type { AspectInput } from "../aspects";
import { findAspects } from "../aspects";
import { essentialDignityOf } from "../chart";
import { ASPECT_POINTS, CLASSICAL, SIGN_RULERS, WESTERN_ENGINE_VERSION } from "../constants";
import { houseOfLongitude } from "../houses";
import type {
  HouseFacts,
  HouseSystemId,
  Orbs,
  PlanetId,
  PointId,
  PointKind,
  PointPosition,
  WesternChart,
  WesternMeta,
} from "../types";

/** 組裝一張衍生盤時，每個點需要的最少資料 */
export interface DerivedPoint {
  id: PointId;
  kind: PointKind;
  longitude: number;
  latitude: number;
  /** 每日黃經速度；衍生盤的「日」不一定是曆日，各盤種自己定義 */
  speed: number;
}

/** 宮位資料。cusps 為 12 個宮頭黃經，索引 0 是第一宮 */
export interface DerivedHouses {
  requested: HouseSystemId;
  used: HouseSystemId;
  cusps: number[];
  ascendant: number;
  mc: number;
  vertex: number;
}

export interface DerivedChartInput {
  points: DerivedPoint[];
  /** 衍生盤採用的宮位；本命時間不明或這個盤種沒有宮位時為 null */
  houses: DerivedHouses | null;
  orbs: Orbs;
  /** 用來填 meta 的那張本命盤，衍生盤沿用它的星曆資訊與警告 */
  natal: WesternChart;
  /** 這張衍生盤代表的時刻（UTC 毫秒）與儒略日 */
  utc: number;
  julianDay: number;
  utcOffsetMinutes?: number;
  obliquity?: number;
}

/** 上升與天頂的夾角由緯度決定，不是相位；福點由上升推導而來，也不和軸點比 */
function skipAnglePair(a: PointId, b: PointId): boolean {
  const isAngle = (id: PointId) => id === "asc" || id === "mc";
  return (isAngle(a) || a === "fortune") && (isAngle(b) || b === "fortune");
}

function rulesHousesOf(id: PointId, cusps: number[] | null): number[] {
  if (!cusps || !CLASSICAL.includes(id as PlanetId)) return [];
  const ruled: number[] = [];
  cusps.forEach((cusp, i) => {
    if (SIGN_RULERS[rashiOf(cusp)] === id) ruled.push(i + 1);
  });
  return ruled;
}

/** 把一個點補齊成 PointPosition：星座、宮位、逆行、廟旺陷弱、主宰宮 */
export function placePoint(point: DerivedPoint, cusps: number[] | null): PointPosition {
  const longitude = norm360(point.longitude);
  const sign = rashiOf(longitude);
  return {
    id: point.id,
    kind: point.kind,
    longitude,
    latitude: point.latitude,
    speed: point.speed,
    sign,
    degree: degreeInRashi(longitude),
    house: cusps ? houseOfLongitude(longitude, cusps) : null,
    retrograde: point.kind === "planet" && point.speed < 0,
    dignity: essentialDignityOf(point.id, sign),
    rulesHouses: rulesHousesOf(point.id, cusps),
  };
}

/**
 * 把點與宮頭組裝成一張 WesternChart。
 * 廟旺陷弱一律用**這張衍生盤自己的星座**判定。愛占星的分盤標的是本命星座的廟旺，
 * 會出現「火星在處女入廟」這種與古典規則不符的標示，所以這一點刻意不照抄。
 */
export function buildDerivedChart(input: DerivedChartInput): WesternChart {
  const cusps = input.houses ? input.houses.cusps : null;
  const points = input.points.map((p) => placePoint(p, cusps));

  const houses: HouseFacts | null = input.houses
    ? {
        requested: input.houses.requested,
        used: input.houses.used,
        cusps: input.houses.cusps.map((longitude, i) => ({
          house: i + 1,
          longitude: norm360(longitude),
          sign: rashiOf(longitude),
          degree: degreeInRashi(longitude),
        })),
        ascendant: norm360(input.houses.ascendant),
        mc: norm360(input.houses.mc),
        vertex: norm360(input.houses.vertex),
      }
    : null;

  const inputs: AspectInput[] = [];
  for (const id of ASPECT_POINTS) {
    const p = points.find((x) => x.id === id);
    if (p) inputs.push({ id: p.id, longitude: p.longitude, speed: p.speed });
  }
  const aspects = findAspects(inputs, input.orbs, skipAnglePair);

  const meta: WesternMeta = {
    ...input.natal.meta,
    engineVersion: WESTERN_ENGINE_VERSION,
    orbs: { ...input.orbs },
    utc: input.utc,
    julianDay: input.julianDay,
    utcOffsetMinutes: input.utcOffsetMinutes ?? input.natal.meta.utcOffsetMinutes,
    obliquity: input.obliquity ?? input.natal.meta.obliquity,
  };

  return { meta, points, houses, aspects, day: input.natal.day };
}

/**
 * 把一張盤的每個黃經都換成另一個值（分盤、龍首盤都是這一類）。
 * 宮頭要不要跟著換由 `moveHouses` 決定：
 * 龍首盤整張轉，宮頭要跟著轉；分盤沿用本命宮頭，不轉。
 */
export function mapChartLongitudes(
  natal: WesternChart,
  map: (longitude: number) => number,
  options: { moveHouses: boolean; speed?: (speed: number) => number },
): { points: DerivedPoint[]; houses: DerivedHouses | null } {
  const speedOf = options.speed ?? ((s: number) => s);
  const points: DerivedPoint[] = natal.points.map((p) => ({
    id: p.id,
    kind: p.kind,
    longitude: map(p.longitude),
    latitude: p.latitude,
    speed: speedOf(p.speed),
  }));

  if (!natal.houses) return { points, houses: null };
  const h = natal.houses;
  const houses: DerivedHouses = options.moveHouses
    ? {
        requested: h.requested,
        used: h.used,
        cusps: h.cusps.map((c) => map(c.longitude)),
        ascendant: map(h.ascendant),
        mc: map(h.mc),
        vertex: map(h.vertex),
      }
    : {
        requested: h.requested,
        used: h.used,
        cusps: h.cusps.map((c) => c.longitude),
        ascendant: h.ascendant,
        mc: h.mc,
        vertex: h.vertex,
      };
  return { points, houses };
}
