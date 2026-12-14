// SPDX-License-Identifier: AGPL-3.0-only
// 本命盤「特徵」分頁的計算：互容、接納、映點／反映點、緊要度數、星座曜升度數、同度。
//
// 判定方式（規則是依參考站公開示範盤的輸出反推出來的，對方沒有公布規則；核對結果見交接筆記）：
// - 尊貴取五種有主星的：本垣（廟）、曜升（旺）、三分、界、面（十度）。界用埃及界，
//   三分性採都洛西亞斯的三顆（晝主星、夜主星、共同主星），不分晝夜一律算（與尊貴分數那一頁不同）。
// - 「被接納」要有本垣、曜升、三分或界其中一種；只有面（十度）太弱，不足以成立接納，但會一起顯示。
// - 落在自己廟宮的星不算「被接納」：它已經在自己家裡，不需要別人收容。
// - 互容：A 被 B 接納，B 也被 A 接納。兩顆星另外成相位時寫成「互容接納」。
// - 接納（單向）：B 在 A 的位置上有本垣或曜升（傳統上的強接納），而且兩顆星成相位，A 沒有回敬。
// - 映點／反映點：兩顆星互成映點或反映點，容許度預設 2°。
// - 緊要度數、星座曜升度數：見 degrees.ts。
// - 同度：兩顆星在各自星座裡的整數度相同。
// 參與的星體：互容與接納只看七顆古典行星（其餘三顆沒有尊貴），其他項目看十顆行星。
import { degreeInRashi, norm360, rashiOf } from "@/core/zodiac";
import { antiscion, contraAntiscion } from "@/western/classical/antiscia";
import { TRIPLICITY_RULERS, faceRulerOf, termRulerOf } from "@/western/classical/dignities";
import { aspectBetween, signedDifference } from "@/western/aspects";
import { CLASSICAL, SIGN_EXALTED, SIGN_RULERS, elementOf } from "@/western/constants";
import type { AspectId, Orbs, PlanetId } from "@/western/types";
import { criticalDegreeAt, exaltationDegreeAt, type Modality } from "./degrees";

/** 接納用得到的五種尊貴 */
export type ReceptionKind = "domicile" | "exaltation" | "triplicity" | "term" | "face";

export const RECEPTION_ORDER: readonly ReceptionKind[] = ["domicile", "exaltation", "triplicity", "term", "face"];

/** 強接納（單向接納）只認這兩種 */
const STRONG: readonly ReceptionKind[] = ["domicile", "exaltation"];

/** 單靠「面」太弱，不足以成立接納 */
const TOO_WEAK_ALONE: ReceptionKind = "face";

export interface FeatureInput {
  id: PlanetId;
  longitude: number;
  /** 每日黃經速度，用來判定入相出相 */
  speed: number;
}

/** ruler 這顆星在這個黃經上握有哪幾種尊貴 */
export function receptionsAt(ruler: PlanetId, longitude: number): ReceptionKind[] {
  const lon = norm360(longitude);
  const sign = rashiOf(lon);
  const triplicity = TRIPLICITY_RULERS[elementOf(sign)];
  const found: ReceptionKind[] = [];
  if (SIGN_RULERS[sign] === ruler) found.push("domicile");
  if (SIGN_EXALTED[sign] === ruler) found.push("exaltation");
  if (triplicity.day === ruler || triplicity.night === ruler || triplicity.participating === ruler) {
    found.push("triplicity");
  }
  if (termRulerOf(lon) === ruler) found.push("term");
  if (faceRulerOf(lon) === ruler) found.push("face");
  return found;
}

export interface MutualReceptionFeature {
  kind: "mutualReception";
  a: PlanetId;
  b: PlanetId;
  /** b 在 a 的位置上握有的尊貴 */
  atA: ReceptionKind[];
  /** a 在 b 的位置上握有的尊貴 */
  atB: ReceptionKind[];
  /** 兩顆星之間的相位；沒有相位時為 null */
  aspect: AspectId | null;
}

export interface ReceptionFeature {
  kind: "reception";
  /** 被接納的那一顆 */
  received: PlanetId;
  /** 接納的那一顆 */
  by: PlanetId;
  dignities: ReceptionKind[];
  aspect: AspectId;
}

export interface AntisciaFeature {
  kind: "antiscia";
  a: PlanetId;
  b: PlanetId;
  /** true 為反映點 */
  contra: boolean;
  orb: number;
}

export interface CriticalDegreeFeature {
  kind: "criticalDegree";
  id: PlanetId;
  sign: number;
  degree: number;
  modality: Modality;
  critical: number;
}

export interface ExaltationDegreeFeature {
  kind: "exaltationDegree";
  id: PlanetId;
  sign: number;
  /** 這個星座的曜升度數 */
  exaltDegree: number;
  /** 實際位置減掉曜升度數 */
  delta: number;
}

export interface SameDegreeFeature {
  kind: "sameDegree";
  a: PlanetId;
  b: PlanetId;
  /** 兩顆星共有的整數度 */
  degree: number;
}

