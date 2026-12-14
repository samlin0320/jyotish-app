// SPDX-License-Identifier: AGPL-3.0-only
// 測試只用曆書上的公開日期與虛構的出生資料。
import { beforeAll, describe, expect, it } from "vitest";
import type { Ephemeris } from "../ephemeris";
import { createSwissEphemeris } from "../swissEphemeris";
import {
  DAY_MANSIONS,
  DEFAULT_MANSION_OPTIONS,
  MANSIONS,
  WEEKDAY_PLANETS,
  dayMansionOfDay,
  equationOfTimeMinutes,
  lunarDateOfDay,
  mansionFacts,
  mansionOfLongitude,
  mansionOfLunarDate,
  mansionPair,
  mansionRelation,
  mansionWheel,
  type MansionBirth,
} from "./mansion";

/** 西曆日期的儒略日數 */
function dayOf(year: number, month: number, day: number): number {
  return Math.round(Date.UTC(year, month - 1, day, 12) / 86_400_000 + 2440587.5);
}

/** 指定時差的當地時間換成儒略日（UT） */
function jdOf(iso: string, offsetMinutes: number): number {
  return (Date.parse(`${iso}Z`) - offsetMinutes * 60_000) / 86_400_000 + 2440587.5;
}

const index = (name: string) => MANSIONS.indexOf(name);

let eph: Ephemeris;
beforeAll(async () => {
  eph = await createSwissEphemeris();
});

describe("三九關係", () => {
  it("二十七宿不含牛宿，值日的二十八宿多一個牛宿", () => {
    expect(MANSIONS).toHaveLength(27);
    expect(new Set(MANSIONS).size).toBe(27);
    expect(MANSIONS).not.toContain("牛");
    expect(DAY_MANSIONS).toHaveLength(28);
    expect(DAY_MANSIONS.filter((m) => !MANSIONS.includes(m))).toEqual(["牛"]);
  });

  it("從自己往下數：命榮衰安危成壞友親，第二輪起頭是業、第三輪起頭是胎", () => {
    const names = Array.from({ length: 27 }, (_, i) => mansionRelation(0, i).name).join("");
    expect(names).toBe("命榮衰安危成壞友親業榮衰安危成壞友親胎榮衰安危成壞友親");
    expect(mansionRelation(25, 1)).toMatchObject({ position: 3, name: "安", cycle: 0 }); // 跨過一圈的尾端
  });

  it("距離：命業胎沒有距離，第二輪是遠，其餘離自己四宿以內是近", () => {
    const distances = Array.from({ length: 27 }, (_, i) => mansionRelation(5, (5 + i) % 27).distance);
    expect(distances[0]).toBe("none");
    expect(distances[9]).toBe("none");
    expect(distances[18]).toBe("none");
    expect(distances.slice(1, 5)).toEqual(["near", "near", "near", "near"]);
    expect(distances.slice(5, 9)).toEqual(["mid", "mid", "mid", "mid"]);
    expect(distances.slice(10, 18).every((d) => d === "far")).toBe(true);
    expect(distances.slice(19, 23)).toEqual(["mid", "mid", "mid", "mid"]);
    expect(distances.slice(23)).toEqual(["near", "near", "near", "near"]);
  });

  it("兩個宿互看：榮對親、衰對友、安對壞、危對成，距離相同", () => {
    const partner: Record<string, string> = { 命: "命", 業: "胎", 胎: "業", 榮: "親", 親: "榮", 衰: "友", 友: "衰", 安: "壞", 壞: "安", 危: "成", 成: "危" };
    for (let a = 0; a < 27; a++) {
      for (let b = 0; b < 27; b++) {
        const pair = mansionPair(a, b);
        expect(pair.bSeesA.name).toBe(partner[pair.aSeesB.name]);
        expect(pair.bSeesA.distance).toBe(pair.aSeesB.distance);
      }
    }
  });

  it("整圈：從本命宿起依序排出二十七宿", () => {
    const wheel = mansionWheel(index("虛"));
    expect(wheel).toHaveLength(27);
    expect(MANSIONS[wheel[0].mansion]).toBe("虛");
    expect(wheel[0].relation.name).toBe("命");
    expect(MANSIONS[wheel[9].mansion]).toBe("觜");
    expect(wheel[9].relation.name).toBe("業");
  });
});

