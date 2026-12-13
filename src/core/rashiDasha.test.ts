// SPDX-License-Identifier: AGPL-3.0-only
// 只用虛構的命盤。期望值是照規則用手推出來的，不是從程式的輸出抄回來的。
import { describe, expect, it } from "vitest";
import { DAY_MS, GRAHAS, NAKSHATRA_SPAN } from "./constants";
import { computeDasha, dashaChildren, type RashiDashaPeriod } from "./dashaSystems";
import { narayanaOrder, RASHI_DASHA_IDS, rashiDashaPlan, sreeLagna, type RashiDashaId } from "./rashiDasha";
import type { ChartFacts, GrahaId } from "./types";

const YEAR_DAYS = 360;
const YEAR = YEAR_DAYS * DAY_MS;
const BIRTH = Date.UTC(1990, 4, 15, 0, 30);

const SIGNS = ["Ar", "Ta", "Ge", "Cn", "Le", "Vi", "Li", "Sc", "Sg", "Cp", "Aq", "Pi"];
const names = (rashis: readonly number[]) => rashis.map((r) => SIGNS[r]).join(" ");

type Placement = Partial<Record<GrahaId, string>>;

/** 位置寫成 "Ta 5"：星座與在星座內的度數 */
function longitudeOf(place: string): number {
  const [sign, degree] = place.split(" ");
  return SIGNS.indexOf(sign) * 30 + Number(degree);
}

/** 虛構的命盤：只填星座運會用到的欄位；lagna 傳 null 表示出生時間不明 */
function chart(lagna: string | null, places: Placement): ChartFacts {
  const point = (longitude: number) => ({
    longitude,
    rashi: Math.floor(longitude / 30) % 12,
    degree: longitude % 30,
    nakshatra: { fraction: (longitude / NAKSHATRA_SPAN) % 1 },
  });
  return {
    meta: { utc: BIRTH, dashaYearDays: YEAR_DAYS },
    lagna: lagna === null ? null : point(longitudeOf(lagna)),
    grahas: GRAHAS.map((id) => ({ id, ...point(longitudeOf(places[id] ?? "Ar 0")) })),
  } as unknown as ChartFacts;
}

// 盤 A：Surya 自宮、Chandra 擢升、Mangal 落陷、Budha 在 Kanya、Guru 落陷、Shukra 自宮、Shani 在 Kumbha、Ketu 在 Vrischika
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

const plan = (lagna: string, places: Placement, system: RashiDashaId) => rashiDashaPlan(chart(lagna, places), system, YEAR_DAYS)!;
const subsOf = (lagna: string, places: Placement, system: RashiDashaId, dasha: string) =>
  names(plan(lagna, places, system).spans.find((span) => span.rashi === SIGNS.indexOf(dasha))!.subRashis);

