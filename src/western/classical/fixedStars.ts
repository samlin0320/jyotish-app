// SPDX-License-Identifier: AGPL-3.0-only
// 恆星：以 J2000 赤道座標與自行為資料，換算到出生時刻的回歸黃經，並找出與本命星體的合相。
//
// 採用的做法與資料來源：
// - 星表存的是 J2000.0 的赤經、赤緯（度）與自行（毫角秒／年，赤經那一欄是 μα·cos δ），
//   數值取自公開的亮星基本資料（Hipparcos／Bright Star Catalogue 一系的標準值）。
//   把赤道座標當作底稿、再用公式換算成黃經，比直接抄一份黃經表好驗算：黃經可以用兩種方式交叉核對。
// - 歲差用 IAU 1976（Lieske）的 ζ、z、θ 三角，把 J2000 的赤道座標轉到出生時刻的平赤道，
//   再用黃赤交角轉成黃道座標。黃赤交角預設用 IAU 的平黃赤交角公式，也可以傳入星曆算出來的值。
// - 自行先加在赤道座標上（出生年與 2000 年的差距乘上每年的自行）。
// - 這樣算出來的黃經與專業星曆的差距在 1 角分以內（恆星的自行與視差在這個精度下已經夠用），
//   但不含光行差、歲差的章動項與恆星視差，所以不要拿去做秒級的比對。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { signedDifference } from "@/western/aspects";
import type { PointId } from "@/western/types";

const DEG = Math.PI / 180;
const J2000 = 2451545.0;
/** 一個朱利安世紀的天數 */
const CENTURY_DAYS = 36525;
/** 毫角秒換成度 */
const MAS_TO_DEG = 1 / 3_600_000;

export interface FixedStar {
  id: string;
  /** 常用的西方星名 */
  name: string;
  /** 中文星名（傳統星官名）；沒有通行譯名時為 undefined */
  nameZh?: string;
  /** 拜耳命名，例如 α Leo */
  designation: string;
  /** 視星等 */
  magnitude: number;
  /** J2000.0 赤經（度） */
  ra: number;
  /** J2000.0 赤緯（度） */
  dec: number;
  /** 赤經自行 μα·cos δ（毫角秒／年） */
  pmRa: number;
  /** 赤緯自行（毫角秒／年） */
  pmDec: number;
}

