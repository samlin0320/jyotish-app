// SPDX-License-Identifier: AGPL-3.0-only
// KP 細分主星的測試。出生資料都是虛構的。
// 基準值來自規則本身可以手算的結果（年數比例、月宿與星座的交界），以及 KP 通行 Sub 表的頭尾兩段。
import { beforeAll, describe, expect, it } from "vitest";
import { computeChart } from "../chart";
import { NAKSHATRA_SPAN, RASHI_LORDS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS } from "../constants";
import type { Ephemeris } from "../ephemeris";
import { createSwissEphemeris } from "../swissEphemeris";
import type { BirthInput, ChartFacts, GrahaId } from "../types";
import { angularDistance, norm360 } from "../zodiac";
import {
  cuspsInOrder,
  kpCuspRows,
  kpDivide,
  kpLords,
  kpPointRows,
  kpRulerLookup,
  kpSubTable,
  KP_LEVELS,
  KP_SUB_LEVELS,
  placidusDefined,
  type KpLords,
} from "./kp";
import { computeKpTable, createKpEphemeris, KP_AYANAMSAS, type KpEphemeris } from "./kpEphemeris";

const dms = (d: number, m = 0, s = 0) => d + m / 60 + s / 3600;
const chain = (k: KpLords): GrahaId[] => [k.starLord, k.sub, k.prati, k.sookshma, k.prana, k.deha];

describe("kpDivide：依 Vimshottari 年數切成九段", () => {
  it("每段長度與年數成正比，九段加總等於原長度", () => {
    for (const first of VIMSHOTTARI_ORDER) {
      const parts = kpDivide(40, NAKSHATRA_SPAN, first);
      expect(parts).toHaveLength(9);
      expect(parts[0].lord).toBe(first);
      expect(parts[0].start).toBe(40);
      for (const p of parts) {
        expect(p.span / NAKSHATRA_SPAN).toBeCloseTo(VIMSHOTTARI_YEARS[p.lord] / 120, 12);
      }
      expect(parts.reduce((sum, p) => sum + p.span, 0)).toBeCloseTo(NAKSHATRA_SPAN, 10);
      // 每個主星各出現一次
      expect(new Set(parts.map((p) => p.lord)).size).toBe(9);
      // 相鄰兩段首尾相接
      for (let i = 1; i < 9; i++) expect(parts[i].start).toBeCloseTo(parts[i - 1].start + parts[i - 1].span, 10);
    }
  });

  it("一個月宿裡的 Sub 長度是公認的數值", () => {
    const expected: Record<GrahaId, number> = {
      ketu: dms(0, 46, 40),
      venus: dms(2, 13, 20),
      sun: dms(0, 40),
      moon: dms(1, 6, 40),
      mars: dms(0, 46, 40),
      rahu: dms(2),
      jupiter: dms(1, 46, 40),
      saturn: dms(2, 6, 40),
      mercury: dms(1, 53, 20),
    };
    for (const p of kpDivide(0, NAKSHATRA_SPAN, "ketu")) expect(p.span).toBeCloseTo(expected[p.lord], 10);
  });

  it("往下每一層都一樣：九段加總等於上一層的長度", () => {
    let parent = { lord: "moon" as GrahaId, start: 93 + 1 / 3, span: NAKSHATRA_SPAN };
    for (let level = 0; level < KP_SUB_LEVELS.length; level++) {
      const parts = kpDivide(parent.start, parent.span, parent.lord);
      expect(parts.reduce((sum, p) => sum + p.span, 0)).toBeCloseTo(parent.span, 12);
      expect(parts[8].start + parts[8].span).toBeCloseTo(parent.start + parent.span, 9);
      parent = parts[4];
    }
  });
});

