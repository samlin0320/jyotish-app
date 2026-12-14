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

/** 天然吉星與凶星（Nabhasa 與 Adhi 等規則用；月亮的吉凶隨盈虧而變，這裡不列入任何一邊） */
const BENEFICS: GrahaId[] = ["mercury", "jupiter", "venus"];
const MALEFICS: GrahaId[] = ["sun", "mars", "saturn"];

/** Sankhya Yoga：七曜剛好分布在 count 個星座 */
function sankhya(rule: string, count: number): Rule {
  return (h) => {
    const signs = [...new Set(SEVEN.map((id) => h.g(id).rashi))].sort((a, b) => a - b);
    return result(rule, signs.length === count ? [{ code: "seven_in_n_signs", grahas: SEVEN, rashis: signs }] : []);
  };
}

/** Ashraya Yoga：七曜全部在同一類星座（0 = 啟動、1 = 固定、2 = 變動） */
function ashraya(rule: string, modality: number): Rule {
  return (h) => {
    const ok = SEVEN.every((id) => h.g(id).rashi % 3 === modality);
    return result(rule, ok ? [{ code: "seven_in_modality", grahas: SEVEN, houses: [modality] }] : []);
  };
}

/**
 * Akriti Yoga：七曜全部落在指定的幾個宮位，而且這幾個宮位每一個都有星。
 * 「每一宮都要有星」是這裡採用的讀法：古典條文只說「全部在某幾宮」，
 * 不這樣限定的話，Gada、Shakata 等會和星座數較少的 Sankhya Yoga 重疊。
 */
function akriti(rule: string, patterns: number[][]): Rule {
  return (h) => {
    if (!h.hasLagna) return null;
    const houses = SEVEN.map((id) => h.house(id));
    const hit = patterns.find((set) => houses.every((x) => set.includes(x)) && set.every((x) => houses.includes(x)));
    return result(rule, hit ? [{ code: "seven_in_houses", grahas: SEVEN, houses: hit }] : []);
  };
}

