// SPDX-License-Identifier: AGPL-3.0-only
// 心境狀態（Mood Avastha）：Deeptadi 九種裡的八種，加上 Lajjitadi 六種。純函式，只處理七曜。
// 出處：Brihat Parashara Hora Shastra（BPHS）第 45 章。各狀態各自判定，可以同時成立，不排優先順序。
//
// 共同的前提：
//   - 同座（Yuti）指落在同一個星座；Rahu、Ketu 可以是同座的對象。
//   - 相位用七曜的完整 Graha Drishti（第 7 座；火星加第 4、8 座，木星加第 5、9 座，土星加第 3、10 座）；
//     Rahu、Ketu 不投相位。
//   - 敵友用自然關係（Naisargika Maitri），所以不會有「大友」「大敵」；
//     Deeptadi 裡以大友星座定義的那一種在這個前提下不會出現，這裡不列。
//   - 吉星固定是木星、金星；凶星固定是太陽、火星、土星、Rahu、Ketu；月亮與水星兩邊都不算。
//     （由畫面歸納：參考站三筆示範盤的月亮都是虧月、水星都與太陽同座，
//     看不出它是否依月相或同座的星改判，所以這裡不替這兩顆星下判斷。）
//
// Deeptadi：
//   Deepta   在旺位星座
//   Swastha  在自己的星座
//   Saanta／Deena／Duhkhita  星座主星是友／中立／敵（成因星是星座主星）
//   Vikala   與凶星同座。BPHS 的原文是「與凶星同座」；參考站三筆示範盤裡，只和一顆凶星同座的
//            九個例子都沒有標 Vikala，唯一標出的例子同座有兩顆凶星，所以這裡取「同座有兩顆以上凶星」。
//            由畫面歸納，正例只有一筆（第三筆示範盤的月亮），其餘兩筆只驗證到「不成立」，可信度有限。
//   Khala    星座主星是凶星（太陽、火星、土星；自己就是主星也算）。由畫面歸納，三筆都一致。
//   Kopita   與太陽相距不到 6°（和燃燒的門檻無關）
//
// Lajjitadi：
//   Lajjita    在第 5 宮，而且與 Rahu、Ketu、太陽、土星或火星同座。三筆示範盤都沒有例子，照 BPHS 原文。
//   Garvita    在旺位星座或 Moolatrikona
//   Kshudhita  在敵星的星座、與敵星同座、受敵星相位，或與土星同座
//   Trishita   在水象星座、受凶星相位，而且沒有吉星相位
//   Mudita     在友星的星座，或與吉星同座，或受吉星相位
//   Kshobhita  與太陽同座，而且與凶星同座或受凶星、敵星相位。參考站把太陽本身算作同座的凶星，
//              所以與太陽同座就成立（由畫面歸納，兩筆正例）；其他同座的凶星與投相位的凶星、敵星一併列為成因。
import { dignityOf } from "../chart";
import { DRISHTI_HOUSES, EXALTATION, GRAHAS, RASHI_LORDS } from "../constants";
import type { GrahaId } from "../types";
import { angularDistance, houseFrom } from "../zodiac";
import { SEVEN_IDS, naturalRelation, type NaturalRelation, type SevenId } from "./friendship";

export type MoodState =
  | "deepta"
  | "swastha"
  | "saanta"
  | "deena"
  | "duhkhita"
  | "vikala"
  | "khala"
  | "kopita"
  | "lajjita"
  | "garvita"
  | "kshudhita"
  | "trishita"
  | "mudita"
  | "kshobhita";

export interface MoodEntry {
  state: MoodState;
  /** 讓這個狀態成立的星；只看自己的位置就成立的狀態是空的 */
  triggers: GrahaId[];
}

export interface MoodGraha {
  id: GrahaId;
  rashi: number;
  /** 星座內度數 */
  degree: number;
  /** 黃經，0 到 360 */
  longitude: number;
}

export interface MoodInput {
  /** 九曜的位置；至少要有七曜 */
  grahas: readonly MoodGraha[];
  /** 上升星座；出生時間不明時傳 null，此時不判定 Lajjita */
  lagnaRashi: number | null;
}

export interface MoodRow {
  id: SevenId;
  entries: MoodEntry[];
}

const BENEFICS: readonly GrahaId[] = ["jupiter", "venus"];
const MALEFICS: readonly GrahaId[] = ["sun", "mars", "saturn", "rahu", "ketu"];
/** 巨蟹、天蠍、雙魚 */
const WATERY_RASHIS: readonly number[] = [3, 7, 11];
const LAJJITA_HOUSE = 5;
const LAJJITA_COMPANIONS: readonly GrahaId[] = ["rahu", "ketu", "sun", "saturn", "mars"];
export const KOPITA_ORB = 6;
const VIKALA_MIN_MALEFICS = 2;

const RELATION_STATE: Record<NaturalRelation, MoodState> = { friend: "saanta", neutral: "deena", enemy: "duhkhita" };

/** 判定一顆星時用到的周邊資料 */
interface Scene {
  self: MoodGraha;
  lord: GrahaId;
  /** 同星座的其他星，照九曜的固定順序 */
  conjunct: GrahaId[];
  /** 對這顆星投完整相位的七曜 */
  aspectedBy: GrahaId[];
  sunLongitude: number;
  lagnaRashi: number | null;
}

/** 成立時回傳成因星（可以是空的），不成立回傳 null */
type Rule = (scene: Scene) => readonly GrahaId[] | null;