describe("Narayana 主運的順序（P.V.R. Narasimha Rao 書中的順序表）", () => {
  // 每個起運星座三種情形：一般、起運星座有 Shani、起運星座有 Ketu
  const TABLE: [normal: string, saturn: string, ketu: string][] = [
    ["Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi", "Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi", "Ar Pi Aq Cp Sg Sc Li Vi Le Cn Ge Ta"],
    ["Ta Sg Cn Aq Vi Ar Sc Ge Cp Le Pi Li", "Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi Ar", "Ta Li Pi Le Cp Ge Sc Ar Vi Aq Cn Sg"],
    ["Ge Aq Li Vi Ta Cp Sg Le Ar Pi Sc Cn", "Ge Cn Le Vi Li Sc Sg Cp Aq Pi Ar Ta", "Ge Li Aq Pi Cn Sc Sg Ar Le Vi Cp Ta"],
    ["Cn Ge Ta Ar Pi Aq Cp Sg Sc Li Vi Le", "Cn Le Vi Li Sc Sg Cp Aq Pi Ar Ta Ge", "Cn Le Vi Li Sc Sg Cp Aq Pi Ar Ta Ge"],
    ["Le Cp Ge Sc Ar Vi Aq Cn Sg Ta Li Pi", "Le Vi Li Sc Sg Cp Aq Pi Ar Ta Ge Cn", "Le Pi Li Ta Sg Cn Aq Vi Ar Sc Ge Cp"],
    ["Vi Cp Ta Ge Li Aq Pi Cn Sc Sg Ar Le", "Vi Li Sc Sg Cp Aq Pi Ar Ta Ge Cn Le", "Vi Ta Cp Sg Le Ar Pi Sc Cn Ge Aq Li"],
    ["Li Sc Sg Cp Aq Pi Ar Ta Ge Cn Le Vi", "Li Sc Sg Cp Aq Pi Ar Ta Ge Cn Le Vi", "Li Vi Le Cn Ge Ta Ar Pi Aq Cp Sg Sc"],
    ["Sc Ge Cp Le Pi Li Ta Sg Cn Aq Vi Ar", "Sc Sg Cp Aq Pi Ar Ta Ge Cn Le Vi Li", "Sc Ar Vi Aq Cn Sg Ta Li Pi Le Cp Ge"],
    ["Sg Le Ar Pi Sc Cn Ge Aq Li Vi Ta Cp", "Sg Cp Aq Pi Ar Ta Ge Cn Le Vi Li Sc", "Sg Ar Le Vi Cp Ta Ge Li Aq Pi Cn Sc"],
    ["Cp Sg Sc Li Vi Le Cn Ge Ta Ar Pi Aq", "Cp Aq Pi Ar Ta Ge Cn Le Vi Li Sc Sg", "Cp Aq Pi Ar Ta Ge Cn Le Vi Li Sc Sg"],
    ["Aq Cn Sg Ta Li Pi Le Cp Ge Sc Ar Vi", "Aq Pi Ar Ta Ge Cn Le Vi Li Sc Sg Cp", "Aq Vi Ar Sc Ge Cp Le Pi Li Ta Sg Cn"],
    ["Pi Cn Sc Sg Ar Le Vi Cp Ta Ge Li Aq", "Pi Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq", "Pi Sc Cn Ge Aq Li Vi Ta Cp Sg Le Ar"],
  ];

  it("十二個起運星座的三種情形都和表上相同", () => {
    TABLE.forEach(([normal, saturn, ketu], seed) => {
      expect(names(narayanaOrder(seed, false, false)), `${SIGNS[seed]} 一般`).toBe(normal);
      expect(names(narayanaOrder(seed, true, false)), `${SIGNS[seed]} Shani`).toBe(saturn);
      expect(names(narayanaOrder(seed, false, true)), `${SIGNS[seed]} Ketu`).toBe(ketu);
    });
  });
});

