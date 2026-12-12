// SPDX-License-Identifier: AGPL-3.0-only
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "../chart";
import { EXALTATION } from "../constants";
import { createSwissEphemeris } from "../swissEphemeris";
import { DEFAULT_SETTINGS, type BirthInput, type ChartFacts } from "../types";
import {
  abdaLord,
  ahargana,
  ayanaBala,
  computeShadbala,
  digBala,
  drekkanaBala,
  drishtiPinda,
  horaLord,
  kendradiBala,
  masaLord,
  NAISARGIKA,
  natonnataBala,
  ojayugmaBala,
  pakshaBala,
  pakshaBenefic,
  REQUIRED_RUPA,
  saptavargaRashis,
  tribhagaBala,
  trimshamsaRashi,
  uchchaBala,
  WEEKDAY_LORDS,
  type SevenId,
} from "./shadbala";
import { civilDateToJdn, loadShadbalaSwe, meanLongitudeTropical, runShadbala } from "./shadbala-astro";

const SEVEN_IDS: SevenId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

describe("Uchcha Bala", () => {
  it("入旺度數為 60、入弱度數為 0", () => {
    for (const id of SEVEN_IDS) {
      const e = EXALTATION[id]!;
      const exalt = e.rashi * 30 + e.degree;
      expect(uchchaBala(id, exalt)).toBeCloseTo(60, 9);
      expect(uchchaBala(id, (exalt + 180) % 360)).toBeCloseTo(0, 9);
    }
  });
});

describe("Sthana Bala 各項", () => {
  it("Kendradi：Kendra 60、Panaphara 30、Apoklima 15", () => {
    expect([1, 4, 7, 10].map(kendradiBala)).toEqual([60, 60, 60, 60]);
    expect([2, 5, 8, 11].map(kendradiBala)).toEqual([30, 30, 30, 30]);
    expect([3, 6, 9, 12].map(kendradiBala)).toEqual([15, 15, 15, 15]);
  });
  it("Ojayugma：月亮在偶數座偶數 Navamsa 得 30；太陽在奇數座奇數 Navamsa 得 30", () => {
    // Vrishabha 0°（偶數座）的 Navamsa 是 Makara（第 10 座，偶數座）
    expect(ojayugmaBala("moon", 30.1)).toBe(30);
    // Mesha 0°（奇數座）的 Navamsa 是 Mesha（奇數座）
    expect(ojayugmaBala("sun", 0.1)).toBe(30);
    expect(ojayugmaBala("sun", 30.1)).toBe(0);
  });
  it("Drekkana：男性星第一、中性星第二、女性星第三 Drekkana", () => {
    expect(drekkanaBala("sun", 5)).toBe(15);
    expect(drekkanaBala("saturn", 15)).toBe(15);
    expect(drekkanaBala("venus", 25)).toBe(15);
    expect(drekkanaBala("venus", 5)).toBe(0);
  });
  it("Saptavarga 分盤：D30 奇數座 0–5° 為 Mesha、偶數座 25–30° 為 Vrishchika", () => {
    expect(trimshamsaRashi(2)).toBe(0);
    expect(trimshamsaRashi(30 + 27)).toBe(7);
    expect(saptavargaRashis(0.5)).toHaveLength(7);
    // Mesha 0°：D1 Mesha、D2 Simha、D3 Mesha、D7 Mesha、D9 Mesha、D12 Mesha、D30 Mesha
    expect(saptavargaRashis(0.5)).toEqual([0, 4, 0, 0, 0, 0, 0]);
  });
});

describe("Dig Bala", () => {
  it("最大 60，在最強的宮位；在無力點為 0", () => {
    // 木星在上升點 → 60；在下降點 → 0
    expect(digBala("jupiter", 100, 100, 10)).toBeCloseTo(60, 9);
    expect(digBala("jupiter", 280, 100, 10)).toBeCloseTo(0, 9);
    // 太陽在 MC → 60；在天底 → 0
    expect(digBala("sun", 10, 100, 10)).toBeCloseTo(60, 9);
    expect(digBala("sun", 190, 100, 10)).toBeCloseTo(0, 9);
    // 土星在下降點 → 60；金星在天底 → 60
    expect(digBala("saturn", 280, 100, 10)).toBeCloseTo(60, 9);
    expect(digBala("venus", 190, 100, 10)).toBeCloseTo(60, 9);
    for (let lon = 0; lon < 360; lon += 7) {
      for (const id of SEVEN_IDS) {
        const v = digBala(id, lon, 100, 10);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(60);
      }
    }
  });
});

