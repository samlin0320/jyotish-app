// SPDX-License-Identifier: AGPL-3.0-only
// 把命盤（ChartFacts）接到「虛星」與「特殊點」的計算上：找出出生那一天的日出日落，
// 再把需要的黃經與時刻餵給 upagraha.ts 與 specialPoints.ts。星曆由外部傳入。
import type { ChartFacts, GrahaId, NakshatraPosition } from "../types";
import type { VargaNumber } from "../varga";
import { vargaPositionWith } from "../vargaMethods";
import { degreeInRashi, houseFrom, nakshatraOf, norm360, rashiOf } from "../zodiac";
import { computeSpecialPoints, varnadaRashi, type SpecialPoint } from "./specialPoints";
import { defaultRefraction, findDayContext, type DayContext, type SpecialAstro, type SunriseMode } from "./specialSunrise";
import {
  computeUpagrahas,
  sunUpagrahas,
  type KalaMoments,
  type PartScheme,
  type SunUpagrahaKey,
  type UpagrahaItem,
} from "./upagraha";

/** 特殊上升點起算的太陽：sunrise = 日出那一刻的太陽，birth = 出生時刻的太陽 */
export type SunRef = "sunrise" | "birth";
/** 組合點（Sphuta）裡代入的是 Gulika 還是 Maandi */
export type ComboPoint = "gulika" | "mandi";

/**
 * 「虛星」與「特殊點」的演算法選項。每一項都可以省略，省略時就是原本固定的算法。
 * 欄位名稱與型別對應偏好設定（src/lib/storage.ts 的 Prefs），可以直接把偏好設定的值傳進來。
 */
export interface SpecialOptions {
  /** 日出日落是否計入大氣折射；省略時 center 不計、limb 計入 */
  refraction?: boolean;
  /** Bhava、Hora、Ghati、Vighati Lagna 起算的太陽；省略時是日出時的太陽 */
  lagnaSunRef?: SunRef;
  /** Pranapada 起算的太陽；省略時是日出時的太陽 */
  pranapadaSunRef?: SunRef;
  /** Kaala 等六個虛星各取所屬段落的起點、中點或終點；沒有列的用預設（Gulika 起點，其餘中點） */
  kalaMoments?: KalaMoments;
  /** 組合點裡代入 Gulika 或 Maandi；省略時是 Gulika。代入的黃經跟著 kalaMoments 的設定走 */
  comboPoint?: ComboPoint;
}

export interface ChartSunrise {
  mode: SunriseMode;
  /** 是否計入大氣折射 */
  refraction: boolean;
  context: DayContext;
  /** 日出那一刻的太陽恆星黃經 */
  sunAtSunrise: number;
}

export interface PointPlacement {
  rashi: number;
  /** 星座內度數 */
  degree: number;
  nakshatra: NakshatraPosition;
  /** 從上升起算的宮位；沒有上升時為 null */
  house: number | null;
}

/** 黃經換成表格要列的星座、度數、月宿與宮位 */
export function placePoint(longitude: number, lagnaRashi: number | null): PointPlacement {
  const lon = norm360(longitude);
  const rashi = rashiOf(lon);
  return {
    rashi,
    degree: degreeInRashi(lon),
    nakshatra: nakshatraOf(lon),
    house: lagnaRashi === null ? null : houseFrom(lagnaRashi, rashi),
  };
}

function longitudeOf(chart: ChartFacts, id: GrahaId): number {
  const graha = chart.grahas.find((g) => g.id === id);
  if (!graha) throw new Error(`命盤缺少 ${id}`);
  return graha.longitude;
}

