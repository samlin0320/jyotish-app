// SPDX-License-Identifier: AGPL-3.0-only
// Shadbala（六力）核心計算。純函式：輸入是已算好的天文量，不存取星曆、網路或儲存空間。
//
// 採用的規則（各項的公式與出處都寫在該函式上方）：
//   - Brihat Parashara Hora Shastra（BPHS）第 27 章「Shadbala」
//   - B. V. Raman《Graha and Bhava Balas》的計算步驟（日常實作最通行的版本）
//   - Surya Siddhanta 的 Ahargana（Abda／Masa 主星）
//   - Jean Meeus《Astronomical Algorithms》表 31.A 的行星平均黃經（Cheshta Bala 用）
// 單位：Shashtiamsa（Virupa）。60 Shashtiamsa = 1 Rupa。
import { EXALTATION, MOOLATRIKONA, NATURAL_ENEMIES, NATURAL_FRIENDS, RASHI_LORDS, SEVEN } from "../constants";
import type { GrahaId } from "../types";
import { angularDistance, degreeInRashi, houseFrom, navamsaRashiOf, norm360, rashiOf } from "../zodiac";

export type SevenId = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn";

/** 古典的最低門檻（Rupa）。出處：BPHS 27 章，Raman 同 */
export const REQUIRED_RUPA: Record<SevenId, number> = {
  sun: 6.5,
  moon: 6,
  mars: 5,
  mercury: 7,
  jupiter: 6.5,
  venus: 5.5,
  saturn: 5,
};

/** Naisargika Bala：固定值。出處：BPHS 27 章（60、51.43、42.86、34.29、25.71、17.14、8.57） */
export const NAISARGIKA: Record<SevenId, number> = {
  sun: 60,
  moon: 51.43,
  venus: 42.86,
  jupiter: 34.29,
  mercury: 25.71,
  mars: 17.14,
  saturn: 8.57,
};

/** 星期主星，0 = 日曜日 */
export const WEEKDAY_LORDS: SevenId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

/** Hora 主星的順序（Chaldean，由快到慢的反向）：從該日主星起依序往下輪 */
const HORA_ORDER: SevenId[] = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];

// ───────────────────────── 分盤（Saptavargaja 用的最小版本）─────────────────────────

const isOddSign = (rashi: number) => rashi % 2 === 0; // 0 = Mesha 是第 1 座（奇數座）

/** D2 Hora（Parashara）：奇數座前 15° 屬 Simha（太陽）、後 15° 屬 Karka（月亮）；偶數座相反 */
export function horaRashi(longitude: number): number {
  const r = rashiOf(longitude);
  const first = degreeInRashi(longitude) < 15;
  return isOddSign(r) === first ? 4 : 3;
}

/** D3 Drekkana（Parashara）：每 10° 依序為本座、第 5 座、第 9 座 */
export function drekkanaRashi(longitude: number): number {
  const part = Math.floor(degreeInRashi(longitude) / 10);
  return (rashiOf(longitude) + part * 4) % 12;
}

/** D7 Saptamsa：每 30/7 度一份；奇數座從本座起、偶數座從第 7 座起 */
export function saptamsaRashi(longitude: number): number {
  const part = Math.min(6, Math.floor(degreeInRashi(longitude) / (30 / 7)));
  const start = isOddSign(rashiOf(longitude)) ? rashiOf(longitude) : (rashiOf(longitude) + 6) % 12;
  return (start + part) % 12;
}

/** D12 Dwadashamsa：每 2.5° 一份，從本座起依序 */
export function dwadashamsaRashi(longitude: number): number {
  const part = Math.min(11, Math.floor(degreeInRashi(longitude) / 2.5));
  return (rashiOf(longitude) + part) % 12;
}

/**
 * D30 Trimshamsa（Parashara）：
 * 奇數座 0–5 Mars（Mesha）、5–10 Saturn（Kumbha）、10–18 Jupiter（Dhanu）、18–25 Mercury（Mithuna）、25–30 Venus（Tula）；
 * 偶數座反向：0–5 Venus（Vrishabha）、5–12 Mercury（Kanya）、12–20 Jupiter（Meena）、20–25 Saturn（Makara）、25–30 Mars（Vrishchika）。
 */
