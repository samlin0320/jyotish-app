// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { dignityOf } from "./chart";
import { GRAHAS } from "./constants";
import type { GrahaId, GrahaPosition } from "./types";
import { applyCombustionRule, evaluateYogas, YOGA_META, YOGA_RULE_COUNT, YOGA_RULE_IDS } from "./yoga";
import { nakshatraOf, navamsaRashiOf } from "./zodiac";

type Places = Partial<Record<GrahaId, [number, number]>>;

/** 以「星座序號 + 度數」組出測試用的九曜位置 */
function positions(lagnaRashi: number | null, places: Places): GrahaPosition[] {
  // 未指定的星體放在不會觸發規則的預設位置
  const defaults: Record<GrahaId, [number, number]> = {
    sun: [2, 5],
    moon: [8, 5],
    mars: [2, 20],
    mercury: [3, 5],
    jupiter: [5, 5],
    venus: [0, 5],
    saturn: [4, 5],
    rahu: [1, 5],
    ketu: [7, 5],
  };
  const all = { ...defaults, ...places };
  const sun = all.sun[0] * 30 + all.sun[1];
  return GRAHAS.map((id) => {
    const [rashi, degree] = all[id];
    const longitude = rashi * 30 + degree;
    return {
      id,
      longitude,
      rashi,
      degree,
      house: lagnaRashi === null ? null : ((rashi - lagnaRashi + 12) % 12) + 1,
      speed: 1,
      retrograde: false,
      combust: id !== "sun" && id !== "rahu" && id !== "ketu" && Math.abs(longitude - sun) < 8,
      dignity: dignityOf(id, rashi, degree),
      nakshatra: nakshatraOf(longitude),
      navamsaRashi: navamsaRashiOf(longitude),
      vargottama: false,
    };
  });
}

/** 以「星座序號 + 度數」組出一張測試用的盤，回傳「規則代號 → 結果」 */
function chart(lagnaRashi: number | null, places: Places) {
  const results = evaluateYogas({ lagnaRashi, grahas: positions(lagnaRashi, places) });
  return Object.fromEntries(results.map((r) => [r.rule, r]));
}

/** 把七曜依序放進指定的星座（每顆 5°） */
function sevenIn(rashis: number[]): Places {
  const ids: GrahaId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];
  return Object.fromEntries(ids.map((id, i) => [id, [rashis[i % rashis.length], 5]])) as Places;
}