describe("各星座的年數與主星", () => {
  it("從星座數到主星所在的星座減一；自宮 12 年；擢升加一、落陷減一", () => {
    const { years, lords } = plan("Ar 10", A, "narayana");
    // Ar：Mangal 在 Cn（順數第 4）落陷 → 3 − 1；Ta：Shukra 在 Li（順數第 6）→ 5；Ge：Budha 在 Vi（順數第 4）擢升 → 3 + 1
    // Cn：Chandra 在 Ta（逆數第 3）擢升 → 2 + 1；Le、Vi、Li：主星在自己的星座 → 12
    // Sc：Ketu 在 Sc 裡 → 改用 Mangal，在 Cn（順數第 9）落陷 → 8 − 1；Sg：Guru 在 Cp（順數第 2）落陷 → 1 − 1
    // Cp：Shani 在 Aq（逆數第 12）→ 11；Aq：Shani 在 Aq 裡 → 改用 Rahu，在 Ta（逆數第 10）→ 9；Pi：Guru 在 Cp（逆數第 3）落陷 → 2 − 1
    expect(years).toEqual([2, 5, 4, 3, 12, 12, 12, 7, 0, 11, 9, 1]);
    expect(lords[7]).toBe("mars");
    expect(lords[10]).toBe("rahu");
  });

  it("兩顆主星都不在那個星座時，取同座的星較多的那一顆", () => {
    // Mangal 獨自在 Cn，Ketu 在 Sg 與 Guru 同座 → Sc 用 Ketu：順數第 2 → 1 年
    const { years, lords } = plan("Ar 10", { ...A, jupiter: "Sg 5", ketu: "Sg 12", rahu: "Ge 12" }, "narayana");
    expect(lords[7]).toBe("ketu");
    expect(years[7]).toBe(1);
  });

  it("兩顆主星都在那個星座裡是 12 年，不算分不出強弱", () => {
    const result = plan("Ar 10", { ...A, mars: "Sc 20" }, "narayana");
    expect(result.years[7]).toBe(12);
    expect(result.lords[7]).toBe("mars");
    expect(result.tiedCoLords).toEqual([]);
  });

  it("兩顆主星在別的同一個星座、其中一顆落陷：取年數較長的那一顆", () => {
    // Mangal 與 Ketu 都在 Cn，前面幾項都相同；Mangal 落陷是 8 − 1 = 7 年，Ketu 是 8 年 → 用 Ketu
    const result = plan("Ar 10", { ...A, ketu: "Cn 5", rahu: "Cp 5" }, "narayana");
    expect(result.lords[7]).toBe("ketu");
    expect(result.years[7]).toBe(8);
    expect(result.tiedCoLords).toEqual([]);
  });

  it("兩顆主星在別的同一個星座、年數也相同時分不出強弱：用原本的主星並註明", () => {
    const places = { ...A, mars: "Ge 20", ketu: "Ge 5", rahu: "Sg 5" };
    const result = plan("Ar 10", places, "narayana");
    expect(result.lords[7]).toBe("mars");
    expect(result.tiedCoLords).toEqual([7]);
    // 指定只用傳統主星時就沒有強弱要比
    const traditional = rashiDashaPlan(chart("Ar 10", places), "narayana", YEAR_DAYS, { coLords: "traditional" })!;
    expect(traditional.tiedCoLords).toEqual([]);
    expect(traditional.lords[10]).toBe("saturn");
    expect(traditional.years[10]).toBe(12);
  });
});

