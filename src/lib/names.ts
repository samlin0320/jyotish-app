// SPDX-License-Identifier: AGPL-3.0-only
// 介面用的名稱對照。術語規則：Drishti、Yoga、Dasha 與它們的衍生名稱保留梵文拼音；其餘用繁體中文。
import type { AyanamsaId, Dignity, GrahaId, WarningCode } from "@/core/types";

export const AYANAMSA_LABEL: Record<AyanamsaId, string> = {
  lahiri: "Traditional Lahiri",
  trueCitra: "True Lahiri / Chitrapaksha",
  galacticCenterGilBrand: "Galactic Center (Gil Brand)",
  sss: "Sri Surya Siddhanta (SSS)",
  galacticEquatorMidMula: "Galactic Equator mid-Mula",
  trueRevati: "True Revati",
  truePushya: "True Pushya / Pushyapaksha",
  faganBradley: "Fagan-Bradley",
  deLuce: "De Luce",
  raman: "Raman",
  ushashashi: "Ushashashi",
  krishnamurti: "Krishnamurti",
  djwhalKhul: "Djwhal Khul",
  yukteshwar: "Yukteshwar",
  jnBhasin: "JN Bhasin",
  custom: "自訂",
};

export const GRAHA_ZH: Record<GrahaId, string> = {
  sun: "太陽",
  moon: "月亮",
  mars: "火星",
  mercury: "水星",
  jupiter: "木星",
  venus: "金星",
  saturn: "土星",
  rahu: "羅睺",
  ketu: "計都",
};

/** 盤面上用的單字標記 */
export const GRAHA_GLYPH_ZH: Record<GrahaId, string> = {
  sun: "日",
  moon: "月",
  mars: "火",
  mercury: "水",
  jupiter: "木",
  venus: "金",
  saturn: "土",
  rahu: "羅",
  ketu: "計",
};

/** 強制以文字樣式顯示（不要變成彩色表情符號） */
const TEXT_STYLE = String.fromCharCode(0xfe0e);

/** 通用的占星符號（Unicode） */
export const GRAHA_SYMBOL: Record<GrahaId, string> = {
  sun: "☉",
  moon: "☽",
  mars: "♂" + TEXT_STYLE,
  mercury: "☿",
  jupiter: "♃",
  venus: "♀" + TEXT_STYLE,
  saturn: "♄",
  rahu: "☊",
  ketu: "☋",
};

/** 介面上對羅睺、計都的另一種稱呼 */
export const GRAHA_TABLE_ZH: Record<GrahaId, string> = {
  sun: "太陽",
  moon: "月亮",
  mars: "火星",
  mercury: "水星",
  jupiter: "木星",
  venus: "金星",
  saturn: "土星",
  rahu: "北交點",
  ketu: "南交點",
};

export const GRAHA_ABBR: Record<GrahaId, string> = {
  sun: "Su",
  moon: "Mo",
  mars: "Ma",
  mercury: "Me",
  jupiter: "Ju",
  venus: "Ve",
  saturn: "Sa",
  rahu: "Ra",
  ketu: "Ke",
};

export const GRAHA_SANSKRIT: Record<GrahaId, string> = {
  sun: "Surya",
  moon: "Chandra",
  mars: "Mangala",
  mercury: "Budha",
  jupiter: "Guru",
  venus: "Shukra",
  saturn: "Shani",
  rahu: "Rahu",
  ketu: "Ketu",
};

export const GRAHA_EN: Record<GrahaId, string> = {
  sun: "Sun",
  moon: "Moon",
  mars: "Mars",
  mercury: "Mercury",
  jupiter: "Jupiter",
  venus: "Venus",
  saturn: "Saturn",
  rahu: "Rahu",
  ketu: "Ketu",
};

export const RASHI_ZH = [
  "牡羊座",
  "金牛座",
  "雙子座",
  "巨蟹座",
  "獅子座",
  "處女座",
  "天秤座",
  "天蠍座",
  "射手座",
  "摩羯座",
  "水瓶座",
  "雙魚座",
];

export const RASHI_SHORT_ZH = ["牡羊", "金牛", "雙子", "巨蟹", "獅子", "處女", "天秤", "天蠍", "射手", "摩羯", "水瓶", "雙魚"];

export const RASHI_SANSKRIT = [
  "Mesha",
  "Vrishabha",
  "Mithuna",
  "Karka",
  "Simha",
  "Kanya",
  "Tula",
  "Vrishchika",
  "Dhanu",
  "Makara",
  "Kumbha",
  "Meena",
];

export const RASHI_EN = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
];

