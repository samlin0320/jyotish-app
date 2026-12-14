// SPDX-License-Identifier: AGPL-3.0-only
// 星座運細部選項的測試。只用虛構的命盤；期望值是照規則用手推出來的，不是從程式的輸出抄回來的。
import { describe, expect, it } from "vitest";
import { DAY_MS, GRAHAS, NAKSHATRA_SPAN } from "./constants";
import { computeDasha } from "./dashaSystems";
import { rashiDashaPlan, type RashiDashaId } from "./rashiDasha";
import {
  DEFAULT_RASHI_DASHA_OPTIONS,
  RASHI_DASHA_OPTION_FIELDS,
  rashiDashaFieldsFor,
  validRashiDashaOptions,
  type RashiDashaOptions,
} from "./rashiDashaOptions";
import type { ChartFacts, GrahaId } from "./types";

const YEAR_DAYS = 360;
const YEAR = YEAR_DAYS * DAY_MS;
const BIRTH = Date.UTC(1990, 4, 15, 0, 30);

const SIGNS = ["Ar", "Ta", "Ge", "Cn", "Le", "Vi", "Li", "Sc", "Sg", "Cp", "Aq", "Pi"];
const names = (rashis: readonly number[]) => rashis.map((r) => SIGNS[r]).join(" ");

type Placement = Partial<Record<GrahaId, string>>;
type Options = Partial<RashiDashaOptions>;

/** 位置寫成 "Ta 5"：星座與在星座內的度數 */
function longitudeOf(place: string): number {
  const [sign, degree] = place.split(" ");
  return SIGNS.indexOf(sign) * 30 + Number(degree);
}

/** 虛構的命盤：只填星座運會用到的欄位 */
function chart(lagna: string, places: Placement): ChartFacts {
  const point = (longitude: number) => ({
    longitude,
    rashi: Math.floor(longitude / 30) % 12,
    degree: longitude % 30,
    nakshatra: { fraction: (longitude / NAKSHATRA_SPAN) % 1 },
  });
  return {
    meta: { utc: BIRTH, dashaYearDays: YEAR_DAYS },
    lagna: point(longitudeOf(lagna)),
    grahas: GRAHAS.map((id) => ({ id, ...point(longitudeOf(places[id] ?? "Ar 0")) })),
  } as unknown as ChartFacts;
}

// 盤 A：Surya 自宮、Chandra 擢升、Mangal 落陷、Budha 擢升、Guru 落陷、Shukra 自宮、Shani 自宮、Ketu 在 Vrischika。
// Sree Lagna 在 Sc 25°（上升 Ar 10° 時）。
const A: Placement = {
  sun: "Le 10",
  moon: "Ta 5",
  mars: "Cn 20",
  mercury: "Vi 10",
  jupiter: "Cp 5",
  venus: "Li 20",
  saturn: "Aq 3",
  rahu: "Ta 12",
  ketu: "Sc 12",
};

const plan = (lagna: string, places: Placement, system: RashiDashaId, options: Options = {}) =>
  rashiDashaPlan(chart(lagna, places), system, YEAR_DAYS, options)!;
const subsOf = (lagna: string, places: Placement, system: RashiDashaId, dasha: string, options: Options = {}) =>
  names(plan(lagna, places, system, options).spans.find((span) => span.rashi === SIGNS.indexOf(dasha))!.subRashis);
const totalYears = (spans: readonly { start: number; end: number }[]) =>
  spans.reduce((sum, span) => sum + (span.end - span.start) / YEAR, 0);