export type ChartFeature =
  | MutualReceptionFeature
  | ReceptionFeature
  | AntisciaFeature
  | CriticalDegreeFeature
  | ExaltationDegreeFeature
  | SameDegreeFeature;

/** 這顆星是不是落在自己的廟宮（在自己家裡，不需要被接納） */
export function isAtHome(id: PlanetId, longitude: number): boolean {
  return SIGN_RULERS[rashiOf(norm360(longitude))] === id;
}

/**
 * host 這顆星在這個位置上，有沒有被 ruler 接納。
 * 回傳握有的尊貴；沒有成立接納時回傳空陣列（只有面，或 host 本來就在自己廟宮）。
 */
export function receptionOf(host: PlanetId, hostLongitude: number, ruler: PlanetId): ReceptionKind[] {
  if (isAtHome(host, hostLongitude)) return [];
  const kinds = receptionsAt(ruler, hostLongitude);
  if (kinds.length === 0) return [];
  if (kinds.every((k) => k === TOO_WEAK_ALONE)) return [];
  return kinds;
}

export interface FeatureOptions {
  /** 映點與反映點的容許度（度） */
  antisciaOrb?: number;
  /** 曜升度數的容許度（度） */
  exaltationOrb?: number;
}

function aspectIdBetween(a: FeatureInput, b: FeatureInput, orbs: Orbs): AspectId | null {
  const found = aspectBetween({ id: a.id, longitude: a.longitude, speed: a.speed }, { id: b.id, longitude: b.longitude, speed: b.speed }, orbs);
  return found ? found.type : null;
}

/** 整張盤的特徵清單，依「互容 → 接納 → 映點 → 緊要度數 → 曜升度數 → 同度」排列 */
export function chartFeatures(points: FeatureInput[], orbs: Orbs, options: FeatureOptions = {}): ChartFeature[] {
  const antisciaOrb = options.antisciaOrb ?? 2;
  const exaltationOrb = options.exaltationOrb ?? 1;

  const mutual: MutualReceptionFeature[] = [];
  const receptions: ReceptionFeature[] = [];
  const antiscia: AntisciaFeature[] = [];
  const critical: CriticalDegreeFeature[] = [];
  const exaltation: ExaltationDegreeFeature[] = [];
  const same: SameDegreeFeature[] = [];

  const classical = points.filter((p) => CLASSICAL.includes(p.id));

  for (let i = 0; i < classical.length; i += 1) {
    for (let j = i + 1; j < classical.length; j += 1) {
      const a = classical[i];
      const b = classical[j];
      const atA = receptionOf(a.id, a.longitude, b.id);
      const atB = receptionOf(b.id, b.longitude, a.id);
      const aspect = aspectIdBetween(a, b, orbs);
      if (atA.length > 0 && atB.length > 0) {
        mutual.push({ kind: "mutualReception", a: a.id, b: b.id, atA, atB, aspect });
        continue;
      }
      if (!aspect) continue;
      // 單向接納只認本垣與曜升
      if (atA.length > 0 && atA.some((k) => STRONG.includes(k))) {
        receptions.push({ kind: "reception", received: a.id, by: b.id, dignities: atA, aspect });
      } else if (atB.length > 0 && atB.some((k) => STRONG.includes(k))) {
        receptions.push({ kind: "reception", received: b.id, by: a.id, dignities: atB, aspect });
      }
    }
  }

  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const a = points[i];
      const b = points[j];
      for (const contra of [false, true]) {
        const target = contra ? contraAntiscion(a.longitude) : antiscion(a.longitude);
        const orb = Math.abs(signedDifference(target, b.longitude));
        if (orb <= antisciaOrb) antiscia.push({ kind: "antiscia", a: a.id, b: b.id, contra, orb });
      }
      if (Math.floor(degreeInRashi(norm360(a.longitude))) === Math.floor(degreeInRashi(norm360(b.longitude)))) {
        same.push({ kind: "sameDegree", a: a.id, b: b.id, degree: Math.floor(degreeInRashi(norm360(a.longitude))) });
      }
    }
  }

  for (const p of points) {
    const hit = criticalDegreeAt(p.longitude);
    if (hit) {
      critical.push({
        kind: "criticalDegree",
        id: p.id,
        sign: rashiOf(norm360(p.longitude)),
        degree: degreeInRashi(norm360(p.longitude)),
        modality: hit.modality,
        critical: hit.degree,
      });
    }
    const exalt = exaltationDegreeAt(p.longitude, exaltationOrb);
    if (exalt) {
      exaltation.push({
        kind: "exaltationDegree",
        id: p.id,
        sign: exalt.sign,
        exaltDegree: exalt.degree,
        delta: exalt.delta,
      });
    }
  }

  antiscia.sort((x, y) => x.orb - y.orb);
  return [...mutual, ...receptions, ...antiscia, ...critical, ...exaltation, ...same];
}