describe("kpLords：各層主星", () => {
  it("牡羊 0° 的各層主星都是 Ketu，星座主是 Mars", () => {
    const k = kpLords(0);
    expect(k.rashi).toBe(0);
    expect(k.degree).toBeCloseTo(0, 9);
    expect(k.nakshatra).toBe(0);
    expect(k.signLord).toBe("mars");
    expect(chain(k)).toEqual(["ketu", "ketu", "ketu", "ketu", "ketu", "ketu"]);
  });

  it("360° 與負值會先折回 0 到 360", () => {
    expect(chain(kpLords(360))).toEqual(chain(kpLords(0)));
    expect(chain(kpLords(-320))).toEqual(chain(kpLords(40)));
    expect(kpLords(725).longitude).toBeCloseTo(5, 9);
  });

  it("Sub 交界：牡羊 0°46′40″ 起進入 Venus 段，之前是 Ketu 段的最後一小段", () => {
    const boundary = dms(0, 46, 40);
    // 剛好在交界上：Venus 段的第一小段，以下各層都從 Venus 開始
    expect(chain(kpLords(boundary))).toEqual(["ketu", "venus", "venus", "venus", "venus", "venus"]);
    // 交界前一點：Ketu 段的最後一段是 Mercury；Mercury 起算的最後一段是 Saturn；再來 Jupiter、Rahu
    expect(chain(kpLords(boundary - 1e-7))).toEqual(["ketu", "ketu", "mercury", "saturn", "jupiter", "rahu"]);
  });

  it("跨月宿：13°20′ 起是 Bharani（Venus），之前是 Ashwini 的最後一段 Mercury", () => {
    const at = kpLords(NAKSHATRA_SPAN);
    expect(at.nakshatra).toBe(1);
    expect(chain(at)).toEqual(["venus", "venus", "venus", "venus", "venus", "venus"]);
    const before = kpLords(NAKSHATRA_SPAN - 1e-6);
    expect(before.nakshatra).toBe(0);
    expect(before.starLord).toBe("ketu");
    expect(before.sub).toBe("mercury");
  });

  it("27 個月宿的起點：各層主星都是該宿的宿主", () => {
    for (let n = 0; n < 27; n++) {
      const lord = VIMSHOTTARI_ORDER[n % 9];
      const k = kpLords(n * NAKSHATRA_SPAN);
      expect(k.nakshatra).toBe(n);
      expect(chain(k)).toEqual([lord, lord, lord, lord, lord, lord]);
    }
  });

  it("跨星座：30° 前後星座主由 Mars 換成 Venus，月宿與 Sub 不變（Krittika 的 Rahu 段）", () => {
    const before = kpLords(30 - 1e-6);
    const at = kpLords(30);
    expect(before.rashi).toBe(0);
    expect(before.signLord).toBe("mars");
    expect(at.rashi).toBe(1);
    expect(at.degree).toBeCloseTo(0, 6);
    expect(at.signLord).toBe("venus");
    for (const k of [before, at]) {
      expect(k.nakshatra).toBe(2);
      expect(k.starLord).toBe("sun");
      expect(k.sub).toBe("rahu");
    }
  });

  it("跨星座又剛好是 Sub 交界：60° 起是 Mrigashira 的 Mercury 段，之前是 Saturn 段", () => {
    const before = kpLords(60 - 1e-6);
    const at = kpLords(60);
    expect(before.signLord).toBe("venus");
    expect(before.starLord).toBe("mars");
    expect(before.sub).toBe("saturn");
    expect(at.signLord).toBe("mercury");
    expect(at.starLord).toBe("mars");
    expect(at.sub).toBe("mercury");
    expect(chain(at).slice(2)).toEqual(["mercury", "mercury", "mercury", "mercury"]);
  });

  it("月宿與星座同時交界：120° 起是獅子的 Magha，各層都是 Ketu", () => {
    const before = kpLords(120 - 1e-6);
    expect(before.rashi).toBe(3);
    expect(before.nakshatra).toBe(8);
    expect(before.starLord).toBe("mercury");
    expect(before.sub).toBe("saturn");
    const at = kpLords(120);
    expect(at.rashi).toBe(4);
    expect(at.signLord).toBe("sun");
    expect(at.nakshatra).toBe(9);
    expect(chain(at)).toEqual(["ketu", "ketu", "ketu", "ketu", "ketu", "ketu"]);
  });

  it("浮點誤差不會把剛好在交界上的值歸到前一段", () => {
    // 用度分秒加出來的交界值，二進位表示可能比真正的交界小一點點
    const sunSubStart = 13 + 20 / 60 + (2 + 13 / 60 + 20 / 3600); // Bharani 的 Sun 段起點
    const k = kpLords(sunSubStart);
    expect(k.sub).toBe("sun");
    expect(k.prati).toBe("sun");
    expect(kpLords(0.1 + 0.2 + 26.366666666666667).nakshatra).toBe(2); // 26°40′
  });

  it("手算案例：天秤 10°（190°）在 Swati，Sub 是 Jupiter、Prati 是 Moon", () => {
    // Swati 從 186°40′ 起，宿主 Rahu。190° 在宿內 3°20′：
    // Rahu 段 0°–2°、Jupiter 段 2°–3°46′40″，所以 Sub 是 Jupiter。
    const k = kpLords(190);
    expect(k.rashi).toBe(6);
    expect(k.signLord).toBe("venus");
    expect(k.nakshatra).toBe(14);
    expect(k.starLord).toBe("rahu");
    expect(k.sub).toBe("jupiter");
    // Jupiter 段長 1°46′40″，190° 在段內 1°20′，即 0.75 的位置；
    // 從 Jupiter 起累計：Jupiter 16、Saturn 35、Mercury 52、Ketu 59、Venus 79、Sun 85、Moon 95（單位：120 分之幾），
    // 0.75 × 120 = 90，落在 Moon（85 到 95）。
    expect(k.prati).toBe("moon");
  });
});