/** 常用恆星表，依 J2000 赤經排序 */
export const FIXED_STARS: readonly FixedStar[] = [
  { id: "algenib", name: "Algenib", nameZh: "壁宿一", designation: "γ Peg", magnitude: 2.83, ra: 3.309, dec: 15.184, pmRa: 4.7, pmDec: -8.2 },
  { id: "alpheratz", name: "Alpheratz", nameZh: "壁宿二", designation: "α And", magnitude: 2.06, ra: 2.097, dec: 29.091, pmRa: 135.7, pmDec: -162.9 },
  { id: "mirach", name: "Mirach", nameZh: "奎宿九", designation: "β And", magnitude: 2.06, ra: 17.433, dec: 35.621, pmRa: 175.6, pmDec: -112.3 },
  { id: "achernar", name: "Achernar", nameZh: "水委一", designation: "α Eri", magnitude: 0.46, ra: 24.429, dec: -57.237, pmRa: 88.0, pmDec: -40.1 },
  { id: "hamal", name: "Hamal", nameZh: "婁宿三", designation: "α Ari", magnitude: 2.0, ra: 31.793, dec: 23.463, pmRa: 190.7, pmDec: -145.8 },
  { id: "menkar", name: "Menkar", nameZh: "天囷一", designation: "α Cet", magnitude: 2.53, ra: 45.57, dec: 4.09, pmRa: -11.8, pmDec: -78.8 },
  { id: "algol", name: "Algol", nameZh: "大陵五", designation: "β Per", magnitude: 2.12, ra: 47.042, dec: 40.956, pmRa: 2.4, pmDec: -1.4 },
  { id: "mirfak", name: "Mirfak", nameZh: "天船三", designation: "α Per", magnitude: 1.79, ra: 51.081, dec: 49.861, pmRa: 24.1, pmDec: -26.2 },
  { id: "alcyone", name: "Alcyone", nameZh: "昴宿六", designation: "η Tau", magnitude: 2.87, ra: 56.871, dec: 24.105, pmRa: 19.4, pmDec: -43.7 },
  { id: "aldebaran", name: "Aldebaran", nameZh: "畢宿五", designation: "α Tau", magnitude: 0.85, ra: 68.98, dec: 16.509, pmRa: 62.8, pmDec: -189.4 },
  { id: "rigel", name: "Rigel", nameZh: "參宿七", designation: "β Ori", magnitude: 0.18, ra: 78.634, dec: -8.202, pmRa: 1.3, pmDec: 0.6 },
  { id: "capella", name: "Capella", nameZh: "五車二", designation: "α Aur", magnitude: 0.08, ra: 79.172, dec: 45.998, pmRa: 75.5, pmDec: -427.1 },
  { id: "bellatrix", name: "Bellatrix", nameZh: "參宿五", designation: "γ Ori", magnitude: 1.64, ra: 81.283, dec: 6.35, pmRa: -8.8, pmDec: -12.9 },
  { id: "elnath", name: "Elnath", nameZh: "五車五", designation: "β Tau", magnitude: 1.65, ra: 81.573, dec: 28.608, pmRa: 23.3, pmDec: -174.2 },
  { id: "alnilam", name: "Alnilam", nameZh: "參宿二", designation: "ε Ori", magnitude: 1.69, ra: 84.053, dec: -1.202, pmRa: 1.5, pmDec: -1.1 },
  { id: "betelgeuse", name: "Betelgeuse", nameZh: "參宿四", designation: "α Ori", magnitude: 0.45, ra: 88.793, dec: 7.407, pmRa: 27.3, pmDec: 10.9 },
  { id: "canopus", name: "Canopus", nameZh: "老人星", designation: "α Car", magnitude: -0.62, ra: 95.988, dec: -52.696, pmRa: 19.9, pmDec: 23.2 },
  { id: "sirius", name: "Sirius", nameZh: "天狼星", designation: "α CMa", magnitude: -1.44, ra: 101.287, dec: -16.716, pmRa: -546.0, pmDec: -1223.1 },
  { id: "adhara", name: "Adhara", nameZh: "弧矢七", designation: "ε CMa", magnitude: 1.5, ra: 104.656, dec: -28.972, pmRa: 2.6, pmDec: 2.3 },
  { id: "castor", name: "Castor", nameZh: "北河二", designation: "α Gem", magnitude: 1.58, ra: 113.65, dec: 31.888, pmRa: -206.3, pmDec: -148.2 },
  { id: "procyon", name: "Procyon", nameZh: "南河三", designation: "α CMi", magnitude: 0.4, ra: 114.825, dec: 5.225, pmRa: -716.6, pmDec: -1034.6 },
  { id: "pollux", name: "Pollux", nameZh: "北河三", designation: "β Gem", magnitude: 1.16, ra: 116.329, dec: 28.026, pmRa: -625.7, pmDec: -45.8 },
  { id: "alphard", name: "Alphard", nameZh: "星宿一", designation: "α Hya", magnitude: 1.99, ra: 141.897, dec: -8.659, pmRa: -14.5, pmDec: 33.3 },
  { id: "regulus", name: "Regulus", nameZh: "軒轅十四", designation: "α Leo", magnitude: 1.36, ra: 152.093, dec: 11.967, pmRa: -249.4, pmDec: 4.9 },
  { id: "dubhe", name: "Dubhe", nameZh: "天樞", designation: "α UMa", magnitude: 1.81, ra: 165.932, dec: 61.751, pmRa: -136.5, pmDec: -35.3 },
  { id: "denebola", name: "Denebola", nameZh: "五帝座一", designation: "β Leo", magnitude: 2.14, ra: 177.265, dec: 14.572, pmRa: -499.0, pmDec: -113.8 },
  { id: "alioth", name: "Alioth", nameZh: "玉衡", designation: "ε UMa", magnitude: 1.76, ra: 193.507, dec: 55.96, pmRa: 111.7, pmDec: -8.1 },
  { id: "vindemiatrix", name: "Vindemiatrix", nameZh: "東次將", designation: "ε Vir", magnitude: 2.83, ra: 195.544, dec: 10.959, pmRa: -275.1, pmDec: 19.9 },
  { id: "spica", name: "Spica", nameZh: "角宿一", designation: "α Vir", magnitude: 0.98, ra: 201.298, dec: -11.161, pmRa: -42.5, pmDec: -31.7 },
  { id: "hadar", name: "Hadar", nameZh: "馬腹一", designation: "β Cen", magnitude: 0.61, ra: 210.956, dec: -60.373, pmRa: -33.3, pmDec: -23.2 },
  { id: "arcturus", name: "Arcturus", nameZh: "大角", designation: "α Boo", magnitude: -0.05, ra: 213.915, dec: 19.182, pmRa: -1093.4, pmDec: -1999.4 },
  { id: "toliman", name: "Toliman", nameZh: "南門二", designation: "α Cen", magnitude: -0.01, ra: 219.902, dec: -60.834, pmRa: -3608.0, pmDec: 686.0 },
  { id: "zubeneschamali", name: "Zubeneschamali", nameZh: "氐宿四", designation: "β Lib", magnitude: 2.61, ra: 229.252, dec: -9.383, pmRa: -98.0, pmDec: -19.5 },
  { id: "alphecca", name: "Alphecca", nameZh: "貫索四", designation: "α CrB", magnitude: 2.22, ra: 233.672, dec: 26.715, pmRa: 120.4, pmDec: -89.2 },
  { id: "antares", name: "Antares", nameZh: "心宿二", designation: "α Sco", magnitude: 1.09, ra: 247.352, dec: -26.432, pmRa: -12.1, pmDec: -23.2 },
  { id: "shaula", name: "Shaula", nameZh: "尾宿八", designation: "λ Sco", magnitude: 1.62, ra: 263.402, dec: -37.104, pmRa: -8.9, pmDec: -29.9 },
  { id: "rasalhague", name: "Rasalhague", nameZh: "侯", designation: "α Oph", magnitude: 2.08, ra: 263.734, dec: 12.56, pmRa: 110.1, pmDec: -222.6 },
  { id: "vega", name: "Vega", nameZh: "織女一", designation: "α Lyr", magnitude: 0.03, ra: 279.234, dec: 38.784, pmRa: 201.0, pmDec: 287.5 },
  { id: "nunki", name: "Nunki", nameZh: "斗宿四", designation: "σ Sgr", magnitude: 2.02, ra: 283.816, dec: -26.297, pmRa: 13.7, pmDec: -52.7 },
  { id: "altair", name: "Altair", nameZh: "河鼓二", designation: "α Aql", magnitude: 0.76, ra: 297.696, dec: 8.868, pmRa: 536.8, pmDec: 385.5 },
  { id: "deneb", name: "Deneb", nameZh: "天津四", designation: "α Cyg", magnitude: 1.25, ra: 310.358, dec: 45.28, pmRa: 1.6, pmDec: 1.6 },
  { id: "denebAlgedi", name: "Deneb Algedi", nameZh: "壘壁陣四", designation: "δ Cap", magnitude: 2.87, ra: 326.76, dec: -16.127, pmRa: 263.3, pmDec: -296.0 },
  { id: "sadalmelik", name: "Sadalmelik", nameZh: "危宿一", designation: "α Aqr", magnitude: 2.95, ra: 331.446, dec: -0.32, pmRa: 18.3, pmDec: -9.4 },
  { id: "fomalhaut", name: "Fomalhaut", nameZh: "北落師門", designation: "α PsA", magnitude: 1.17, ra: 344.413, dec: -29.622, pmRa: 329.2, pmDec: -164.2 },
  { id: "scheat", name: "Scheat", nameZh: "室宿二", designation: "β Peg", magnitude: 2.42, ra: 345.944, dec: 28.083, pmRa: 187.8, pmDec: 137.4 },
  { id: "markab", name: "Markab", nameZh: "室宿一", designation: "α Peg", magnitude: 2.49, ra: 346.19, dec: 15.205, pmRa: 61.1, pmDec: -42.6 },
];

