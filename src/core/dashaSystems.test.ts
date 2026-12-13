// SPDX-License-Identifier: AGPL-3.0-only
// 只用虛構的黃經。檢查的是典籍規則本身（運主順序、年數、起算的宿）與結構上的不變量。
import { describe, expect, it } from "vitest";
import { DAY_MS, GRAHAS, NAKSHATRA_SPAN } from "./constants";
import { vimshottari } from "./dasha";
import {
  computeDasha,
  dashaChildren,
  DASHA_START_POINTS,
  DASHA_SYSTEM_IDS,
  DASHA_SYSTEMS,
  dashaStartLongitude,
  dashaSystemInfo,
  dashaSystemLords,
  KALACHAKRA_YEARS,
  kalachakraPada,
  YOGINI_NAMES,
  type DashaStartPoint,
  type DashaSystemId,
  type RashiDashaPeriod,
} from "./dashaSystems";
import type { RashiDashaId } from "./rashiDasha";
import type { ChartFacts, DashaPeriod, GrahaId } from "./types";

const YEAR_DAYS = 360;
const YEAR = YEAR_DAYS * DAY_MS;
const BIRTH = Date.UTC(1990, 4, 15, 0, 30);
const PADA = NAKSHATRA_SPAN / 4;

/** 虛構的命盤：只填 Dasha 會用到的欄位 */
function fakeFacts(longitudes: Partial<Record<GrahaId, number>>, lagna: number | null = 100): ChartFacts {
  const point = (longitude: number) => ({
    longitude,
    rashi: Math.floor(longitude / 30) % 12,
    degree: longitude % 30,
    nakshatra: { fraction: (longitude / NAKSHATRA_SPAN) % 1 },
  });
  return {
    meta: { utc: BIRTH, dashaYearDays: YEAR_DAYS },
    lagna: lagna === null ? null : point(lagna),
    grahas: GRAHAS.map((id) => ({ id, ...point(longitudes[id] ?? 0) })),
  } as unknown as ChartFacts;
}

const moonAt = (longitude: number) => fakeFacts({ moon: longitude });
/** 第 index 宿（0 起算）的起點，再往前走 fraction 宿 */
const nak = (index: number, fraction = 0) => (index + fraction) * NAKSHATRA_SPAN;

type AnyPeriod = DashaPeriod | RashiDashaPeriod;
const years = (p: AnyPeriod) => (p.end - p.start) / YEAR;

function grahaPeriods(system: DashaSystemId, longitude: number, levels = 3): DashaPeriod[] {
  const res = computeDasha(moonAt(longitude), system, "moon", YEAR_DAYS, levels);
  if (!res || res.lordKind !== "graha") throw new Error("預期是行星運");
  return res.periods;
}

function rashiPeriods(system: DashaSystemId, longitude: number, levels = 3): RashiDashaPeriod[] {
  const res = computeDasha(moonAt(longitude), system, "moon", YEAR_DAYS, levels);
  if (!res || res.lordKind !== "rashi") throw new Error("預期是星座運");
  return res.periods;
}

/** 各層首尾相接、子期間剛好填滿母期間、層號遞增 */
function checkTree(periods: AnyPeriod[], level = 1) {
  for (let i = 0; i < periods.length; i++) {
    const p = periods[i];
    expect(p.level).toBe(level);
    expect(p.end).toBeGreaterThan(p.start);
    if (i > 0) expect(Math.abs(p.start - periods[i - 1].end)).toBeLessThan(1);
    if (p.children.length) {
      expect(Math.abs(p.children[0].start - p.start)).toBeLessThan(1);
      expect(p.children[p.children.length - 1].end).toBe(p.end);
      const total = (p.children as AnyPeriod[]).reduce((a, c) => a + (c.end - c.start), 0);
      expect(total / (p.end - p.start)).toBeCloseTo(1, 9);
      checkTree(p.children, level + 1);
    }
  }
}

const GRAHA_SYSTEMS = DASHA_SYSTEMS.filter((s) => s.lordKind === "graha" && s.id !== "vimshottari").map(
  (s) => s.id as Exclude<DashaSystemId, "vimshottari" | "kalachakra" | RashiDashaId>,
);
const SAMPLE_LONGITUDES = [0, 13.4, 47.25, 101.01, 166.6, 200, 251.9, 279.5, 300.3, 359.99];