export function trimshamsaRashi(longitude: number): number {
  const d = degreeInRashi(longitude);
  if (isOddSign(rashiOf(longitude))) {
    if (d < 5) return 0;
    if (d < 10) return 10;
    if (d < 18) return 8;
    if (d < 25) return 2;
    return 6;
  }
  if (d < 5) return 1;
  if (d < 12) return 5;
  if (d < 20) return 11;
  if (d < 25) return 9;
  return 7;
}

/** 七個分盤（D1、D2、D3、D7、D9、D12、D30）的星座 */
export function saptavargaRashis(longitude: number): number[] {
  return [
    rashiOf(longitude),
    horaRashi(longitude),
    drekkanaRashi(longitude),
    saptamsaRashi(longitude),
    navamsaRashiOf(longitude),
    dwadashamsaRashi(longitude),
    trimshamsaRashi(longitude),
  ];
}

// ───────────────────────── 輸入與輸出 ─────────────────────────

export interface ShadbalaGrahaInput {
  /** 恆星黃經（Lahiri） */
  longitude: number;
  /** 黃緯（度，北為正） */
  latitude: number;
  /** 真赤緯（度，北為正） */
  declination: number;
  /** 每日黃經速度（未用於計分，僅供顯示） */
  speed: number;
  /** 整宮制宮位 1 到 12 */
  house: number;
}

export interface ShadbalaInput {
  grahas: Record<SevenId, ShadbalaGrahaInput>;
  /** 恆星黃經：上升點與天頂（MC） */
  ascendant: number;
  midheaven: number;
  /** 真黃赤交角（度） */
  obliquity: number;
  /** 太陽時角（度，−180 到 180）：0 = 正午、±180 = 子夜 */
  sunHourAngle: number;
  /** 出生時刻、當日日出、日落、次日日出，皆為儒略日（UT） */
  birthJd: number;
  sunriseJd: number;
  sunsetJd: number;
  nextSunriseJd: number;
  /** 以日出為一日之始的星期，0 = 日曜日 */
  vara: number;
  /** 該日（日出起算的當地民用日期）的 Julian Day Number（正午整數） */
  varaDayJdn: number;
  /** 本命盤的平均黃經資料，供 Cheshta Bala：各星的平均（日心／日）恆星黃經與 Seeghrochcha */
  cheshtaMean: Record<"mars" | "mercury" | "jupiter" | "venus" | "saturn", { seeghra: number; madhya: number }>;
}

export interface SthanaBala {
  uchcha: number;
  saptavargaja: number;
  ojayugma: number;
  kendradi: number;
  drekkana: number;
  total: number;
}

export interface KalaBala {
  natonnata: number;
  paksha: number;
  tribhaga: number;
  abda: number;
  masa: number;
  vara: number;
  hora: number;
  ayana: number;
  yuddha: number;
  total: number;
}

export interface PlanetShadbala {
  id: SevenId;
  sthana: SthanaBala;
  dig: number;
  kala: KalaBala;
  cheshta: number;
  /** 運動力是否計入總分。日、月的 Cheshta 就是 Ayana／Paksha，已在時間力裡，預設不重複計入 */
  cheshtaCounted: boolean;
  naisargika: number;
  drik: number;
  /** 六項合計（Shashtiamsa） */
  total: number;
  /** 六項合計（Rupa） */
  rupa: number;
  /** 古典門檻（Rupa） */
  required: number;
  /** 是否達標 */
  passed: boolean;
  /** 滿足率：total Rupa ÷ 門檻 */
  ratio: number;
  /** 差額（Rupa）：總分 − 門檻，正為超出、負為不足 */
  surplus: number;
}

export interface ShadbalaResult {
  planets: Record<SevenId, PlanetShadbala>;
  /** 發生行星戰爭的組合 [勝者, 敗者] */
  wars: [SevenId, SevenId][];
}

// ───────────────────────── Sthana Bala ─────────────────────────