describe("Yoga 規則", () => {
  it("規則數量", () => {
    expect(YOGA_RULE_COUNT).toBe(51);
  });

  it("每條規則都有分類與出處，順序與執行順序一致", () => {
    const ran = evaluateYogas({ lagnaRashi: 0, grahas: positions(0, {}) }).map((r) => r.rule);
    expect(ran).toEqual([...YOGA_RULE_IDS]);
    expect(Object.keys(YOGA_META)).toHaveLength(YOGA_RULE_COUNT);
  });

  it("Pancha Mahapurusha：木星在巨蟹入旺且位於角宮 → Hamsa", () => {
    const y = chart(0, { jupiter: [3, 5] }); // 上升牡羊，木星在第 4 宮
    expect(y.hamsa.matched).toBe(true);
    expect(y.hamsa.because[0]).toMatchObject({ grahas: ["jupiter"], houses: [4] });
    expect(chart(1, { jupiter: [3, 5] }).hamsa.matched).toBe(false); // 上升金牛，木星在第 3 宮
    expect(chart(0, { saturn: [6, 20] }).shasha.matched).toBe(true); // 土星天秤入旺、第 7 宮
    expect(chart(0, { mars: [0, 5] }).ruchaka.matched).toBe(true);
    expect(chart(0, { venus: [6, 5] }).malavya.matched).toBe(true);
    expect(chart(2, { mercury: [5, 5] }).bhadra.matched).toBe(true); // 上升雙子，水星處女第 4 宮
  });

  it("Gajakesari：木星在月亮起算的角宮", () => {
    expect(chart(0, { moon: [0, 5], jupiter: [3, 5] }).gajakesari.matched).toBe(true);
    expect(chart(0, { moon: [0, 5], jupiter: [6, 5] }).gajakesari.matched).toBe(true);
    expect(chart(0, { moon: [0, 5], jupiter: [1, 5] }).gajakesari.matched).toBe(false);
  });

  it("Budhaditya 與 Chandra-Mangala", () => {
    const y = chart(0, { sun: [4, 5], mercury: [4, 9], moon: [8, 5], mars: [8, 20] });
    expect(y.budhaditya.matched).toBe(true);
    expect(y.budhaditya.notes[0]).toMatchObject({ code: "note_combust" });
    expect(y.chandra_mangala.matched).toBe(true);
    expect(chart(0, {}).budhaditya.matched).toBe(false);
  });

  it("Raja Yoga：角宮主與三方宮主同座", () => {
    // 上升牡羊：第 4 宮主月亮、第 5 宮主太陽，兩者同在第 9 宮
    const y = chart(0, { moon: [8, 5], sun: [8, 20] });
    expect(y.raja.matched).toBe(true);
    expect(y.raja.because.some((r) => r.code === "lords_conjunct" && r.grahas?.includes("moon") && r.grahas?.includes("sun"))).toBe(true);
  });

  it("Raja Yoga：標出 Yogakaraka", () => {
    // 上升金牛：土星同時是第 9、10 宮主
    const y = chart(1, {});
    expect(y.raja.notes.some((n) => n.code === "note_yogakaraka" && n.grahas?.[0] === "saturn")).toBe(true);
  });

  it("Dhana Yoga：第 2 宮主與第 11 宮主互容", () => {
    // 上升牡羊：第 2 宮主金星、第 11 宮主土星。金星在水瓶、土星在金牛
    const y = chart(0, { venus: [10, 5], saturn: [1, 5] });
    expect(y.dhana.matched).toBe(true);
    expect(y.dhana.because[0].code).toBe("lords_exchange");
    expect(y.parivartana.matched).toBe(true);
  });

  it("Neecha Bhanga：落陷星所在星座的主星位於角宮", () => {
    // 太陽在天秤落陷；天秤主星金星在上升牡羊的第 1 宮
    const y = chart(0, { sun: [6, 10], venus: [0, 5], mercury: [7, 5] });
    expect(y.neecha_bhanga.matched).toBe(true);
    expect(y.neecha_bhanga.because.some((r) => r.code === "nb_sign_lord_kendra" && r.grahas?.[0] === "sun")).toBe(true);
    expect(chart(0, {}).neecha_bhanga.matched).toBe(false);
  });

  it("Viparita Raja Yoga：凶宮主落凶宮", () => {
    // 上升牡羊：第 6 宮主水星放在第 8 宮（天蠍）
    expect(chart(0, { mercury: [7, 5] }).harsha.matched).toBe(true);
    // 第 8 宮主火星放在第 12 宮（雙魚）
    expect(chart(0, { mars: [11, 5] }).sarala.matched).toBe(true);
    // 第 12 宮主木星放在第 6 宮（處女）
    expect(chart(0, { jupiter: [5, 5] }).vimala.matched).toBe(true);
    expect(chart(0, { jupiter: [4, 5] }).vimala.matched).toBe(false);
  });

  it("月亮前後宮：Sunapha、Anapha、Durudhara、Kemadruma 互斥", () => {
    const base = { moon: [0, 5] as [number, number], sun: [5, 5] as [number, number], mercury: [5, 20] as [number, number], mars: [6, 5] as [number, number], jupiter: [7, 5] as [number, number], venus: [5, 10] as [number, number], saturn: [8, 5] as [number, number] };
    const s = chart(0, { ...base, venus: [1, 5] });
    expect([s.sunapha.matched, s.anapha.matched, s.durudhara.matched, s.kemadruma.matched]).toEqual([true, false, false, false]);
    const a = chart(0, { ...base, venus: [11, 5] });
    expect([a.sunapha.matched, a.anapha.matched, a.durudhara.matched, a.kemadruma.matched]).toEqual([false, true, false, false]);
    const d = chart(0, { ...base, venus: [1, 5], saturn: [11, 5] });
    expect([d.sunapha.matched, d.anapha.matched, d.durudhara.matched, d.kemadruma.matched]).toEqual([false, false, true, false]);
    const k = chart(0, base);
    expect([k.sunapha.matched, k.anapha.matched, k.durudhara.matched, k.kemadruma.matched]).toEqual([false, false, false, true]);
    // 太陽在月亮的第 2 宮不算
    expect(chart(0, { ...base, sun: [1, 5] }).kemadruma.matched).toBe(true);
    // 月亮起算的第 7 宮有火星：標出減輕條件
    expect(k.kemadruma.notes[0]).toMatchObject({ code: "note_kendra_from_moon" });
  });

  it("太陽前後宮：Vesi、Vosi、Ubhayachari", () => {
    const base = { sun: [0, 5] as [number, number], moon: [1, 5] as [number, number], mars: [5, 5] as [number, number], mercury: [5, 10] as [number, number], jupiter: [5, 15] as [number, number], venus: [5, 20] as [number, number], saturn: [5, 25] as [number, number] };
    expect(chart(0, base).vesi.matched).toBe(false); // 月亮不算
    expect(chart(0, { ...base, mercury: [1, 5] }).vesi.matched).toBe(true);
    expect(chart(0, { ...base, venus: [11, 5] }).vosi.matched).toBe(true);
    const u = chart(0, { ...base, mercury: [1, 5], venus: [11, 5] });
    expect([u.vesi.matched, u.vosi.matched, u.ubhayachari.matched]).toEqual([true, true, true]);
    expect(chart(0, { ...base, mercury: [1, 5] }).vosi.matched).toBe(false);
  });

  it("Kala Sarpa：七曜全在交點連線的同一側", () => {
    const oneSide = { rahu: [0, 0] as [number, number], ketu: [6, 0] as [number, number], sun: [1, 5] as [number, number], moon: [2, 5] as [number, number], mars: [3, 5] as [number, number], mercury: [1, 20] as [number, number], jupiter: [4, 5] as [number, number], venus: [2, 20] as [number, number], saturn: [5, 5] as [number, number] };
    expect(chart(0, oneSide).kala_sarpa.matched).toBe(true);
    expect(chart(0, { ...oneSide, saturn: [8, 5] }).kala_sarpa.matched).toBe(false);
  });

  it("Mangal Dosha 與減輕條件", () => {
    expect(chart(0, { mars: [6, 5] }).mangal_dosha.matched).toBe(true); // 第 7 宮
    expect(chart(0, { mars: [4, 5] }).mangal_dosha.matched).toBe(false); // 第 5 宮
    const own = chart(0, { mars: [0, 5] }); // 第 1 宮、自宮
    expect(own.mangal_dosha.matched).toBe(true);
    expect(own.mangal_dosha.notes.some((n) => n.code === "note_mars_strong")).toBe(true);
  });

  it("出生時間不明：略過需要宮位的規則", () => {
    const y = chart(null, {});
    expect(y.raja).toBeUndefined();
    expect(y.mangal_dosha).toBeUndefined();
    expect(y.gajakesari).toBeDefined();
    expect(y.kala_sarpa).toBeDefined();
  });
});