describe("選項的預設值與檢查", () => {
  it("每個欄位的第一個選項就是預設值", () => {
    for (const field of RASHI_DASHA_OPTION_FIELDS) {
      expect(field.choices[0].value, field.key).toBe(DEFAULT_RASHI_DASHA_OPTIONS[field.key]);
    }
    expect(RASHI_DASHA_OPTION_FIELDS.map((field) => field.key).sort()).toEqual(Object.keys(DEFAULT_RASHI_DASHA_OPTIONS).sort());
  });

  it("不是物件的值整個換成預設值", () => {
    for (const bad of [undefined, null, "chara", 3, true]) {
      expect(validRashiDashaOptions(bad)).toEqual(DEFAULT_RASHI_DASHA_OPTIONS);
    }
  });

  it("認得的值留下來，不認得的值與缺的欄位補成預設值，多出來的欄位丟掉", () => {
    const stored = { charaSchool: "knRao", dignityYears: false, coLords: "strongest", drigGrouping: 2, extra: "x" };
    expect(validRashiDashaOptions(stored)).toEqual({ ...DEFAULT_RASHI_DASHA_OPTIONS, charaSchool: "knRao", dignityYears: false });
  });

  it("欄位給 undefined 等於沒給，不會把預設開著的選項關掉", () => {
    const blank = { dignityYears: undefined, directionExceptions: undefined, coLords: undefined };
    expect(validRashiDashaOptions(blank)).toEqual(DEFAULT_RASHI_DASHA_OPTIONS);
    expect(plan("Ar 10", A, "sudasa", blank)).toEqual(plan("Ar 10", A, "sudasa"));
  });

  it("壞資料換回的預設值是新物件，改它不會動到共用的預設值", () => {
    expect(validRashiDashaOptions(null)).not.toBe(DEFAULT_RASHI_DASHA_OPTIONS);
  });

  it("布林選項不接受字串", () => {
    expect(validRashiDashaOptions({ directionExceptions: "false" }).directionExceptions).toBe(true);
  });

  it("各體系只列出用得到的欄位", () => {
    const keys = (system: RashiDashaId, options: Options = {}) =>
      rashiDashaFieldsFor(system, { ...DEFAULT_RASHI_DASHA_OPTIONS, ...options }).map((field) => field.key);
    expect(keys("narayana")).toEqual(["coLords", "dignityYears", "directionExceptions"]);
    expect(keys("sudasa")).toEqual(["sudasaStart", "coLords", "dignityYears", "directionExceptions"]);
    expect(keys("sudasa", { sudasaStart: "kendraStrength" })).toContain("sudasaSubOrder");
    expect(keys("lagnaKendradi")).toContain("kendradiReference");
    expect(keys("drig", { drigGrouping: "parasara" })).toEqual(["drigGrouping", "coLords"]);
    expect(keys("chara")).toEqual(["charaSchool", "coLords", "dignityYears"]);
    expect(keys("chara", { charaSchool: "knRao" })).toEqual(["charaSchool", "coLords"]);
    expect(keys("chara", { charaSchool: "rangacharya" })).toEqual(["charaSchool", "rangacharyaGender"]);
  });
});

describe("擢升、落陷不調整年數", () => {
  it("年數只看從星座數到主星所在的星座", () => {
    // 預設是 [2, 5, 4, 3, 12, 12, 12, 7, 0, 11, 9, 1]；不調整時落陷的不減（Ar、Sc、Sg、Pi）、擢升的不加（Ge、Cn）
    const { years, spans } = plan("Ar 10", A, "narayana", { dignityYears: false });
    expect(years).toEqual([3, 5, 3, 2, 12, 12, 12, 8, 1, 11, 9, 2]);
    // 第一輪 80 年、第二輪 64 年
    expect(totalYears(spans)).toBeCloseTo(144, 9);
  });
});