describe("kpSubTable：Sub 表", () => {
  it("不在星座交界切開時是 27 × 9 = 243 段", () => {
    const table = kpSubTable(false);
    expect(table).toHaveLength(243);
    expect(table.reduce((sum, e) => sum + (e.end - e.start), 0)).toBeCloseTo(360, 8);
  });

  it("KP 通行的編號是 249 段：有 6 段跨星座，在交界處再切開", () => {
    const table = kpSubTable();
    expect(table).toHaveLength(249);
    expect(table.map((e) => e.number)).toEqual(Array.from({ length: 249 }, (_, i) => i + 1));
    expect(table.reduce((sum, e) => sum + (e.end - e.start), 0)).toBeCloseTo(360, 8);
    for (let i = 1; i < table.length; i++) expect(table[i].start).toBeCloseTo(table[i - 1].end, 9);
    // 每一段只屬於一個星座
    for (const e of table) {
      expect(Math.floor((e.end - 1e-7) / 30)).toBe(e.rashi);
      expect(e.signLord).toBe(RASHI_LORDS[e.rashi]);
    }
    // 被切開的是 Sun 宿的 Rahu 段與 Jupiter 宿的 Moon 段，各三次
    const split = table.filter((e, i) => i > 0 && table[i - 1].sub === e.sub && table[i - 1].nakshatra === e.nakshatra);
    expect(split.map((e) => `${e.starLord}/${e.sub}@${Math.round(e.start)}`)).toEqual([
      "sun/rahu@30",
      "jupiter/moon@90",
      "sun/rahu@150",
      "jupiter/moon@210",
      "sun/rahu@270",
      "jupiter/moon@330",
    ]);
  });

  it("頭尾兩段與通行的 Sub 表一致", () => {
    const table = kpSubTable();
    expect(table[0]).toMatchObject({ number: 1, rashi: 0, signLord: "mars", starLord: "ketu", sub: "ketu" });
    expect(table[0].end).toBeCloseTo(dms(0, 46, 40), 9);
    const last = table[248];
    expect(last).toMatchObject({ number: 249, rashi: 11, signLord: "jupiter", starLord: "mercury", sub: "saturn" });
    expect(last.start).toBeCloseTo(330 + dms(27, 53, 20), 9);
    expect(last.end).toBeCloseTo(360, 9);
  });

  it("表中每一段的中點，用 kpLords 查到的主星與表一致", () => {
    for (const e of kpSubTable()) {
      const k = kpLords((e.start + e.end) / 2);
      expect([k.rashi, k.nakshatra, k.starLord, k.sub]).toEqual([e.rashi, e.nakshatra, e.starLord, e.sub]);
    }
  });
});

describe("Placidus 的適用範圍與宮頭檢查", () => {
  it("極圈以內沒有定義", () => {
    expect(placidusDefined(25, 23.44)).toBe(true);
    expect(placidusDefined(-66.5, 23.44)).toBe(true);
    expect(placidusDefined(66.6, 23.44)).toBe(false);
    expect(placidusDefined(-70, 23.44)).toBe(false);
  });

  it("cuspsInOrder 檢查宮頭是否依序排成一圈", () => {
    expect(cuspsInOrder(Array.from({ length: 12 }, (_, i) => norm360(200 + i * 30)))).toBe(true);
    expect(cuspsInOrder([10, 40, 30, 100, 130, 160, 190, 220, 250, 280, 310, 340])).toBe(false);
    expect(cuspsInOrder([0, 30])).toBe(false);
  });
});