describe("Yoga 規則：月亮、木星與宮主的組合", () => {
  it("Adhi：三顆吉星都在月亮起算的第 6、7、8 宮", () => {
    const base: Places = { moon: [0, 5], mercury: [5, 5], jupiter: [6, 5], venus: [7, 5] };
    const y = chart(0, base);
    expect(y.adhi.matched).toBe(true);
    expect(y.adhi.because[0]).toMatchObject({ code: "benefics_6_7_8_from_moon", houses: [6, 7, 8] });
    expect(chart(0, { ...base, venus: [8, 5] }).adhi.matched).toBe(false); // 金星在第 9 宮
    expect(chart(0, { ...base, mercury: [6, 5], venus: [6, 20] }).adhi.matched).toBe(true); // 三顆同在第 7 宮也算
  });

  it("Guru-Mangala：木星與火星同座或相對", () => {
    expect(chart(0, { jupiter: [2, 5], mars: [2, 20] }).guru_mangala.matched).toBe(true);
    expect(chart(0, { jupiter: [2, 5], mars: [8, 5] }).guru_mangala.matched).toBe(true);
    expect(chart(0, { jupiter: [2, 5], mars: [3, 5] }).guru_mangala.matched).toBe(false);
  });

  it("Dharma-Karmadhipati：第 9、10 宮主同座", () => {
    // 上升牡羊：第 9 宮主木星、第 10 宮主土星
    const y = chart(0, { jupiter: [4, 5], saturn: [4, 20] });
    expect(y.dharma_karmadhipati.matched).toBe(true);
    expect(y.dharma_karmadhipati.because[0]).toMatchObject({ grahas: ["jupiter", "saturn"], houses: [9, 10] });
    expect(chart(0, {}).dharma_karmadhipati.matched).toBe(false);
    // 上升金牛：第 9、10 宮主都是土星，不算兩顆星的結合
    expect(chart(1, {}).dharma_karmadhipati.matched).toBe(false);
  });

  it("Yogakaraka：一顆星同時主管角宮與三方宮", () => {
    expect(chart(1, {}).yogakaraka.because[0]).toMatchObject({ grahas: ["saturn"], houses: [10, 9] }); // 上升金牛
    expect(chart(3, {}).yogakaraka.because[0]).toMatchObject({ grahas: ["mars"], houses: [10, 5] }); // 上升巨蟹
    expect(chart(0, {}).yogakaraka.matched).toBe(false); // 上升牡羊沒有
  });

  it("Shubha Kartari：上升的第 2 宮與第 12 宮各有吉星", () => {
    const y = chart(0, { mercury: [1, 5], venus: [11, 5] });
    expect(y.shubha_kartari.matched).toBe(true);
    expect(y.shubha_kartari.because.map((r) => r.grahas)).toEqual([["mercury"], ["venus"]]);
    expect(chart(0, { mercury: [1, 5], venus: [1, 20] }).shubha_kartari.matched).toBe(false);
  });

  it("Pravrajya：四顆以上同在一個星座", () => {
    const y = chart(0, { sun: [2, 5], mars: [2, 20], mercury: [2, 9], venus: [2, 25] });
    expect(y.pravrajya.matched).toBe(true);
    expect(y.pravrajya.because[0]).toMatchObject({ rashis: [2] });
    expect(y.pravrajya.because[0].grahas).toHaveLength(4);
    expect(chart(0, {}).pravrajya.matched).toBe(false);
  });
});