describe("體系與起點清單", () => {
  it("體系 id 不重複，清單順序與 id 清單一致", () => {
    expect(new Set(DASHA_SYSTEM_IDS).size).toBe(DASHA_SYSTEM_IDS.length);
    expect(DASHA_SYSTEMS.map((s) => s.id)).toEqual([...DASHA_SYSTEM_IDS]);
    expect(dashaSystemInfo("yogini").name).toBe("Yogini");
  });

  it("各體系一個循環的年數", () => {
    const total = Object.fromEntries(DASHA_SYSTEMS.map((s) => [s.id, s.totalYears]));
    expect(total).toEqual({
      vimshottari: 120,
      ashtottari: 108,
      yogini: 36,
      kalachakra: null,
      shodashottari: 116,
      shattrimshaSama: 36,
      dwisaptatiSama: 72,
      dwadashottari: 112,
      panchottari: 105,
      shashtihayani: 60,
      shatabdika: 100,
      chaturashitiSama: 84,
      narayana: null,
      lagnaKendradi: null,
      sudasa: null,
      drig: null,
      chara: null,
    });
  });

  it("運主是星座的體系：Kalachakra 與依命盤配置排星座的五種", () => {
    const rashi = DASHA_SYSTEMS.filter((s) => s.lordKind === "rashi");
    expect(rashi.map((s) => s.id)).toEqual(["kalachakra", "narayana", "sudasa", "lagnaKendradi", "drig", "chara"]);
    // 那五種不看起點、只有兩層；其餘體系看起點、層數沒有上限
    for (const s of DASHA_SYSTEMS) {
      const fixed = rashi.includes(s) && s.id !== "kalachakra";
      expect(s.usesStartPoint, s.id).toBe(!fixed);
      expect(s.maxLevels, s.id).toBe(fixed ? 2 : null);
    }
  });

  it("運主年數合計等於循環年數，Yogini 八位各有名稱", () => {
    for (const id of GRAHA_SYSTEMS) {
      const lords = dashaSystemLords(id);
      expect(lords.reduce((a, l) => a + l.years, 0)).toBe(dashaSystemInfo(id).totalYears);
      expect(new Set(lords.map((l) => l.lord)).size).toBe(lords.length);
    }
    expect(dashaSystemLords("yogini").map((l) => YOGINI_NAMES[l.lord])).toEqual([
      "Mangala", "Pingala", "Dhanya", "Bhramari", "Bhadrika", "Ulka", "Siddha", "Sankata",
    ]);
  });

  it("起點：月亮、上升與其餘八曜", () => {
    expect(DASHA_START_POINTS).toHaveLength(10);
    expect(DASHA_START_POINTS[0]).toBe("moon");
    const facts = fakeFacts({ sun: 12, moon: 34, rahu: 56 }, 78);
    expect(dashaStartLongitude(facts, "sun")).toBe(12);
    expect(dashaStartLongitude(facts, "moon")).toBe(34);
    expect(dashaStartLongitude(facts, "rahu")).toBe(56);
    expect(dashaStartLongitude(facts, "lagna")).toBe(78);
  });
});

