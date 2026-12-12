// SPDX-License-Identifier: AGPL-3.0-only
// 虛星的測試。公式型的項目用手算的虛構數字；與日出有關的項目另外實際載入星曆，
// 用「日輪中心在地平線上時，上升點就是太陽黃經」這個天文事實核對，不靠其他軟體的數字。
// 出生資料全部是虛構的。
import { beforeAll, describe, expect, it } from "vitest";
import { utcToJulianDay } from "../time";
import { angularDistance } from "../zodiac";
import { createSpecialAstro, findDayContext, weekdayOfLocalJulianDay, type SpecialAstro, type SunEvents } from "./specialSunrise";
import {
  computeUpagrahas,
  kalaMomentOf,
  partIndexOf,
  partLords,
  partMoment,
  sunUpagrahas,
  type KalaMoments,
  type UpagrahaItem,
} from "./upagraha";

describe("由太陽黃經推算的五個虛星", () => {
  it("太陽在 100°（巨蟹 10°）", () => {
    const u = sunUpagrahas(100);
    expect(u.dhuma).toBeCloseTo(233 + 20 / 60, 9); // 100 + 133°20′
    expect(u.vyatipata).toBeCloseTo(126 + 40 / 60, 9); // 360 − 233°20′
    expect(u.parivesha).toBeCloseTo(306 + 40 / 60, 9); // 126°40′ + 180
    expect(u.indrachapa).toBeCloseTo(53 + 20 / 60, 9); // 360 − 306°40′
    expect(u.upaketu).toBeCloseTo(70, 9); // 53°20′ + 16°40′
  });

  it("太陽在 350°（雙魚 20°）：跨過 360° 也算得對", () => {
    const u = sunUpagrahas(350);
    expect(u.dhuma).toBeCloseTo(123 + 20 / 60, 9);
    expect(u.vyatipata).toBeCloseTo(236 + 40 / 60, 9);
    expect(u.parivesha).toBeCloseTo(56 + 40 / 60, 9);
    expect(u.indrachapa).toBeCloseTo(303 + 20 / 60, 9);
    expect(u.upaketu).toBeCloseTo(320, 9);
  });

  it("Upaketu 永遠在太陽後面 30°；Dhuma 與 Vyatipata、Parivesha 與 Indrachapa 各自相加為 360°", () => {
    for (const sun of [0, 12.5, 46.6667, 133.3333, 226.6666, 299.99, 359.5]) {
      const u = sunUpagrahas(sun);
      expect(angularDistance(u.upaketu + 30, sun)).toBeCloseTo(0, 9);
      expect((u.dhuma + u.vyatipata) % 360).toBeCloseTo(0, 9);
      expect((u.parivesha + u.indrachapa) % 360).toBeCloseTo(0, 9);
    }
  });
});