/** 出生那一天的日出日落。出生時間不明，或該地當天沒有日出日落時回傳 null */
export function chartSunrise(
  chart: ChartFacts,
  latitude: number,
  longitude: number,
  mode: SunriseMode,
  astro: SpecialAstro,
  refraction: boolean = defaultRefraction(mode),
): ChartSunrise | null {
  if (!chart.lagna) return null;
  const events = astro.sunEvents(latitude, longitude, mode, refraction);
  const context = findDayContext(chart.meta.julianDay, chart.meta.utcOffsetMinutes, events);
  if (!context) return null;
  return { mode, refraction, context, sunAtSunrise: astro.sunSidereal(context.sunrise) };
}

export interface ChartUpagrahas {
  /** 算不出日出日落（或出生時間不明）時為 null，此時 items 只有由太陽黃經推算的五個 */
  sunrise: ChartSunrise | null;
  items: UpagrahaItem[];
}

export function chartUpagrahas(
  chart: ChartFacts,
  latitude: number,
  longitude: number,
  mode: SunriseMode,
  scheme: PartScheme,
  astro: SpecialAstro,
  options: SpecialOptions = {},
): ChartUpagrahas {
  const sun = longitudeOf(chart, "sun");
  const sunrise = chartSunrise(chart, latitude, longitude, mode, astro, options.refraction);
  if (!sunrise) {
    const fromSun = sunUpagrahas(sun);
    const items = (Object.keys(fromSun) as SunUpagrahaKey[]).map<UpagrahaItem>((key) => ({
      key,
      longitude: fromSun[key],
      parent: null,
    }));
    return { sunrise: null, items };
  }
  const { context } = sunrise;
  const items = computeUpagrahas({
    sunLongitude: sun,
    weekday: context.weekday,
    isNight: context.isNight,
    periodStart: context.isNight ? context.sunset : context.sunrise,
    periodEnd: context.isNight ? context.nextSunrise : context.sunset,
    ascendantAt: (jd) => astro.ascendantSidereal(jd, latitude, longitude),
    scheme,
    moments: options.kalaMoments,
  });
  return { sunrise, items };
}

export interface ChartSpecialPoints {
  sunrise: ChartSunrise;
  points: SpecialPoint[];
}

/** 出生時間不明，或該地當天沒有日出日落時回傳 null */
export function chartSpecialPoints(
  chart: ChartFacts,
  latitude: number,
  longitude: number,
  mode: SunriseMode,
  astro: SpecialAstro,
  options: SpecialOptions = {},
): ChartSpecialPoints | null {
  if (!chart.lagna) return null;
  // 土星的段落（Gulika、Maandi）在兩種排法下相同，這裡固定用古典排法
  const { sunrise, items } = chartUpagrahas(chart, latitude, longitude, mode, "classical", astro, options);
  if (!sunrise) return null;
  const combo = items.find((i) => i.key === (options.comboPoint ?? "gulika"));
  const sun = longitudeOf(chart, "sun");
  const points = computeSpecialPoints({
    lagna: chart.lagna.longitude,
    sun,
    moon: longitudeOf(chart, "moon"),
    mars: longitudeOf(chart, "mars"),
    jupiter: longitudeOf(chart, "jupiter"),
    venus: longitudeOf(chart, "venus"),
    rahu: longitudeOf(chart, "rahu"),
    sunAtSunrise: sunrise.sunAtSunrise,
    minutesSinceSunrise: sunrise.context.minutesSinceSunrise,
    lagnaSun: options.lagnaSunRef === "birth" ? sun : undefined,
    pranapadaSun: options.pranapadaSunRef === "birth" ? sun : undefined,
    periodFraction: periodFractionOf(sunrise.context, chart.meta.julianDay),
    gulika: combo ? combo.longitude : null,
  });
  return { sunrise, points };
}

/**
 * 某個時刻在所屬的白天（日出到日落）或夜晚（日落到次日日出）裡走過的比例，0 到 1。
 * Savayava Hora／Ghati Lagna 把白天與夜晚各自等分成 30 ghati，用的就是這個比例。
 */
export function periodFractionOf(context: DayContext, julianDayUt: number): number {
  const [start, end] = context.isNight ? [context.sunset, context.nextSunrise] : [context.sunrise, context.sunset];
  return (julianDayUt - start) / (end - start);
}

