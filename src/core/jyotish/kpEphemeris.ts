// SPDX-License-Identifier: AGPL-3.0-only
// KP 分頁需要、而共用星曆介面（@/core/ephemeris）沒有的天文量：
// Placidus 宮頭、黃赤交角、太陽與三王星的回歸黃經、Lahiri 以外的歲差值。
// 與 src/core/swissEphemeris.ts 一樣用內建的 Moshier 模式，不需要星曆資料檔，也不連外部網路。
import { CalculationFlag, HouseSystem, Planet, SiderealMode, SwissEphemeris } from "@swisseph/browser";
import type { ChartFacts } from "../types";
import { norm360 } from "../zodiac";
import {
  cuspsInOrder,
  kpCuspRows,
  kpPointRows,
  KP_OUTER,
  placidusDefined,
  type KpCuspRow,
  type KpOuterInput,
  type KpPointRow,
} from "./kp";

/**
 * 這個分頁可以選的歲差，對應 Swiss Ephemeris 的 SE_SIDM_* 模式。
 * 三種「True」歲差以恆星的實際位置定義（Spica 在 180°、Revati 在 359°50′、Pushya 在 106°），
 * 星曆內建這幾顆星的資料，不需要另外的恆星檔。
 */
export const KP_AYANAMSAS = [
  "lahiri",
  "trueCitra",
  "galacticCenterGilBrand",
  "galacticEquatorMidMula",
  "trueRevati",
  "truePushya",
  "faganBradley",
  "deLuce",
  "raman",
  "ushashashi",
  "krishnamurti",
  "djwhalKhul",
  "yukteshwar",
  "jnBhasin",
] as const;
export type KpAyanamsaId = (typeof KP_AYANAMSAS)[number];

const SIDEREAL_MODE: Record<KpAyanamsaId, number> = {
  lahiri: SiderealMode.Lahiri,
  trueCitra: SiderealMode.TrueCitra,
  galacticCenterGilBrand: SiderealMode.GalacticCenterGilBrand,
  galacticEquatorMidMula: SiderealMode.GalacticEquatorMidMula,
  trueRevati: SiderealMode.TrueRevati,
  truePushya: SiderealMode.TruePushya,
  faganBradley: SiderealMode.FaganBradley,
  deLuce: SiderealMode.DeLuce,
  raman: SiderealMode.Raman,
  ushashashi: SiderealMode.Ushashashi,
  krishnamurti: SiderealMode.Krishnamurti,
  djwhalKhul: SiderealMode.DjwhalKhul,
  yukteshwar: SiderealMode.Yukteshwar,
  jnBhasin: SiderealMode.JNBhasin,
};

/** 這裡會直接查回歸黃經的星體：太陽用來反推實際扣除的歲差，三王星是 KP 表多列的三顆 */
export type KpTropicalBody = "sun" | "uranus" | "neptune" | "pluto";

const BODY_CODE: Record<KpTropicalBody, number> = {
  sun: Planet.Sun,
  uranus: Planet.Uranus,
  neptune: Planet.Neptune,
  pluto: Planet.Pluto,
};

export interface TropicalPosition {
  /** 回歸黃經，0 到 360 */
  longitude: number;
  /** 每日黃經速度（度） */
  speed: number;
}

export interface PlacidusCusps {
  /** 十二個宮頭的回歸黃經，索引 0 = 第一宮 */
  cusps: number[];
  ascendant: number;
  mc: number;
}

export interface KpEphemeris {
  /** Placidus 宮頭（回歸黃道）。呼叫前要先用 obliquity() 確認這個緯度算得出來 */
  placidus(julianDayUt: number, latitude: number, longitude: number): PlacidusCusps;
  /** 真黃赤交角（度） */
  obliquity(julianDayUt: number): number;
  /** 星體的回歸黃經與速度 */
  tropical(julianDayUt: number, body: KpTropicalBody): TropicalPosition;
  /** 指定歲差在該時刻的平均值（度，不含章動） */
  ayanamsa(julianDayUt: number, id: KpAyanamsaId): number;
}

export interface KpEphemerisOptions {
  /** swisseph.wasm 的網址。瀏覽器端要指定（例如 /swisseph.wasm）；Node 端可省略 */
  wasmUrl?: string;
}