describe("Narayana", () => {
  it("從上升與第七宮較強者起運；兩輪合計 144 年，年數為零的星座跳過", () => {
    // Ar 沒有星、Li 有 Shukra → 從 Li 起；Li 起算的第九個星座 Ge 是奇足星座 → 順行；Li 是啟動星座 → 逐宮排
    const result = plan("Ar 10", A, "narayana");
    expect(result.seed).toBe(6);
    expect(result.forward).toBe(true);
    expect(names(result.order)).toBe("Li Sc Sg Cp Aq Pi Ar Ta Ge Cn Le Vi");
    // 第一輪跳過 0 年的 Sg；第二輪是 12 減第一輪，跳過第一輪已滿 12 年的 Li、Le、Vi
    expect(names(result.spans.map((s) => s.rashi))).toBe("Li Sc Cp Aq Pi Ar Ta Ge Cn Le Vi Sc Sg Cp Aq Pi Ar Ta Ge Cn");
    const lengths = result.spans.map((s) => Math.round((s.end - s.start) / YEAR));
    expect(lengths).toEqual([12, 7, 11, 9, 1, 2, 5, 4, 3, 12, 12, 5, 12, 1, 3, 11, 10, 7, 8, 9]);
    expect(result.spans[0].start).toBe(BIRTH);
    result.spans.forEach((span, i) => {
      if (i > 0) expect(span.start).toBe(result.spans[i - 1].end);
    });
    expect((result.spans[result.spans.length - 1].end - BIRTH) / YEAR).toBeCloseTo(144, 9);
  });

  it("起運星座有 Ketu 時方向相反", () => {
    // 上升 Sc 有 Rahu，第七宮 Ta 有 Chandra、Ketu → 從 Ta 起；Ta 是固定星座，一般情形逆行，有 Ketu 改成順行
    const result = plan("Sc 10", { ...A, rahu: "Sc 12", ketu: "Ta 12" }, "narayana");
    expect(result.seed).toBe(1);
    expect(result.forward).toBe(true);
    expect(names(result.order)).toBe("Ta Li Pi Le Cp Ge Sc Ar Vi Aq Cn Sg");
  });

  it("次運從較強的那個星座的主星所在處起逐宮排，起點是奇數星座順行", () => {
    // Li 主運：Li（Shukra）強於 Ar；Shukra 在 Li（奇數）→ 從 Li 順行
    expect(subsOf("Ar 10", A, "narayana", "Li")).toBe("Li Sc Sg Cp Aq Pi Ar Ta Ge Cn Le Vi");
    // Sc 主運：第七宮 Ta 有兩顆星，強於 Sc；Ta 的主星 Shukra 在 Li → 一樣從 Li 順行
    expect(subsOf("Ar 10", A, "narayana", "Sc")).toBe("Li Sc Sg Cp Aq Pi Ar Ta Ge Cn Le Vi");
    // Cp 主運：Cp 與 Cn 各一顆星、Guru／Budha／主星的計數也相同、都沒有擢升的星；
    // Cp 的主星 Shani 落在奇偶不同的星座 → Cp 較強；Shani 在 Aq（奇數）→ 從 Aq 順行
    expect(subsOf("Ar 10", A, "narayana", "Cp")).toBe("Aq Pi Ar Ta Ge Cn Le Vi Li Sc Sg Cp");
  });

  it("次運：較強的星座有 Ketu 時方向相反，有 Shani 時順行", () => {
    // 書上的例子：Cn 有 Ketu、主星 Chandra 在 Ta（偶數，本來逆行）→ 改成順行
    // Cn 有 Mangal、Ketu 兩顆星，第七宮 Cp 只有 Rahu → Cn 較強
    const ketuInCancer = { ...A, jupiter: "Sg 5", ketu: "Cn 12", rahu: "Cp 12" };
    expect(subsOf("Ar 10", ketuInCancer, "narayana", "Cn")).toBe("Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi Ar");
    // Pi 有 Shani、第七宮 Vi 沒有星 → Pi 較強；主星 Guru 在 Cp（偶數，本來逆行）→ 順行
    const saturnInPisces = { ...A, saturn: "Pi 3", mercury: "Le 10" };
    expect(subsOf("Ar 10", saturnInPisces, "narayana", "Pi")).toBe("Cp Aq Pi Ar Ta Ge Cn Le Vi Li Sc Sg");
    // 沒有例外時照起點的奇偶：Pi 主運在盤 A 裡第七宮 Vi 有 Budha 較強，Budha 在 Vi（偶數）→ 從 Vi 逆行
    expect(subsOf("Ar 10", A, "narayana", "Pi")).toBe("Vi Le Cn Ge Ta Ar Pi Aq Cp Sg Sc Li");
  });

  it("Guru、Budha、主星分開計數：主星就是 Guru 時算兩次", () => {
    // Pi 與 Vi 都沒有星。Guru 在 Ge 看得到兩者；Budha 在 Ar 兩者都看不到。
    // Pi：Guru 一次、主星 Guru 再一次 = 2；Vi：Guru 一次、主星 Budha 零次 = 1 → Pi 較強，從 Guru 所在的 Ge 起
    const places = { ...A, jupiter: "Ge 11", mercury: "Ar 23" };
    expect(subsOf("Ar 10", places, "narayana", "Pi")).toBe("Ge Cn Le Vi Li Sc Sg Cp Aq Pi Ar Ta");
    expect(subsOf("Ar 10", places, "narayana", "Vi")).toBe("Ge Cn Le Vi Li Sc Sg Cp Aq Pi Ar Ta");
  });
});

