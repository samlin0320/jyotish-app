// SPDX-License-Identifier: AGPL-3.0-only
// 行星狀態（Avastha）三種：Baladi（年齡）、Jagradadi（醒夢睡）、Sayanadi（活動）。純函式。
//
// 一、Baladi Avastha，出處：Brihat Parashara Hora Shastra（BPHS）第 45 章。
//   每個星座分成五段、每段 6°。奇數星座依序是 Bala、Kumara、Yuva、Vriddha、Mrita；偶數星座順序相反。
//
// 二、Jagradadi Avastha，出處同章。
//   在自己的星座或旺位星座是 Jagrat（醒）；在敵星的星座或落陷星座是 Sushupti（睡）；
//   其餘（友星或中立星的星座）是 Swapna（夢）。敵友用自然關係（Naisargika Maitri）。
//   判定直接沿用命盤的尊貴（@/core/chart 的 dignityOf）。
//
// 三、Sayanadi Avastha，出處同章。
//   （C × P × A ＋ M ＋ G ＋ L）除以 12 的餘數就是十二種狀態的序號，餘 0 當作 12。
//     C＝該星所在星宿的序號（1 到 27）
//     P＝行星序號（太陽 1、月亮 2、火星 3、水星 4、木星 5、金星 6、土星 7、Rahu 8、Ketu 9）
//     A＝該星在所在星座裡的第幾個 3°20′ 段（1 到 9；是星座內的段數，不是 Navamsa 落在哪個星座）
//     M＝月亮所在星宿的序號
//     G＝出生時是日出後的第幾個 Ghati（一個 Ghati 24 分鐘；正在走的那一個，所以無條件進位）
//     L＝上升星座的序號（1 到 12）
//   同章另有 Cheshta 細分（Drishti／Cheshta／Vicheshta），要用到姓名第一個音的數值，
//   命盤沒有這項資料，這裡不計算。
import { dignityOf } from "../chart";
import { GRAHAS, RASHI_LORDS } from "../constants";
import type { GrahaId } from "../types";
import { naturalRelation, type NaturalRelation, type SevenId } from "./friendship";

export type BaladiState = "bala" | "kumara" | "yuva" | "vriddha" | "mrita";

/** 奇數星座的順序；偶數星座倒過來 */
export const BALADI_ORDER: readonly BaladiState[] = ["bala", "kumara", "yuva", "vriddha", "mrita"];
const BALADI_SPAN = 6;

/** @param rashi 星座，0 = 牡羊（第一個奇數星座） @param degree 星座內度數 */
export function baladiOf(rashi: number, degree: number): BaladiState {
  const part = Math.min(BALADI_ORDER.length - 1, Math.max(0, Math.floor(degree / BALADI_SPAN)));
  const isOddRashi = rashi % 2 === 0;
  return BALADI_ORDER[isOddRashi ? part : BALADI_ORDER.length - 1 - part];
}

export type JagradadiState = "jagrat" | "swapna" | "sushupti";
export type JagradadiBasis = "own_or_exalted" | "debilitated" | "enemy" | "friend_or_neutral";

export interface Jagradadi {
  state: JagradadiState;
  basis: JagradadiBasis;
  /** 所在星座的主星 */
  lord: GrahaId;
  /** 這顆星怎麼看星座主星；在自己的星座時為 null */
  relation: NaturalRelation | null;
}

export function jagradadiOf(id: SevenId, rashi: number, degree: number): Jagradadi {
  const lord = RASHI_LORDS[rashi];
  const relation = lord === id ? null : naturalRelation(id, lord);
  const dignity = dignityOf(id, rashi, degree);
  if (dignity === "exalted" || dignity === "moolatrikona" || dignity === "own") {
    return { state: "jagrat", basis: "own_or_exalted", lord, relation };
  }
  if (dignity === "debilitated") return { state: "sushupti", basis: "debilitated", lord, relation };
  if (dignity === "enemy") return { state: "sushupti", basis: "enemy", lord, relation };
  return { state: "swapna", basis: "friend_or_neutral", lord, relation };
}

/** 十二種 Sayanadi Avastha，序號 1 到 12 */
export const SAYANADI_NAMES: readonly string[] = [
  "Sayana",
  "Upavesana",
  "Netrapani",
  "Prakasana",
  "Gamana",
  "Agamana",
  "Sabha",
  "Agama",
  "Bhojana",
  "Nrityalipsa",
  "Kautuka",
  "Nidra",
];

const GHATI_MINUTES = 24;
const NAVAMSA_PARTS = 9;
const RASHI_SPAN = 30;

/** 出生時正在走的是日出後的第幾個 Ghati（從 1 起算） */
export function runningGhati(minutesSinceSunrise: number): number {
  return Math.floor(Math.max(0, minutesSinceSunrise) / GHATI_MINUTES) + 1;
}

/** 星座內度數落在第幾個 3°20′ 段（1 到 9） */
export function navamsaPartOf(degree: number): number {
  return Math.min(NAVAMSA_PARTS, Math.max(0, Math.floor((degree * NAVAMSA_PARTS) / RASHI_SPAN)) + 1);
}

export interface SayanadiGraha {
  id: GrahaId;
  /** 星座內度數 */
  degree: number;
  /** 所在星宿，0 到 26 */
  nakshatraIndex: number;
}

export interface SayanadiInput {
  grahas: readonly SayanadiGraha[];
  /** 月亮所在星宿，0 到 26 */
  moonNakshatraIndex: number;
  /** 從日出到出生經過的分鐘數 */
  minutesSinceSunrise: number;
  /** 上升星座，0 到 11 */
  lagnaRashi: number;
}

export interface SayanadiRow {
  id: GrahaId;
  /** C：星宿序號，1 到 27 */
  nakshatra: number;
  /** P：行星序號，1 到 9 */
  grahaNumber: number;
  /** A：星座內第幾個 3°20′ 段，1 到 9 */
  navamsaPart: number;
  /** C × P × A ＋ M ＋ G ＋ L */
  sum: number;
  /** 狀態序號，1 到 12 */
  index: number;
}

export interface SayanadiResult {
  /** M：月亮星宿的序號 */
  moonNakshatra: number;
  /** G：正在走的 Ghati */
  ghati: number;
  /** L：上升星座的序號 */
  lagna: number;
  rows: SayanadiRow[];
}

export function computeSayanadi(input: SayanadiInput): SayanadiResult {
  const moonNakshatra = input.moonNakshatraIndex + 1;
  const ghati = runningGhati(input.minutesSinceSunrise);
  const lagna = input.lagnaRashi + 1;
  const rows = input.grahas.map((g): SayanadiRow => {
    const nakshatra = g.nakshatraIndex + 1;
    const grahaNumber = GRAHAS.indexOf(g.id) + 1;
    const navamsaPart = navamsaPartOf(g.degree);
    const sum = nakshatra * grahaNumber * navamsaPart + moonNakshatra + ghati + lagna;
    return { id: g.id, nakshatra, grahaNumber, navamsaPart, sum, index: sum % 12 === 0 ? 12 : sum % 12 };
  });
  return { moonNakshatra, ghati, lagna, rows };
}