describe("不套用 Shani、Ketu 的例外", () => {
  it("Sudasa：起運星座有 Ketu 也照偶數星座逆行", () => {
    // 預設是 Sc 有 Ketu → 順行；不套用時 Sc 是偶數星座 → 逆行
    const result = plan("Ar 10", A, "sudasa", { directionExceptions: false });
    expect(result.forward).toBe(false);
    expect(names(result.order)).toBe("Sc Le Ta Aq Li Cn Ar Cp Vi Ge Pi Sg");
    expect(subsOf("Ar 10", A, "sudasa", "Sc", { directionExceptions: false })).toBe("Sc Le Ta Aq Li Cn Ar Cp Vi Ge Pi Sg");
  });

  it("Drig：帶頭的星座有 Shani 也照偶足星座逆行", () => {
    // 第十一宮 Aq 有 Shani：預設那一組是 Aq Ar Cn Li，不套用時是 Aq Li Cn Ar
    expect(names(plan("Ar 10", A, "drig", { directionExceptions: false }).order)).toBe("Sg Pi Ge Vi Cp Sc Le Ta Aq Li Cn Ar");
  });

  it("Lagna Kendradi：起運星座有 Ketu 也照偶數星座逆行", () => {
    // 上升 Sc、第七宮 Ta 較強；把 Ketu 放進 Ta：預設順行，不套用時逆行
    const places = { ...A, rahu: "Sc 12", ketu: "Ta 12" };
    expect(names(plan("Sc 10", places, "lagnaKendradi", { directionExceptions: false }).order)).toBe(
      "Ta Aq Sc Le Ar Cp Li Cn Pi Sg Vi Ge",
    );
  });
});

