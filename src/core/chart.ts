// SPDX-License-Identifier: AGPL-3.0-only
// 由出生資料與設定算出整張盤的事實。純函式：不存取網路、不寫入任何儲存空間。
import {
  COMBUSTION_ORB,
  ENGINE_VERSION,
  EXALTATION,
  GRAHAS,
  MOOLATRIKONA,
  NAKSHATRA_SPAN,
  NATURAL_ENEMIES,
  NATURAL_FRIENDS,
  RASHI_LORDS,
  DASHA_YEAR_DAYS,
} from "./constants";
import { vimshottari } from "./dasha";
import type { Ephemeris } from "./ephemeris";
import { computePanchang } from "./panchang";
import { birthZonedToUtc, parseLocalDateTime, utcToJulianDay } from "./time";
import { QUADRANT_HOUSE_SYSTEMS } from "./types";
import type {
  BirthInput,
  ChartFacts,
  ChartSettings,
  Dignity,
  GrahaId,
  GrahaPosition,
  LagnaPosition,
  OuterPlanetPosition,
  QuadrantHouseSystem,
  TransitFacts,
  WarningCode,
} from "./types";
import { evaluateYogas } from "./yoga";
import {
  angularDistance,
  degreeInRashi,
  houseFrom,
  nakshatraOf,
  navamsaRashiOf,
  norm360,
  rashiOf,
} from "./zodiac";

export function dignityOf(id: GrahaId, rashi: number, degree: number): Dignity {
  const exalt = EXALTATION[id];
  if (!exalt) return "none"; // Rahu、Ketu 的廟旺各派說法不同，這一版不判定
  const mt = MOOLATRIKONA[id];
  if (mt && rashi === mt.rashi && degree >= mt.from && degree < mt.to) return "moolatrikona";
  if (rashi === exalt.rashi) {
    // 月亮在金牛、水星在處女：同一星座內依度數分段。
    // Moolatrikona 範圍之前是旺位；之後（只有水星在處女 20° 以後）是自宮。
    if (mt && mt.rashi === rashi && degree >= mt.to) return "own";
    return "exalted";
  }
  if (rashi === (exalt.rashi + 6) % 12) return "debilitated";
  const lord = RASHI_LORDS[rashi];
  if (lord === id) return "own";
  if (NATURAL_FRIENDS[id]?.includes(lord)) return "friend";
  if (NATURAL_ENEMIES[id]?.includes(lord)) return "enemy";
  return "neutral";
}

export function isCombust(id: GrahaId, longitude: number, sunLongitude: number, retrograde: boolean): boolean {
  const orb = COMBUSTION_ORB[id];
  if (!orb) return false;
  return angularDistance(longitude, sunLongitude) < (retrograde ? orb.retrograde : orb.direct);
}