describe("Yoga 規則：Nabhasa", () => {
  it("Ashraya：七曜全在啟動、固定或變動星座", () => {
    expect(chart(0, sevenIn([0, 3, 6, 9])).rajju.matched).toBe(true);
    expect(chart(0, sevenIn([1, 4, 7, 10])).musala.matched).toBe(true);
    const nala = chart(0, sevenIn([2, 5, 8, 11]));
    expect([nala.rajju.matched, nala.musala.matched, nala.nala.matched]).toEqual([false, false, true]);
    expect(chart(0, { ...sevenIn([0, 3, 6, 9]), saturn: [1, 5] }).rajju.matched).toBe(false);
  });

  it("Sankhya：依七曜占了幾個星座，七條之中只會成立一條", () => {
    const names = ["gola", "yuga", "shoola", "kedara", "pasha", "dama", "veena"];
    names.forEach((name, i) => {
      const y = chart(0, sevenIn(Array.from({ length: i + 1 }, (_, k) => k)));
      expect(names.filter((n) => y[n].matched)).toEqual([name]);
    });
    expect(chart(0, sevenIn([0, 1, 2])).shoola.because[0]).toMatchObject({ code: "seven_in_n_signs", rashis: [0, 1, 2] });
  });

  it("Akriti：七曜全在指定的宮位，而且每一宮都有星", () => {
    // 上升牡羊，星座序號 + 1 就是宮位
    expect(chart(0, sevenIn([0, 3])).gada.matched).toBe(true);
    expect(chart(0, sevenIn([0])).gada.matched).toBe(false); // 只占第 1 宮
    expect(chart(0, sevenIn([0, 6])).shakata.matched).toBe(true);
    expect(chart(0, sevenIn([3, 9])).vihaga.matched).toBe(true);
    expect(chart(0, sevenIn([0, 4, 8])).shringataka.matched).toBe(true);
    expect(chart(0, sevenIn([1, 5, 9])).hala.matched).toBe(true);
    expect(chart(0, sevenIn([0, 4, 8])).hala.matched).toBe(false); // 那是 Shringataka
    expect(chart(0, sevenIn([0, 3, 6, 9])).kamala.matched).toBe(true);
    expect(chart(0, sevenIn([1, 4, 7, 10])).vapi.matched).toBe(true);
    expect(chart(0, sevenIn([0, 2, 4, 6, 8, 10])).chakra.matched).toBe(true);
    expect(chart(0, sevenIn([1, 3, 5, 7, 9, 11])).samudra.matched).toBe(true);
    expect(chart(0, sevenIn([0, 2, 4, 6, 8])).chakra.matched).toBe(false); // 第 11 宮沒有星
    // 換一個上升，同樣的星座就不是同一組宮位
    expect(chart(1, sevenIn([0, 6])).shakata.matched).toBe(false);
  });

  it("Vajra 與 Yava：吉星與凶星各占一條軸線", () => {
    const vajra: Places = { mercury: [0, 5], jupiter: [6, 5], venus: [0, 20], sun: [3, 5], mars: [9, 5], saturn: [3, 20] };
    const v = chart(0, vajra);
    expect([v.vajra.matched, v.yava.matched]).toEqual([true, false]);
    const yava: Places = { mercury: [3, 5], jupiter: [9, 5], venus: [3, 20], sun: [0, 5], mars: [6, 5], saturn: [0, 20] };
    const y = chart(0, yava);
    expect([y.vajra.matched, y.yava.matched]).toEqual([false, true]);
    expect(chart(0, { ...vajra, saturn: [4, 5] }).vajra.matched).toBe(false);
    // 軸線的兩端都要有星：吉星全擠在第 1 宮、第 7 宮是空的，不算
    expect(chart(0, { ...vajra, jupiter: [0, 10] }).vajra.matched).toBe(false);
  });

  it("出生時間不明：看宮位的 Akriti 略過，看星座的 Ashraya、Sankhya 照算", () => {
    const y = chart(null, sevenIn([0, 3]));
    expect(y.gada).toBeUndefined();
    expect(y.vajra).toBeUndefined();
    expect(y.yogakaraka).toBeUndefined();
    expect(y.yuga.matched).toBe(true);
    expect(y.rajju.matched).toBe(true);
    expect(y.adhi).toBeDefined();
  });
});