describe("八個段落的主星", () => {
  it("白天從星期主星起排，第八段無主", () => {
    expect(partLords(0, false)).toEqual(["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", null]);
    expect(partLords(3, false)).toEqual(["mercury", "jupiter", "venus", "saturn", "sun", "moon", "mars", null]);
  });

  it("夜晚從星期主星起算的第五個開始排，第八段無主", () => {
    // 星期日：日、月、火、水、木 → 從木星開始
    expect(partLords(0, true)).toEqual(["jupiter", "venus", "saturn", "sun", "moon", "mars", "mercury", null]);
    // 星期六：土、日、月、火、水 → 從水星開始
    expect(partLords(6, true)).toEqual(["mercury", "jupiter", "venus", "saturn", "sun", "moon", "mars", null]);
  });

  it("白天的 Gulika 段：星期日到星期六依序是第 7、6、5、4、3、2、1 段（傳統的 Gulika 時段表）", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((d) => partIndexOf("saturn", d, false) + 1)).toEqual([7, 6, 5, 4, 3, 2, 1]);
  });

  it("夜晚的 Gulika 段：星期日到星期六依序是第 3、2、1、7、6、5、4 段", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((d) => partIndexOf("saturn", d, true) + 1)).toEqual([3, 2, 1, 7, 6, 5, 4]);
  });

  it("白天的木星段（Yamaganda）：星期日到星期六依序是第 5、4、3、2、1、7、6 段（傳統的 Yamaganda 時段表）", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((d) => partIndexOf("jupiter", d, false) + 1)).toEqual([5, 4, 3, 2, 1, 7, 6]);
  });

  it("eightfold 排法：無主段跟在土星後面一起循環，所以繞過土星的行星會晚一段", () => {
    // 星期五白天：金、土、無主、日、月、火、水、木
    expect(partLords(5, false, "eightfold")).toEqual(["venus", "saturn", null, "sun", "moon", "mars", "mercury", "jupiter"]);
    expect(partIndexOf("jupiter", 5, false, "eightfold") + 1).toBe(8);
    // 土星的段落在兩種排法下永遠相同
    for (const night of [false, true]) {
      for (let d = 0; d < 7; d++) {
        expect(partIndexOf("saturn", d, night, "eightfold")).toBe(partIndexOf("saturn", d, night, "classical"));
      }
    }
  });

  it("段落的起點、中點、終點", () => {
    // 100 到 108 分成八段，每段長 1
    expect(partMoment(100, 108, 0, "start")).toBe(100);
    expect(partMoment(100, 108, 2, "start")).toBe(102);
    expect(partMoment(100, 108, 2, "middle")).toBe(102.5);
    expect(partMoment(100, 108, 2, "end")).toBe(103);
    // 最後一段的終點就是整段時間的終點；前一段的終點等於後一段的起點
    expect(partMoment(100, 108, 7, "end")).toBe(108);
    expect(partMoment(100, 108, 4, "end")).toBe(partMoment(100, 108, 5, "start"));
  });
});

describe("computeUpagrahas：用假的上升點函式手算", () => {
  const byKey = (items: UpagrahaItem[]) => Object.fromEntries(items.map((i) => [i.key, i]));

  it("白天、星期三：水、木、金、土、日、月、火", () => {
    // 白天從 1000.25 到 1000.75（每段 0.0625 日）；假設上升點 = (jd − 1000) × 360
    const items = computeUpagrahas({
      sunLongitude: 100,
      weekday: 3,
      isNight: false,
      periodStart: 1000.25,
      periodEnd: 1000.75,
      ascendantAt: (jd) => (jd - 1000) * 360,
    });
    expect(items.map((i) => i.key)).toEqual([
      "dhuma",
      "vyatipata",
      "parivesha",
      "indrachapa",
      "upaketu",
      "kaala",
      "mrityu",
      "arthaPraharaka",
      "yamaGhantaka",
      "gulika",
      "mandi",
    ]);
    const u = byKey(items);
    expect(u.dhuma.parent).toBeNull();
    // 土星是第 4 段：起點 1000.4375 → 157.5°；中點 1000.46875 → 168.75°
    expect(u.gulika).toMatchObject({ parent: "saturn", part: { index: 4, moment: "start" } });
    expect(u.gulika.longitude).toBeCloseTo(157.5, 9);
    expect(u.mandi.longitude).toBeCloseTo(168.75, 9);
    // 太陽第 5 段中點 1000.53125 → 191.25°
    expect(u.kaala).toMatchObject({ parent: "sun", part: { index: 5, moment: "middle" } });
    expect(u.kaala.longitude).toBeCloseTo(191.25, 9);
    // 火星第 7 段中點 1000.65625 → 236.25°
    expect(u.mrityu.longitude).toBeCloseTo(236.25, 9);
    // 水星第 1 段中點 1000.28125 → 101.25°
    expect(u.arthaPraharaka.longitude).toBeCloseTo(101.25, 9);
    // 木星第 2 段中點 1000.34375 → 123.75°
    expect(u.yamaGhantaka.longitude).toBeCloseTo(123.75, 9);
  });

  it("夜晚、星期一：金、土、日、月、火、水、木", () => {
    // 夜晚從 2000.75 到 2001.25；假設上升點 = (jd − 2000) × 360
    const input = {
      sunLongitude: 350,
      weekday: 1,
      isNight: true,
      periodStart: 2000.75,
      periodEnd: 2001.25,
      ascendantAt: (jd: number) => (jd - 2000) * 360,
    };
    const u = byKey(computeUpagrahas(input));
    expect(u.gulika.longitude).toBeCloseTo(292.5, 9); // 土星第 2 段起點 2000.8125
    expect(u.mandi.longitude).toBeCloseTo(303.75, 9); // 第 2 段中點 2000.84375
    expect(u.kaala.longitude).toBeCloseTo(326.25, 9); // 太陽第 3 段中點 2000.90625
    expect(u.mrityu.longitude).toBeCloseTo(11.25, 9); // 火星第 5 段中點 2001.03125 → 371.25°
    expect(u.arthaPraharaka.longitude).toBeCloseTo(33.75, 9); // 水星第 6 段中點 2001.09375
    expect(u.yamaGhantaka.longitude).toBeCloseTo(56.25, 9); // 木星第 7 段中點 2001.15625
    // eightfold 排法：太陽落到第 4 段，中點 2000.96875 → 348.75°；Gulika 不變
    const e = byKey(computeUpagrahas({ ...input, scheme: "eightfold" }));
    expect(e.kaala.longitude).toBeCloseTo(348.75, 9);
    expect(e.gulika.longitude).toBeCloseTo(292.5, 9);
  });
});