describe("Sudasa 依三組強弱起運", () => {
  const strength: Options = { sudasaStart: "kendraStrength" };

  it("始宮、續宮、果宮三組各從最強的星座起，依起運的方向每隔三個星座排", () => {
    // Sree Lagna 在 Sc（偶數、有 Ketu → 順行）。從 Sc 順數分組：
    //   始宮 Sc、Aq、Ta、Le：Ta 有兩顆星最強 → Ta Le Sc Aq
    //   續宮 Sg、Pi、Ge、Vi：只有 Vi 有星 → Vi Sg Pi Ge
    //   果宮 Cp、Ar、Cn、Li：Cp、Cn、Li 各一顆星，Guru／Budha／主星的同座與相位也各一，都沒有擢升的星；
    //     Cp（偶數）的主星 Shani 在奇數星座、Cn 與 Li 的主星所在星座和自己奇偶相同 → Cp 最強 → Cp Ar Cn Li
    const result = plan("Ar 10", A, "sudasa", strength);
    expect(names(result.order)).toBe("Ta Le Sc Aq Vi Sg Pi Ge Cp Ar Cn Li");
    expect(result.seed).toBe(1);
    expect(result.seedBasis).toBe("strongestKendra");
    expect(result.forward).toBe(true);
  });

  it("第一段照 Sree Lagna 在星座內走過的比例扣掉，扣掉的部分補在第二輪的同一個星座", () => {
    const { spans } = plan("Ar 10", A, "sudasa", strength);
    // Ta 是 5 年，Sree Lagna 已走 25°/30°
    expect(spans[0].rashi).toBe(1);
    expect((BIRTH - spans[0].start) / YEAR).toBeCloseTo((5 * 25) / 30, 9);
    const second = spans.filter((span) => span.rashi === 1)[1];
    expect((second.end - second.start) / YEAR).toBeCloseTo(7 + (5 * 25) / 30, 9);
    // 其他星座的第二輪照樣是 12 減第一輪：Aq 第一輪 9 年
    const aquarius = spans.filter((span) => span.rashi === 10)[1];
    expect((aquarius.end - aquarius.start) / YEAR).toBeCloseTo(3, 9);
  });

  it("起運的星座年數是零時跳過，起運餘額扣在下一個有年數的主運上，並補回它的第二輪", () => {
    // 這種情況沒有畫面可以對照，這裡只固定目前的做法。
    // 月亮在 Sg 5°（宿內走了 0.375）→ Sree Lagna = Le 5° + 135° = Sg 20°，方向看 Sg（奇數）→ 順行。
    // 始宮組 Sg、Pi、Ge、Vi：Sg 有 Surya、Chandra 兩顆星最強 → Sg Pi Ge Vi。
    // Sg 的主星 Guru 在 Cp（順數第 2）落陷 → 1 − 1 = 0 年，跳過；Pi 逆數到 Cp 是第 3 → 2 − 1 = 1 年。
    const places = { ...A, sun: "Sg 10", moon: "Sg 5" };
    const result = plan("Le 5", places, "sudasa", strength);
    expect(names(result.order.slice(0, 4))).toBe("Sg Pi Ge Vi");
    expect(result.years[8]).toBe(0);
    const { spans } = result;
    expect(spans[0].rashi).toBe(11);
    expect((spans[0].end - spans[0].start) / YEAR).toBeCloseTo(1, 9);
    expect((BIRTH - spans[0].start) / YEAR).toBeCloseTo(20 / 30, 9);
    const pisces = spans.filter((span) => span.rashi === 11)[1];
    expect((pisces.end - pisces.start) / YEAR).toBeCloseTo(11 + 20 / 30, 9);
    // Sg 第一輪沒有排，第二輪是完整的 12 年
    const sagittarius = spans.filter((span) => span.rashi === 8);
    expect(sagittarius).toHaveLength(1);
    expect((sagittarius[0].end - sagittarius[0].start) / YEAR).toBeCloseTo(12, 9);
  });

  it("次運預設和 Narayana 的排法相同", () => {
    for (const dasha of ["Ta", "Sc", "Cp", "Li"]) {
      expect(subsOf("Ar 10", A, "sudasa", dasha, strength)).toBe(subsOf("Ar 10", A, "narayana", dasha));
    }
  });

  it("次運：主運星座起，始宮、續宮、果宮", () => {
    const options: Options = { ...strength, sudasaSubOrder: "dashaKendradi" };
    expect(subsOf("Ar 10", A, "sudasa", "Sc", options)).toBe("Sc Aq Ta Le Sg Pi Ge Vi Cp Ar Cn Li");
    expect(subsOf("Ar 10", A, "sudasa", "Ta", options)).toBe("Ta Aq Sc Le Ar Cp Li Cn Pi Sg Vi Ge");
  });

  it("次運：主運星座起逐宮排，偶數星座逆行、有 Ketu 反過來", () => {
    const options: Options = { ...strength, sudasaSubOrder: "dashaRegular" };
    expect(subsOf("Ar 10", A, "sudasa", "Sc", options)).toBe("Sc Sg Cp Aq Pi Ar Ta Ge Cn Le Vi Li");
    expect(subsOf("Ar 10", A, "sudasa", "Ta", options)).toBe("Ta Ar Pi Aq Cp Sg Sc Li Vi Le Cn Ge");
  });

  it("次運：主運星座與對宮較強者起，始宮、續宮、果宮", () => {
    const options: Options = { ...strength, sudasaSubOrder: "strongerKendradi" };
    // Sc 主運：對宮 Ta 有兩顆星較強，偶數 → 逆行
    expect(subsOf("Ar 10", A, "sudasa", "Sc", options)).toBe("Ta Aq Sc Le Ar Cp Li Cn Pi Sg Vi Ge");
    // Ar 主運：對宮 Li 有 Shukra 較強，奇數 → 順行
    expect(subsOf("Ar 10", A, "sudasa", "Ar", options)).toBe("Li Cp Ar Cn Sc Aq Ta Le Sg Pi Ge Vi");
  });

  it("從 Sree Lagna 起運時不看次運的選項", () => {
    expect(subsOf("Ar 10", A, "sudasa", "Sc", { sudasaSubOrder: "dashaRegular" })).toBe(subsOf("Ar 10", A, "sudasa", "Sc"));
  });
});