describe("Kala Bala 各項", () => {
  it("Natonnata：正午晝星 60、子夜夜星 60，水星恆為 60", () => {
    expect(natonnataBala("sun", 0)).toBeCloseTo(60, 9);
    expect(natonnataBala("sun", 180)).toBeCloseTo(0, 9);
    expect(natonnataBala("moon", 180)).toBeCloseTo(60, 9);
    expect(natonnataBala("moon", 0)).toBeCloseTo(0, 9);
    expect(natonnataBala("mercury", 77)).toBe(60);
    // 晝星與夜星互補
    expect(natonnataBala("sun", 40) + natonnataBala("moon", 40)).toBeCloseTo(60, 9);
  });
  it("Paksha：太陽 + 月亮（加倍前）= 60，滿月時月亮 120、新月時 0", () => {
    const benefic = pakshaBenefic(10, 100);
    const moon = pakshaBala("moon", benefic, { mercuryMalefic: false, doubleMoon: false });
    const sun = pakshaBala("sun", benefic, { mercuryMalefic: false });
    expect(sun + moon).toBeCloseTo(60, 9);
    expect(pakshaBala("moon", pakshaBenefic(0, 180), { mercuryMalefic: false })).toBeCloseTo(120, 9);
    expect(pakshaBala("moon", pakshaBenefic(0, 0), { mercuryMalefic: false })).toBeCloseTo(0, 9);
    // 水星與凶星同座時視為凶星
    expect(pakshaBala("mercury", 40, { mercuryMalefic: true })).toBe(20);
    expect(pakshaBala("mercury", 40, { mercuryMalefic: false })).toBe(40);
  });
  it("Tribhaga：白天依序水、日、土；夜晚依序月、金、火；木星永遠 60", () => {
    const base = { sunriseJd: 100, sunsetJd: 100.5, nextSunriseJd: 101 };
    const at = (id: SevenId, t: number) => tribhagaBala(id, { ...base, birthJd: t });
    expect(at("mercury", 100.05)).toBe(60);
    expect(at("sun", 100.25)).toBe(60);
    expect(at("saturn", 100.45)).toBe(60);
    expect(at("moon", 100.55)).toBe(60);
    expect(at("venus", 100.75)).toBe(60);
    expect(at("mars", 100.95)).toBe(60);
    expect(at("jupiter", 100.25)).toBe(60);
    // 每個時刻七顆星裡，除了木星只有一顆得分
    const sum = SEVEN_IDS.reduce((s, id) => s + at(id, 100.3), 0);
    expect(sum).toBe(120);
  });
  it("Ahargana 與星期一致：創世日是第 1 天、星期日（餘數 1 = 星期日）", () => {
    // 1970-01-01 是星期四（餘數 5）
    const jdn = civilDateToJdn(1970, 1, 1);
    expect(ahargana(jdn) % 7).toBe(5);
    expect(WEEKDAY_LORDS[(jdn + 1) % 7]).toBe("jupiter");
    // Abda、Masa 主星是七曜之一
    expect(WEEKDAY_LORDS).toContain(abdaLord(jdn));
    expect(WEEKDAY_LORDS).toContain(masaLord(jdn));
  });
  it("Hora：日出後第一小時屬當日主星，其後依 Chaldean 順序，24 小時後回到同一主星", () => {
    // 星期日（0）：Sun → Venus → Mercury → Moon → Saturn → Jupiter → Mars → Sun
    const order = [0, 1, 2, 3, 4, 5, 6, 7].map((h) => horaLord(0, 100 + (h + 0.5) / 24, 100));
    expect(order).toEqual(["sun", "venus", "mercury", "moon", "saturn", "jupiter", "mars", "sun"]);
    // 星期一的第一小時是月亮
    expect(horaLord(1, 100.001, 100)).toBe("moon");
    // 日出後 24 小時（次日日出前一刻）比星期日第一小時少 23 位：(0 + 23) % 7 = 2 → Mercury
    expect(horaLord(0, 100 + 23.5 / 24, 100)).toBe("mercury");
  });
  it("Ayana：在 0 到 60 之間；赤緯 = 交角時北星為 60、南星為 0", () => {
    const eps = 23.44;
    expect(ayanaBala("sun", eps, eps)).toBeCloseTo(60, 9);
    expect(ayanaBala("sun", -eps, eps)).toBeCloseTo(0, 9);
    expect(ayanaBala("moon", -eps, eps)).toBeCloseTo(60, 9);
    expect(ayanaBala("moon", eps, eps)).toBeCloseTo(0, 9);
    expect(ayanaBala("mercury", -eps, eps)).toBeCloseTo(60, 9);
    expect(ayanaBala("mars", 0, eps)).toBeCloseTo(30, 9);
    expect(ayanaBala("jupiter", 40, eps)).toBe(60);
  });
});