/**
 * 在分盤裡 Varnada（V1 到 V12）怎麼算：
 * - current：用這張分盤自己的上升星座與 Hora Lagna 星座，照 Varnada 的規則重算一次；度數是上升在分盤裡的度數。
 * - natal：先在本命 D1 算好 Varnada，再把那個黃經和其他點一樣換到分盤。
 * 在 D1（Rasi、月亮盤、Bhava 盤都用 D1 的位置）兩者沒有差別。
 */
export type VarnadaBasis = "current" | "natal";

export interface SpecialVargaView {
  /** 上升在這張分盤裡的星座，表格的宮位由它起算 */
  lagnaRashi: number;
  /** 換到這張分盤之後的各特殊點，順序與輸入相同 */
  points: SpecialPoint[];
}

/**
 * 把本命 D1 的特殊點換到第 n 分盤：每個點的黃經各自依該分盤的算法換成分盤裡的星座與度數。
 * Varnada 依 varnadaBasis 處理（見 VarnadaBasis）。n = 1 時原樣回傳。
 * @param points chartSpecialPoints() 算出的本命 D1 特殊點
 * @param lagna 本命 D1 上升的恆星黃經
 * @param methodId 這張分盤選用的算法代號；省略時用預設算法
 */
export function specialPointsInVarga(
  points: SpecialPoint[],
  lagna: number,
  varga: VargaNumber,
  methodId?: string | null,
  varnadaBasis: VarnadaBasis = "current",
): SpecialVargaView {
  if (varga === 1) return { lagnaRashi: rashiOf(lagna), points };
  const project = (longitude: number) => vargaPositionWith(longitude, varga, methodId);
  const lagnaPosition = project(lagna);
  const hora = points.find((p) => p.key === "horaLagna");
  const horaRashi = hora ? project(hora.longitude).rashi : null;
  const projected = points.map<SpecialPoint>((point) => {
    if (point.group === "varnada" && varnadaBasis === "current" && horaRashi !== null) {
      const shift = Number(point.key.slice(1)) - 1; // v1 到 v12
      const rashi = varnadaRashi((lagnaPosition.rashi + shift) % 12, (horaRashi + shift) % 12);
      return { ...point, longitude: rashi * 30 + lagnaPosition.degree };
    }
    return { ...point, longitude: project(point.longitude).longitude };
  });
  return { lagnaRashi: lagnaPosition.rashi, points: projected };
}

export interface UpagrahaVargaView {
  /** 上升在這張分盤裡的星座，表格的宮位由它起算；沒有上升（出生時間不明）時為 null */
  lagnaRashi: number | null;
  /** 換到這張分盤之後的各虛星，順序與輸入相同 */
  items: UpagrahaItem[];
}

/**
 * 把本命 D1 的虛星換到第 n 分盤：每個虛星的黃經各自依該分盤的算法換成分盤裡的星座與度數
 * （先在 D1 算好，再換過去；不是拿分盤裡的太陽或上升重算）。n = 1 時原樣回傳。
 * @param items chartUpagrahas() 算出的本命 D1 虛星
 * @param lagna 本命 D1 上升的恆星黃經；出生時間不明時傳 null
 * @param methodId 這張分盤選用的算法代號；省略時用預設算法
 */
export function upagrahasInVarga(
  items: UpagrahaItem[],
  lagna: number | null,
  varga: VargaNumber,
  methodId?: string | null,
): UpagrahaVargaView {
  if (varga === 1) return { lagnaRashi: lagna === null ? null : rashiOf(lagna), items };
  const project = (longitude: number) => vargaPositionWith(longitude, varga, methodId);
  return {
    lagnaRashi: lagna === null ? null : project(lagna).rashi,
    items: items.map((item) => ({ ...item, longitude: project(item.longitude).longitude })),
  };
}
