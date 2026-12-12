// SPDX-License-Identifier: AGPL-3.0-only
// Yoga 規則引擎。每條規則回傳是否成立，以及讓它成立的星體與宮位。
// 規則依據公開的古典體系（Parashara）；各派定義有出入的地方在註解中說明採用的版本。
import {
  DRISHTI_HOUSES,
  DUSTHANA,
  EXALTATION,
  KENDRA,
  RASHI_LORDS,
  SEVEN,
} from "./constants";
import type { GrahaId, GrahaPosition, YogaReason, YogaResult } from "./types";
import { houseFrom, norm360 } from "./zodiac";

export interface YogaContext {
  /** 上升星座；出生時間不明時為 null，此時略過需要宮位的規則 */
  lagnaRashi: number | null;
  grahas: GrahaPosition[];
}

type Rule = (ctx: Helpers) => YogaResult | null;

class Helpers {
  readonly byId: Record<GrahaId, GrahaPosition>;
  constructor(readonly ctx: YogaContext) {
    this.byId = Object.fromEntries(ctx.grahas.map((g) => [g.id, g])) as Record<GrahaId, GrahaPosition>;
  }
  get hasLagna(): boolean {
    return this.ctx.lagnaRashi !== null;
  }
  g(id: GrahaId): GrahaPosition {
    return this.byId[id];
  }
  house(id: GrahaId): number {
    return houseFrom(this.ctx.lagnaRashi as number, this.g(id).rashi);
  }
  houseFromMoon(id: GrahaId): number {
    return houseFrom(this.g("moon").rashi, this.g(id).rashi);
  }
  lordOfHouse(house: number): GrahaId {
    return RASHI_LORDS[((this.ctx.lagnaRashi as number) + house - 1) % 12];
  }
  conjunct(a: GrahaId, b: GrahaId): boolean {
    return this.g(a).rashi === this.g(b).rashi;
  }
  exchange(a: GrahaId, b: GrahaId): boolean {
    return a !== b && RASHI_LORDS[this.g(a).rashi] === b && RASHI_LORDS[this.g(b).rashi] === a;
  }
  aspects(a: GrahaId, targetRashi: number): boolean {
    const houses = DRISHTI_HOUSES[a];
    return !!houses && houses.includes(houseFrom(this.g(a).rashi, targetRashi));
  }
  mutualAspect(a: GrahaId, b: GrahaId): boolean {
    return this.aspects(a, this.g(b).rashi) && this.aspects(b, this.g(a).rashi);
  }
  inKendraFromLagnaOrMoon(id: GrahaId): boolean {
    return (this.hasLagna && KENDRA.includes(this.house(id))) || KENDRA.includes(this.houseFromMoon(id));
  }
  strong(id: GrahaId): boolean {
    const d = this.g(id).dignity;
    return d === "exalted" || d === "own" || d === "moolatrikona";
  }
}

function result(rule: string, because: YogaReason[], notes: YogaReason[] = []): YogaResult {
  return { rule, matched: because.length > 0, because, notes };
}

function mahapurusha(rule: string, id: GrahaId): Rule {
  return (h) => {
    if (!h.hasLagna) return null;
    const house = h.house(id);
    const ok = h.strong(id) && KENDRA.includes(house);
    return result(rule, ok ? [{ code: "strong_in_kendra", grahas: [id], houses: [house] }] : []);
  };
}

function pairKey(a: GrahaId, b: GrahaId): string {
  return [a, b].sort().join("+");
}

/** 兩組宮主之間的結合：同座、互容或互相 Drishti */
function lordAssociations(h: Helpers, housesA: number[], housesB: number[]): YogaReason[] {
  const seen = new Set<string>();
  const reasons: YogaReason[] = [];
  for (const ha of housesA) {
    for (const hb of housesB) {
      if (ha === hb) continue;
      const a = h.lordOfHouse(ha);
      const b = h.lordOfHouse(hb);
      if (a === b) continue;
      const key = pairKey(a, b);
      if (seen.has(key)) continue;
      let code: string | null = null;
      if (h.conjunct(a, b)) code = "lords_conjunct";
      else if (h.exchange(a, b)) code = "lords_exchange";
      else if (h.mutualAspect(a, b)) code = "lords_mutual_aspect";
      if (code) {
        seen.add(key);
        reasons.push({ code, grahas: [a, b], houses: [ha, hb] });
      }
    }
  }
  return reasons;
}

function viparita(rule: string, house: number): Rule {
  return (h) => {
    if (!h.hasLagna) return null;
    const lord = h.lordOfHouse(house);
    const placed = h.house(lord);
    return result(rule, DUSTHANA.includes(placed) ? [{ code: "lord_in_dusthana", grahas: [lord], houses: [house, placed] }] : []);
  };
}