describe("Lagna Kendradi 的順逆改看上升星座", () => {
  it("起運星座是上升星座或它的對宮，奇偶相同，結果和預設一樣", () => {
    for (const lagna of ["Ar 10", "Sc 10", "Ge 10", "Cp 10"]) {
      const byLagna = plan(lagna, A, "lagnaKendradi", { kendradiReference: "lagna" });
      const bySeed = plan(lagna, A, "lagnaKendradi");
      expect(names(byLagna.order), lagna).toBe(names(bySeed.order));
      expect(byLagna.forward, lagna).toBe(bySeed.forward);
    }
  });
});

describe("Drig 的 Parasara 排法", () => {
  const parasara: Options = { drigGrouping: "parasara" };

  it("每組往最近的被相位星座排：固定星座與奇數的變動星座順行，啟動星座與偶數的變動星座逆行", () => {
    // 上升 Li：第九宮 Ge（變動、奇數）順行；第十宮 Cn（啟動）逆行；第十一宮 Le（固定）順行
    expect(names(plan("Li 10", A, "drig", parasara).order)).toBe("Ge Vi Sg Pi Cn Ta Aq Sc Le Li Cp Ar");
    // 上升 Cn：第九宮 Pi（變動、偶數）逆行；第十宮 Ar（啟動）逆行；第十一宮 Ta（固定）順行
    expect(names(plan("Cn 10", A, "drig", parasara).order)).toBe("Pi Sg Vi Ge Ar Aq Sc Le Ta Cn Li Cp");
  });

  it("不套用 Shani、Ketu 的例外", () => {
    // 第十宮 Ar 有 Shani 也照啟動星座逆行
    expect(names(plan("Cn 10", { ...A, saturn: "Ar 3" }, "drig", parasara).order)).toBe("Pi Sg Vi Ge Ar Aq Sc Le Ta Cn Li Cp");
  });

  it("年數固定是啟動 7、固定 8、變動 9 年，只排一輪", () => {
    const result = plan("Li 10", A, "drig", parasara);
    expect(result.years).toEqual([7, 8, 9, 7, 8, 9, 7, 8, 9, 7, 8, 9]);
    expect(result.cycles).toBe(1);
    expect(result.spans).toHaveLength(12);
    expect(totalYears(result.spans)).toBeCloseTo(96, 9);
  });

  it("次運和 Chara 的排法相同", () => {
    for (const dasha of ["Ar", "Ta", "Ge", "Vi"]) {
      expect(subsOf("Li 10", A, "drig", dasha, parasara)).toBe(subsOf("Ar 10", A, "chara", dasha));
    }
  });
});

describe("Chara 的 K. N. Rao 流派", () => {
  const knRao: Options = { charaSchool: "knRao" };

  it("主運的順序和預設相同，年數不做擢升落陷的加減，只排一輪", () => {
    const result = plan("Ar 10", A, "chara", knRao);
    expect(names(result.order)).toBe("Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi");
    expect(result.years).toEqual([3, 5, 3, 2, 12, 12, 12, 8, 1, 11, 9, 2]);
    expect(result.cycles).toBe(1);
    expect(result.spans).toHaveLength(12);
    expect(totalYears(result.spans)).toBeCloseTo(80, 9);
  });

  it("次運從下一個星座起逐宮排、主運星座排最後；主運星座起算的第九個星座是奇足星座則順行", () => {
    // Ar 的第九個是 Sg（奇足）→ 順行
    expect(subsOf("Ar 10", A, "chara", "Ar", knRao)).toBe("Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi Ar");
    // Ta 的第九個是 Cp、Cn 的第九個是 Pi（都是偶足）→ 逆行
    expect(subsOf("Ar 10", A, "chara", "Ta", knRao)).toBe("Ar Pi Aq Cp Sg Sc Li Vi Le Cn Ge Ta");
    expect(subsOf("Ar 10", A, "chara", "Cn", knRao)).toBe("Ge Ta Ar Pi Aq Cp Sg Sc Li Vi Le Cn");
  });
});

