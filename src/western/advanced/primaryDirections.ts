// SPDX-License-Identifier: AGPL-3.0-only
// 主限推運（primary directions）：以天球的周日運動為尺度，把「推進星」帶到「指示星」的位置，
// 所經過的赤經弧就是推進弧，再用一把「鑰匙」換算成年歲。
//
// 採用的流派（參考來源畫面上列的就是這一組，各項都做成選項）：
// - 分弧法：**普拉西度半弧法**（Placidus semi-arc）。指示星在它所在半弧上的比例位置 f 固定，
//   推進星走到同一個比例位置時就算「到位」。
// - 相位：**黃道相位**（in zodiaco）——把推進星的黃經加上相位角，黃緯取 0，再換成赤道座標去推。
//   另外也做了**本位合相**（in mundo 的合相，直接推星體本身，含黃緯）。
// - 鑰匙：**奈波德**（Naibod，太陽平均日行 0°59′08″ 當一年）或**托勒密**（1° 當一年）。
// - 方向：順推（推進星走向指示星）與逆推（指示星走向推進星）。
//
// 這個模組不碰黃道釋放、希臘十年、繞行等其他古典技法，那些見 handover 筆記。
import { norm360 } from "@/core/zodiac";
import { eclipticToEquatorial, type EquatorialPosition } from "./localSpace";
import type { AspectId, PointId } from "@/western/types";

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** 奈波德鑰匙：太陽一年的平均日行，0°59′08″ */
export const NAIBOD_DEGREES_PER_YEAR = 59 / 60 + 8 / 3600;
/** 托勒密鑰匙：一度當一年 */
export const PTOLEMY_DEGREES_PER_YEAR = 1;

export type DirectionKey = "naibod" | "ptolemy";
export type DirectionSense = "direct" | "converse";
/** M = 本位（in mundo）合相；Z = 黃道相位（in zodiaco） */
export type DirectionFrame = "mundane" | "zodiacal";

export const MAX_DIRECTION_AGE = 120;

/** 把角度折到 (−180, 180] */
export function wrap180(degrees: number): number {
  const x = norm360(degrees);
  return x > 180 ? x - 360 : x;
}

/**
 * 上升差（ascensional difference）：sin AD = tanφ · tanδ。
 * |tanφ·tanδ| > 1 表示這個天體在該緯度恆升或恆沒，沒有半弧可言，回傳 null。
 */
export function ascensionalDifference(declination: number, latitude: number): number | null {
  const value = Math.tan(latitude * RAD) * Math.tan(declination * RAD);
  if (!Number.isFinite(value) || Math.abs(value) > 1) return null;
  return Math.asin(value) * DEG;
}

/** 晝半弧與夜半弧。恆升恆沒時回傳 null */
export function semiArcs(declination: number, latitude: number): { diurnal: number; nocturnal: number } | null {
  const ad = ascensionalDifference(declination, latitude);
  if (ad === null) return null;
  return { diurnal: 90 + ad, nocturnal: 90 - ad };
}

/** 斜上升（oblique ascension）＝ 赤經 − 上升差。主限推運推到上升點時會用到 */
export function obliqueAscension(position: EquatorialPosition, latitude: number): number | null {
  const ad = ascensionalDifference(position.declination, latitude);
  if (ad === null) return null;
  return norm360(position.rightAscension - ad);
}

/**
 * 普拉西度半弧法的推進弧（度）。
 *
 * 指示星在它半弧上的比例位置 f＝子午線距 ÷ 半弧（以天頂起算，+ 為東、− 為西；
 * 在地平線下則改以天底起算、用夜半弧）。推進星走到同一個比例位置時所需的赤經增量就是推進弧。
 *
 * 任一方恆升恆沒時回傳 null。
 */
export function placidusArc(
  significator: EquatorialPosition,
  promissor: EquatorialPosition,
  ramc: number,
  latitude: number,
): number | null {
  const sig = semiArcs(significator.declination, latitude);
  const prom = semiArcs(promissor.declination, latitude);
  if (!sig || !prom) return null;

  const fromMc = wrap180(significator.rightAscension - ramc);
  if (Math.abs(fromMc) <= sig.diurnal) {
    // 指示星在地平線上：以天頂起算、用晝半弧
    const f = fromMc / sig.diurnal;
    return wrap180(promissor.rightAscension - f * prom.diurnal - ramc);
  }
  // 指示星在地平線下：以天底起算、用夜半弧
  const ric = norm360(ramc + 180);
  const f = wrap180(significator.rightAscension - ric) / sig.nocturnal;
  return wrap180(promissor.rightAscension - f * prom.nocturnal - ric);
}