/** 月亮前後宮的星體（不含太陽與交點） */
function aroundMoon(h: Helpers): { second: GrahaId[]; twelfth: GrahaId[]; withMoon: GrahaId[] } {
  const others = SEVEN.filter((id) => id !== "sun" && id !== "moon");
  return {
    second: others.filter((id) => h.houseFromMoon(id) === 2),
    twelfth: others.filter((id) => h.houseFromMoon(id) === 12),
    withMoon: others.filter((id) => h.houseFromMoon(id) === 1),
  };
}

/** 太陽前後宮的星體（不含月亮與交點） */
function aroundSun(h: Helpers): { second: GrahaId[]; twelfth: GrahaId[] } {
  const others = SEVEN.filter((id) => id !== "sun" && id !== "moon");
  const sunRashi = h.g("sun").rashi;
  return {
    second: others.filter((id) => houseFrom(sunRashi, h.g(id).rashi) === 2),
    twelfth: others.filter((id) => houseFrom(sunRashi, h.g(id).rashi) === 12),
  };
}

const RULES: Rule[] = [
  // Pancha Mahapurusha：火、水、木、金、土五星之一入廟或入旺，且位於角宮
  mahapurusha("ruchaka", "mars"),
  mahapurusha("bhadra", "mercury"),
  mahapurusha("hamsa", "jupiter"),
  mahapurusha("malavya", "venus"),
  mahapurusha("shasha", "saturn"),

  // Gajakesari：木星位於月亮起算的角宮
  (h) => {
    const n = h.houseFromMoon("jupiter");
    return result("gajakesari", KENDRA.includes(n) ? [{ code: "kendra_from_moon", grahas: ["jupiter"], houses: [n] }] : []);
  },

  // Budhaditya：太陽與水星同座
  (h) =>
    result(
      "budhaditya",
      h.conjunct("sun", "mercury") ? [{ code: "conjunction", grahas: ["sun", "mercury"], rashis: [h.g("sun").rashi] }] : [],
      h.conjunct("sun", "mercury") && h.g("mercury").combust ? [{ code: "note_combust", grahas: ["mercury"] }] : [],
    ),

  // Chandra-Mangala：月亮與火星同座
  (h) =>
    result(
      "chandra_mangala",
      h.conjunct("moon", "mars") ? [{ code: "conjunction", grahas: ["moon", "mars"], rashis: [h.g("moon").rashi] }] : [],
    ),

  // Raja Yoga：角宮主與三方宮主結合
  (h) => {
    if (!h.hasLagna) return null;
    const notes: YogaReason[] = [];
    for (const id of SEVEN) {
      const kendra = [4, 7, 10].filter((x) => h.lordOfHouse(x) === id);
      const trikona = [5, 9].filter((x) => h.lordOfHouse(x) === id);
      if (kendra.length && trikona.length) {
        notes.push({ code: "note_yogakaraka", grahas: [id], houses: [...kendra, ...trikona] });
      }
    }
    return result("raja", lordAssociations(h, [1, 4, 7, 10], [1, 5, 9]), notes);
  },

  // Dhana Yoga：第 2、11 宮主與第 1、2、5、9、11 宮主結合
  (h) => (h.hasLagna ? result("dhana", lordAssociations(h, [2, 11], [1, 2, 5, 9, 11])) : null),

  // Neecha Bhanga：落陷的星得到解除
  (h) => {
    const because: YogaReason[] = [];
    for (const id of SEVEN) {
      const p = h.g(id);
      if (p.dignity !== "debilitated") continue;
      const signLord = RASHI_LORDS[p.rashi];
      const exaltedHere = SEVEN.find((x) => EXALTATION[x]?.rashi === p.rashi);
      const exaltSignLord = RASHI_LORDS[EXALTATION[id]!.rashi];
      if (signLord !== id && h.inKendraFromLagnaOrMoon(signLord)) {
        because.push({ code: "nb_sign_lord_kendra", grahas: [id, signLord] });
      }
      if (exaltedHere && exaltedHere !== id && h.inKendraFromLagnaOrMoon(exaltedHere)) {
        because.push({ code: "nb_exalted_here_kendra", grahas: [id, exaltedHere] });
      }
      if (exaltSignLord !== id && h.inKendraFromLagnaOrMoon(exaltSignLord)) {
        because.push({ code: "nb_exalt_lord_kendra", grahas: [id, exaltSignLord] });
      }
    }
    return result("neecha_bhanga", because);
  },

  // Viparita Raja Yoga：第 6、8、12 宮主落在凶宮
  viparita("harsha", 6),
  viparita("sarala", 8),
  viparita("vimala", 12),

  // 月亮前後宮：Sunapha、Anapha、Durudhara、Kemadruma
  (h) => {
    const m = aroundMoon(h);
    const only = m.second.length > 0 && m.twelfth.length === 0;
    return result("sunapha", only ? [{ code: "second_from_moon", grahas: m.second }] : []);
  },
  (h) => {
    const m = aroundMoon(h);
    const only = m.twelfth.length > 0 && m.second.length === 0;
    return result("anapha", only ? [{ code: "twelfth_from_moon", grahas: m.twelfth }] : []);
  },
  (h) => {
    const m = aroundMoon(h);
    const both = m.second.length > 0 && m.twelfth.length > 0;
    return result(
      "durudhara",
      both
        ? [
            { code: "second_from_moon", grahas: m.second },
            { code: "twelfth_from_moon", grahas: m.twelfth },
          ]
        : [],
    );
  },
  (h) => {
    const m = aroundMoon(h);
    const isolated = m.second.length === 0 && m.twelfth.length === 0 && m.withMoon.length === 0;
    if (!isolated) return result("kemadruma", []);
    // 常見的減輕條件：月亮起算的角宮有星
    const relief = SEVEN.filter((id) => id !== "sun" && id !== "moon" && KENDRA.includes(h.houseFromMoon(id)));
    return result(
      "kemadruma",
      [{ code: "moon_isolated", grahas: ["moon"] }],
      relief.length ? [{ code: "note_kendra_from_moon", grahas: relief }] : [],
    );
  },

  // 太陽前後宮：Vesi、Vosi、Ubhayachari
  (h) => {
    const s = aroundSun(h);
    const only = s.second.length > 0 && s.twelfth.length === 0;
    return result("vesi", only ? [{ code: "second_from_sun", grahas: s.second }] : []);
  },
  (h) => {
    const s = aroundSun(h);
    const only = s.twelfth.length > 0 && s.second.length === 0;
    return result("vosi", only ? [{ code: "twelfth_from_sun", grahas: s.twelfth }] : []);
  },
  (h) => {
    const s = aroundSun(h);
    const both = s.second.length > 0 && s.twelfth.length > 0;
    return result(
      "ubhayachari",
      both
        ? [
            { code: "second_from_sun", grahas: s.second },
            { code: "twelfth_from_sun", grahas: s.twelfth },
          ]
        : [],
    );
  },

  // Parivartana：兩星互在對方主管的星座
  (h) => {
    const because: YogaReason[] = [];
    for (let i = 0; i < SEVEN.length; i++) {
      for (let j = i + 1; j < SEVEN.length; j++) {
        const a = SEVEN[i];
        const b = SEVEN[j];
        if (h.exchange(a, b)) because.push({ code: "exchange", grahas: [a, b], rashis: [h.g(a).rashi, h.g(b).rashi] });
      }
    }
    return result("parivartana", because);
  },

  // Kala Sarpa：七曜全部落在 Rahu 與 Ketu 連線的同一側
  (h) => {
    const rahu = h.g("rahu").longitude;
    const sides = SEVEN.map((id) => norm360(h.g(id).longitude - rahu) < 180);
    const allAhead = sides.every((x) => x);
    const allBehind = sides.every((x) => !x);
    return result("kala_sarpa", allAhead || allBehind ? [{ code: "all_one_side_of_nodes", grahas: ["rahu", "ketu"] }] : []);
  },

  // Mangal Dosha：火星位於上升起算的第 1、2、4、7、8、12 宮
  (h) => {
    if (!h.hasLagna) return null;
    const house = h.house("mars");
    const hit = [1, 2, 4, 7, 8, 12].includes(house);
    const notes: YogaReason[] = [];
    if (hit && h.strong("mars")) notes.push({ code: "note_mars_strong", grahas: ["mars"] });
    if (hit && (h.conjunct("mars", "jupiter") || h.aspects("jupiter", h.g("mars").rashi))) {
      notes.push({ code: "note_jupiter_influence", grahas: ["jupiter"] });
    }
    return result("mangal_dosha", hit ? [{ code: "mars_in_house", grahas: ["mars"], houses: [house] }] : [], notes);
  },
];

export function evaluateYogas(ctx: YogaContext): YogaResult[] {
  const helpers = new Helpers(ctx);
  const out: YogaResult[] = [];
  for (const rule of RULES) {
    const r = rule(helpers);
    if (r) out.push(r);
  }
  return out;
}

export const YOGA_RULE_COUNT = RULES.length;