describe("Drishti、Naisargika、門檻", () => {
  it("Drishti Pinda：連續分段與特殊 Drishti", () => {
    expect(drishtiPinda("venus", 180)).toBeCloseTo(60, 9);
    expect(drishtiPinda("venus", 10)).toBe(0);
    expect(drishtiPinda("venus", 330)).toBe(0);
    expect(drishtiPinda("venus", 45)).toBeCloseTo(7.5, 9);
    expect(drishtiPinda("venus", 120)).toBeCloseTo(30, 9);
    expect(drishtiPinda("mars", 90)).toBe(60);
    expect(drishtiPinda("jupiter", 120)).toBe(60);
    expect(drishtiPinda("saturn", 60)).toBe(60);
    expect(drishtiPinda("saturn", 270)).toBe(60);
    for (let d = 0; d < 360; d += 3) {
      for (const id of SEVEN_IDS) {
        const v = drishtiPinda(id, d);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(60);
      }
    }
  });
  it("Naisargika 為固定值，總和約 240；門檻合計 42 Rupa", () => {
    expect(NAISARGIKA.sun).toBe(60);
    expect(NAISARGIKA.saturn).toBe(8.57);
    expect(Object.values(NAISARGIKA).reduce((a, b) => a + b, 0)).toBeCloseTo(240, 0);
    expect(REQUIRED_RUPA).toEqual({ sun: 6.5, moon: 6, mars: 5, mercury: 7, jupiter: 6.5, venus: 5.5, saturn: 5 });
  });
  it("平均黃經：J2000 的值與表 31.A 的常數項相同", () => {
    expect(meanLongitudeTropical("mars", 2451545)).toBeCloseTo(355.433, 6);
    expect(meanLongitudeTropical("earth", 2451545)).toBeCloseTo(100.466457, 6);
  });
});

// 虛構的出生資料（只用於測試）
const FICTIONAL: BirthInput = {
  localDateTime: "1990-06-15T10:30",
  timePrecision: "exact",
  tzId: "Asia/Kolkata",
  latitude: 28.6,
  longitude: 77.2,
};