export const NAKSHATRA_SANSKRIT = [
  "Ashwini",
  "Bharani",
  "Krittika",
  "Rohini",
  "Mrigashira",
  "Ardra",
  "Punarvasu",
  "Pushya",
  "Ashlesha",
  "Magha",
  "Purva Phalguni",
  "Uttara Phalguni",
  "Hasta",
  "Chitra",
  "Swati",
  "Vishakha",
  "Anuradha",
  "Jyeshtha",
  "Mula",
  "Purva Ashadha",
  "Uttara Ashadha",
  "Shravana",
  "Dhanishta",
  "Shatabhisha",
  "Purva Bhadrapada",
  "Uttara Bhadrapada",
  "Revati",
];

/** 漢傳的二十八宿對應名稱 */
export const NAKSHATRA_ZH = [
  "婁宿",
  "胃宿",
  "昴宿",
  "畢宿",
  "觜宿",
  "參宿",
  "井宿",
  "鬼宿",
  "柳宿",
  "星宿",
  "張宿",
  "翼宿",
  "軫宿",
  "角宿",
  "亢宿",
  "氐宿",
  "房宿",
  "心宿",
  "尾宿",
  "箕宿",
  "斗宿",
  "女宿",
  "虛宿",
  "危宿",
  "室宿",
  "壁宿",
  "奎宿",
];

export const DIGNITY_ZH: Record<Dignity, string> = {
  exalted: "入旺",
  moolatrikona: "三方旺宮",
  own: "入廟",
  friend: "友座",
  neutral: "中性",
  enemy: "敵座",
  debilitated: "落陷",
  none: "—",
};

export const VARA_ZH = ["日曜日", "月曜日", "火曜日", "水曜日", "木曜日", "金曜日", "土曜日"];
export const VARA_SANSKRIT = ["Ravivara", "Somavara", "Mangalavara", "Budhavara", "Guruvara", "Shukravara", "Shanivara"];

const TITHI_SANSKRIT = [
  "Pratipada",
  "Dwitiya",
  "Tritiya",
  "Chaturthi",
  "Panchami",
  "Shashthi",
  "Saptami",
  "Ashtami",
  "Navami",
  "Dashami",
  "Ekadashi",
  "Dwadashi",
  "Trayodashi",
  "Chaturdashi",
];

const ORDINAL_ZH = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二", "十三", "十四"];

export function tithiLabel(tithi: number): { zh: string; sanskrit: string } {
  if (tithi === 15) return { zh: "白分第十五日（滿月）", sanskrit: "Purnima" };
  if (tithi === 30) return { zh: "黑分第十五日（新月）", sanskrit: "Amavasya" };
  const waxing = tithi < 15;
  const n = waxing ? tithi : tithi - 15;
  return {
    zh: `${waxing ? "白分" : "黑分"}第${ORDINAL_ZH[n - 1]}日`,
    sanskrit: `${waxing ? "Shukla" : "Krishna"} ${TITHI_SANSKRIT[n - 1]}`,
  };
}

export const NITYA_YOGA_SANSKRIT = [
  "Vishkambha",
  "Priti",
  "Ayushman",
  "Saubhagya",
  "Shobhana",
  "Atiganda",
  "Sukarma",
  "Dhriti",
  "Shula",
  "Ganda",
  "Vriddhi",
  "Dhruva",
  "Vyaghata",
  "Harshana",
  "Vajra",
  "Siddhi",
  "Vyatipata",
  "Variyana",
  "Parigha",
  "Shiva",
  "Siddha",
  "Sadhya",
  "Shubha",
  "Shukla",
  "Brahma",
  "Indra",
  "Vaidhriti",
];

export const KARANA_SANSKRIT = [
  "Bava",
  "Balava",
  "Kaulava",
  "Taitila",
  "Gara",
  "Vanija",
  "Vishti",
  "Shakuni",
  "Chatushpada",
  "Naga",
  "Kimstughna",
];

export const WARNING_ZH: Record<WarningCode, string> = {
  time_unknown: "出生時間不明：以當地正午起盤，上升、宮位與依賴宮位的 Yoga 都不顯示；月亮位置與 Dasha 日期僅供參考。",
  time_approximate: "出生時間為大約值：上升星座、Navamsa 與 Dasha 的起訖日期都可能有出入。",
  lagna_near_sign_boundary: "上升點距離星座交界不到 1°：出生時間差幾分鐘，上升星座與所有宮位就可能不同。",
  moon_near_nakshatra_boundary: "月亮距離月宿交界不到 10 角分：出生時間稍有出入，命宿與 Dasha 的順序就可能不同。",
  local_time_ambiguous: "這個當地時間在日光節約時間結束當天出現了兩次，目前以較早的那一次計算。請確認實際的出生時刻。",
  local_time_nonexistent: "這個當地時間在日光節約時間開始當天並不存在（時鐘被撥快跳過了）。請確認出生時間。",
  dst_ignored: "時區資料顯示出生當時實施日光節約時間（夏令時間），這張盤依出生資料的設定沒有套用，輸入的時間以標準時間換算。要改回自動套用，請到「修改出生資料」取消勾選。",
  sunrise_unavailable: "這個地點當天沒有日出（永晝或永夜），曜日改以民用日期判定。",
};