describe("Lagna Kendradi", () => {
  it("始宮、續宮、果宮；起運星座是奇數星座順行", () => {
    const result = plan("Ar 10", A, "lagnaKendradi");
    expect(result.seed).toBe(6);
    expect(result.forward).toBe(true);
    expect(names(result.order)).toBe("Li Cp Ar Cn Sc Aq Ta Le Sg Pi Ge Vi");
  });

  it("起運星座是偶數星座逆行；有 Ketu 時反過來", () => {
    // 上升 Sc 只有 Ketu，第七宮 Ta 有 Chandra、Rahu → 從 Ta（偶數）逆行
    expect(names(plan("Sc 10", A, "lagnaKendradi").order)).toBe("Ta Aq Sc Le Ar Cp Li Cn Pi Sg Vi Ge");
    // 把 Ketu 換到 Ta → 順行
    const swapped = plan("Sc 10", { ...A, rahu: "Sc 12", ketu: "Ta 12" }, "lagnaKendradi");
    expect(names(swapped.order)).toBe("Ta Le Sc Aq Ge Vi Sg Pi Cn Li Cp Ar");
  });

  it("次運和 Narayana 的排法相同", () => {
    for (const dasha of ["Li", "Sc", "Cp", "Pi"]) {
      expect(subsOf("Ar 10", A, "lagnaKendradi", dasha)).toBe(subsOf("Ar 10", A, "narayana", dasha));
    }
  });
});

describe("Sudasa", () => {
  it("Sree Lagna = 上升點 + 月亮在宿內走過的比例 × 360°", () => {
    // 月亮在 35°：第三宿走了 0.625 → 10° + 225° = 235°
    expect(sreeLagna(chart("Ar 10", A))).toBeCloseTo(235, 9);
    expect(sreeLagna(chart(null, A))).toBeNull();
  });

  it("從 Sree Lagna 的星座起，始宮、續宮、果宮；偶數星座逆行、有 Ketu 反過來", () => {
    // Sree Lagna 在 Sc 25°；Sc 是偶數星座，本來逆行，Sc 有 Ketu → 順行
    const result = plan("Ar 10", A, "sudasa");
    expect(result.seed).toBe(7);
    expect(result.forward).toBe(true);
    expect(names(result.order)).toBe("Sc Aq Ta Le Sg Pi Ge Vi Cp Ar Cn Li");
  });

  it("第一個主運只剩 Sree Lagna 在星座內還沒走完的比例，第二輪用完整的 12 減第一輪", () => {
    const { spans } = plan("Ar 10", A, "sudasa");
    // Sc 是 7 年，Sree Lagna 已走 25°/30°
    expect((spans[0].end - spans[0].start) / YEAR).toBeCloseTo(7, 9);
    expect((BIRTH - spans[0].start) / YEAR).toBeCloseTo((7 * 25) / 30, 9);
    expect(spans[1].rashi).toBe(10);
    const second = spans.filter((s) => s.rashi === 7)[1];
    expect((second.end - second.start) / YEAR).toBeCloseTo(5, 9);
  });

  it("書上的例子：Sree Lagna 在星座內 12°21′ 時，第一個主運剩下 0.5883", () => {
    // 月亮在宿的起點，Sree Lagna 就是上升點
    const { spans } = plan("Ar 12.35", { ...A, moon: "Ar 0" }, "sudasa");
    expect((spans[0].end - BIRTH) / (spans[0].end - spans[0].start)).toBeCloseTo(0.5883, 4);
  });

  it("次運把主運星座當成起運星座再排一次，套用 Shani、Ketu 的例外", () => {
    expect(subsOf("Ar 10", A, "sudasa", "Ta")).toBe("Ta Aq Sc Le Ar Cp Li Cn Pi Sg Vi Ge");
    // Sc 偶數、有 Ketu → 順行；Aq 奇數、有 Shani → 順行
    expect(subsOf("Ar 10", A, "sudasa", "Sc")).toBe("Sc Aq Ta Le Sg Pi Ge Vi Cp Ar Cn Li");
    expect(subsOf("Ar 10", A, "sudasa", "Aq")).toBe("Aq Ta Le Sc Pi Ge Vi Sg Ar Cn Li Cp");
    // Cp 偶數、有 Shani → 順行
    expect(subsOf("Ar 10", { ...A, saturn: "Cp 3" }, "sudasa", "Cp")).toBe("Cp Ar Cn Li Aq Ta Le Sc Pi Ge Vi Sg");
  });
});