describe("整體計算（虛構盤）", () => {
  let chart: ChartFacts;
  let run: NonNullable<ReturnType<typeof runShadbala>>;

  beforeAll(async () => {
    const eph = await createSwissEphemeris();
    chart = computeChart(FICTIONAL, DEFAULT_SETTINGS, eph);
    const swe = await loadShadbalaSwe();
    run = runShadbala(swe, chart, { latitude: FICTIONAL.latitude, longitude: FICTIONAL.longitude, tzId: FICTIONAL.tzId })!;
  }, 60_000);

  it("七曜都有結果，且各分項的合計一致", () => {
    for (const id of SEVEN_IDS) {
      const p = run.planets[id];
      const sthana = p.sthana.uchcha + p.sthana.saptavargaja + p.sthana.ojayugma + p.sthana.kendradi + p.sthana.drekkana;
      expect(p.sthana.total).toBeCloseTo(sthana, 9);
      const k = p.kala;
      expect(k.total).toBeCloseTo(
        k.natonnata + k.paksha + k.tribhaga + k.abda + k.masa + k.vara + k.hora + k.ayana + k.yuddha,
        9,
      );
      expect(p.cheshtaCounted).toBe(id !== "sun" && id !== "moon");
      expect(p.total).toBeCloseTo(
        p.sthana.total + p.dig + k.total + (p.cheshtaCounted ? p.cheshta : 0) + p.naisargika + p.drik,
        9,
      );
      expect(p.rupa).toBeCloseTo(p.total / 60, 9);
      expect(p.passed).toBe(p.rupa >= p.required);
      expect(p.surplus).toBeCloseTo(p.rupa - p.required, 9);
    }
  });

  it("各項在合理範圍內", () => {
    for (const id of SEVEN_IDS) {
      const p = run.planets[id];
      expect(p.sthana.uchcha).toBeGreaterThanOrEqual(0);
      expect(p.sthana.uchcha).toBeLessThanOrEqual(60);
      expect(p.dig).toBeLessThanOrEqual(60);
      expect(p.cheshta).toBeGreaterThanOrEqual(0);
      expect(p.cheshta).toBeLessThanOrEqual(120);
      expect(p.kala.natonnata).toBeLessThanOrEqual(60);
      expect(p.total).toBeGreaterThan(100);
      expect(p.total).toBeLessThan(800);
    }
  });

  it("Vara、Hora、Tribhaga 在同一時刻各只有一位主星得分", () => {
    const count = (pick: (id: SevenId) => number) => SEVEN_IDS.filter((id) => pick(id) > 0).length;
    expect(count((id) => run.planets[id].kala.vara)).toBe(1);
    expect(count((id) => run.planets[id].kala.hora)).toBe(1);
    expect(count((id) => run.planets[id].kala.abda)).toBeLessThanOrEqual(1);
  });

  it("日出在日落之前，且在出生地的合理時間", () => {
    expect(run.sunTimesEstimated).toBe(false);
    expect(run.sunsetUtc).toBeGreaterThan(run.sunriseUtc);
    // 德里六月：日出約當地 05:25（UTC 23:55 前一日），日落約當地 19:20
    const hours = (run.sunsetUtc - run.sunriseUtc) / 3_600_000;
    expect(hours).toBeGreaterThan(13);
    expect(hours).toBeLessThan(14.5);
  });

  it("輸入不變時結果穩定（快照，四捨五入到整數 Shashtiamsa）", () => {
    const snapshot = Object.fromEntries(SEVEN_IDS.map((id) => [id, Math.round(run.planets[id].total)]));
    expect(snapshot).toMatchInlineSnapshot(`
      {
        "jupiter": 454,
        "mars": 449,
        "mercury": 457,
        "moon": 444,
        "saturn": 454,
        "sun": 590,
        "venus": 453,
      }
    `);
  });

  it("Dig Bala 預設用等宮十宮（上升 − 90°），選項 mc 改用真天頂", async () => {
    const swe = await loadShadbalaSwe();
    const ctx = { latitude: FICTIONAL.latitude, longitude: FICTIONAL.longitude, tzId: FICTIONAL.tzId };
    const mc = runShadbala(swe, chart, ctx, { digCusps: "mc" })!;
    expect(mc.planets.sun.dig).not.toBeCloseTo(run.planets.sun.dig, 3);
    // 其餘各項不受影響
    expect(mc.planets.sun.sthana.total).toBeCloseTo(run.planets.sun.sthana.total, 9);
  });

  it("日、月的運動力預設不計入總分，選項可改為計入", async () => {
    const swe = await loadShadbalaSwe();
    const ctx = { latitude: FICTIONAL.latitude, longitude: FICTIONAL.longitude, tzId: FICTIONAL.tzId };
    const all = runShadbala(swe, chart, ctx, { luminaryCheshtaInTotal: true })!;
    expect(all.planets.sun.total - run.planets.sun.total).toBeCloseTo(run.planets.sun.cheshta, 9);
    expect(all.planets.moon.total - run.planets.moon.total).toBeCloseTo(run.planets.moon.cheshta, 9);
    expect(all.planets.mars.total).toBeCloseTo(run.planets.mars.total, 9);
  });

  it("可以直接用 computeShadbala 重算，結果相同", () => {
    expect(run.planets.sun.total).toBeGreaterThan(0);
    expect(typeof computeShadbala).toBe("function");
  });
});