/** 推進弧換成年歲 */
export function arcToYears(arc: number, key: DirectionKey): number {
  const perYear = key === "naibod" ? NAIBOD_DEGREES_PER_YEAR : PTOLEMY_DEGREES_PER_YEAR;
  return arc / perYear;
}

export interface DirectionBody {
  id: PointId;
  /** 回歸黃經 */
  longitude: number;
  /** 黃緯。黃道相位一律用 0 */
  latitude: number;
}

export interface DirectionEvent {
  significator: PointId;
  promissor: PointId;
  frame: DirectionFrame;
  sense: DirectionSense;
  /** 黃道相位時是哪一種相位；本位合相為 "conjunction" */
  aspect: AspectId;
  /** 推進弧（度），一律為正 */
  arc: number;
  /** 幾歲遇到 */
  age: number;
  /** 推進星到位時所在的黃經（黃道相位才有意義） */
  longitude: number;
}

/** 黃道相位要找的五種角度 */
const ASPECT_ANGLES: { aspect: AspectId; angle: number }[] = [
  { aspect: "conjunction", angle: 0 },
  { aspect: "sextile", angle: 60 },
  { aspect: "square", angle: 90 },
  { aspect: "trine", angle: 120 },
  { aspect: "opposition", angle: 180 },
];

export interface DirectionOptions {
  ramc: number;
  latitude: number;
  obliquity: number;
  key: DirectionKey;
  /** 要算哪些方向 */
  senses: DirectionSense[];
  /** 要算哪些框架 */
  frames: DirectionFrame[];
  maxAge?: number;
}

/**
 * 一組指示星對一組推進星的所有主限推運。
 * 只保留 0 歲到 maxAge 之間的事件，依年歲排序。
 */
export function primaryDirections(
  significators: DirectionBody[],
  promissors: DirectionBody[],
  options: DirectionOptions,
): DirectionEvent[] {
  const { ramc, latitude, obliquity, key, senses, frames } = options;
  const maxAge = options.maxAge ?? MAX_DIRECTION_AGE;
  const equatorial = (longitude: number, bodyLatitude: number) =>
    eclipticToEquatorial(longitude, bodyLatitude, obliquity);

  const events: DirectionEvent[] = [];

  const push = (
    significator: DirectionBody,
    promissor: DirectionBody,
    frame: DirectionFrame,
    sense: DirectionSense,
    aspect: AspectId,
    sigPosition: EquatorialPosition,
    promPosition: EquatorialPosition,
    longitude: number,
  ) => {
    // 逆推是指示星走向推進星，兩者角色對調後取相反號
    const raw =
      sense === "direct"
        ? placidusArc(sigPosition, promPosition, ramc, latitude)
        : negate(placidusArc(promPosition, sigPosition, ramc, latitude));
    if (raw === null || raw < 0) return;
    const age = arcToYears(raw, key);
    if (age < 0 || age > maxAge) return;
    events.push({ significator: significator.id, promissor: promissor.id, frame, sense, aspect, arc: raw, age, longitude });
  };

  for (const significator of significators) {
    const sigPosition = equatorial(significator.longitude, significator.latitude);
    for (const promissor of promissors) {
      if (promissor.id === significator.id) continue;
      if (frames.includes("mundane")) {
        const promPosition = equatorial(promissor.longitude, promissor.latitude);
        for (const sense of senses) {
          push(significator, promissor, "mundane", sense, "conjunction", sigPosition, promPosition, promissor.longitude);
        }
      }
      if (frames.includes("zodiacal")) {
        for (const { aspect, angle } of ASPECT_ANGLES) {
          for (const direction of angle === 0 || angle === 180 ? [1] : [1, -1]) {
            const longitude = norm360(promissor.longitude + direction * angle);
            // 黃道相位的投影點取黃緯 0
            const promPosition = equatorial(longitude, 0);
            for (const sense of senses) {
              push(significator, promissor, "zodiacal", sense, aspect, sigPosition, promPosition, longitude);
            }
          }
        }
      }
    }
  }

  return events.sort((a, b) => a.age - b.age);
}

function negate(value: number | null): number | null {
  return value === null ? null : -value;
}