describe("各虛星取段落的哪個時刻可以分別指定", () => {
  const byKey = (items: UpagrahaItem[]) => Object.fromEntries(items.map((i) => [i.key, i]));
  // 與上面同一組假資料：白天、星期三，1000.25 到 1000.75（每段 0.0625 日），上升點 = (jd − 1000) × 360
  const base = {
    sunLongitude: 100,
    weekday: 3,
    isNight: false,
    periodStart: 1000.25,
    periodEnd: 1000.75,
    ascendantAt: (jd: number) => (jd - 1000) * 360,
  };

  it("沒有指定時：Gulika 取起點，其餘五個取中點", () => {
    expect(kalaMomentOf("gulika")).toBe("start");
    for (const key of ["kaala", "mrityu", "arthaPraharaka", "yamaGhantaka", "mandi"] as const) {
      expect(kalaMomentOf(key)).toBe("middle");
    }
    expect(computeUpagrahas({ ...base, moments: {} })).toEqual(computeUpagrahas(base));
  });

  it("只改有列出的；沒有列出的、或不是起點／中點／終點的值，照預設", () => {
    expect(kalaMomentOf("kaala", { kaala: "end" })).toBe("end");
    expect(kalaMomentOf("mrityu", { kaala: "end" })).toBe("middle");
    const garbage = { gulika: "noon" } as unknown as KalaMoments;
    expect(kalaMomentOf("gulika", garbage)).toBe("start");
  });

  it("Kaala 取起點、Mrityu 取終點、Gulika 取終點、Mandi 取起點", () => {
    const u = byKey(computeUpagrahas({ ...base, moments: { kaala: "start", mrityu: "end", gulika: "end", mandi: "start" } }));
    // 太陽第 5 段起點 1000.25 + 4 × 0.0625 = 1000.5 → 180°
    expect(u.kaala).toMatchObject({ part: { index: 5, moment: "start", julianDay: 1000.5 } });
    expect(u.kaala.longitude).toBeCloseTo(180, 9);
    // 火星第 7 段終點 1000.25 + 7 × 0.0625 = 1000.6875 → 247.5°
    expect(u.mrityu).toMatchObject({ part: { index: 7, moment: "end" } });
    expect(u.mrityu.longitude).toBeCloseTo(247.5, 9);
    // 土星第 4 段：終點 1000.5 → 180°；起點 1000.4375 → 157.5°
    expect(u.gulika).toMatchObject({ part: { index: 4, moment: "end" } });
    expect(u.gulika.longitude).toBeCloseTo(180, 9);
    expect(u.mandi).toMatchObject({ part: { index: 4, moment: "start" } });
    expect(u.mandi.longitude).toBeCloseTo(157.5, 9);
    // 沒有列出的兩個仍取中點
    expect(u.arthaPraharaka.longitude).toBeCloseTo(101.25, 9);
    expect(u.yamaGhantaka.longitude).toBeCloseTo(123.75, 9);
  });

  it("Gulika 與 Mandi 取同一個時刻時位置相同；一段的終點就是下一段的起點", () => {
    const end = byKey(computeUpagrahas({ ...base, moments: { gulika: "end", mandi: "end", arthaPraharaka: "end", yamaGhantaka: "start" } }));
    expect(end.gulika.longitude).toBeCloseTo(end.mandi.longitude, 9);
    // 水星第 1 段的終點 = 木星第 2 段的起點
    expect(end.arthaPraharaka.longitude).toBeCloseTo(end.yamaGhantaka.longitude, 9);
  });

  it("由太陽黃經推算的五個不受影響", () => {
    const moved = computeUpagrahas({ ...base, moments: { kaala: "end", gulika: "middle" } });
    expect(moved.slice(0, 5)).toEqual(computeUpagrahas(base).slice(0, 5));
  });
});