describe("Drig", () => {
  it("書上的例子：上升在 Tula", () => {
    // 第九宮 Ge（奇足，順行找）、第十宮 Cn 與第十一宮 Le（偶足，逆行找）
    const result = plan("Li 10", A, "drig");
    expect(names(result.order)).toBe("Ge Vi Sg Pi Cn Ta Aq Sc Le Ar Cp Li");
    expect(result.seed).toBe(2);
  });

  it("帶頭的星座有 Shani 時改成順行", () => {
    // 上升 Ar：第九宮 Sg（奇足）順行；第十宮 Cp（偶足）逆行；第十一宮 Aq（偶足）有 Shani → 順行
    expect(names(plan("Ar 10", A, "drig").order)).toBe("Sg Pi Ge Vi Cp Sc Le Ta Aq Ar Cn Li");
    // Shani 不在 Aq 時 Aq 那一組是逆行
    expect(names(plan("Ar 10", { ...A, saturn: "Pi 3" }, "drig").order)).toBe("Sg Pi Ge Vi Cp Sc Le Ta Aq Li Cn Ar");
  });

  it("年數、次運和 Narayana 相同", () => {
    expect(plan("Ar 10", A, "drig").years).toEqual(plan("Ar 10", A, "narayana").years);
    expect(subsOf("Ar 10", A, "drig", "Cp")).toBe(subsOf("Ar 10", A, "narayana", "Cp"));
  });
});

describe("Chara", () => {
  it("從上升星座起逐宮排；上升起算的第九個星座是奇足星座則順行", () => {
    // Ar 的第九個是 Sg（奇足）→ 順行；Ta 的第九個是 Cp（偶足）→ 逆行
    expect(names(plan("Ar 10", A, "chara").order)).toBe("Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi");
    expect(names(plan("Ta 10", A, "chara").order)).toBe("Ta Ar Pi Aq Cp Sg Sc Li Vi Le Cn Ge");
  });

  it("次運從主運星座與第七宮較強者起，依啟動、固定、變動三種排法，奇數星座順行", () => {
    // Ar 主運：第七宮 Li 有 Shukra 較強；啟動、奇數 → 順行逐宮
    expect(subsOf("Ar 10", A, "chara", "Ar")).toBe("Li Sc Sg Cp Aq Pi Ar Ta Ge Cn Le Vi");
    // Ta 主運：Ta 有兩顆星；固定、偶數 → 逆行每隔六個
    expect(subsOf("Ar 10", A, "chara", "Ta")).toBe("Ta Sg Cn Aq Vi Ar Sc Ge Cp Le Pi Li");
    // Ge 主運：Ge 與 Sg 都沒有星；Budha 在 Vi 看得到兩者，Ge 的主星就是 Budha 再算一次 → Ge 較強；變動、奇數 → 順行
    expect(subsOf("Ar 10", A, "chara", "Ge")).toBe("Ge Vi Sg Pi Li Cp Ar Cn Aq Ta Le Sc");
    // Vi 主運：Vi 有 Budha；變動、偶數 → 逆行
    expect(subsOf("Ar 10", A, "chara", "Vi")).toBe("Vi Ge Pi Sg Ta Aq Sc Le Cp Li Cn Ar");
  });

  it("次運不套用 Shani、Ketu 的例外", () => {
    // Sc 主運：Ta 較強；即使把 Shani 放進 Ta，偶數星座照樣逆行
    expect(subsOf("Ar 10", { ...A, saturn: "Ta 20" }, "chara", "Sc")).toBe("Ta Sg Cn Aq Vi Ar Sc Ge Cp Le Pi Li");
  });
});