export function computeChart(birth: BirthInput, settings: ChartSettings, eph: Ephemeris): ChartFacts {
  const warnings: WarningCode[] = [];
  const dashaYearDays = settings.dashaYearDays ?? DASHA_YEAR_DAYS;
  const local = parseLocalDateTime(birth.localDateTime);
  const timeKnown = birth.timePrecision !== "unknown";
  if (!timeKnown) {
    // 出生時間不明：以當地正午起盤，並隱藏所有依賴上升的結果
    local.hour = 12;
    local.minute = 0;
    local.second = 0;
    warnings.push("time_unknown");
  } else if (birth.timePrecision === "approx") {
    warnings.push("time_approximate");
  }

  const zoned = birthZonedToUtc(local, birth.tzId, birth.ignoreDst === true);
  if (timeKnown && zoned.status === "ambiguous") warnings.push("local_time_ambiguous");
  if (timeKnown && zoned.status === "nonexistent") warnings.push("local_time_nonexistent");
  if (zoned.dstIgnored) warnings.push("dst_ignored");

  const jd = utcToJulianDay(zoned.utc);
  const skyOptions = {
    positions: settings.positions ?? "apparent",
    zodiac: settings.zodiac ?? "sidereal",
    customAyanamsa: settings.customAyanamsa,
  } as const;
  const sky = eph.sky(jd, settings.ayanamsa, settings.node, skyOptions);

  let lagna: LagnaPosition | null = null;
  if (timeKnown) {
    const longitude = norm360(eph.ascendantTropical(jd, birth.latitude, birth.longitude) - sky.ayanamsaApplied);
    const rashi = rashiOf(longitude);
    const navamsaRashi = navamsaRashiOf(longitude);
    const degree = degreeInRashi(longitude);
    lagna = {
      longitude,
      rashi,
      degree,
      nakshatra: nakshatraOf(longitude),
      navamsaRashi,
      vargottama: navamsaRashi === rashi,
    };
    if (degree < 1 || degree > 29) warnings.push("lagna_near_sign_boundary");
  }

  const sunLongitude = sky.bodies.sun.longitude;
  const grahas: GrahaPosition[] = GRAHAS.map((id) => {
    const state = sky.bodies[id];
    const rashi = rashiOf(state.longitude);
    const degree = degreeInRashi(state.longitude);
    const isNode = id === "rahu" || id === "ketu";
    const retrograde = !isNode && id !== "sun" && id !== "moon" && state.speed < 0;
    const navamsaRashi = navamsaRashiOf(state.longitude);
    return {
      id,
      longitude: state.longitude,
      rashi,
      degree,
      house: lagna ? houseFrom(lagna.rashi, rashi) : null,
      speed: state.speed,
      latitude: state.latitude,
      retrograde,
      combust: isCombust(id, state.longitude, sunLongitude, retrograde),
      dignity: dignityOf(id, rashi, degree),
      nakshatra: nakshatraOf(state.longitude),
      navamsaRashi,
      vargottama: navamsaRashi === rashi,
    };
  });

  const moon = grahas.find((g) => g.id === "moon")!;
  // 月亮距離月宿交界不到 10 角分時提醒：Dasha 起點對出生時間很敏感
  const moonEdge = Math.min(moon.nakshatra.fraction, 1 - moon.nakshatra.fraction) * NAKSHATRA_SPAN;
  if (moonEdge < 10 / 60) warnings.push("moon_near_nakshatra_boundary");

  const panchang = computePanchang(
    {
      utc: zoned.utc,
      tzId: birth.tzId,
      offsetMinutes: zoned.offsetMinutes,
      latitude: birth.latitude,
      longitude: birth.longitude,
      sunLongitude,
      moonLongitude: moon.longitude,
    },
    eph,
  );
  if (!panchang.varaBySunrise) warnings.push("sunrise_unavailable");

  const outerSky = eph.outerPlanets(jd, settings.ayanamsa, skyOptions);
  const outer: OuterPlanetPosition[] = (["uranus", "neptune", "pluto"] as const).map((id) => {
    const state = outerSky[id];
    return {
      id,
      longitude: state.longitude,
      rashi: rashiOf(state.longitude),
      degree: degreeInRashi(state.longitude),
      speed: state.speed,
      latitude: state.latitude,
      retrograde: state.speed < 0,
      nakshatra: nakshatraOf(state.longitude),
    };
  });

  const houseCusps: Partial<Record<QuadrantHouseSystem, number[]>> = {};
  if (timeKnown) {
    for (const system of QUADRANT_HOUSE_SYSTEMS) {
      const cusps = eph.houseCuspsTropical(jd, birth.latitude, birth.longitude, system);
      if (cusps) houseCusps[system] = cusps.map((c) => norm360(c - sky.ayanamsaApplied));
    }
  }

  return {
    meta: {
      engineVersion: ENGINE_VERSION,
      ephemeris: eph.name,
      ephemerisVersion: eph.version,
      ayanamsa: settings.ayanamsa,
      ...(settings.ayanamsa === "custom" ? { customAyanamsa: settings.customAyanamsa } : {}),
      ayanamsaValue: sky.ayanamsaMean,
      ayanamsaApplied: sky.ayanamsaApplied,
      dashaYearDays,
      node: settings.node,
      positions: skyOptions.positions,
      zodiac: skyOptions.zodiac,
      utc: zoned.utc,
      julianDay: jd,
      utcOffsetMinutes: zoned.offsetMinutes,
      warnings,
    },
    lagna,
    grahas,
    dasha: { system: "vimshottari", periods: vimshottari(moon.longitude, zoned.utc, 3, dashaYearDays) },
    yogas: evaluateYogas({ lagnaRashi: lagna ? lagna.rashi : null, grahas }),
    panchang,
    outer,
    houseCusps,
  };
}

/** 指定時刻的過運，相對於本命盤的上升與月亮 */
export function computeTransit(natal: ChartFacts, atUtc: number, eph: Ephemeris): TransitFacts {
  const sky = eph.sky(utcToJulianDay(atUtc), natal.meta.ayanamsa, natal.meta.node, {
    positions: natal.meta.positions,
    zodiac: natal.meta.zodiac,
    customAyanamsa: natal.meta.customAyanamsa,
  });
  const natalMoon = natal.grahas.find((g) => g.id === "moon")!;
  return {
    utc: atUtc,
    grahas: GRAHAS.map((id) => {
      const state = sky.bodies[id];
      const rashi = rashiOf(state.longitude);
      const isNode = id === "rahu" || id === "ketu";
      return {
        id,
        longitude: state.longitude,
        rashi,
        degree: degreeInRashi(state.longitude),
        retrograde: !isNode && id !== "sun" && id !== "moon" && state.speed < 0,
        nakshatra: nakshatraOf(state.longitude),
        houseFromLagna: natal.lagna ? houseFrom(natal.lagna.rashi, rashi) : null,
        houseFromMoon: houseFrom(natalMoon.rashi, rashi),
      };
    }),
  };
}