describe("行星運的不變量", () => {
  it("各層首尾相接、子期間加總等於母期間、總長為循環年數的整數倍且涵蓋至少 80 年", () => {
    for (const id of GRAHA_SYSTEMS) {
      const info = dashaSystemInfo(id);
      const lords = dashaSystemLords(id);
      for (const lon of SAMPLE_LONGITUDES) {
        const periods = grahaPeriods(id, lon);
        checkTree(periods);
        const cycles = periods.length / lords.length;
        expect(Number.isInteger(cycles)).toBe(true);
        expect((periods[periods.length - 1].end - periods[0].start) / YEAR).toBeCloseTo(cycles * info.totalYears!, 6);
        expect(cycles * info.totalYears!).toBeGreaterThanOrEqual(80);
        expect((cycles - 1) * info.totalYears!).toBeLessThan(80);
        // 出生時刻落在第一段之內
        expect(periods[0].start).toBeLessThanOrEqual(BIRTH);
        expect(periods[0].end).toBeGreaterThan(BIRTH);
      }
    }
  });

  it("主運依體系的運主順序循環，每一段的長度是該運主的年數", () => {
    for (const id of GRAHA_SYSTEMS) {
      const lords = dashaSystemLords(id);
      for (const lon of SAMPLE_LONGITUDES) {
        const periods = grahaPeriods(id, lon, 1);
        const first = lords.findIndex((l) => l.lord === periods[0].lord);
        periods.forEach((p, i) => {
          const expected = lords[(first + i) % lords.length];
          expect(p.lord).toBe(expected.lord);
          expect(years(p)).toBeCloseTo(expected.years, 9);
          expect(p.children).toHaveLength(0);
        });
      }
    }
  });

  it("次運輪完所有運主；Ashtottari 從下一個運主開始，其餘從主運運主自己開始", () => {
    for (const id of GRAHA_SYSTEMS) {
      const order = dashaSystemLords(id).map((l) => l.lord);
      for (const p of grahaPeriods(id, 123.4, 3)) {
        const at = order.indexOf(p.lord);
        const offset = id === "ashtottari" ? 1 : 0;
        expect(p.children.map((c) => c.lord)).toEqual(order.map((_, i) => order[(at + offset + i) % order.length]));
        for (const c of p.children) {
          const cAt = order.indexOf(c.lord);
          expect(c.children.map((x) => x.lord)).toEqual(order.map((_, i) => order[(cAt + offset + i) % order.length]));
        }
      }
    }
  });

  it("次運長度：Ashtottari、Yogini 按年數比例，其餘平均分配", () => {
    for (const id of GRAHA_SYSTEMS) {
      const info = dashaSystemInfo(id);
      const lords = dashaSystemLords(id);
      const yearsOf = Object.fromEntries(lords.map((l) => [l.lord, l.years]));
      const proportional = id === "ashtottari" || id === "yogini";
      for (const p of grahaPeriods(id, 200, 2)) {
        for (const c of p.children) {
          const expected = proportional
            ? (yearsOf[p.lord] * yearsOf[c.lord]) / info.totalYears!
            : yearsOf[p.lord] / lords.length;
          expect(years(c)).toBeCloseTo(expected, 9);
        }
      }
    }
  });
});