describe("宿的換算", () => {
  it("月日法：每月初一固定是某一宿，之後每天往下一宿", () => {
    const first = Array.from({ length: 12 }, (_, i) => MANSIONS[mansionOfLunarDate({ month: i + 1, day: 1, leap: false })]).join("");
    expect(first).toBe("室奎胃畢參鬼張角氐心斗虛");
    expect(MANSIONS[mansionOfLunarDate({ month: 1, day: 2, leap: false })]).toBe("壁");
    expect(MANSIONS[mansionOfLunarDate({ month: 8, day: 15, leap: false })]).toBe("婁"); // 八月十五
    expect(MANSIONS[mansionOfLunarDate({ month: 12, day: 30, leap: false })]).toBe("室");
  });

  it("黃經：每宿 13°20′，婁宿從 0° 起", () => {
    expect(MANSIONS[mansionOfLongitude(0)]).toBe("婁");
    expect(MANSIONS[mansionOfLongitude(13.3)]).toBe("婁");
    expect(MANSIONS[mansionOfLongitude(13.34)]).toBe("胃");
    expect(MANSIONS[mansionOfLongitude(359.9)]).toBe("奎");
    expect(MANSIONS[mansionOfLongitude(-1)]).toBe("奎");
  });

  it("值日宿：二十八宿連續輪值，與星期同步", () => {
    expect(DAY_MANSIONS[dayMansionOfDay(dayOf(2000, 3, 1))]).toBe("參"); // 星期三
    expect(DAY_MANSIONS[dayMansionOfDay(dayOf(2000, 3, 2))]).toBe("井");
    expect(DAY_MANSIONS[dayMansionOfDay(dayOf(2000, 3, 29))]).toBe("參");
    for (let d = dayOf(1900, 1, 1); d < dayOf(1900, 3, 1); d++) {
      // 角宿永遠是星期四：儒略日數除以 7 餘 3
      if (DAY_MANSIONS[dayMansionOfDay(d)] === "角") expect(d % 7).toBe(3);
    }
  });
});

describe("農曆月日（自己用星曆推算）", () => {
  const cases: [number, number, number, number, number, boolean][] = [
    [2000, 2, 5, 1, 1, false], // 庚辰年正月初一
    [2024, 2, 10, 1, 1, false],
    [2024, 2, 9, 12, 30, false], // 除夕
    [2024, 9, 17, 8, 15, false], // 中秋
    [2025, 1, 29, 1, 1, false],
    [2023, 3, 22, 2, 1, true], // 閏二月初一
    [2023, 4, 20, 3, 1, false],
    [2020, 5, 23, 4, 1, true], // 閏四月初一
    [2020, 6, 21, 5, 1, false],
    [1984, 12, 22, 11, 1, false], // 冬至當天是十一月初一
    [2033, 12, 22, 11, 1, true], // 2033 年閏十一月
  ];
  it.each(cases)("%i-%i-%i", (y, m, d, month, day, leap) => {
    expect(lunarDateOfDay(dayOf(y, m, d), eph)).toEqual({ month, day, leap });
  });
});

describe("均時差", () => {
  it("和天文年曆的數值相差不到半分鐘", () => {
    expect(equationOfTimeMinutes(jdOf("2000-02-11T12:00:00", 0), eph)).toBeCloseTo(-14.2, 0);
    expect(equationOfTimeMinutes(jdOf("2000-11-03T12:00:00", 0), eph)).toBeCloseTo(16.4, 0);
    expect(Math.abs(equationOfTimeMinutes(jdOf("2000-04-15T12:00:00", 0), eph))).toBeLessThan(0.5);
  });
});

