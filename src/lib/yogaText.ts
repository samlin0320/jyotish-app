// SPDX-License-Identifier: AGPL-3.0-only
// Yoga 的顯示名稱與原創說明。說明只描述成立條件與傳統上的含義，不做吉凶斷言。
import type { YogaReason } from "@/core/types";
import { GRAHA_ZH, RASHI_ZH } from "./names";

export interface YogaText {
  name: string;
  group: string;
  condition: string;
  meaning: string;
}

export const YOGA_TEXT: Record<string, YogaText> = {
  ruchaka: {
    name: "Ruchaka Yoga",
    group: "Pancha Mahapurusha Yoga",
    condition: "火星入廟或入旺，且位於上升起算的第 1、4、7、10 宮。",
    meaning: "傳統上與行動力、膽識、體能有關。",
  },
  bhadra: {
    name: "Bhadra Yoga",
    group: "Pancha Mahapurusha Yoga",
    condition: "水星入廟或入旺，且位於上升起算的第 1、4、7、10 宮。",
    meaning: "傳統上與思辨、表達、學習能力有關。",
  },
  hamsa: {
    name: "Hamsa Yoga",
    group: "Pancha Mahapurusha Yoga",
    condition: "木星入廟或入旺，且位於上升起算的第 1、4、7、10 宮。",
    meaning: "傳統上與見識、德行、受人敬重有關。",
  },
  malavya: {
    name: "Malavya Yoga",
    group: "Pancha Mahapurusha Yoga",
    condition: "金星入廟或入旺，且位於上升起算的第 1、4、7、10 宮。",
    meaning: "傳統上與審美、舒適的生活、人際魅力有關。",
  },
  shasha: {
    name: "Shasha Yoga",
    group: "Pancha Mahapurusha Yoga",
    condition: "土星入廟或入旺，且位於上升起算的第 1、4、7、10 宮。",
    meaning: "傳統上與耐力、紀律、承擔責任有關。",
  },
  gajakesari: {
    name: "Gajakesari Yoga",
    group: "月亮相關",
    condition: "木星位於月亮起算的第 1、4、7、10 宮。",
    meaning: "傳統上與判斷力、名聲、得人助力有關。實際強弱要看兩星的狀態。",
  },
  budhaditya: {
    name: "Budhaditya Yoga",
    group: "太陽相關",
    condition: "太陽與水星同在一個星座。",
    meaning: "傳統上與智識、分析能力有關。水星離太陽很近所以這個組合很常見，水星被燃燒時效果會打折。",
  },
  chandra_mangala: {
    name: "Chandra-Mangala Yoga",
    group: "月亮相關",
    condition: "月亮與火星同在一個星座。",
    meaning: "傳統上與賺錢的動力、果決的性格有關，也可能帶來情緒上的急躁。",
  },
  raja: {
    name: "Raja Yoga",
    group: "宮主結合",
    condition: "角宮（第 1、4、7、10 宮）的宮主與三方宮（第 1、5、9 宮）的宮主同座、互容，或互相 Drishti。",
    meaning: "傳統上與地位、成就、被賦予權責有關。發揮的時機通常落在相關星體的 Dasha。",
  },
  dhana: {
    name: "Dhana Yoga",
    group: "宮主結合",
    condition: "第 2、11 宮的宮主彼此結合，或與第 1、5、9 宮的宮主結合。",
    meaning: "傳統上與累積財富的機會有關。",
  },
  neecha_bhanga: {
    name: "Neecha Bhanga",
    group: "落陷解除",
    condition: "落陷的星，其所在星座的主星、在該星座入旺的星，或它旺位星座的主星，位於上升或月亮起算的角宮。",
    meaning: "傳統上認為落陷的弱點因此得到彌補，有時反而成為助力。",
  },
  harsha: {
    name: "Harsha Yoga",
    group: "Viparita Raja Yoga",
    condition: "第 6 宮的宮主落在第 6、8 或 12 宮。",
    meaning: "傳統上與克服對手、從困境中得利有關。",
  },
  sarala: {
    name: "Sarala Yoga",
    group: "Viparita Raja Yoga",
    condition: "第 8 宮的宮主落在第 6、8 或 12 宮。",
    meaning: "傳統上與面對危機時的韌性有關。",
  },
  vimala: {
    name: "Vimala Yoga",
    group: "Viparita Raja Yoga",
    condition: "第 12 宮的宮主落在第 6、8 或 12 宮。",
    meaning: "傳統上與節制、獨立自主有關。",
  },
  sunapha: {
    name: "Sunapha Yoga",
    group: "月亮相關",
    condition: "月亮的下一個星座有太陽與交點以外的星，而上一個星座沒有。",
    meaning: "傳統上與靠自己累積資源有關。",
  },
  anapha: {
    name: "Anapha Yoga",
    group: "月亮相關",
    condition: "月亮的上一個星座有太陽與交點以外的星，而下一個星座沒有。",
    meaning: "傳統上與儀態、名聲、身心安適有關。",
  },
  durudhara: {
    name: "Durudhara Yoga",
    group: "月亮相關",
    condition: "月亮的上一個與下一個星座都有太陽與交點以外的星。",
    meaning: "傳統上與資源充足、受到支持有關。",
  },
  kemadruma: {
    name: "Kemadruma Yoga",
    group: "月亮相關",
    condition: "月亮的上一個、下一個星座以及月亮所在的星座，都沒有太陽與交點以外的星。",
    meaning: "傳統上認為月亮缺乏支持，容易感到孤立。古典文獻列有多種減輕條件，不宜單獨看待。",
  },
  vesi: {
    name: "Vesi Yoga",
    group: "太陽相關",
    condition: "太陽的下一個星座有月亮與交點以外的星。",
    meaning: "傳統上依那顆星的性質，影響表達方式與處世態度。",
  },
  vosi: {
    name: "Vosi Yoga",
    group: "太陽相關",
    condition: "太陽的上一個星座有月亮與交點以外的星。",
    meaning: "傳統上依那顆星的性質，影響學習方式與內在動機。",
  },
  ubhayachari: {
    name: "Ubhayachari Yoga",
    group: "太陽相關",
    condition: "太陽的上一個與下一個星座都有月亮與交點以外的星。",
    meaning: "傳統上與均衡的個性、受人擁戴有關。",
  },
  parivartana: {
    name: "Parivartana Yoga",
    group: "互容",
    condition: "兩顆星互相落在對方主管的星座。",
    meaning: "兩顆星與它們所管的宮位因此緊密連結。好壞取決於牽涉到哪些宮位。",
  },
  kala_sarpa: {
    name: "Kala Sarpa Yoga",
    group: "交點相關",
    condition: "七曜全部落在羅睺與計都連線的同一側。",
    meaning: "這個組合不見於早期的古典文獻，各派看法分歧。一般解讀為人生主題集中、起伏明顯。",
  },
  mangal_dosha: {
    name: "Mangal Dosha",
    group: "合婚參考",
    condition: "火星位於上升起算的第 1、2、4、7、8 或 12 宮。",
    meaning: "合婚時的傳統參考項目，認為關係中容易有衝突。有多種抵銷條件，而且 12 個宮位中占了 6 個，約一半的盤都符合，不宜過度解讀。",
  },
  adhi: {
    name: "Adhi Yoga",
    group: "月亮相關",
    condition: "水星、木星、金星三顆吉星全部落在月亮起算的第 6、7、8 宮（三顆都要在，怎麼分布不拘）。",
    meaning: "傳統上與領導、管理的職位有關。也有只要求其中一兩顆吉星在這三宮的寬鬆讀法，這裡採三顆都在的版本。",
  },
  guru_mangala: {
    name: "Guru-Mangala Yoga",
    group: "宮主結合",
    condition: "木星與火星同在一個星座，或互在對方起算的第 7 個星座。",
    meaning: "傳統上與正直、有行動力地實踐理念有關。",
  },
  dharma_karmadhipati: {
    name: "Dharma-Karmadhipati Yoga",
    group: "宮主結合",
    condition: "第 9 宮的宮主與第 10 宮的宮主同在一個星座。兩宮同一個宮主時不算；互容或互相 Drishti 的情形列在 Raja Yoga。",
    meaning: "第 9 宮（Dharma）與第 10 宮（Karma）的結合，傳統上視為 Raja Yoga 裡最受重視的一種，與志業、名望有關。",
  },
  yogakaraka: {
    name: "Yogakaraka",
    group: "宮主結合",
    condition: "同一顆星同時主管角宮（第 4、7、10 宮之一）與三方宮（第 5、9 宮之一）。只有金牛、巨蟹、獅子、天秤、摩羯、水瓶上升有這樣的星。",
    meaning: "這顆星一身兼有角宮與三方宮的主管權，傳統上是這張盤最能帶來成果的星；實際表現看它的位置與強弱。",
  },
  shubha_kartari: {
    name: "Shubha Kartari Yoga",
    group: "上升相關",
    condition: "上升起算的第 2 宮與第 12 宮各有吉星（水星、木星、金星）；宮內另有其他星不影響判定。",
    meaning: "上升被吉星夾在中間，傳統上與受保護、給人好印象有關。",
  },
  pravrajya: {
    name: "Pravrajya Yoga",
    group: "星群",
    condition: "七曜之中有四顆以上同在一個星座。",
    meaning: "傳統上與出離、專注於單一志向有關。古典文獻還要看其中最強的星與是否被燃燒，這裡只列幾何條件。",
  },
  rajju: {
    name: "Rajju Yoga",
    group: "Nabhasa Yoga（Ashraya）",
    condition: "七曜全部落在啟動星座（牡羊、巨蟹、天秤、摩羯）。",
    meaning: "傳統上與好動、常在各地奔走有關。",
  },
  musala: {
    name: "Musala Yoga",
    group: "Nabhasa Yoga（Ashraya）",
    condition: "七曜全部落在固定星座（金牛、獅子、天蠍、水瓶）。",
    meaning: "傳統上與穩定、有恆產、重名譽有關。",
  },
  nala: {
    name: "Nala Yoga",
    group: "Nabhasa Yoga（Ashraya）",
    condition: "七曜全部落在變動星座（雙子、處女、射手、雙魚）。",
    meaning: "傳統上與靈巧、善於應變有關。",
  },
  gola: {
    name: "Gola Yoga",
    group: "Nabhasa Yoga（Sankhya）",
    condition: "七曜全部落在同一個星座。",
    meaning: "七曜集中的程度最高的一種。傳統上與資源集中在單一領域有關。",
  },
  yuga: {
    name: "Yuga Yoga",
    group: "Nabhasa Yoga（Sankhya）",
    condition: "七曜剛好分布在 2 個星座。",
    meaning: "只列星座個數；古典上其他 Nabhasa Yoga 成立時，不另外計這一類。",
  },
  shoola: {
    name: "Shoola Yoga",
    group: "Nabhasa Yoga（Sankhya）",
    condition: "七曜剛好分布在 3 個星座。",
    meaning: "只列星座個數；古典上其他 Nabhasa Yoga 成立時，不另外計這一類。",
  },
  kedara: {
    name: "Kedara Yoga",
    group: "Nabhasa Yoga（Sankhya）",
    condition: "七曜剛好分布在 4 個星座。",
    meaning: "傳統上與務實、靠耕耘累積有關。只列星座個數。",
  },
  pasha: {
    name: "Pasha Yoga",
    group: "Nabhasa Yoga（Sankhya）",
    condition: "七曜剛好分布在 5 個星座。",
    meaning: "傳統上與人際牽連多、事務繁雜有關。只列星座個數。",
  },
  dama: {
    name: "Dama Yoga",
    group: "Nabhasa Yoga（Sankhya）",
    condition: "七曜剛好分布在 6 個星座。",
    meaning: "傳統上與樂於助人、資源分散在多處有關。只列星座個數。",
  },
  veena: {
    name: "Veena Yoga",
    group: "Nabhasa Yoga（Sankhya）",
    condition: "七曜剛好分布在 7 個星座（每個星座一顆）。",
    meaning: "傳統上與多才多藝、興趣廣泛有關。只列星座個數。",
  },
  gada: {
    name: "Gada Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在相鄰的兩個角宮（第 1 與 4、4 與 7、7 與 10、10 與 1 宮），兩宮都有星。",
    meaning: "傳統上與勤於求財、積極進取有關。",
  },
  shakata: {
    name: "Shakata Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在第 1 宮與第 7 宮，兩宮都有星。",
    meaning: "傳統上與生活起伏、靠勞力維生有關。這裡指 Nabhasa 的 Shakata，不是月亮與木星的那一種。",
  },
  vihaga: {
    name: "Vihaga Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在第 4 宮與第 10 宮，兩宮都有星。",
    meaning: "傳統上與居無定所、擔任傳遞訊息的角色有關。",
  },
  shringataka: {
    name: "Shringataka Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在第 1、5、9 宮，三宮都有星。",
    meaning: "傳統上與晚年安樂、性情爽朗有關。",
  },
  hala: {
    name: "Hala Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在第 2、6、10 宮，或第 3、7、11 宮，或第 4、8、12 宮，三宮都有星。",
    meaning: "傳統上與務農、靠體力勞動有關。",
  },
  vajra: {
    name: "Vajra Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "吉星（水星、木星、金星）全部在第 1、7 宮，凶星（太陽、火星、土星）全部在第 4、10 宮。月亮不列入。",
    meaning: "傳統上認為人生的開頭與結尾順遂、中段辛苦。",
  },
  yava: {
    name: "Yava Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "凶星（太陽、火星、土星）全部在第 1、7 宮，吉星（水星、木星、金星）全部在第 4、10 宮。月亮不列入。",
    meaning: "傳統上認為人生的中段順遂、頭尾辛苦。",
  },
  kamala: {
    name: "Kamala Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在四個角宮（第 1、4、7、10 宮），四宮都有星。",
    meaning: "傳統上與名望、德行、長壽有關。",
  },
  vapi: {
    name: "Vapi Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在第 2、5、8、11 宮，或全部落在第 3、6、9、12 宮，四宮都有星。",
    meaning: "傳統上與善於儲蓄、生活安穩有關。",
  },
  chakra: {
    name: "Chakra Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在第 1、3、5、7、9、11 宮，六宮都有星。",
    meaning: "傳統上與地位崇高、受人擁戴有關。",
  },
  samudra: {
    name: "Samudra Yoga",
    group: "Nabhasa Yoga（Akriti）",
    condition: "七曜全部落在第 2、4、6、8、10、12 宮，六宮都有星。",
    meaning: "傳統上與富足、受人喜愛有關。",
  },
};