/** 平黃赤交角（度）。IAU 1980 的多項式，T 為自 J2000 起算的朱利安世紀 */
export function meanObliquity(jd: number): number {
  const t = (jd - J2000) / CENTURY_DAYS;
  const seconds = 84381.448 - 46.815 * t - 0.00059 * t * t + 0.001813 * t * t * t;
  return seconds / 3600;
}

interface Equatorial {
  ra: number;
  dec: number;
}

/** 把 J2000 的赤道座標歲差到某個時刻的平赤道（IAU 1976 的 ζ、z、θ） */
export function precessFromJ2000(ra: number, dec: number, jd: number): Equatorial {
  const t = (jd - J2000) / CENTURY_DAYS;
  const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t * t * t) / 3600;
  const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t * t * t) / 3600;
  const theta = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t * t * t) / 3600;

  const a = (ra + zeta) * DEG;
  const d = dec * DEG;
  const cosD = Math.cos(d);
  const sinD = Math.sin(d);
  const x = cosD * Math.sin(a);
  const y = Math.cos(theta * DEG) * cosD * Math.cos(a) - Math.sin(theta * DEG) * sinD;
  const w = Math.sin(theta * DEG) * cosD * Math.cos(a) + Math.cos(theta * DEG) * sinD;
  return { ra: norm360(Math.atan2(x, y) / DEG + z), dec: Math.asin(Math.max(-1, Math.min(1, w))) / DEG };
}