/**
 * Uchcha Bala：行星與其入弱點的角距 ÷ 3（0 到 60）。入旺度數為 60、入弱度數為 0。
 * 出處：BPHS 27 章；Raman。
 */
export function uchchaBala(id: SevenId, longitude: number): number {
  const exalt = EXALTATION[id]!;
  const debil = norm360(exalt.rashi * 30 + exalt.degree + 180);
  return angularDistance(longitude, debil) / 3;
}

type Relation = "adhimitra" | "mitra" | "sama" | "shatru" | "adhishatru" | "own";

/** 暫時友敵：在對方的 2、3、4、10、11、12 宮為友，其餘為敵。出處：BPHS 3 章 */
function temporaryFriend(fromRashi: number, toRashi: number): boolean {
  const h = houseFrom(fromRashi, toRashi);
  return [2, 3, 4, 10, 11, 12].includes(h);
}

/**
 * 複合友敵（Panchadha Maitri）：自然友敵加上暫時友敵。
 * 友＋友 = Adhimitra；友＋中 = Mitra；中＋中、友＋敵 = Sama；敵＋中 = Shatru；敵＋敵 = Adhishatru。
 * 暫時友敵以 D1 的星座位置判定（Raman 的作法）。
 */
export function compoundRelation(id: SevenId, other: SevenId, d1Rashis: Record<SevenId, number>): Relation {
  const natural = NATURAL_FRIENDS[id]?.includes(other) ? 1 : NATURAL_ENEMIES[id]?.includes(other) ? -1 : 0;
  const temp = temporaryFriend(d1Rashis[id], d1Rashis[other]) ? 1 : -1;
  const score = natural + temp;
  if (score === 2) return "adhimitra";
  if (score === 1) return "mitra";
  if (score === 0) return "sama";
  if (score === -1) return "shatru";
  return "adhishatru";
}

const RELATION_POINTS: Record<Relation, number> = {
  own: 30,
  adhimitra: 22.5,
  mitra: 15,
  sama: 7.5,
  shatru: 3.75,
  adhishatru: 1.875,
};

/**
 * Saptavargaja Bala：七個分盤（D1、D2、D3、D7、D9、D12、D30）中，行星所在星座依與星座主星的關係給分。
 * Moolatrikona 45（只在 D1、且度數在範圍內）、自宮 30、Adhimitra 22.5、Mitra 15、Sama 7.5、Shatru 3.75、Adhishatru 1.875。
 * 出處：BPHS 27 章。
 */
export function saptavargajaBala(
  id: SevenId,
  longitude: number,
  d1Rashis: Record<SevenId, number>,
): number {
  const rashis = saptavargaRashis(longitude);
  let total = 0;
  rashis.forEach((rashi, index) => {
    const lord = RASHI_LORDS[rashi] as SevenId;
    if (index === 0) {
      const mt = MOOLATRIKONA[id];
      if (mt && mt.rashi === rashi && degreeInRashi(longitude) >= mt.from && degreeInRashi(longitude) < mt.to) {
        total += 45;
        return;
      }
    }
    total += lord === id ? RELATION_POINTS.own : RELATION_POINTS[compoundRelation(id, lord, d1Rashis)];
  });
  return total;
}

/**
 * Ojayugma Bala：月亮、金星在偶數座（D1）與偶數 Navamsa 各得 15；其餘五星在奇數座與奇數 Navamsa 各得 15。
 * 出處：BPHS 27 章。
 */
export function ojayugmaBala(id: SevenId, longitude: number): number {
  const even = (rashi: number) => !isOddSign(rashi);
  const female = id === "moon" || id === "venus";
  let total = 0;
  if (even(rashiOf(longitude)) === female) total += 15;
  if (even(navamsaRashiOf(longitude)) === female) total += 15;
  return total;
}

/** Kendradi Bala：Kendra（1、4、7、10）60、Panaphara（2、5、8、11）30、Apoklima（3、6、9、12）15。整宮制。出處：BPHS 27 章 */
export function kendradiBala(house: number): number {
  if ([1, 4, 7, 10].includes(house)) return 60;
  if ([2, 5, 8, 11].includes(house)) return 30;
  return 15;
}