function grahaNames(reason: YogaReason): string[] {
  return (reason.grahas ?? []).map((g) => GRAHA_ZH[g]);
}

/** 把結構化的依據轉成一句中文 */
export function reasonText(reason: YogaReason): string {
  const g = grahaNames(reason);
  const h = reason.houses ?? [];
  const r = (reason.rashis ?? []).map((x) => RASHI_ZH[x]);
  switch (reason.code) {
    case "strong_in_kendra":
      return `${g[0]}入廟或入旺，位於第 ${h[0]} 宮`;
    case "kendra_from_moon":
      return `${g[0]}位於月亮起算的第 ${h[0]} 宮`;
    case "conjunction":
      return `${g.join("與")}同在${r[0]}`;
    case "lords_conjunct":
      return `第 ${h[0]} 宮主${g[0]}與第 ${h[1]} 宮主${g[1]}同座`;
    case "lords_exchange":
      return `第 ${h[0]} 宮主${g[0]}與第 ${h[1]} 宮主${g[1]}互容`;
    case "lords_mutual_aspect":
      return `第 ${h[0]} 宮主${g[0]}與第 ${h[1]} 宮主${g[1]}互相 Drishti`;
    case "nb_sign_lord_kendra":
      return `${g[0]}落陷；所在星座的主星${g[1]}位於角宮`;
    case "nb_exalted_here_kendra":
      return `${g[0]}落陷；在同一星座入旺的${g[1]}位於角宮`;
    case "nb_exalt_lord_kendra":
      return `${g[0]}落陷；它旺位星座的主星${g[1]}位於角宮`;
    case "lord_in_dusthana":
      return `第 ${h[0]} 宮主${g[0]}落在第 ${h[1]} 宮`;
    case "second_from_moon":
      return `月亮的下一個星座有${g.join("、")}`;
    case "twelfth_from_moon":
      return `月亮的上一個星座有${g.join("、")}`;
    case "moon_isolated":
      return "月亮的前後星座與本座都沒有其他星";
    case "second_from_sun":
      return `太陽的下一個星座有${g.join("、")}`;
    case "twelfth_from_sun":
      return `太陽的上一個星座有${g.join("、")}`;
    case "exchange":
      return `${g[0]}在${r[0]}、${g[1]}在${r[1]}，互在對方主管的星座`;
    case "all_one_side_of_nodes":
      return "七曜都在羅睺與計都連線的同一側";
    case "mars_in_house":
      return `火星位於第 ${h[0]} 宮`;
    case "seven_in_n_signs":
      return `七曜分布在 ${r.length} 個星座：${r.join("、")}`;
    case "seven_in_modality":
      return `七曜都在${["啟動", "固定", "變動"][h[0]]}星座`;
    case "seven_in_houses":
      return `七曜都在第 ${h.join("、")} 宮，而且每一宮都有星`;
    case "benefics_in_houses":
      return `吉星（${g.join("、")}）都在第 ${h.join("、")} 宮`;
    case "malefics_in_houses":
      return `凶星（${g.join("、")}）都在第 ${h.join("、")} 宮`;
    case "benefics_6_7_8_from_moon":
      return g.map((name, i) => `${name}在月亮起算的第 ${h[i]} 宮`).join("；");
    case "conj_or_opposite":
      return h[0] === 1 ? `${g.join("與")}同在一個星座` : `${g.join("與")}互在對方起算的第 7 個星座`;
    case "benefics_second_from_lagna":
      return `第 2 宮有${g.join("、")}`;
    case "benefics_twelfth_from_lagna":
      return `第 12 宮有${g.join("、")}`;
    case "yogakaraka":
      return `${g[0]}同時主管第 ${h.join("、")} 宮`;
    case "four_in_one_sign":
      return `${g.join("、")}同在${r[0]}`;
    case "note_combust":
      return `${g[0]}被太陽燃燒，效果減弱`;
    case "note_yogakaraka":
      return `${g[0]}同時主管角宮與三方宮（第 ${h.join("、")} 宮），是這張盤的 Yogakaraka`;
    case "note_kendra_from_moon":
      return `減輕條件：月亮起算的角宮有${g.join("、")}`;
    case "note_mars_strong":
      return "減輕條件：火星入廟或入旺";
    case "note_jupiter_influence":
      return "減輕條件：火星與木星同座或受木星 Drishti";
    default:
      return reason.code;
  }
}