describe("本命宿、值日宿與本命曜", () => {
  // 虛構資料：2001 年 5 月 10 日 14:00（UTC+8），東經 121.5°、北緯 25°
  const birth: MansionBirth = { julianDay: jdOf("2001-05-10T14:00:00", 480), latitude: 25, longitude: 121.5, utcOffsetMinutes: 480 };

  it("月日法：農曆四月十八，畢宿起算第十八天是斗宿", () => {
    const f = mansionFacts(birth, "calendar", DEFAULT_MANSION_OPTIONS, eph);
    expect(f.lunar).toEqual({ month: 4, day: 18, leap: false });
    expect(MANSIONS[f.natal]).toBe("斗");
    expect(mansionFacts(birth, "newMoon", DEFAULT_MANSION_OPTIONS, eph).natal).toBe(f.natal);
  });

  it("月亮黃經的兩種算法各用回歸與恆星黃道，相差一個歲差", () => {
    const tropical = eph.sky(birth.julianDay, "lahiri", "mean", { zodiac: "tropical" }).bodies.moon.longitude;
    const sidereal = eph.sky(birth.julianDay, "lahiri", "mean").bodies.moon.longitude;
    expect(mansionFacts(birth, "tropical", DEFAULT_MANSION_OPTIONS, eph).natal).toBe(mansionOfLongitude(tropical));
    expect(mansionFacts(birth, "sidereal", DEFAULT_MANSION_OPTIONS, eph).natal).toBe(mansionOfLongitude(sidereal));
    expect(tropical - sidereal).toBeGreaterThan(23);
  });

  it("時間制：真太陽時加上經度與均時差的修正", () => {
    const at = (solarTime: "true" | "mean" | "clock") => mansionFacts(birth, "calendar", { ...DEFAULT_MANSION_OPTIONS, solarTime }, eph).minutesOfDay;
    expect(at("clock")).toBe(14 * 60);
    expect(at("mean")).toBe(14 * 60 + 6); // 東經 121.5° 比 120° 早 6 分鐘
    expect(at("true")).toBe(14 * 60 + 10); // 五月上旬均時差約 +3.6 分鐘
  });

  it("值日宿與本命曜：2001 年 5 月 10 日是星期四", () => {
    const f = mansionFacts(birth, "calendar", DEFAULT_MANSION_OPTIONS, eph);
    expect(WEEKDAY_PLANETS[f.weekday]).toBe("木");
    expect(DAY_MANSIONS[f.dayMansion]).toBe("斗");
    expect(MANSIONS[f.dayMansionIn27]).toBe("斗");
  });

  it("日出前出生：本命曜算前一天，關掉日出換曜就照日期", () => {
    const early: MansionBirth = { ...birth, julianDay: jdOf("2001-05-10T03:00:00", 480) };
    expect(WEEKDAY_PLANETS[mansionFacts(early, "calendar", DEFAULT_MANSION_OPTIONS, eph).weekday]).toBe("水");
    const byDate = mansionFacts(early, "calendar", { ...DEFAULT_MANSION_OPTIONS, weekdayFromSunrise: false }, eph);
    expect(WEEKDAY_PLANETS[byDate.weekday]).toBe("木");
  });

  it("23 點以後出生：區分早晚子時仍算當天，不區分就算隔天", () => {
    const late: MansionBirth = { ...birth, julianDay: jdOf("2001-05-10T23:30:00", 480) };
    const clock = { ...DEFAULT_MANSION_OPTIONS, solarTime: "clock" as const };
    const same = mansionFacts(late, "calendar", clock, eph);
    const next = mansionFacts(late, "calendar", { ...clock, lateZiSameDay: false }, eph);
    expect(same.lunar.day).toBe(18);
    expect(next.lunar.day).toBe(19);
    expect(next.natal).toBe((same.natal + 1) % 27);
    expect(next.dayMansion).toBe((same.dayMansion + 1) % 28);
  });

  it("值日輪到牛宿：依設定當成女宿或斗宿", () => {
    // 2001 年 5 月 11 日是星期五，值日牛宿
    const ox: MansionBirth = { ...birth, julianDay: jdOf("2001-05-11T14:00:00", 480) };
    const f = mansionFacts(ox, "calendar", DEFAULT_MANSION_OPTIONS, eph);
    expect(DAY_MANSIONS[f.dayMansion]).toBe("牛");
    expect(MANSIONS[f.dayMansionIn27]).toBe("女");
    expect(MANSIONS[mansionFacts(ox, "calendar", { ...DEFAULT_MANSION_OPTIONS, oxAs: "斗" }, eph).dayMansionIn27]).toBe("斗");
  });

  it("新月調節：新月落在當地的前一天時，初一提早一天", () => {
    // 2001 年 5 月 23 日 02:46（UTC）朔，UTC+8 是 23 日 10:46，農曆閏四月初一。
    // 在西經 150° 用平太陽時，朔發生在當地 22 日 16:46，所以 22 日就是初一。
    const far: MansionBirth = { julianDay: jdOf("2001-05-24T12:00:00", -600), latitude: 21, longitude: -150, utcOffsetMinutes: -600 };
    const options = { ...DEFAULT_MANSION_OPTIONS, solarTime: "mean" as const };
    const standard = mansionFacts(far, "calendar", options, eph);
    const adjusted = mansionFacts(far, "newMoon", options, eph);
    expect(standard.lunar).toEqual({ month: 4, day: 2, leap: true });
    expect(adjusted.lunar).toEqual({ month: 4, day: 3, leap: true });
    expect(adjusted.natal).toBe((standard.natal + 1) % 27);
  });
});