/**
 * Drekkana Bala：男性星（日、火、木）在第一個 Drekkana、中性星（水、土）在第二個、女性星（月、金）在第三個，得 15。
 * 出處：BPHS 27 章。
 */
export function drekkanaBala(id: SevenId, longitude: number): number {
  const part = Math.floor(degreeInRashi(longitude) / 10);
  const want = id === "sun" || id === "mars" || id === "jupiter" ? 0 : id === "mercury" || id === "saturn" ? 1 : 2;
  return part === want ? 15 : 0;
}

// ───────────────────────── Dig Bala ─────────────────────────

/**
 * Dig Bala：行星與其「無力點」的角距 ÷ 3（0 到 60）。
 * 木星、水星在第 1 宮（上升點）最強，無力點為下降點；太陽、火星在第 10 宮（MC）最強，無力點為天底（IC）；
 * 土星在第 7 宮最強，無力點為上升點；月亮、金星在第 4 宮最強，無力點為 MC。出處：BPHS 27 章。
 */
export function digBala(id: SevenId, longitude: number, ascendant: number, midheaven: number): number {
  const weak =
    id === "sun" || id === "mars"
      ? midheaven + 180
      : id === "jupiter" || id === "mercury"
        ? ascendant + 180
        : id === "saturn"
          ? ascendant
          : midheaven;
  return angularDistance(longitude, norm360(weak)) / 3;
}

// ───────────────────────── Kala Bala ─────────────────────────

const DIURNAL: SevenId[] = ["sun", "jupiter", "venus"];

/**
 * Natonnata Bala：以太陽時角 H（正午 0、子夜 ±180）換算。
 * 日、木、金（晝星）= 60 × (1 − |H|/180)；月、火、土（夜星）= 60 × |H|/180；水星固定 60。出處：BPHS 27 章。
 */
export function natonnataBala(id: SevenId, sunHourAngle: number): number {
  if (id === "mercury") return 60;
  const fromNoon = Math.min(180, Math.abs(sunHourAngle)) / 180;
  return DIURNAL.includes(id) ? 60 * (1 - fromNoon) : 60 * fromNoon;
}

/** 日月角距（0 到 180）÷ 3 得到 0 到 60 的「吉星值」。出處：BPHS 27 章 */
export function pakshaBenefic(sunLongitude: number, moonLongitude: number): number {
  return angularDistance(moonLongitude, sunLongitude) / 3;
}

/**
 * Paksha Bala：吉星（月亮、水星、木星、金星）取吉星值；凶星（太陽、火星、土星）= 60 − 吉星值。
 * 月亮的 Paksha Bala 加倍（BPHS、Raman）。水星與凶星同座時視為凶星（Raman）。
 * 因此太陽 + 月亮（加倍前）恆為 60。
 */
export function pakshaBala(
  id: SevenId,
  benefic: number,
  options: { mercuryMalefic: boolean; doubleMoon?: boolean },
): number {
  if (id === "moon") return options.doubleMoon === false ? benefic : benefic * 2;
  if (id === "sun" || id === "mars" || id === "saturn") return 60 - benefic;
  if (id === "mercury" && options.mercuryMalefic) return 60 - benefic;
  return benefic;
}

/**
 * Tribhaga Bala：白天三等分依序屬水、日、土；夜晚三等分依序屬月、金、火；木星永遠得 60，其餘 0。
 * 白天指日出到日落、夜晚指日落到次日日出。出處：BPHS 27 章。
 */