describe("findDayContext：出生時刻屬於哪一天（假的日出日落：每天 .25 日出、.75 日落）", () => {
  const events: SunEvents = {
    rise: (start) => Math.floor(start - 0.25 + 1e-9) + 1.25,
    set: (start) => Math.floor(start - 0.75 + 1e-9) + 1.75,
  };

  it("白天出生", () => {
    const ctx = findDayContext(1000.5, 0, events)!;
    expect(ctx).toMatchObject({ sunrise: 1000.25, sunset: 1000.75, nextSunrise: 1001.25, isNight: false });
    expect(ctx.minutesSinceSunrise).toBeCloseTo(360, 6);
  });

  it("日落後、午夜前出生：仍是同一天，算夜晚", () => {
    const ctx = findDayContext(1000.9, 0, events)!;
    expect(ctx).toMatchObject({ sunrise: 1000.25, sunset: 1000.75, nextSunrise: 1001.25, isNight: true });
  });

  it("午夜後、日出前出生：屬於前一天的夜晚", () => {
    const ctx = findDayContext(1001.2, 0, events)!;
    expect(ctx).toMatchObject({ sunrise: 1000.25, sunset: 1000.75, nextSunrise: 1001.25, isNight: true });
    expect(ctx.minutesSinceSunrise).toBeCloseTo(0.95 * 1440, 6);
  });

  it("邊界：剛好在日出時出生算新的一天；剛好在日落時出生算夜晚", () => {
    const atSunrise = findDayContext(1001.25, 0, events)!;
    expect(atSunrise.sunrise).toBe(1001.25);
    expect(atSunrise.isNight).toBe(false);
    expect(atSunrise.minutesSinceSunrise).toBe(0);
    const atSunset = findDayContext(1000.75, 0, events)!;
    expect(atSunset.sunrise).toBe(1000.25);
    expect(atSunset.isNight).toBe(true);
  });

  it("星期以日出那一刻的當地日期為準", () => {
    // 儒略日 2451545.0 是 2000-01-01 12:00 UT，星期六
    expect(weekdayOfLocalJulianDay(2451545.0)).toBe(6);
    expect(weekdayOfLocalJulianDay(2451545.49)).toBe(6); // 當天 23:45
    expect(weekdayOfLocalJulianDay(2451545.5)).toBe(0); // 隔天 00:00，星期日
    expect(weekdayOfLocalJulianDay(2451544.5)).toBe(6); // 當天 00:00
    // 日出在 UT 22:00、日落在 UT 10:00 的地方（時區 +8 小時：當地 06:00 日出、18:00 日落）
    const dawn: SunEvents = {
      rise: (s) => Math.floor(s - 0.4167 + 1e-9) + 1.4167,
      set: (s) => Math.floor(s - 0.9167 + 1e-9) + 1.9167,
    };
    // 日出 2451544.4167 = UT 1999-12-31 22:00（星期五）＝ 當地 2000-01-01 06:00（星期六）
    const local = findDayContext(2451544.5, 480, dawn)!;
    expect(local.sunrise).toBeCloseTo(2451544.4167, 6);
    expect(local.weekday).toBe(6);
    // 同一個時刻如果不換算時區，會誤判成星期五
    expect(findDayContext(2451544.5, 0, dawn)!.weekday).toBe(5);
  });

  it("永晝永夜（找不到日出或日落）回傳 null", () => {
    expect(findDayContext(1000.5, 0, { rise: () => null, set: () => null })).toBeNull();
    expect(findDayContext(1000.5, 0, { rise: events.rise, set: () => null })).toBeNull();
  });
});