export async function createKpEphemeris(options: KpEphemerisOptions = {}): Promise<KpEphemeris> {
  const swe = new SwissEphemeris();
  // 套件在初始化時會印出一行版本訊息，這裡暫時攔下來，避免干擾主控台
  const originalLog = console.log;
  console.log = () => {};
  try {
    await swe.init(options.wasmUrl);
  } finally {
    console.log = originalLog;
  }

  return {
    placidus(jd: number, latitude: number, longitude: number): PlacidusCusps {
      const h = swe.calculateHouses(jd, latitude, longitude, HouseSystem.Placidus);
      return {
        cusps: h.cusps.slice(1, 13).map(norm360),
        ascendant: norm360(h.ascendant),
        mc: norm360(h.mc),
      };
    },
    obliquity(jd: number): number {
      // 以「黃道與章動」這個特殊星體查詢時，第一個欄位是真黃赤交角
      return swe.calculatePosition(jd, Planet.EclipticNutation, CalculationFlag.MoshierEphemeris).longitude;
    },
    tropical(jd: number, body: KpTropicalBody): TropicalPosition {
      const p = swe.calculatePosition(jd, BODY_CODE[body], CalculationFlag.MoshierEphemeris | CalculationFlag.Speed);
      return { longitude: norm360(p.longitude), speed: p.longitudeSpeed };
    },
    ayanamsa(jd: number, id: KpAyanamsaId): number {
      swe.setSiderealMode(SIDEREAL_MODE[id]);
      try {
        return swe.getAyanamsa(jd);
      } finally {
        // 歲差模式是整個星曆模組的狀態，查完就設回全站使用的 Lahiri
        swe.setSiderealMode(SiderealMode.Lahiri);
      }
    },
  };
}

let pending: Promise<KpEphemeris> | null = null;

/** 瀏覽器端用：整個分頁只載入一次 */
export function loadKpEphemeris(): Promise<KpEphemeris> {
  if (!pending) {
    pending = createKpEphemeris({ wasmUrl: "/swisseph.wasm" }).catch((error) => {
      pending = null; // 失敗後允許重試
      throw error;
    });
  }
  return pending;
}

export interface KpTable {
  /** 上升、九曜與三王星 */
  points: KpPointRow[];
  /** 十二宮宮頭；算不出來時為 null，原因見 cuspStatus */
  cusps: KpCuspRow[] | null;
  /** ok：有宮頭；no-time：出生時間不明，沒有上升；polar：緯度在極圈以內，Placidus 沒有定義 */
  cuspStatus: "ok" | "no-time" | "polar";
  /** 實際從回歸黃經扣除的歲差（度，含章動） */
  ayanamsaApplied: number;
  /** 這張表用的歲差；null 表示沿用命盤本身的歲差 */
  ayanamsa: KpAyanamsaId | null;
}

/**
 * 整張 KP 表。
 * 命盤本身的實際歲差扣除量由「太陽的回歸黃經減命盤裡太陽的恆星黃經」反推，
 * 三王星與宮頭扣同一個量，所以第一宮頭會與命盤的上升完全一致。
 * 指定 ayanamsa 時改用那一種歲差：每個恆星黃經都加上「命盤的平均歲差減新歲差的平均值」，
 * 章動的部分不變。不指定（null）就沿用命盤的歲差。
 */
export function computeKpTable(
  chart: ChartFacts,
  latitude: number,
  longitude: number,
  eph: KpEphemeris,
  ayanamsa: KpAyanamsaId | null = null,
): KpTable {
  const jd = chart.meta.julianDay;
  const sun = chart.grahas.find((g) => g.id === "sun");
  const chartApplied = sun
    ? norm360(eph.tropical(jd, "sun").longitude - sun.longitude)
    : chart.meta.ayanamsaValue;
  const shift = ayanamsa ? chart.meta.ayanamsaValue - eph.ayanamsa(jd, ayanamsa) : 0;
  const ayanamsaApplied = chartApplied - shift;
  const base = { ayanamsaApplied, ayanamsa };

  const outer: KpOuterInput = {};
  for (const id of KP_OUTER) {
    const p = eph.tropical(jd, id);
    outer[id] = { longitude: norm360(p.longitude - ayanamsaApplied), retrograde: p.speed < 0 };
  }
  const points = kpPointRows(chart, outer, shift);

  if (!chart.lagna) return { points, cusps: null, cuspStatus: "no-time", ...base };
  if (!placidusDefined(latitude, eph.obliquity(jd))) return { points, cusps: null, cuspStatus: "polar", ...base };
  const cusps = kpCuspRows(eph.placidus(jd, latitude, longitude).cusps, ayanamsaApplied);
  // 星曆在算不出 Placidus 時會退回別的宮位制或給出不成圈的宮頭，這裡再檢查一次
  if (!cuspsInOrder(cusps.map((c) => c.longitude))) return { points, cusps: null, cuspStatus: "polar", ...base };
  return { points, cusps, cuspStatus: "ok", ...base };
}