export function tribhagaBala(id: SevenId, input: Pick<ShadbalaInput, "birthJd" | "sunriseJd" | "sunsetJd" | "nextSunriseJd">): number {
  if (id === "jupiter") return 60;
  const { birthJd, sunriseJd, sunsetJd, nextSunriseJd } = input;
  let lord: SevenId;
  if (birthJd >= sunriseJd && birthJd < sunsetJd) {
    const part = Math.min(2, Math.floor(((birthJd - sunriseJd) / (sunsetJd - sunriseJd)) * 3));
    lord = (["mercury", "sun", "saturn"] as SevenId[])[part];
  } else {
    // 日出前出生時 sunriseJd 是前一天的日出，birthJd 落在「日落到次日日出」之內
    const part = Math.min(2, Math.floor(((birthJd - sunsetJd) / (nextSunriseJd - sunsetJd)) * 3));
    lord = (["moon", "venus", "mars"] as SevenId[])[Math.max(0, part)];
  }
  return lord === id ? 60 : 0;
}

/**
 * Surya Siddhanta 的 Ahargana（從創世起算的日序，含當日）。
 * Kali Yuga 起點（儒略日數 588466，星期五）距創世 714,402,296,627 日；創世日是第 1 天、星期日，
 * 所以 Ahargana 除以 7 的餘數 1 = 星期日、…、0 = 星期六（古典算法）。
 */
export function ahargana(varaDayJdn: number): number {
  return 714_402_296_627 + (varaDayJdn - 588_466) + 1;
}

/** Abda（年）主星：每 360 日一「年」；年數 × 3 除以 7，餘數從日曜日起數。得 15。出處：BPHS 27 章、Surya Siddhanta */
export function abdaLord(varaDayJdn: number): SevenId {
  return WEEKDAY_LORDS[(3 * Math.floor(ahargana(varaDayJdn) / 360)) % 7];
}

/** Masa（月）主星：每 30 日一「月」；月數 × 2 除以 7，餘數從日曜日起數。得 30 */
export function masaLord(varaDayJdn: number): SevenId {
  return WEEKDAY_LORDS[(2 * Math.floor(ahargana(varaDayJdn) / 30)) % 7];
}

/**
 * Hora 主星：從日出起每一小時（時鐘小時）換一位，第一小時屬當日主星，
 * 之後依 Chaldean 順序（Sun → Venus → Mercury → Moon → Saturn → Jupiter → Mars）。得 60。
 * 也有以「日出到次日日出等分 24 份」計算的軟體，這裡採時鐘小時（Raman）。
 */
export function horaLord(vara: number, birthJd: number, sunriseJd: number): SevenId {
  const hours = Math.max(0, Math.floor((birthJd - sunriseJd) * 24 + 1e-9));
  const start = HORA_ORDER.indexOf(WEEKDAY_LORDS[vara]);
  return HORA_ORDER[(start + hours) % 7];
}

/**
 * Ayana Bala：60 × (ε ± δ) / (2ε)，限制在 0 到 60；δ 為真赤緯、ε 為真黃赤交角。
 * 日、火、木、金在北赤緯時強（+δ）；月、土在南赤緯時強（−δ）；水星取 |δ|（恆加）。
 * 太陽的 Ayana Bala 加倍（在 Kala Bala 內）。出處：BPHS 27 章；Raman 用 24° 取代 ε，這裡用實際值。
 */
export function ayanaBala(id: SevenId, declination: number, obliquity: number): number {
  const delta = id === "moon" || id === "saturn" ? -declination : id === "mercury" ? Math.abs(declination) : declination;
  const value = (60 * (obliquity + delta)) / (2 * obliquity);
  return Math.max(0, Math.min(60, value));
}

/** 視直徑（角秒），Yuddha Bala 用。出處：Raman */
const DIAMETER: Partial<Record<SevenId, number>> = { mars: 9.4, mercury: 6.6, jupiter: 190.4, venus: 16.6, saturn: 158 };

// ───────────────────────── Cheshta Bala ─────────────────────────

/**
 * Cheshta Bala（五星）：Cheshta Kendra = Seeghrochcha − (Madhyama + 真黃經)/2，換成 0 到 180 後 ÷ 3。
 * 外行星（火、木、土）的 Seeghrochcha 是平均太陽、Madhyama 是自己的平均日心黃經；
 * 水星、金星的 Seeghrochcha 是自己的平均日心黃經、Madhyama 是平均太陽。出處：BPHS 27 章；Raman。
 * 逆行的行星 Kendra 接近 180，因此接近 60。（BPHS 另有 Vakra、Anuvakra 等速度分級的固定值，這裡不採。）
 */