/** Vajra／Yava：吉星全部在一條軸線、凶星全部在另一條軸線（都要有星） */
function axes(rule: string, beneficHouses: number[], maleficHouses: number[]): Rule {
  return (h) => {
    if (!h.hasLagna) return null;
    const beneficPlaces = BENEFICS.map((id) => h.house(id));
    const maleficPlaces = MALEFICS.map((id) => h.house(id));
    const ok =
      beneficPlaces.every((x) => beneficHouses.includes(x)) &&
      maleficPlaces.every((x) => maleficHouses.includes(x)) &&
      beneficHouses.every((x) => beneficPlaces.includes(x)) &&
      maleficHouses.every((x) => maleficPlaces.includes(x));
    return result(
      rule,
      ok
        ? [
            { code: "benefics_in_houses", grahas: BENEFICS, houses: beneficHouses },
            { code: "malefics_in_houses", grahas: MALEFICS, houses: maleficHouses },
          ]
        : [],
    );
  };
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

  // 太陽前後宮：Vesi、Vosi、Ubhayachari。兩邊都有星時三條同時成立（與參考站一致；也有只報 Ubhayachari 的作法）
  (h) => {
    const s = aroundSun(h);
    return result("vesi", s.second.length > 0 ? [{ code: "second_from_sun", grahas: s.second }] : []);
  },
  (h) => {
    const s = aroundSun(h);
    return result("vosi", s.twelfth.length > 0 ? [{ code: "twelfth_from_sun", grahas: s.twelfth }] : []);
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

  // Adhi：水星、木星、金星三顆吉星全部落在月亮起算的第 6、7、8 宮（三顆都要在，分布不拘）
  (h) => {
    const houses = BENEFICS.map((id) => h.houseFromMoon(id));
    const ok = houses.every((x) => x === 6 || x === 7 || x === 8);
    return result("adhi", ok ? [{ code: "benefics_6_7_8_from_moon", grahas: BENEFICS, houses }] : []);
  },

  // Guru-Mangala：木星與火星同座，或互在對方起算的第 7 宮
  (h) => {
    const n = houseFrom(h.g("jupiter").rashi, h.g("mars").rashi);
    return result("guru_mangala", n === 1 || n === 7 ? [{ code: "conj_or_opposite", grahas: ["jupiter", "mars"], houses: [n] }] : []);
  },

  // Dharma-Karmadhipati：第 9 宮主與第 10 宮主同座（互容與互相 Drishti 歸在 Raja Yoga 那一條）
  (h) => {
    if (!h.hasLagna) return null;
    const a = h.lordOfHouse(9);
    const b = h.lordOfHouse(10);
    const ok = a !== b && h.conjunct(a, b);
    return result("dharma_karmadhipati", ok ? [{ code: "lords_conjunct", grahas: [a, b], houses: [9, 10] }] : []);
  },

  // Yogakaraka：同一顆星同時主管角宮（第 4、7、10 宮之一）與三方宮（第 5、9 宮之一）
  (h) => {
    if (!h.hasLagna) return null;
    const because: YogaReason[] = [];
    for (const id of SEVEN) {
      const kendra = [4, 7, 10].filter((x) => h.lordOfHouse(x) === id);
      const trikona = [5, 9].filter((x) => h.lordOfHouse(x) === id);
      if (kendra.length && trikona.length) because.push({ code: "yogakaraka", grahas: [id], houses: [...kendra, ...trikona] });
    }
    return result("yogakaraka", because);
  },

  // Shubha Kartari：上升起算的第 2 宮與第 12 宮各有吉星（宮內另有其他星不影響）
  (h) => {
    if (!h.hasLagna) return null;
    const second = BENEFICS.filter((id) => h.house(id) === 2);
    const twelfth = BENEFICS.filter((id) => h.house(id) === 12);
    const ok = second.length > 0 && twelfth.length > 0;
    return result(
      "shubha_kartari",
      ok
        ? [
            { code: "benefics_second_from_lagna", grahas: second },
            { code: "benefics_twelfth_from_lagna", grahas: twelfth },
          ]
        : [],
    );
  },

  // Pravrajya：七曜之中四顆以上同在一個星座
  (h) => {
    const because: YogaReason[] = [];
    for (let rashi = 0; rashi < 12; rashi++) {
      const here = SEVEN.filter((id) => h.g(id).rashi === rashi);
      if (here.length >= 4) because.push({ code: "four_in_one_sign", grahas: here, rashis: [rashi] });
    }
    return result("pravrajya", because);
  },

  // Nabhasa › Ashraya：七曜全部在啟動、固定或變動星座
  ashraya("rajju", 0),
  ashraya("musala", 1),
  ashraya("nala", 2),

  // Nabhasa › Sankhya：七曜分布的星座數（只算幾何上的個數；古典上其他 Nabhasa Yoga 成立時不另計）
  sankhya("gola", 1),
  sankhya("yuga", 2),
  sankhya("shoola", 3),
  sankhya("kedara", 4),
  sankhya("pasha", 5),
  sankhya("dama", 6),
  sankhya("veena", 7),

  // Nabhasa › Akriti：七曜落在特定幾個宮位
  akriti("gada", [
    [1, 4],
    [4, 7],
    [7, 10],
    [1, 10],
  ]),
  akriti("shakata", [[1, 7]]),
  akriti("vihaga", [[4, 10]]),
  akriti("shringataka", [[1, 5, 9]]),
  akriti("hala", [
    [2, 6, 10],
    [3, 7, 11],
    [4, 8, 12],
  ]),
  axes("vajra", [1, 7], [4, 10]),
  axes("yava", [4, 10], [1, 7]),
  akriti("kamala", [[1, 4, 7, 10]]),
  akriti("vapi", [
    [2, 5, 8, 11],
    [3, 6, 9, 12],
  ]),
  akriti("chakra", [[1, 3, 5, 7, 9, 11]]),
  akriti("samudra", [[2, 4, 6, 8, 10, 12]]),
];

export function evaluateYogas(ctx: YogaContext): YogaResult[] {
  const helpers = new Helpers(ctx);
  const out: YogaResult[] = [];
  for (const rule of RULES) {
    const r = rule(helpers);
    if (r) out.push({ ...r, involved: involvedOf(r) });
  }
  return out;
}

export const YOGA_RULE_COUNT = RULES.length;

/** 規則的分類（瑜伽分頁的篩選用） */
export type YogaCategory = "sun" | "moon" | "raja" | "mahapurusha" | "nabhasa" | "other";

export const YOGA_CATEGORIES: readonly YogaCategory[] = ["sun", "moon", "raja", "mahapurusha", "nabhasa", "other"];

/** 規則出處的大類（瑜伽分頁的篩選用） */
export type YogaSource = "bphs" | "textbook" | "other";

export const YOGA_SOURCES: readonly YogaSource[] = ["bphs", "textbook", "other"];

export interface YogaMeta {
  category: YogaCategory;
  source: YogaSource;
  /** 不論成立與否都會檢查的星體；其餘參與星體由成立的依據補上 */
  subjects: GrahaId[];
  /** 需要上升星座才能判斷 */
  needsLagna: boolean;
}

function meta(category: YogaCategory, source: YogaSource, subjects: GrahaId[] = [], needsLagna = false): YogaMeta {
  return { category, source, subjects, needsLagna };
}

/** 每條規則的分類與出處大類；鍵的順序就是規則的執行順序 */
export const YOGA_META: Record<string, YogaMeta> = {
  ruchaka: meta("mahapurusha", "bphs", ["mars"], true),
  bhadra: meta("mahapurusha", "bphs", ["mercury"], true),
  hamsa: meta("mahapurusha", "bphs", ["jupiter"], true),
  malavya: meta("mahapurusha", "bphs", ["venus"], true),
  shasha: meta("mahapurusha", "bphs", ["saturn"], true),
  gajakesari: meta("raja", "bphs", ["moon", "jupiter"]),
  budhaditya: meta("sun", "textbook", ["sun", "mercury"]),
  chandra_mangala: meta("moon", "textbook", ["moon", "mars"]),
  raja: meta("raja", "bphs", [], true),
  dhana: meta("raja", "bphs", [], true),
  neecha_bhanga: meta("other", "other"),
  harsha: meta("other", "other", [], true),
  sarala: meta("other", "other", [], true),
  vimala: meta("other", "other", [], true),
  sunapha: meta("moon", "bphs", ["moon"]),
  anapha: meta("moon", "bphs", ["moon"]),
  durudhara: meta("moon", "bphs", ["moon"]),
  kemadruma: meta("moon", "bphs", ["moon"]),
  vesi: meta("sun", "bphs", ["sun"]),
  vosi: meta("sun", "bphs", ["sun"]),
  ubhayachari: meta("sun", "bphs", ["sun"]),
  parivartana: meta("other", "other"),
  kala_sarpa: meta("other", "other", ["rahu", "ketu"]),
  mangal_dosha: meta("other", "other", ["mars"], true),
  adhi: meta("moon", "bphs", ["moon", ...BENEFICS]),
  guru_mangala: meta("raja", "textbook", ["jupiter", "mars"]),
  dharma_karmadhipati: meta("raja", "bphs", [], true),
  yogakaraka: meta("raja", "bphs", [], true),
  shubha_kartari: meta("other", "bphs", [], true),
  pravrajya: meta("other", "other"),
  rajju: meta("nabhasa", "bphs", SEVEN),
  musala: meta("nabhasa", "bphs", SEVEN),
  nala: meta("nabhasa", "bphs", SEVEN),
  gola: meta("nabhasa", "bphs", SEVEN),
  yuga: meta("nabhasa", "bphs", SEVEN),
  shoola: meta("nabhasa", "bphs", SEVEN),
  kedara: meta("nabhasa", "bphs", SEVEN),
  pasha: meta("nabhasa", "bphs", SEVEN),
  dama: meta("nabhasa", "bphs", SEVEN),
  veena: meta("nabhasa", "bphs", SEVEN),
  gada: meta("nabhasa", "bphs", SEVEN, true),
  shakata: meta("nabhasa", "bphs", SEVEN, true),
  vihaga: meta("nabhasa", "bphs", SEVEN, true),
  shringataka: meta("nabhasa", "bphs", SEVEN, true),
  hala: meta("nabhasa", "bphs", SEVEN, true),
  vajra: meta("nabhasa", "bphs", [...BENEFICS, ...MALEFICS], true),
  yava: meta("nabhasa", "bphs", [...BENEFICS, ...MALEFICS], true),
  kamala: meta("nabhasa", "bphs", SEVEN, true),
  vapi: meta("nabhasa", "bphs", SEVEN, true),
  chakra: meta("nabhasa", "bphs", SEVEN, true),
  samudra: meta("nabhasa", "bphs", SEVEN, true),
};

/** 規則代號，依執行順序 */
export const YOGA_RULE_IDS: readonly string[] = Object.keys(YOGA_META);

function involvedOf(r: YogaResult): GrahaId[] {
  const ids = new Set<GrahaId>(YOGA_META[r.rule]?.subjects ?? []);
  for (const reason of [...r.because, ...r.notes]) for (const id of reason.grahas ?? []) ids.add(id);
  return [...ids];
}

/** 判定「被太陽燃燒」的方式：threshold = 只看與太陽的距離；exempt = 逆行的水星與順行的金星不算 */
export type CombustionRule = "threshold" | "exempt";

export const COMBUSTION_RULES: readonly CombustionRule[] = ["threshold", "exempt"];

/** 依燃燒條件調整各星的 combust 標記；回傳新的陣列，不改動傳入的資料 */
export function applyCombustionRule(grahas: GrahaPosition[], rule: CombustionRule): GrahaPosition[] {
  if (rule === "threshold") return grahas;
  return grahas.map((g) =>
    g.combust && ((g.id === "mercury" && g.retrograde) || (g.id === "venus" && !g.retrograde)) ? { ...g, combust: false } : g,
  );
}