describe("起算的宿（依典籍規則手算）", () => {
  // 測試點往宿內移 1%，避開浮點數剛好落在交界
  const firstLord = (id: DashaSystemId, lon: number) => grahaPeriods(id, lon + NAKSHATRA_SPAN / 100, 1)[0].lord;

  it("Ashtottari：從 Ardra 起 4、3 宿交替分組", () => {
    expect(firstLord("ashtottari", nak(5))).toBe("sun"); // Ardra
    expect(firstLord("ashtottari", nak(8, 0.98))).toBe("sun"); // Ashlesha 末
    expect(firstLord("ashtottari", nak(9))).toBe("moon"); // Magha
    expect(firstLord("ashtottari", nak(12))).toBe("mars"); // Hasta
    expect(firstLord("ashtottari", nak(16))).toBe("mercury"); // Anuradha
    expect(firstLord("ashtottari", nak(19))).toBe("saturn"); // Purva Ashadha
    expect(firstLord("ashtottari", nak(21, 0.5))).toBe("saturn"); // Shravana
    expect(firstLord("ashtottari", nak(22))).toBe("jupiter"); // Dhanishta
    expect(firstLord("ashtottari", nak(25))).toBe("rahu"); // Uttara Bhadrapada
    expect(firstLord("ashtottari", nak(1))).toBe("rahu"); // Bharani
    expect(firstLord("ashtottari", nak(2))).toBe("venus"); // Krittika
    expect(firstLord("ashtottari", nak(4, 0.5))).toBe("venus"); // Mrigashira
  });

  it("Ashtottari：餘額以整組宿的弧長計算", () => {
    // 太陽組從 Ardra 起共 4 宿、6 年。起點在這一組的正中間（Pushya 起點）：已過 3 年
    const periods = grahaPeriods("ashtottari", nak(7));
    expect(periods[0].lord).toBe("sun");
    expect((BIRTH - periods[0].start) / YEAR).toBeCloseTo(3, 9);
    expect((periods[0].end - BIRTH) / YEAR).toBeCloseTo(3, 9);
    // 月亮組 3 宿、15 年。起點在第二宿的起點：已過三分之一
    const moonGroup = grahaPeriods("ashtottari", nak(10));
    expect(moonGroup[0].lord).toBe("moon");
    expect((BIRTH - moonGroup[0].start) / YEAR).toBeCloseTo(5, 9);
    // 太陽主運的第一個次運是月亮（6 × 15 ÷ 108 年），最後一個是太陽自己
    const sun = grahaPeriods("ashtottari", nak(5))[0];
    expect(Math.abs(sun.start - BIRTH)).toBeLessThan(1);
    expect(sun.children[0].lord).toBe("moon");
    expect(years(sun.children[0])).toBeCloseTo((6 * 15) / 108, 9);
    expect(sun.children[7].lord).toBe("sun");
  });

  it("Yogini：宿的序數加 3 除以 8 的餘數", () => {
    expect(firstLord("yogini", nak(0))).toBe("mars"); // Ashwini：1+3=4 → Bhramari
    expect(firstLord("yogini", nak(4))).toBe("rahu"); // Mrigashira：5+3=8 → 整除 → Sankata
    expect(firstLord("yogini", nak(5))).toBe("moon"); // Ardra：6+3=9 → 餘 1 → Mangala
    expect(firstLord("yogini", nak(26))).toBe("saturn"); // Revati：27+3=30 → 餘 6 → Ulka
  });

  it("Yogini：36 年的循環重複三次，共 108 年", () => {
    const periods = grahaPeriods("yogini", nak(26), 1);
    expect(periods).toHaveLength(24);
    expect(years(periods[0])).toBeCloseTo(6, 9);
    expect((periods[23].end - periods[0].start) / YEAR).toBeCloseTo(108, 9);
    expect(periods[8].lord).toBe(periods[0].lord);
  });

  it("一宿對一個運主的體系：起算宿對到第一個運主", () => {
    expect(firstLord("shodashottari", nak(7))).toBe("sun"); // Pushya
    expect(firstLord("shodashottari", nak(8))).toBe("mars");
    expect(firstLord("shodashottari", nak(6))).toBe("jupiter"); // Punarvasu：從 Pushya 數 27 → 餘 3
    expect(firstLord("shattrimshaSama", nak(21))).toBe("moon"); // Shravana
    expect(firstLord("shattrimshaSama", nak(22))).toBe("sun");
    expect(firstLord("dwisaptatiSama", nak(18))).toBe("sun"); // Mula
    expect(firstLord("dwisaptatiSama", nak(25))).toBe("rahu"); // 數 8 → 整除 → 最後一個
    expect(firstLord("panchottari", nak(16))).toBe("sun"); // Anuradha
    expect(firstLord("panchottari", nak(17))).toBe("mercury");
    expect(firstLord("shatabdika", nak(26))).toBe("sun"); // Revati
    expect(firstLord("shatabdika", nak(0))).toBe("moon");
    expect(firstLord("chaturashitiSama", nak(14))).toBe("sun"); // Swati
    expect(firstLord("chaturashitiSama", nak(20))).toBe("saturn"); // 數 7 → 整除 → 最後一個
  });

  it("Dwadashottari：從起點的宿數到 Revati", () => {
    expect(firstLord("dwadashottari", nak(26))).toBe("sun"); // Revati 自己：數 1
    expect(firstLord("dwadashottari", nak(25))).toBe("jupiter"); // 數 2
    expect(firstLord("dwadashottari", nak(0))).toBe("ketu"); // Ashwini：數 27 → 餘 3
    expect(firstLord("dwadashottari", nak(19))).toBe("moon"); // 數 8 → 整除 → 最後一個
  });

  it("Shashtihayani：從 Ashwini 起 3、4 宿交替分組", () => {
    expect(firstLord("shashtihayani", nak(0))).toBe("jupiter");
    expect(firstLord("shashtihayani", nak(2, 0.9))).toBe("jupiter");
    expect(firstLord("shashtihayani", nak(3))).toBe("sun");
    expect(firstLord("shashtihayani", nak(7))).toBe("mars");
    expect(firstLord("shashtihayani", nak(10))).toBe("moon");
    expect(firstLord("shashtihayani", nak(14))).toBe("mercury");
    expect(firstLord("shashtihayani", nak(17))).toBe("venus");
    expect(firstLord("shashtihayani", nak(21))).toBe("saturn");
    expect(firstLord("shashtihayani", nak(24))).toBe("rahu");
    expect(firstLord("shashtihayani", nak(26, 0.9))).toBe("rahu");
    // 木星組 3 宿、10 年：起點在第二宿起點時已過三分之一
    const periods = grahaPeriods("shashtihayani", nak(1));
    expect((BIRTH - periods[0].start) / YEAR).toBeCloseTo(10 / 3, 9);
    // Rahu 組名義上 4 宿、6 年，27 宿下只有 3 宿：起點在第三宿（Revati）的中點時已過 2.5 ÷ 4
    const rahu = grahaPeriods("shashtihayani", nak(26, 0.5));
    expect(rahu[0].lord).toBe("rahu");
    expect((BIRTH - rahu[0].start) / YEAR).toBeCloseTo((6 * 2.5) / 4, 9);
  });

  it("起點在宿的中點：餘額是一半；在宿的起點：從出生時刻開始", () => {
    const half = grahaPeriods("shodashottari", nak(7, 0.5));
    expect((half[0].end - BIRTH) / YEAR).toBeCloseTo(5.5, 9); // 太陽 11 年
    const start = grahaPeriods("shatabdika", nak(1)); // Bharani：數 3 → 金星 10 年
    expect(start[0].lord).toBe("venus");
    expect(Math.abs(start[0].start - BIRTH)).toBeLessThan(1);
    expect(years(start[0].children[0])).toBeCloseTo(10 / 7, 9);
  });
});