describe("接進 computeDasha", () => {
  const facts = chart("Ar 10", A);

  it("主運帶十二個等長、首尾相接的次運，次運沒有下一層", () => {
    for (const system of RASHI_DASHA_IDS) {
      const result = computeDasha(facts, system, "moon", YEAR_DAYS, 4)!;
      if (result.lordKind !== "rashi") throw new Error("預期是星座運");
      const expected = rashiDashaPlan(facts, system, YEAR_DAYS)!;
      expect(result.periods.map((p) => p.lord), system).toEqual(expected.spans.map((s) => s.rashi));
      result.periods.forEach((main, i) => {
        expect(main.level).toBe(1);
        expect(main.children.map((c) => c.lord)).toEqual(expected.spans[i].subRashis);
        expect(main.children[0].start).toBe(main.start);
        expect(main.children[11].end).toBe(main.end);
        main.children.forEach((sub, k) => {
          expect(sub.level).toBe(2);
          expect(sub.children).toEqual([]);
          expect(sub.end - sub.start).toBeCloseTo((main.end - main.start) / 12, 3);
          if (k > 0) expect(sub.start).toBe(main.children[k - 1].end);
          expect(dashaChildren(result, sub)).toEqual([]);
        });
      });
    }
  });

  it("只算主運時，dashaChildren 展開的次運和一次算兩層相同", () => {
    for (const system of RASHI_DASHA_IDS) {
      const one = computeDasha(facts, system, "moon", YEAR_DAYS, 1)!;
      const two = computeDasha(facts, system, "moon", YEAR_DAYS, 2)!;
      (one.periods as RashiDashaPeriod[]).forEach((main, i) => {
        expect(main.children).toEqual([]);
        expect(dashaChildren(one, main), system).toEqual((two.periods as RashiDashaPeriod[])[i].children);
      });
    }
  });

  it("不看起點；出生時間不明時排不出來", () => {
    for (const system of RASHI_DASHA_IDS) {
      const byMoon = computeDasha(facts, system, "moon", YEAR_DAYS, 2)!;
      const bySaturn = computeDasha(facts, system, "saturn", YEAR_DAYS, 2)!;
      expect(bySaturn.periods, system).toEqual(byMoon.periods);
      expect(computeDasha(chart(null, A), system, "moon", YEAR_DAYS, 2), system).toBeNull();
    }
  });

  it("一年的天數照傳入的值", () => {
    const sidereal = computeDasha(facts, "narayana", "moon", 365.256364, 1)!;
    const first = sidereal.periods[0];
    expect((first.end - first.start) / DAY_MS).toBeCloseTo(12 * 365.256364, 6);
  });

  it("兩顆主星分不出強弱時，結果帶著註記", () => {
    const places = { ...A, mars: "Ge 20", ketu: "Ge 5", rahu: "Sg 5" };
    const tied = computeDasha(chart("Ar 10", places), "chara", "moon", YEAR_DAYS, 1)!;
    expect(tied.lordKind === "rashi" && tied.tiedCoLords).toEqual([7]);
    const clear = computeDasha(facts, "chara", "moon", YEAR_DAYS, 1)!;
    expect(clear.lordKind === "rashi" && clear.tiedCoLords).toEqual([]);
  });
});