/** 赤道座標轉黃道座標 */
export function equatorialToEcliptic(ra: number, dec: number, obliquity: number): { longitude: number; latitude: number } {
  const a = ra * DEG;
  const d = dec * DEG;
  const e = obliquity * DEG;
  const longitude = Math.atan2(Math.sin(a) * Math.cos(e) + Math.tan(d) * Math.sin(e), Math.cos(a)) / DEG;
  const latitude = Math.asin(Math.max(-1, Math.min(1, Math.sin(d) * Math.cos(e) - Math.cos(d) * Math.sin(e) * Math.sin(a)))) / DEG;
  return { longitude: norm360(longitude), latitude };
}

export interface StarOptions {
  /** 黃赤交角（度）。不給就用平黃赤交角公式 */
  obliquity?: number;
  /** 是否計入自行，預設計入 */
  properMotion?: boolean;
}

export interface StarPosition {
  star: FixedStar;
  /** 出生時刻的回歸黃經 */
  longitude: number;
  /** 黃緯 */
  latitude: number;
  sign: number;
  degree: number;
}

/** 單顆恆星在某個時刻的黃道座標 */
export function starPosition(star: FixedStar, jd: number, options: StarOptions = {}): StarPosition {
  const years = (jd - J2000) / 365.25;
  let ra = star.ra;
  let dec = star.dec;
  if (options.properMotion !== false) {
    const cosDec = Math.cos(star.dec * DEG);
    // 自行的赤經分量已經含 cos δ，要還原成赤經的增量
    ra = norm360(ra + (star.pmRa * MAS_TO_DEG * years) / (cosDec === 0 ? 1 : cosDec));
    dec = dec + star.pmDec * MAS_TO_DEG * years;
  }
  const precessed = precessFromJ2000(ra, dec, jd);
  const obliquity = options.obliquity ?? meanObliquity(jd);
  const ecliptic = equatorialToEcliptic(precessed.ra, precessed.dec, obliquity);
  return {
    star,
    longitude: ecliptic.longitude,
    latitude: ecliptic.latitude,
    sign: rashiOf(ecliptic.longitude),
    degree: degreeInRashi(ecliptic.longitude),
  };
}

/** 整張星表在某個時刻的位置，依黃經排序 */
export function starPositions(jd: number, options: StarOptions = {}): StarPosition[] {
  return FIXED_STARS.map((star) => starPosition(star, jd, options)).sort((a, b) => a.longitude - b.longitude);
}

export interface StarConjunction {
  star: FixedStar;
  position: StarPosition;
  point: PointId;
  /** 與星體的差距（度） */
  orb: number;
}

export interface StarConjunctionInput {
  id: PointId;
  longitude: number;
}

/** 恆星與本命星體的合相。容許度預設 1 度，只看黃經不看黃緯 */
export function starConjunctions(
  positions: StarPosition[],
  points: StarConjunctionInput[],
  orb = 1,
): StarConjunction[] {
  const found: StarConjunction[] = [];
  for (const position of positions) {
    for (const point of points) {
      const delta = Math.abs(signedDifference(position.longitude, point.longitude));
      if (delta <= orb) {
        found.push({ star: position.star, position, point: point.id, orb: delta });
      }
    }
  }
  return found.sort((a, b) => a.orb - b.orb);
}