describe("Chara 的 Rangacharya 流派", () => {
  const male: Options = { charaSchool: "rangacharya", rangacharyaGender: "male" };
  const female: Options = { charaSchool: "rangacharya", rangacharyaGender: "female" };

  it("男從上升星座起；上升是奇數星座順行；起運星座是啟動星座逐宮排、固定星座每隔六個", () => {
    const aries = plan("Ar 10", A, "chara", male);
    expect(names(aries.order)).toBe("Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi");
    expect(aries.seedBasis).toBe("lagna");
    // 上升 Ta：偶數 → 逆行；固定 → 每隔六個
    expect(names(plan("Ta 10", A, "chara", male).order)).toBe("Ta Sg Cn Aq Vi Ar Sc Ge Cp Le Pi Li");
  });

  it("女從依順逆方向數的第四個星座起", () => {
    // 上升 Ar 順行 → 第四個是 Cn
    const aries = plan("Ar 10", A, "chara", female);
    expect(names(aries.order)).toBe("Cn Le Vi Li Sc Sg Cp Aq Pi Ar Ta Ge");
    expect(aries.seedBasis).toBe("fourthFromLagna");
    // 上升 Ta 逆行 → 往回數第四個是 Aq（固定）→ 每隔六個
    expect(names(plan("Ta 10", A, "chara", female).order)).toBe("Aq Vi Ar Sc Ge Cp Le Pi Li Ta Sg Cn");
  });

  it("男的年數：從主星所在的星座數到這個星座，頭尾都算；主星在奇數星座順數、偶數星座逆數", () => {
    // Ar：Mangal 在 Cn（偶數）逆數 Cn Ge Ta Ar → 4；Ta：Shukra 在 Li（奇數）順數到 Ta → 8；Ge：Budha 在 Vi 逆數 → 4
    // Cn：Chandra 在 Ta（偶數）逆數到 Cn → 11；Sc：只用 Mangal，Cn 逆數到 Sc → 9；Sg：Guru 在 Cp 逆數 → 2
    // Cp：Shani 在 Aq（奇數）順數到 Cp → 12；Pi：Guru 在 Cp 逆數到 Pi → 11；主星在自己的星座 12 年
    const result = plan("Ar 10", A, "chara", male);
    expect(result.years).toEqual([4, 8, 4, 11, 12, 12, 12, 9, 2, 12, 12, 11]);
    expect(result.lords[7]).toBe("mars");
    expect(result.lords[10]).toBe("saturn");
  });

  it("女的年數：從這個星座數到主星所在的星座減一；偶數星座順數、奇數星座逆數", () => {
    // Ar（奇）逆數到 Cn → 9；Ta（偶）順數到 Li → 5；Ge（奇）逆數到 Vi → 9；Cn（偶）順數到 Ta → 10
    // Sc（偶）順數到 Cn → 8；Sg（奇）逆數到 Cp → 11；Cp（偶）順數到 Aq → 1；Pi（偶）順數到 Cp → 10
    expect(plan("Ar 10", A, "chara", female).years).toEqual([9, 5, 9, 10, 12, 12, 12, 8, 11, 1, 12, 10]);
  });

  it("女：主星在第七個星座是 10 年；男照數是 7 年", () => {
    const places = { ...A, mars: "Li 5" };
    expect(plan("Ar 10", places, "chara", female).years[0]).toBe(10);
    expect(plan("Ar 10", places, "chara", male).years[0]).toBe(7);
  });

  it("排兩輪，第二輪是 12 減第一輪，年數為零的跳過", () => {
    const { spans, cycles } = plan("Ar 10", A, "chara", male);
    expect(cycles).toBe(2);
    // 第一輪 109 年、十二段；第二輪 12 年的五個星座跳過，剩 8 + 4 + 8 + 1 + 3 + 10 + 1 = 35 年、七段
    expect(spans).toHaveLength(19);
    expect(totalYears(spans)).toBeCloseTo(144, 9);
  });

  it("次運從主運星座起：啟動逐宮、固定每隔六個、變動依三方排；奇數星座順行，男女相同", () => {
    for (const options of [male, female]) {
      expect(subsOf("Ar 10", A, "chara", "Cn", options)).toBe("Cn Ge Ta Ar Pi Aq Cp Sg Sc Li Vi Le");
      expect(subsOf("Ar 10", A, "chara", "Ta", options)).toBe("Ta Sg Cn Aq Vi Ar Sc Ge Cp Le Pi Li");
      expect(subsOf("Ar 10", A, "chara", "Ge", options)).toBe("Ge Li Aq Cn Sc Pi Le Sg Ar Vi Cp Ta");
      expect(subsOf("Ar 10", A, "chara", "Pi", options)).toBe("Pi Sc Cn Aq Li Ge Cp Vi Ta Sg Le Ar");
    }
  });
});