describe("實際載入星曆：白天與夜晚出生各一例（虛構資料）", () => {
  let astro: SpecialAstro;
  // 北緯 13.08、東經 80.27，時區 UTC+5:30
  const LAT = 13.08;
  const LON = 80.27;
  const OFFSET = 330;
  const jdOf = (y: number, m: number, d: number, h: number, min: number) =>
    utcToJulianDay(Date.UTC(y, m - 1, d, h, min) - OFFSET * 60_000);

  beforeAll(async () => {
    astro = await createSpecialAstro();
  });

  function upagrahasAt(jd: number, mode: "center" | "limb") {
    const ctx = findDayContext(jd, OFFSET, astro.sunEvents(LAT, LON, mode))!;
    const items = computeUpagrahas({
      sunLongitude: astro.sunSidereal(jd),
      weekday: ctx.weekday,
      isNight: ctx.isNight,
      periodStart: ctx.isNight ? ctx.sunset : ctx.sunrise,
      periodEnd: ctx.isNight ? ctx.nextSunrise : ctx.sunset,
      ascendantAt: (t) => astro.ascendantSidereal(t, LAT, LON),
    });
    return { ctx, u: Object.fromEntries(items.map((i) => [i.key, i])) };
  }

  it("日出日落的兩種定義：日輪中心不計折射的日出比上緣計折射晚幾分鐘，日落早幾分鐘", () => {
    const jd = jdOf(2001, 6, 16, 10, 0);
    const center = findDayContext(jd, OFFSET, astro.sunEvents(LAT, LON, "center"))!;
    const limb = findDayContext(jd, OFFSET, astro.sunEvents(LAT, LON, "limb"))!;
    const riseDiff = (center.sunrise - limb.sunrise) * 1440;
    const setDiff = (limb.sunset - center.sunset) * 1440;
    expect(riseDiff).toBeGreaterThan(2);
    expect(riseDiff).toBeLessThan(6);
    expect(setDiff).toBeGreaterThan(2);
    expect(setDiff).toBeLessThan(6);
    // 當地日出在清晨 5 到 7 點之間
    const localHour = (((center.sunrise + 0.5 + OFFSET / 1440) % 1) + 1) % 1 * 24;
    expect(localHour).toBeGreaterThan(5);
    expect(localHour).toBeLessThan(7);
  });

  it("部位與折射是兩個獨立的選項：四種組合的日出由早到晚是 上緣計折射、中心計折射、上緣不計、中心不計", () => {
    const jd = jdOf(2001, 6, 16, 10, 0);
    const rise = (mode: "center" | "limb", refraction?: boolean) =>
      findDayContext(jd, OFFSET, astro.sunEvents(LAT, LON, mode, refraction))!.sunrise * 1440;
    const set = (mode: "center" | "limb", refraction?: boolean) =>
      findDayContext(jd, OFFSET, astro.sunEvents(LAT, LON, mode, refraction))!.sunset * 1440;
    expect(rise("limb", true)).toBeLessThan(rise("center", true));
    expect(rise("center", true)).toBeLessThan(rise("limb", false));
    expect(rise("limb", false)).toBeLessThan(rise("center", false));
    // 改用上緣：太陽半徑約 16 角分，日出早 1 分鐘上下；計入折射（約 33 角分）：再早 2 到 3 分鐘
    for (const refraction of [false, true]) {
      const byLimb = rise("center", refraction) - rise("limb", refraction);
      expect(byLimb).toBeGreaterThan(0.8);
      expect(byLimb).toBeLessThan(1.6);
    }
    for (const mode of ["center", "limb"] as const) {
      const byRefraction = rise(mode, false) - rise(mode, true);
      expect(byRefraction).toBeGreaterThan(2);
      expect(byRefraction).toBeLessThan(3.2);
      // 日落的方向相反：計入折射比較晚
      expect(set(mode, true) - set(mode, false)).toBeGreaterThan(2);
    }
    // 沒有指定折射時：中心不計、上緣計入
    expect(rise("center")).toBe(rise("center", false));
    expect(rise("limb")).toBe(rise("limb", true));
  });

  it("白天出生、星期六（2001-06-16 10:00）：Gulika 是日出時的上升點，也就是日出時的太陽黃經", () => {
    const { ctx, u } = upagrahasAt(jdOf(2001, 6, 16, 10, 0), "center");
    expect(ctx.weekday).toBe(6);
    expect(ctx.isNight).toBe(false);
    expect(u.gulika.part).toMatchObject({ index: 1, moment: "start" });
    expect(u.gulika.part!.julianDay).toBeCloseTo(ctx.sunrise, 9);
    expect(angularDistance(u.gulika.longitude, astro.sunSidereal(ctx.sunrise))).toBeLessThan(0.05);
    // Mandi 在同一段的中點，上升點已經往前走了
    expect(u.mandi.part!.julianDay).toBeCloseTo(ctx.sunrise + (ctx.sunset - ctx.sunrise) / 16, 9);
    expect(angularDistance(u.mandi.longitude, u.gulika.longitude)).toBeGreaterThan(5);
  });

  it("夜晚出生、星期二（2001-06-19 22:00）：Gulika 是日落時的上升點，也就是太陽的正對面", () => {
    const { ctx, u } = upagrahasAt(jdOf(2001, 6, 19, 22, 0), "center");
    expect(ctx.weekday).toBe(2);
    expect(ctx.isNight).toBe(true);
    expect(u.gulika.part).toMatchObject({ index: 1, moment: "start" });
    expect(u.gulika.part!.julianDay).toBeCloseTo(ctx.sunset, 9);
    expect(angularDistance(u.gulika.longitude, astro.sunSidereal(ctx.sunset) + 180)).toBeLessThan(0.05);
    // 所有分段虛星的取用時刻都落在日落到次日日出之間
    for (const key of ["kaala", "mrityu", "arthaPraharaka", "yamaGhantaka", "gulika", "mandi"]) {
      expect(u[key].part!.julianDay).toBeGreaterThanOrEqual(ctx.sunset);
      expect(u[key].part!.julianDay).toBeLessThan(ctx.nextSunrise);
    }
  });

  it("午夜後、日出前出生（2001-06-17 03:00，民用星期日）：仍算星期六的夜晚", () => {
    const { ctx, u } = upagrahasAt(jdOf(2001, 6, 17, 3, 0), "center");
    expect(ctx.weekday).toBe(6);
    expect(ctx.isNight).toBe(true);
    // 星期六夜晚從水星開始：水、木、金、土 → Gulika 在第 4 段
    expect(u.gulika.part!.index).toBe(4);
    expect(u.kaala.part!.index).toBe(5);
  });

  it("日出前後一分鐘：星期與晝夜跟著換日", () => {
    const base = findDayContext(jdOf(2001, 6, 16, 10, 0), OFFSET, astro.sunEvents(LAT, LON, "center"))!;
    const before = findDayContext(base.sunrise - 1 / 1440, OFFSET, astro.sunEvents(LAT, LON, "center"))!;
    const after = findDayContext(base.sunrise + 1 / 1440, OFFSET, astro.sunEvents(LAT, LON, "center"))!;
    expect(before.weekday).toBe(5);
    expect(before.isNight).toBe(true);
    expect(before.nextSunrise).toBeCloseTo(base.sunrise, 6);
    expect(after.weekday).toBe(6);
    expect(after.isNight).toBe(false);
    expect(after.minutesSinceSunrise).toBeCloseTo(1, 3);
  });
});