describe("整合：虛構命盤的行星表與宮頭表", () => {
  // 虛構的出生資料
  const BIRTH: BirthInput = {
    localDateTime: "1990-06-15T08:30",
    timePrecision: "exact",
    tzId: "Asia/Taipei",
    latitude: 25.0375,
    longitude: 121.5637,
  };

  let core: Ephemeris;
  let kp: KpEphemeris;
  let chart: ChartFacts;

  beforeAll(async () => {
    core = await createSwissEphemeris();
    kp = await createKpEphemeris();
    chart = computeChart(BIRTH, { ayanamsa: "lahiri", node: "true" }, core);
  });

  it("行星表：上升加九曜，星座與月宿和命盤一致", () => {
    const rows = kpPointRows(chart);
    expect(rows.map((r) => r.id)).toEqual([
      "asc",
      "sun",
      "moon",
      "mercury",
      "venus",
      "mars",
      "jupiter",
      "saturn",
      "rahu",
      "ketu",
    ]);
    for (const g of chart.grahas) {
      const row = rows.find((r) => r.id === g.id)!;
      expect(row.rashi).toBe(g.rashi);
      expect(row.degree).toBeCloseTo(g.degree, 6);
      expect(row.nakshatra).toBe(g.nakshatra.index);
      expect(row.starLord).toBe(g.nakshatra.lord);
      expect(row.signLord).toBe(RASHI_LORDS[g.rashi]);
      expect(row.retrograde).toBe(g.retrograde);
    }
    expect(rows[0].starLord).toBe(chart.lagna!.nakshatra.lord);
  });

  it("Lahiri 歲差與命盤記錄的一致；Krishnamurti 歲差比 Lahiri 小幾角分", () => {
    const jd = chart.meta.julianDay;
    const lahiri = kp.ayanamsa(jd, "lahiri");
    const krishnamurti = kp.ayanamsa(jd, "krishnamurti");
    expect(lahiri).toBeCloseTo(chart.meta.ayanamsaValue, 6);
    expect(lahiri - krishnamurti).toBeGreaterThan(dms(0, 5));
    expect(lahiri - krishnamurti).toBeLessThan(dms(0, 7));
    // 查過別的歲差之後，共用星曆算出來的命盤不受影響
    const again = computeChart(BIRTH, { ayanamsa: "lahiri", node: "true" }, core);
    expect(again.grahas.map((g) => g.longitude)).toEqual(chart.grahas.map((g) => g.longitude));
  });

  it("換用另一種歲差：每一顆星的黃經都平移同一個量", () => {
    const shift = 0.1;
    const base = kpPointRows(chart);
    const moved = kpPointRows(chart, {}, shift);
    for (let i = 0; i < base.length; i++) {
      expect(norm360(moved[i].longitude - base[i].longitude)).toBeCloseTo(shift, 9);
    }
  });

  it("宮頭表：第一宮頭等於命盤的上升，對宮相差 180°，依序排成一圈", () => {
    const jd = chart.meta.julianDay;
    expect(placidusDefined(BIRTH.latitude, kp.obliquity(jd))).toBe(true);
    const houses = kp.placidus(jd, BIRTH.latitude, BIRTH.longitude);
    expect(houses.cusps).toHaveLength(12);
    expect(houses.cusps[0]).toBeCloseTo(houses.ascendant, 9);
    expect(houses.cusps[9]).toBeCloseTo(houses.mc, 9);
    // 與共用星曆算出的上升一致
    expect(angularDistance(houses.ascendant, core.ascendantTropical(jd, BIRTH.latitude, BIRTH.longitude))).toBeLessThan(1e-9);

    const applied = norm360(houses.ascendant - chart.lagna!.longitude);
    // 實際扣除量（含章動）與平均歲差只差章動的量，不到 20 角秒
    expect(Math.abs(applied - chart.meta.ayanamsaValue)).toBeLessThan(20 / 3600);

    const rows = kpCuspRows(houses.cusps, applied);
    expect(rows.map((r) => r.house)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(angularDistance(rows[0].longitude, chart.lagna!.longitude)).toBeLessThan(1e-9);
    expect(cuspsInOrder(rows.map((r) => r.longitude))).toBe(true);
    for (let i = 0; i < 6; i++) {
      expect(angularDistance(rows[i].longitude, rows[i + 6].longitude)).toBeCloseTo(180, 8);
    }
    // 上升與第一宮頭的各層主星相同
    const asc = kpPointRows(chart)[0];
    expect(chain(rows[0])).toEqual(chain(asc));
  });

  it("整張表：三王星排在土星之後，宮頭扣的歲差與行星相同", () => {
    const table = computeKpTable(chart, BIRTH.latitude, BIRTH.longitude, kp);
    expect(table.cuspStatus).toBe("ok");
    expect(table.points.map((r) => r.id)).toEqual([
      "asc",
      "sun",
      "moon",
      "mercury",
      "venus",
      "mars",
      "jupiter",
      "saturn",
      "uranus",
      "neptune",
      "pluto",
      "rahu",
      "ketu",
    ]);
    // 反推出來的扣除量就是算上升時用的那一個
    const asc = core.ascendantTropical(chart.meta.julianDay, BIRTH.latitude, BIRTH.longitude);
    expect(angularDistance(asc - table.ayanamsaApplied, chart.lagna!.longitude)).toBeLessThan(1e-9);
    expect(angularDistance(table.cusps![0].longitude, chart.lagna!.longitude)).toBeLessThan(1e-9);
    // 三王星的恆星黃經 = 回歸黃經減同一個扣除量
    for (const id of ["uranus", "neptune", "pluto"] as const) {
      const row = table.points.find((r) => r.id === id)!;
      const tropical = kp.tropical(chart.meta.julianDay, id);
      expect(angularDistance(row.longitude, tropical.longitude - table.ayanamsaApplied)).toBeLessThan(1e-9);
      expect(row.retrograde).toBe(tropical.speed < 0);
    }
  });

  it("歲差選項：每一種都查得到值，彼此不同；True Lahiri 與 Lahiri 只差一兩角分", () => {
    const jd = chart.meta.julianDay;
    const values = KP_AYANAMSAS.map((id) => kp.ayanamsa(jd, id));
    for (const v of values) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThan(15);
      expect(v).toBeLessThan(32);
    }
    expect(new Set(values.map((v) => v.toFixed(4))).size).toBe(KP_AYANAMSAS.length);
    expect(Math.abs(kp.ayanamsa(jd, "trueCitra") - kp.ayanamsa(jd, "lahiri"))).toBeLessThan(dms(0, 2));
  });

  it("指定 Lahiri 與沿用命盤的歲差，結果相同", () => {
    const same = computeKpTable(chart, BIRTH.latitude, BIRTH.longitude, kp);
    const lahiri = computeKpTable(chart, BIRTH.latitude, BIRTH.longitude, kp, "lahiri");
    expect(same.ayanamsa).toBeNull();
    expect(lahiri.ayanamsa).toBe("lahiri");
    expect(lahiri.ayanamsaApplied).toBeCloseTo(same.ayanamsaApplied, 6);
    for (let i = 0; i < same.points.length; i++) {
      expect(angularDistance(lahiri.points[i].longitude, same.points[i].longitude)).toBeLessThan(1e-6);
    }
  });

  it("換成 Krishnamurti 歲差：星體與宮頭的恆星黃經都增加同一個量，扣除量減少同一個量", () => {
    const jd = chart.meta.julianDay;
    const diff = kp.ayanamsa(jd, "lahiri") - kp.ayanamsa(jd, "krishnamurti");
    const base = computeKpTable(chart, BIRTH.latitude, BIRTH.longitude, kp);
    const moved = computeKpTable(chart, BIRTH.latitude, BIRTH.longitude, kp, "krishnamurti");
    expect(base.ayanamsaApplied - moved.ayanamsaApplied).toBeCloseTo(diff, 9);
    expect(moved.points.map((p) => p.id)).toEqual(base.points.map((p) => p.id));
    for (let i = 0; i < base.points.length; i++) {
      expect(norm360(moved.points[i].longitude - base.points[i].longitude)).toBeCloseTo(diff, 8);
    }
    for (let i = 0; i < 12; i++) {
      expect(norm360(moved.cusps![i].longitude - base.cusps![i].longitude)).toBeCloseTo(diff, 8);
    }
    // 第一宮頭仍然等於上升
    expect(angularDistance(moved.cusps![0].longitude, moved.points[0].longitude)).toBeLessThan(1e-9);
  });

  it("出生時間不明：沒有上升與宮頭，行星照列", () => {
    const unknown = computeChart({ ...BIRTH, timePrecision: "unknown" }, { ayanamsa: "lahiri", node: "true" }, core);
    const table = computeKpTable(unknown, BIRTH.latitude, BIRTH.longitude, kp);
    expect(table.cuspStatus).toBe("no-time");
    expect(table.cusps).toBeNull();
    expect(table.points[0].id).toBe("sun");
    expect(table.points).toHaveLength(12);
  });

  it("極圈以內：Placidus 沒有定義，不給宮頭", () => {
    const polar: BirthInput = { ...BIRTH, tzId: "Europe/Oslo", latitude: 78.22, longitude: 15.65 };
    const polarChart = computeChart(polar, { ayanamsa: "lahiri", node: "true" }, core);
    const table = computeKpTable(polarChart, polar.latitude, polar.longitude, kp);
    expect(table.cuspStatus).toBe("polar");
    expect(table.cusps).toBeNull();
    expect(table.points[0].id).toBe("asc");
  });

  it("主宰歸屬反查：每個對象在每一層剛好歸一顆主星", () => {
    const table = computeKpTable(chart, BIRTH.latitude, BIRTH.longitude, kp);
    for (const level of KP_LEVELS) {
      let count = 0;
      for (const ruler of VIMSHOTTARI_ORDER) {
        const found = kpRulerLookup(ruler, table.points, table.cusps!)[level];
        count += found.length;
        for (const subject of found) {
          const row =
            subject.kind === "point"
              ? table.points.find((p) => p.id === subject.id)!
              : table.cusps!.find((c) => c.house === subject.house)!;
          expect(row[level]).toBe(ruler);
        }
      }
      expect(count).toBe(table.points.length + 12);
    }
    // 上升與第一宮頭同度，永遠一起出現
    const ascStar = table.points[0].starLord;
    const subjects = kpRulerLookup(ascStar, table.points, table.cusps!).starLord;
    expect(subjects).toContainEqual({ kind: "point", id: "asc" });
    expect(subjects).toContainEqual({ kind: "cusp", house: 1 });
  });

  it("快照：行星與宮頭的各層主星", () => {
    const table = computeKpTable(chart, BIRTH.latitude, BIRTH.longitude, kp);
    const line = (label: string, k: KpLords) =>
      `${label} ${k.rashi}:${k.degree.toFixed(3)} ${k.signLord}/${k.starLord}/${k.sub}/${k.prati}/${k.sookshma}/${k.prana}/${k.deha}`;
    const summary = [
      ...table.points.map((r) => line(r.id, r)),
      ...table.cusps!.map((r) => line(`H${r.house}`, r)),
    ];
    expect(summary).toMatchInlineSnapshot(`
      [
        "asc 3:14.756 moon/saturn/rahu/moon/venus/saturn/venus",
        "sun 1:29.945 venus/mars/saturn/jupiter/mars/rahu/moon",
        "moon 10:15.268 saturn/rahu/venus/venus/venus/saturn/mars",
        "mercury 1:11.146 venus/moon/mars/mars/venus/rahu/venus",
        "venus 0:24.487 mars/venus/mercury/venus/mars/venus/jupiter",
        "mars 11:16.969 jupiter/mercury/mercury/ketu/moon/saturn/moon",
        "jupiter 2:22.058 mercury/jupiter/saturn/saturn/rahu/sun/rahu",
        "saturn 9:0.333 saturn/sun/rahu/mercury/jupiter/sun/ketu",
        "uranus 8:14.457 jupiter/venus/venus/rahu/mars/ketu/rahu",
        "neptune 8:20.002 jupiter/venus/rahu/mars/rahu/rahu/jupiter",
        "pluto 6:21.684 venus/jupiter/jupiter/rahu/venus/venus/moon",
        "rahu 9:14.385 saturn/moon/jupiter/saturn/jupiter/mercury/rahu",
        "ketu 3:14.385 moon/saturn/rahu/venus/jupiter/rahu/venus",
        "H1 3:14.756 moon/saturn/rahu/moon/venus/saturn/venus",
        "H2 4:9.684 sun/ketu/saturn/mercury/mercury/sun/saturn",
        "H3 5:8.420 mercury/sun/venus/moon/venus/rahu/mars",
        "H4 6:10.637 venus/rahu/saturn/saturn/moon/moon/jupiter",
        "H5 7:13.721 mars/saturn/rahu/saturn/rahu/sun/mars",
        "H6 8:15.258 jupiter/venus/venus/mercury/moon/mercury/mercury",
        "H7 9:14.756 saturn/moon/jupiter/ketu/mercury/mars/jupiter",
        "H8 10:9.684 saturn/rahu/jupiter/venus/rahu/sun/saturn",
        "H9 11:8.420 jupiter/saturn/venus/venus/mercury/venus/sun",
        "H10 0:10.637 mars/ketu/saturn/moon/saturn/sun/saturn",
        "H11 1:13.721 venus/moon/rahu/moon/mercury/jupiter/venus",
        "H12 2:15.258 mercury/rahu/venus/venus/venus/jupiter/venus",
      ]
    `);
  });
});