describe("判定依據", () => {
  it("記下 Vrischika、Kumbha 的主星是哪一項比出來的", () => {
    // 盤 A：Ketu 在 Sc 裡 → 用另一顆；Shani 在 Aq 裡 → 用另一顆
    const result = plan("Ar 10", A, "narayana");
    expect(result.lordReasons[7]).toBe("otherInSign");
    expect(result.lordReasons[10]).toBe("otherInSign");
    expect(result.lordReasons[0]).toBe("single");
    // Mangal 獨自在 Cn，Ketu 在 Sg 與 Guru 同座
    const crowded = plan("Ar 10", { ...A, jupiter: "Sg 5", ketu: "Sg 12", rahu: "Ge 12" }, "narayana");
    expect(crowded.lordReasons[7]).toBe("occupants");
    const traditional = plan("Ar 10", A, "narayana", { coLords: "traditional" });
    expect(traditional.lordReasons[7]).toBe("traditional");
    expect(traditional.lordReasons[10]).toBe("traditional");
  });

  it("各體系起運的依據", () => {
    expect(plan("Ar 10", A, "narayana").seedBasis).toBe("strongerOfLagnaSeventh");
    expect(plan("Ar 10", A, "lagnaKendradi").seedBasis).toBe("strongerOfLagnaSeventh");
    expect(plan("Ar 10", A, "sudasa").seedBasis).toBe("sreeLagna");
    expect(plan("Ar 10", A, "drig").seedBasis).toBe("ninthHouse");
    expect(plan("Ar 10", A, "chara").seedBasis).toBe("lagna");
  });
});

describe("接進 computeDasha", () => {
  it("不給選項時和預設值相同", () => {
    const facts = chart("Ar 10", A);
    for (const system of ["narayana", "sudasa", "lagnaKendradi", "drig", "chara"] as const) {
      const implicit = computeDasha(facts, system, "moon", YEAR_DAYS, 2);
      const explicit = computeDasha(facts, system, "moon", YEAR_DAYS, 2, DEFAULT_RASHI_DASHA_OPTIONS);
      expect(implicit, system).toEqual(explicit);
    }
  });

  it("選項會改變排出來的主運，結果帶著判定依據", () => {
    const facts = chart("Ar 10", A);
    const result = computeDasha(facts, "chara", "moon", YEAR_DAYS, 2, { charaSchool: "knRao" })!;
    expect(result.periods).toHaveLength(12);
    expect(result.lordKind === "rashi" ? result.basis : undefined).toMatchObject({ seed: 0, forward: true, seedBasis: "lagna", cycles: 1 });
  });

  it("行星運不看星座運的選項", () => {
    const facts = chart("Ar 10", A);
    const plain = computeDasha(facts, "vimshottari", "moon", YEAR_DAYS, 2);
    expect(computeDasha(facts, "vimshottari", "moon", YEAR_DAYS, 2, { charaSchool: "knRao" })).toEqual(plain);
  });
});
