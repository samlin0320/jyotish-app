// SPDX-License-Identifier: AGPL-3.0-only
// 日月食的計算：用 Swiss Ephemeris（WebAssembly，Moshier 模式）算食的時刻、食別與食分。
// 這裡另外開一個 Swiss Ephemeris 實體，因為既有的 WesternEphemeris 介面沒有食的函式，
// 而那個介面是本命盤那一輪定下來的共用檔案，不在這個工作階段可以改的範圍內。
import { CalculationFlag, SwissEphemeris } from "@swisseph/browser";
import {
  contactOrNull,
  lunarTypeFromFlags,
  solarTypeFromFlags,
  type EclipseEngine,
  type EclipseEvent,
  type EclipseScope,
  type GeoPlace,
} from "./eclipses";

/** Moshier 模式：不需要額外的星曆資料檔，也不連外部網路 */
const FLAGS = CalculationFlag.MoshierEphemeris;
/** 全部種類的食 */
const ALL_TYPES = 0;

export interface EclipseEngineOptions {
  /** swisseph.wasm 的網址。瀏覽器端要指定（例如 /swisseph.wasm）；Node 端可省略 */
  wasmUrl?: string;
}

export async function createEclipseEngine(options: EclipseEngineOptions = {}): Promise<EclipseEngine> {
  const swe = new SwissEphemeris();
  // 套件初始化時會印一行版本訊息，暫時攔下來，避免干擾主控台
  const originalLog = console.log;
  console.log = () => {};
  try {
    await swe.init(options.wasmUrl);
  } finally {
    console.log = originalLog;
  }

  function solar(from: number, scope: EclipseScope, place: GeoPlace, backward: boolean): EclipseEvent | null {
    try {
      if (scope === "local") {
        const e = swe.findNextSolarEclipseAt(from, place, FLAGS, backward);
        if (!Number.isFinite(e.maximum) || e.maximum <= 0) return null;
        return {
          kind: "solar",
          type: solarTypeFromFlags(e.type),
          scope,
          contacts: {
            penumbralBegin: null,
            partialBegin: contactOrNull(e.firstContact),
            totalBegin: contactOrNull(e.secondContact),
            maximum: e.maximum,
            totalEnd: contactOrNull(e.thirdContact),
            partialEnd: contactOrNull(e.fourthContact),
            penumbralEnd: null,
          },
          magnitude: e.attributes.magnitude,
          sarosSeries: sarosOrNull(e.attributes.sarosSeries),
          sarosMember: sarosOrNull(e.attributes.sarosMember),
          altitude: e.attributes.sunAltitude,
        };
      }
      const e = swe.findNextSolarEclipse(from, FLAGS, ALL_TYPES, backward);
      if (!Number.isFinite(e.maximum) || e.maximum <= 0) return null;
      // 全球搜尋的結果沒有附食分，另外問「食甚那一刻食中心在哪裡」才拿得到
      const where = swe.solarEclipseWhere(e.maximum, FLAGS);
      return {
        kind: "solar",
        type: solarTypeFromFlags(e.type),
        scope,
        contacts: {
          penumbralBegin: null,
          partialBegin: contactOrNull(e.partialBegin),
          totalBegin: contactOrNull(e.centralBegin),
          maximum: e.maximum,
          totalEnd: contactOrNull(e.centralEnd),
          partialEnd: contactOrNull(e.partialEnd),
          penumbralEnd: null,
        },
        magnitude: where.attributes.magnitude,
        sarosSeries: sarosOrNull(where.attributes.sarosSeries),
        sarosMember: sarosOrNull(where.attributes.sarosMember),
        altitude: null,
      };
    } catch {
      return null;
    }
  }

  function lunar(from: number, scope: EclipseScope, place: GeoPlace, backward: boolean): EclipseEvent | null {
    try {
      if (scope === "local") {
        const e = swe.findNextLunarEclipseAt(from, place, FLAGS, backward);
        if (!Number.isFinite(e.maximum) || e.maximum <= 0) return null;
        return {
          kind: "lunar",
          type: lunarTypeFromFlags(e.type),
          scope,
          contacts: {
            penumbralBegin: contactOrNull(e.penumbralBegin),
            partialBegin: contactOrNull(e.partialBegin),
            totalBegin: contactOrNull(e.totalBegin),
            maximum: e.maximum,
            totalEnd: contactOrNull(e.totalEnd),
            partialEnd: contactOrNull(e.partialEnd),
            penumbralEnd: contactOrNull(e.penumbralEnd),
          },
          magnitude: e.attributes.umbralMagnitude,
          penumbralMagnitude: e.attributes.penumbralMagnitude,
          sarosSeries: sarosOrNull(e.attributes.sarosSeries),
          sarosMember: sarosOrNull(e.attributes.sarosMember),
          altitude: e.attributes.moonAltitude,
        };
      }
      const e = swe.findNextLunarEclipse(from, FLAGS, ALL_TYPES, backward);
      if (!Number.isFinite(e.maximum) || e.maximum <= 0) return null;
      const how = swe.lunarEclipseHow(e.maximum, undefined, FLAGS);
      return {
        kind: "lunar",
        type: lunarTypeFromFlags(e.type),
        scope,
        contacts: {
          penumbralBegin: contactOrNull(e.penumbralBegin),
          partialBegin: contactOrNull(e.partialBegin),
          totalBegin: contactOrNull(e.totalBegin),
          maximum: e.maximum,
          totalEnd: contactOrNull(e.totalEnd),
          partialEnd: contactOrNull(e.partialEnd),
          penumbralEnd: contactOrNull(e.penumbralEnd),
        },
        magnitude: how.attributes.umbralMagnitude,
        penumbralMagnitude: how.attributes.penumbralMagnitude,
        sarosSeries: sarosOrNull(how.attributes.sarosSeries),
        sarosMember: sarosOrNull(how.attributes.sarosMember),
        altitude: null,
      };
    } catch {
      return null;
    }
  }

  return { solar, lunar };
}

/** 沙羅編號算不出來時 swisseph 會回 0 或非數字 */
function sarosOrNull(value: number): number | null {
  return Number.isFinite(value) && value > 0 ? value : null;
}