const when = (holds: boolean, triggers: readonly GrahaId[] = []): readonly GrahaId[] | null => (holds ? triggers : null);
const unlessEmpty = (triggers: readonly GrahaId[]): readonly GrahaId[] | null => (triggers.length > 0 ? triggers : null);
const isEnemyOf = (scene: Scene, other: GrahaId): boolean => naturalRelation(scene.self.id, other) === "enemy";
const lordIf = (scene: Scene, relation: NaturalRelation): GrahaId[] =>
  scene.lord !== scene.self.id && naturalRelation(scene.self.id, scene.lord) === relation ? [scene.lord] : [];

const kshudhita: Rule = (scene) =>
  unlessEmpty([
    ...scene.conjunct.filter((id) => id === "saturn" || isEnemyOf(scene, id)),
    ...scene.aspectedBy.filter((id) => isEnemyOf(scene, id)),
    ...lordIf(scene, "enemy"),
  ]);

const trishita: Rule = (scene) => {
  const malefics = scene.aspectedBy.filter((id) => MALEFICS.includes(id));
  const hasBeneficAspect = scene.aspectedBy.some((id) => BENEFICS.includes(id));
  return when(WATERY_RASHIS.includes(scene.self.rashi) && malefics.length > 0 && !hasBeneficAspect, malefics);
};

const mudita: Rule = (scene) =>
  unlessEmpty([
    ...scene.conjunct.filter((id) => BENEFICS.includes(id)),
    ...scene.aspectedBy.filter((id) => BENEFICS.includes(id)),
    ...lordIf(scene, "friend"),
  ]);

const kshobhita: Rule = (scene) =>
  when(scene.self.id !== "sun" && scene.conjunct.includes("sun"), [
    "sun",
    ...scene.conjunct.filter((id) => id !== "sun" && MALEFICS.includes(id)),
    ...scene.aspectedBy.filter((id) => MALEFICS.includes(id) || isEnemyOf(scene, id)),
  ]);

const lajjita: Rule = (scene) => {
  const inFifth = scene.lagnaRashi !== null && houseFrom(scene.lagnaRashi, scene.self.rashi) === LAJJITA_HOUSE;
  return inFifth ? unlessEmpty(scene.conjunct.filter((id) => LAJJITA_COMPANIONS.includes(id))) : null;
};

const garvita: Rule = (scene) => {
  const { id, rashi, degree } = scene.self;
  return when(EXALTATION[id]?.rashi === rashi || dignityOf(id, rashi, degree) === "moolatrikona");
};

const vikala: Rule = (scene) => {
  const malefics = scene.conjunct.filter((id) => MALEFICS.includes(id));
  return when(malefics.length >= VIKALA_MIN_MALEFICS, malefics);
};

const relationRule =
  (relation: NaturalRelation): Rule =>
  (scene) =>
    unlessEmpty(lordIf(scene, relation));

/** 輸出的順序：先 Deeptadi，再 Lajjitadi（BPHS 的列舉順序） */
const RULES: readonly (readonly [MoodState, Rule])[] = [
  ["deepta", (scene) => when(EXALTATION[scene.self.id]?.rashi === scene.self.rashi)],
  ["swastha", (scene) => when(scene.lord === scene.self.id)],
  [RELATION_STATE.friend, relationRule("friend")],
  [RELATION_STATE.neutral, relationRule("neutral")],
  [RELATION_STATE.enemy, relationRule("enemy")],
  ["vikala", vikala],
  ["khala", (scene) => when(scene.lord !== "rahu" && scene.lord !== "ketu" && MALEFICS.includes(scene.lord), [scene.lord])],
  ["kopita", (scene) => when(scene.self.id !== "sun" && angularDistance(scene.self.longitude, scene.sunLongitude) < KOPITA_ORB, ["sun"])],
  ["lajjita", lajjita],
  ["garvita", garvita],
  ["kshudhita", kshudhita],
  ["trishita", trishita],
  ["mudita", mudita],
  ["kshobhita", kshobhita],
];

/** by 這顆星（在 fromRashi）是否以完整 Graha Drishti 照到 targetRashi */
function aspectsRashi(by: GrahaId, fromRashi: number, targetRashi: number): boolean {
  return DRISHTI_HOUSES[by]?.includes(houseFrom(fromRashi, targetRashi)) ?? false;
}

function sceneOf(self: MoodGraha, input: MoodInput, sunLongitude: number): Scene {
  const others = GRAHAS.flatMap((id) => input.grahas.filter((g) => g.id === id && g.id !== self.id));
  return {
    self,
    lord: RASHI_LORDS[self.rashi],
    conjunct: others.filter((g) => g.rashi === self.rashi).map((g) => g.id),
    aspectedBy: others.filter((g) => aspectsRashi(g.id, g.rashi, self.rashi)).map((g) => g.id),
    sunLongitude,
    lagnaRashi: input.lagnaRashi,
  };
}

/** 七曜各自成立的心境狀態，依固定順序排列；成因星不重複 */
export function moodAvasthas(input: MoodInput): MoodRow[] {
  const sun = input.grahas.find((g) => g.id === "sun");
  if (!sun) throw new Error("命盤缺少 sun");
  return SEVEN_IDS.map((id) => {
    const self = input.grahas.find((g) => g.id === id);
    if (!self) throw new Error(`命盤缺少 ${id}`);
    const scene = sceneOf(self, input, sun.longitude);
    const entries = RULES.flatMap(([state, rule]): MoodEntry[] => {
      const triggers = rule(scene);
      return triggers === null ? [] : [{ state, triggers: [...new Set(triggers)] }];
    });
    return { id, entries };
  });
}