describe("起點選項", () => {
  it("改用其他點時，以那個點的黃經起算", () => {
    const facts = fakeFacts({ moon: nak(0), sun: nak(7), saturn: nak(8) }, nak(6));
    const lordOf = (start: DashaStartPoint) => {
      const res = computeDasha(facts, "shodashottari", start, YEAR_DAYS, 1)!;
      return res.lordKind === "graha" ? res.periods[0].lord : null;
    };
    expect(lordOf("sun")).toBe("sun");
    expect(lordOf("saturn")).toBe("mars");
    expect(lordOf("lagna")).toBe("jupiter");
    expect(computeDasha(facts, "yogini", "sun", YEAR_DAYS, 1)!.start).toBe("sun");
  });

  it("Vimshottari 直接沿用既有的計算；起點可以換", () => {
    const facts = fakeFacts({ moon: 100, venus: 250 }, 40);
    expect(computeDasha(facts, "vimshottari")!.periods).toEqual(vimshottari(100, BIRTH, 3, YEAR_DAYS));
    expect(computeDasha(facts, "vimshottari", "venus", 365.25, 2)!.periods).toEqual(vimshottari(250, BIRTH, 2, 365.25));
    expect(computeDasha(facts, "vimshottari", "lagna")!.periods).toEqual(vimshottari(40, BIRTH, 3, YEAR_DAYS));
  });

  it("出生時間不明（沒有上升）時，起點選上升回傳 null，其他起點照常", () => {
    const facts = fakeFacts({ moon: 100 }, null);
    expect(computeDasha(facts, "yogini", "lagna")).toBeNull();
    expect(computeDasha(facts, "kalachakra", "lagna")).toBeNull();
    expect(computeDasha(facts, "yogini", "moon")).not.toBeNull();
  });

  it("年天數影響每一段的長度", () => {
    const a = computeDasha(moonAt(nak(7)), "shodashottari", "moon", 360, 1)!.periods[0];
    const b = computeDasha(moonAt(nak(7)), "shodashottari", "moon", 365.25, 1)!.periods[0];
    expect((a.end - a.start) / DAY_MS).toBeCloseTo(11 * 360, 6);
    expect((b.end - b.start) / DAY_MS).toBeCloseTo(11 * 365.25, 6);
  });
});