describe("Yoga 規則：檢查的星體與燃燒條件", () => {
  it("每條結果都列出檢查的星體，成立時再加上依據裡的星", () => {
    const y = chart(0, { moon: [8, 5], sun: [8, 20] });
    expect(y.adhi.involved).toEqual(["moon", "mercury", "jupiter", "venus"]);
    expect(y.raja.matched).toBe(true);
    expect(y.raja.involved).toEqual(expect.arrayContaining(["moon", "sun"]));
    expect(y.gola.involved).toHaveLength(7);
  });

  it("燃燒條件：逆行水星與順行金星可以不算燃燒", () => {
    const grahas = positions(0, { sun: [4, 5], mercury: [4, 9], venus: [4, 3], mars: [4, 8], saturn: [9, 5] }).map((g) =>
      g.id === "mercury" ? { ...g, retrograde: true } : g,
    );
    const combust = (list: GrahaPosition[]) => list.filter((g) => g.combust).map((g) => g.id);
    expect(combust(grahas)).toEqual(["mars", "mercury", "venus"]);
    expect(applyCombustionRule(grahas, "threshold")).toBe(grahas);
    expect(combust(applyCombustionRule(grahas, "exempt"))).toEqual(["mars"]);
    expect(combust(grahas)).toEqual(["mars", "mercury", "venus"]); // 原本的資料沒有被改動
    // 順行的水星、逆行的金星照樣算燃燒
    const reversed = grahas.map((g) => (g.id === "mercury" ? { ...g, retrograde: false } : g.id === "venus" ? { ...g, retrograde: true } : g));
    expect(combust(applyCombustionRule(reversed, "exempt"))).toEqual(["mars", "mercury", "venus"]);
    // Budhaditya 的燃燒提示跟著條件走
    const note = (list: GrahaPosition[]) => evaluateYogas({ lagnaRashi: 0, grahas: list }).find((r) => r.rule === "budhaditya")!.notes;
    expect(note(grahas)).toHaveLength(1);
    expect(note(applyCombustionRule(grahas, "exempt"))).toHaveLength(0);
  });
});
