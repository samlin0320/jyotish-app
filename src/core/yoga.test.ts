// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { dignityOf } from "./chart";
import { GRAHAS } from "./constants";
import type { GrahaId, GrahaPosition } from "./types";
import { evaluateYogas, YOGA_RULE_COUNT } from "./yoga";
import { nakshatraOf, navamsaRashiOf } from "./zodiac";

/** 以「星座序號 + 度數」組出一張測試用的盤 */
function chart(lagnaRashi: number | null, places: Partial<Record<GrahaId, [number, number]>>) {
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
  const grahas: GrahaPosition[] = GRAHAS.map((id) => {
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
  const results = evaluateYogas({ lagnaRashi, grahas });
  return Object.fromEntries(results.map((r) => [r.rule, r]));
}

describe("Yoga 規則", () => {
  it("規則數量", () => {
    expect(YOGA_RULE_COUNT).toBe(24);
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
    expect([u.vesi.matched, u.vosi.matched, u.ubhayachari.matched]).toEqual([false, false, true]);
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