describe("Kalachakra", () => {
  const totalOf = (rashis: readonly number[]) => rashis.reduce((a, r) => a + KALACHAKRA_YEARS[r], 0);

  it("每個 pada 九個星座，總年數依 pada 為 100、85、83、86（Apasavya 相反）", () => {
    for (let n = 0; n < 27; n++) {
      const totals = [0, 1, 2, 3].map((p) => {
        const pada = kalachakraPada(nak(n) + (p + 0.5) * PADA);
        expect(pada.rashis).toHaveLength(9);
        expect(pada.savya).toBe(n % 6 < 3);
        expect(pada.elapsed).toBeCloseTo(0.5, 9);
        return totalOf(pada.rashis);
      });
      expect(totals).toEqual(n % 6 < 3 ? [100, 85, 83, 86] : [86, 83, 85, 100]);
    }
  });

  it("Ashwini 第一 pada 從 Mesha 順行到 Dhanus；Rohini 第一 pada 從 Dhanus 起", () => {
    expect(kalachakraPada(0.1).rashis).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(kalachakraPada(nak(1) + 0.1).rashis).toEqual([7, 6, 5, 3, 4, 2, 1, 0, 11]); // Bharani 第一 pada 從 Vrishchika 起
    expect(kalachakraPada(nak(2) + 0.1).rashis).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]); // Krittika 同 Ashwini
    expect(kalachakraPada(nak(3) + 0.1).rashis).toEqual([8, 9, 10, 11, 0, 1, 2, 4, 3]);
    // Apasavya 是 Savya 的鏡像：Mrigashira 第四 pada 是 Ashwini 第一 pada 倒過來
    expect(kalachakraPada(nak(4) + 3.5 * PADA).rashis).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it("起點在 pada 起點：從第一個星座、出生時刻開始", () => {
    const periods = rashiPeriods("kalachakra", 0);
    expect(periods[0].lord).toBe(0);
    expect(Math.abs(periods[0].start - BIRTH)).toBeLessThan(1);
    expect(periods.slice(0, 9).map((p) => p.lord)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(periods.slice(0, 9).map((p) => Math.round(years(p)))).toEqual([7, 16, 9, 21, 5, 9, 16, 7, 10]);
    // 走完之後接同一宿的第二 pada
    expect(periods.slice(9, 18).map((p) => p.lord)).toEqual([9, 10, 11, 7, 6, 5, 3, 4, 2]);
    checkTree(periods);
  });

  it("起點在 pada 中點：已過總年數的一半", () => {
    // Ashwini 第一 pada 共 100 年，過了 50 年：Mesha 7、Vrishabha 16、Mithuna 9 之後，在 Karka（21 年）的第 18 年
    const periods = rashiPeriods("kalachakra", PADA / 2);
    expect(periods[0].lord).toBe(3);
    expect((BIRTH - periods[0].start) / YEAR).toBeCloseTo(18, 9);
    expect((periods[0].end - BIRTH) / YEAR).toBeCloseTo(3, 9);
    expect(periods.slice(0, 6).map((p) => p.lord)).toEqual([3, 4, 5, 6, 7, 8]);
  });

  it("一組三宿的最後一個 pada 走完，回到這一組的第一個 pada", () => {
    // Krittika 第四 pada（Karka 到 Meena）之後接 Ashwini 第一 pada 的順序，而不是進入 Rohini
    const periods = rashiPeriods("kalachakra", nak(2) + 3 * PADA, 1);
    expect(periods.slice(0, 9).map((p) => p.lord)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(periods.slice(9, 18).map((p) => p.lord)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("次運：同一 pada 的九個星座從主運的位置輪一圈，長度按年數比例", () => {
    const periods = rashiPeriods("kalachakra", nak(1) + 2 * PADA); // Bharani 第三 pada：Tula 起，共 83 年
    const sequence = [6, 7, 8, 9, 10, 11, 7, 6, 5];
    expect(periods.slice(0, 9).map((p) => p.lord)).toEqual(sequence);
    periods.slice(0, 9).forEach((p, i) => {
      expect(p.children.map((c) => c.lord)).toEqual(sequence.map((_, j) => sequence[(i + j) % 9]));
      for (const c of p.children) {
        expect(years(c)).toBeCloseTo((KALACHAKRA_YEARS[p.lord] * KALACHAKRA_YEARS[c.lord]) / 83, 9);
        expect(c.children).toHaveLength(9);
      }
    });
  });

  it("涵蓋到出生後至少 120 年，各層首尾相接", () => {
    for (const lon of SAMPLE_LONGITUDES) {
      const periods = rashiPeriods("kalachakra", lon);
      checkTree(periods);
      expect(periods[0].start).toBeLessThanOrEqual(BIRTH);
      expect(periods[0].end).toBeGreaterThan(BIRTH);
      expect((periods[periods.length - 1].end - BIRTH) / YEAR).toBeGreaterThanOrEqual(120);
    }
  });
});

describe("dashaChildren：只展開一層", () => {
  /** 用 dashaChildren 一層一層展開到 maxLevel */
  function expand(result: NonNullable<ReturnType<typeof computeDasha>>, period: AnyPeriod, maxLevel: number): AnyPeriod {
    if (period.level >= maxLevel) return { ...period, children: [] } as AnyPeriod;
    const children = dashaChildren(result, period).map((child) => expand(result, child, maxLevel));
    return { ...period, children } as AnyPeriod;
  }

  it("每個體系：逐層展開到第 4 層，與一次算到第 4 層的結果完全相同", () => {
    for (const system of DASHA_SYSTEM_IDS) {
      for (const lon of [13.4, 166.6, 279.5, 359.99]) {
        for (const yearDays of [YEAR_DAYS, 365.256364]) {
          const facts = moonAt(lon);
          const full = computeDasha(facts, system, "moon", yearDays, 4)!;
          const base = computeDasha(facts, system, "moon", yearDays, 1)!;
          const expanded = (base.periods as AnyPeriod[]).map((p) => expand(base, p, 4));
          expect(expanded, `${system} ${lon} ${yearDays}`).toEqual(full.periods);
        }
      }
    }
  });

  it("從已經展開幾層的結果往下接，也與多算一層相同", () => {
    for (const system of DASHA_SYSTEM_IDS.filter((id) => dashaSystemInfo(id).maxLevels === null)) {
      const facts = moonAt(251.9);
      const three = computeDasha(facts, system, "moon", YEAR_DAYS, 3)!;
      const four = computeDasha(facts, system, "moon", YEAR_DAYS, 4)!;
      const last = three.periods.length - 1;
      // 取最後一個主運的最後一個次運的最後一個第三層：最容易出現浮點誤差的位置
      const pick = (r: typeof three) => {
        const main = (r.periods as AnyPeriod[])[last];
        const sub = main.children[main.children.length - 1];
        return sub.children[sub.children.length - 1];
      };
      expect(dashaChildren(three, pick(three)), system).toEqual(pick(four).children);
    }
  });

  it("回傳的子期間層號加一、children 是空陣列、首尾相接", () => {
    for (const system of DASHA_SYSTEM_IDS) {
      const result = computeDasha(moonAt(47.25), system, "moon", YEAR_DAYS, 1)!;
      const parent = (result.periods as AnyPeriod[])[1];
      const children = dashaChildren(result, parent);
      expect(children.length).toBeGreaterThan(0);
      expect(children[0].start).toBe(parent.start);
      expect(children[children.length - 1].end).toBe(parent.end);
      children.forEach((c, i) => {
        expect(c.level).toBe(2);
        expect(c.children).toEqual([]);
        if (i > 0) expect(c.start).toBe(children[i - 1].end);
      });
    }
  });

  it("Kalachakra 的期間帶著所屬的星座序列與位置", () => {
    const result = computeDasha(moonAt(101.01), "kalachakra", "moon", YEAR_DAYS, 2)!;
    if (result.lordKind !== "rashi") throw new Error("預期是星座運");
    for (const main of result.periods) {
      expect(main.rashis).toHaveLength(9);
      expect(main.lord).toBe(main.rashis[main.position]);
      for (const sub of main.children) {
        expect(sub.rashis).toBe(main.rashis);
        expect(sub.lord).toBe(sub.rashis[sub.position]);
      }
    }
  });

  it("期間與結果的運主種類不合時回傳空陣列", () => {
    const graha = computeDasha(moonAt(200), "yogini", "moon", YEAR_DAYS, 1)!;
    const rashi = computeDasha(moonAt(200), "kalachakra", "moon", YEAR_DAYS, 1)!;
    expect(dashaChildren(graha, (rashi.periods as AnyPeriod[])[0])).toEqual([]);
    expect(dashaChildren(rashi, (graha.periods as AnyPeriod[])[0])).toEqual([]);
  });
});