export function cheshtaKendraBala(seeghra: number, madhya: number, trueLongitude: number): number {
  const mid = norm360(madhya) + (angularSigned(trueLongitude, madhya)) / 2;
  const kendra = angularDistance(seeghra, mid);
  return kendra / 3;
}

/** a 相對於 b 的有號角距（−180 到 180） */
function angularSigned(a: number, b: number): number {
  const d = norm360(a - b);
  return d > 180 ? d - 360 : d;
}

// ───────────────────────── Drik Bala ─────────────────────────

/**
 * Drishti Pinda（Sphuta Drishti）：d 是被看的星相對於看的星的黃經差（0 到 360）。
 * 一般：0–30 為 0；30–60 為 (d−30)/2；60–90 為 d−45；90–120 為 30+(120−d)/2；120–150 為 150−d；
 * 150–180 為 2(d−150)；180–300 為 (300−d)/2；300–360 為 0。
 * 特殊 Drishti：火星 90–120 與 210–240 加 15、木星 120–150 與 240–270 加 30、土星 60–90 與 270–300 加 45，上限 60。
 * 出處：BPHS 26 章；Raman 的表格。
 */
export function drishtiPinda(id: SevenId, d: number): number {
  const x = norm360(d);
  let base = 0;
  if (x < 30) base = 0;
  else if (x < 60) base = (x - 30) / 2;
  else if (x < 90) base = x - 45;
  else if (x < 120) base = 30 + (120 - x) / 2;
  else if (x < 150) base = 150 - x;
  else if (x < 180) base = 2 * (x - 150);
  else if (x < 300) base = (300 - x) / 2;
  if (id === "mars" && ((x >= 90 && x < 120) || (x >= 210 && x < 240))) base += 15;
  if (id === "jupiter" && ((x >= 120 && x < 150) || (x >= 240 && x < 270))) base += 30;
  if (id === "saturn" && ((x >= 60 && x < 90) || (x >= 270 && x < 300))) base += 45;
  return Math.min(60, base);
}

// ───────────────────────── 整體 ─────────────────────────

export function computeShadbala(
  input: ShadbalaInput,
  options: { doubleMoonPaksha?: boolean; luminaryCheshtaInTotal?: boolean } = {},
): ShadbalaResult {
  const { grahas } = input;
  const d1Rashis = {} as Record<SevenId, number>;
  for (const id of SEVEN as SevenId[]) d1Rashis[id] = rashiOf(grahas[id].longitude);

  const benefic = pakshaBenefic(grahas.sun.longitude, grahas.moon.longitude);
  const waxing = norm360(grahas.moon.longitude - grahas.sun.longitude) < 180;
  const mercuryMalefic = (["sun", "mars", "saturn"] as SevenId[]).some((m) => d1Rashis[m] === d1Rashis.mercury);

  const hLord = horaLord(input.vara, input.birthJd, input.sunriseJd);
  const abda = abdaLord(input.varaDayJdn);
  const masa = masaLord(input.varaDayJdn);
  const varaLord = WEEKDAY_LORDS[input.vara];

  const sthana = {} as Record<SevenId, SthanaBala>;
  const dig = {} as Record<SevenId, number>;
  const kalaBase = {} as Record<SevenId, KalaBala>;
  const cheshta = {} as Record<SevenId, number>;

  const ayanaRaw = {} as Record<SevenId, number>;
  for (const id of SEVEN as SevenId[]) {
    const g = grahas[id];
    ayanaRaw[id] = ayanaBala(id, g.declination, input.obliquity);
    const s: SthanaBala = {
      uchcha: uchchaBala(id, g.longitude),
      saptavargaja: saptavargajaBala(id, g.longitude, d1Rashis),
      ojayugma: ojayugmaBala(id, g.longitude),
      kendradi: kendradiBala(g.house),
      drekkana: drekkanaBala(id, g.longitude),
      total: 0,
    };
    s.total = s.uchcha + s.saptavargaja + s.ojayugma + s.kendradi + s.drekkana;
    sthana[id] = s;
    dig[id] = digBala(id, g.longitude, input.ascendant, input.midheaven);
    const paksha = pakshaBala(id, benefic, { mercuryMalefic, doubleMoon: options.doubleMoonPaksha });
    const k: KalaBala = {
      natonnata: natonnataBala(id, input.sunHourAngle),
      paksha,
      tribhaga: tribhagaBala(id, input),
      abda: abda === id ? 15 : 0,
      masa: masa === id ? 30 : 0,
      vara: varaLord === id ? 45 : 0,
      hora: hLord === id ? 60 : 0,
      ayana: id === "sun" ? ayanaRaw[id] * 2 : ayanaRaw[id],
      yuddha: 0,
      total: 0,
    };
    kalaBase[id] = k;
    if (id === "sun") cheshta[id] = ayanaRaw.sun;
    else if (id === "moon") cheshta[id] = pakshaBala("moon", benefic, { mercuryMalefic: false, doubleMoon: false });
    else {
      const mean = input.cheshtaMean[id];
      cheshta[id] = cheshtaKendraBala(mean.seeghra, mean.madhya, g.longitude);
    }
  }

  // Yuddha：五星之間黃經差 < 1° 即交戰；黃緯偏北者勝
  const wars: [SevenId, SevenId][] = [];
  const warriors = (["mars", "mercury", "jupiter", "venus", "saturn"] as SevenId[]);
  for (let i = 0; i < warriors.length; i++) {
    for (let j = i + 1; j < warriors.length; j++) {
      const a = warriors[i];
      const b = warriors[j];
      if (angularDistance(grahas[a].longitude, grahas[b].longitude) >= 1) continue;
      const aWins = grahas[a].latitude >= grahas[b].latitude;
      const [win, lose] = aWins ? [a, b] : [b, a];
      wars.push([win, lose]);
      const partial = (id: SevenId) => {
        const k = kalaBase[id];
        return sthana[id].total + dig[id] + k.natonnata + k.paksha + k.tribhaga + k.abda + k.masa + k.vara + k.hora + k.ayana;
      };
      const diameter = Math.abs(DIAMETER[win]! - DIAMETER[lose]!) || 1;
      const amount = (partial(win) - partial(lose)) / diameter;
      kalaBase[win].yuddha += amount;
      kalaBase[lose].yuddha -= amount;
    }
  }

  // Drik Bala：吉星凝視和減凶星凝視和，再除以 4
  const planets = {} as Record<SevenId, PlanetShadbala>;
  for (const id of SEVEN as SevenId[]) {
    let drik = 0;
    for (const other of SEVEN as SevenId[]) {
      if (other === id) continue;
      const d = norm360(grahas[id].longitude - grahas[other].longitude);
      const pinda = drishtiPinda(other, d);
      const isBenefic =
        other === "jupiter" || other === "venus" || (other === "moon" && waxing) || (other === "mercury" && !mercuryMalefic);
      drik += isBenefic ? pinda : -pinda;
    }
    drik /= 4;

    const k = kalaBase[id];
    k.total = k.natonnata + k.paksha + k.tribhaga + k.abda + k.masa + k.vara + k.hora + k.ayana + k.yuddha;
    const cheshtaCounted = options.luminaryCheshtaInTotal === true || (id !== "sun" && id !== "moon");
    const total = sthana[id].total + dig[id] + k.total + (cheshtaCounted ? cheshta[id] : 0) + NAISARGIKA[id] + drik;
    const rupa = total / 60;
    const required = REQUIRED_RUPA[id];
    planets[id] = {
      id,
      sthana: sthana[id],
      dig: dig[id],
      kala: k,
      cheshta: cheshta[id],
      cheshtaCounted,
      naisargika: NAISARGIKA[id],
      drik,
      total,
      rupa,
      required,
      passed: rupa >= required,
      ratio: rupa / required,
      surplus: rupa - required,
    };
  }
  return { planets, wars };
}

export type { GrahaId };
