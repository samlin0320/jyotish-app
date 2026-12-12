// SPDX-License-Identifier: AGPL-3.0-only
// 驗算用的案例集：固定的 200 張盤，涵蓋不同年代、緯度、時區與日光節約時間的邊界。
// 案例是由程式決定性產生的（固定的亂數種子），所以每次產生的內容都一樣。
// 這些都是虛構的時間與地點組合，不是任何真實人物的出生資料。
import { parseLocalDateTime, zonedToUtc } from "@/core/time";
import { PLACES } from "@/lib/places";

export interface CasePlace {
  name: string;
  latitude: number;
  longitude: number;
  tzId: string;
}

export interface ValidationCase {
  id: string;
  category: string;
  place: CasePlace;
  /** YYYY-MM-DDTHH:mm，當地民用時間 */
  localDateTime: string;
  note: string;
}

export const CASE_COUNT = 200;

/** 把座標取到整角分：參考軟體通常以度、分輸入，這樣兩邊用的座標才會完全相同 */
function toArcMinute(value: number): number {
  return Math.round(value * 60) / 60;
}

function place(name: string, latitude: number, longitude: number, tzId: string): CasePlace {
  return { name, latitude: toArcMinute(latitude), longitude: toArcMinute(longitude), tzId };
}

const BUILT_IN: CasePlace[] = PLACES.map((p) => place(p.en, p.latitude, p.longitude, p.tzId));

function builtIn(en: string): CasePlace {
  const hit = BUILT_IN.find((p) => p.name === en);
  if (!hit) throw new Error(`案例集引用了不存在的地點：${en}`);
  return hit;
}

// 內建清單沒有的地點：高緯度、南半球高緯度、半小時與 45 分鐘時區
const REYKJAVIK = place("Reykjavik", 64.1466, -21.9426, "Atlantic/Reykjavik");
const TROMSO = place("Tromso", 69.6492, 18.9553, "Europe/Oslo");
const ANCHORAGE = place("Anchorage", 61.2181, -149.9003, "America/Anchorage");
const USHUAIA = place("Ushuaia", -54.8019, -68.303, "America/Argentina/Ushuaia");
const CAPE_TOWN = place("Cape Town", -33.9249, 18.4241, "Africa/Johannesburg");
const SAO_PAULO = place("Sao Paulo", -23.5505, -46.6333, "America/Sao_Paulo");
const NAIROBI = place("Nairobi", -1.2921, 36.8219, "Africa/Nairobi");
const TEHRAN = place("Tehran", 35.6892, 51.389, "Asia/Tehran");
const ADELAIDE = place("Adelaide", -34.9285, 138.6007, "Australia/Adelaide");
const HONOLULU = place("Honolulu", 21.3069, -157.8583, "Pacific/Honolulu");
const ST_JOHNS = place("St. John's", 47.5615, -52.7126, "America/St_Johns");

const EXTRA = [REYKJAVIK, TROMSO, ANCHORAGE, USHUAIA, CAPE_TOWN, SAO_PAULO, NAIROBI, TEHRAN, ADELAIDE, HONOLULU, ST_JOHNS];

type Fixed = [category: string, place: CasePlace, localDateTime: string, note: string];

const TAIPEI = builtIn("Taipei");
const KAOHSIUNG = builtIn("Kaohsiung");
const TAICHUNG = builtIn("Taichung");
const NEW_YORK = builtIn("New York");
const LOS_ANGELES = builtIn("Los Angeles");
const LONDON = builtIn("London");
const PARIS = builtIn("Paris");
const BERLIN = builtIn("Berlin");
const SYDNEY = builtIn("Sydney");
const AUCKLAND = builtIn("Auckland");
const NEW_DELHI = builtIn("New Delhi");
const KOLKATA = builtIn("Kolkata");
const KATHMANDU = builtIn("Kathmandu");
const SHANGHAI = builtIn("Shanghai");
const HONG_KONG = builtIn("Hong Kong");
const TOKYO = builtIn("Tokyo");
const SEOUL = builtIn("Seoul");
const SINGAPORE = builtIn("Singapore");

// 人工挑選的案例。時區與日光節約時間的實際時差由 IANA 時區資料決定，
// 匯出時會寫進 cases.csv 的 utc_offset 欄，供參考軟體對照。
const FIXED: Fixed[] = [
  // 開發時反覆檢查的那一張盤：上升在星座交界附近
  ["基準盤", TAICHUNG, "1990-06-01T06:10", "上升接近星座交界"],
  // 臺灣歷史上的夏令時間
  ["臺灣夏令時間", TAIPEI, "1946-07-15T10:20", "戰後第一年"],
  ["臺灣夏令時間", TAIPEI, "1948-06-10T23:40", "接近午夜"],
  ["臺灣夏令時間", KAOHSIUNG, "1952-07-10T05:15", ""],
  ["臺灣夏令時間", TAICHUNG, "1955-06-01T14:30", ""],
  ["臺灣夏令時間", TAIPEI, "1957-08-20T08:05", ""],
  ["臺灣夏令時間", TAIPEI, "1960-06-15T19:45", ""],
  ["臺灣夏令時間", KAOHSIUNG, "1961-07-01T12:00", ""],
  ["臺灣夏令時間", TAIPEI, "1974-06-01T03:30", ""],
  ["臺灣夏令時間", TAICHUNG, "1975-08-15T16:10", ""],
  ["臺灣夏令時間", TAIPEI, "1979-08-01T21:25", "最後一次實施"],
  ["臺灣夏令時間邊界", TAIPEI, "1979-06-30T22:30", "實施前一晚"],
  ["臺灣夏令時間邊界", TAIPEI, "1979-07-01T03:00", "實施當天清晨"],
  ["臺灣夏令時間邊界", TAIPEI, "1979-09-30T20:00", "結束前一晚"],
  ["臺灣夏令時間邊界", TAIPEI, "1979-10-01T06:00", "結束後第一個早晨"],
  ["臺灣無夏令時間的年份", TAIPEI, "1962-07-01T09:00", ""],
  ["臺灣無夏令時間的年份", TAIPEI, "1976-07-01T09:00", ""],
  ["臺灣無夏令時間的年份", TAIPEI, "1980-07-01T09:00", ""],
  ["臺灣 1945 年以前", TAIPEI, "1930-03-12T07:40", "日治時期"],
  ["臺灣 1945 年以前", TAIPEI, "1940-11-05T18:20", "日治時期"],
  // 其他地區的日光節約時間
  ["美國日光節約時間邊界", NEW_YORK, "1987-04-05T04:30", "當天凌晨開始"],
  ["美國日光節約時間邊界", NEW_YORK, "2007-03-10T23:30", "開始前一晚"],
  ["美國日光節約時間邊界", NEW_YORK, "2006-10-29T05:30", "當天凌晨結束"],
  ["美國日光節約時間", LOS_ANGELES, "1969-07-20T13:17", ""],
  ["美國戰時時間", NEW_YORK, "1943-01-15T08:00", "全年提前一小時"],
  ["美國日光節約時間", LOS_ANGELES, "1974-01-20T09:30", "能源危機期間冬季也實施"],
  ["歐洲日光節約時間", LONDON, "1970-01-15T10:00", "英國標準時間實驗期"],
  ["歐洲日光節約時間", LONDON, "1944-06-06T06:30", "戰時雙重夏令時間"],
  ["歐洲日光節約時間", PARIS, "1976-07-01T15:45", "法國恢復夏令時間的第一年"],
  ["歐洲日光節約時間", PARIS, "1975-07-01T15:45", "恢復前一年"],
  ["歐洲日光節約時間", BERLIN, "1947-06-01T12:00", "戰後特殊時間"],
  ["歐洲日光節約時間", BERLIN, "1990-10-03T00:30", ""],
  ["南半球日光節約時間", SYDNEY, "1990-01-15T11:10", "夏季"],
  ["南半球日光節約時間", SYDNEY, "1990-07-15T11:10", "冬季"],
  ["南半球日光節約時間", AUCKLAND, "2010-12-25T04:50", ""],
  ["南半球日光節約時間", ADELAIDE, "1999-02-10T17:35", "半小時時區加夏令時間"],
  ["南半球日光節約時間", SAO_PAULO, "1988-01-05T22:15", ""],
  ["東亞日光節約時間", SHANGHAI, "1988-07-01T09:30", "中國實施夏令時間期間"],
  ["東亞日光節約時間", SHANGHAI, "1941-08-01T09:30", ""],
  ["東亞日光節約時間", HONG_KONG, "1965-06-20T14:00", ""],
  ["東亞日光節約時間", TOKYO, "1950-07-10T06:45", "佔領時期夏令時間"],
  ["東亞日光節約時間", SEOUL, "1988-08-08T20:08", "漢城奧運前後"],
  ["東亞時區變更", SEOUL, "1958-03-01T10:00", "韓國當時使用 UTC+8:30"],
  ["東亞時區變更", SINGAPORE, "1975-05-05T12:30", "新加坡當時使用 UTC+7:30"],
  ["東亞時區變更", SINGAPORE, "1990-05-05T12:30", ""],
  // 非整點時區
  ["非整點時區", NEW_DELHI, "1942-12-01T05:30", "印度戰時時間"],
  ["非整點時區", NEW_DELHI, "1947-08-15T00:01", ""],
  ["非整點時區", KOLKATA, "1900-06-01T06:00", "加爾各答地方時"],
  ["非整點時區", KOLKATA, "1985-10-31T23:15", ""],
  ["非整點時區", KATHMANDU, "1980-04-14T07:20", "尼泊爾改制前"],
  ["非整點時區", KATHMANDU, "1990-04-14T07:20", "尼泊爾改制後"],
  ["非整點時區", TEHRAN, "1979-02-11T16:00", ""],
  ["非整點時區", ST_JOHNS, "1992-07-01T13:30", ""],
  // 高緯度與南半球高緯度
  ["高緯度", REYKJAVIK, "1986-10-11T15:00", ""],
  ["高緯度", REYKJAVIK, "2001-06-21T00:30", "夏至午夜"],
  ["高緯度", TROMSO, "1995-12-21T12:00", "永夜"],
  ["高緯度", TROMSO, "1995-06-21T12:00", "永晝"],
  ["高緯度", TROMSO, "2012-03-20T06:14", "春分"],
  ["高緯度", ANCHORAGE, "1964-03-27T17:36", ""],
  ["高緯度", ANCHORAGE, "2005-12-01T09:00", ""],
  ["南半球高緯度", USHUAIA, "1998-06-21T10:00", "冬至"],
  ["南半球高緯度", USHUAIA, "2015-12-22T22:00", "夏至"],
  ["南半球", CAPE_TOWN, "1967-12-03T06:00", ""],
  ["南半球", CAPE_TOWN, "1994-04-27T12:00", ""],
  ["赤道附近", NAIROBI, "1963-12-12T00:10", ""],
  ["赤道附近", SINGAPORE, "1965-08-09T10:00", ""],
  ["太平洋", HONOLULU, "1941-12-07T07:55", "夏威夷當時使用 UTC−10:30"],
  ["太平洋", HONOLULU, "1959-08-21T12:00", ""],
  // 年代的兩端與曆法邊界
  ["年代邊界", LONDON, "1900-01-01T00:00", ""],
  ["年代邊界", PARIS, "1900-02-28T23:59", "1900 年不是閏年"],
  ["年代邊界", NEW_YORK, "1901-01-01T12:00", ""],
  ["年代邊界", TOKYO, "1912-07-30T03:00", ""],
  ["年代邊界", LONDON, "1918-11-11T11:00", ""],
  ["曆法邊界", TAIPEI, "2000-02-29T12:00", "閏日"],
  ["曆法邊界", TAIPEI, "1999-12-31T23:59", ""],
  ["曆法邊界", TAIPEI, "2000-01-01T00:00", ""],
  ["曆法邊界", NEW_YORK, "1970-01-01T00:00", ""],
  ["曆法邊界", LONDON, "1969-12-31T23:59", ""],
  ["未來日期", TAIPEI, "2030-06-15T08:30", ""],
  ["未來日期", NEW_DELHI, "2040-01-01T06:00", ""],
  ["未來日期", LOS_ANGELES, "2050-12-31T18:45", ""],
];

/** 固定種子的亂數產生器（mulberry32） */
function createRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");

function isPlainLocalTime(localDateTime: string, tzId: string): boolean {
  return zonedToUtc(parseLocalDateTime(localDateTime), tzId).status === "ok";
}

export function buildCases(): ValidationCase[] {
  const cases: ValidationCase[] = FIXED.map(([category, p, localDateTime, note], i) => ({
    id: `C${pad(i + 1, 3)}`,
    category,
    place: p,
    localDateTime,
    note,
  }));
  for (const c of cases) {
    if (!isPlainLocalTime(c.localDateTime, c.place.tzId)) {
      throw new Error(`${c.id} 的當地時間不存在或出現兩次，請改用別的時間：${c.localDateTime} ${c.place.tzId}`);
    }
  }

  // 其餘以固定種子隨機產生：1920 到 2025 年、所有地點、任意時刻
  const random = createRandom(20261210);
  const pool = [...BUILT_IN, ...EXTRA];
  const first = Date.UTC(1920, 0, 1);
  const span = Date.UTC(2026, 0, 1) - first;
  while (cases.length < CASE_COUNT) {
    const p = pool[Math.floor(random() * pool.length)];
    const day = new Date(first + Math.floor(random() * span));
    const minuteOfDay = Math.floor(random() * 1440);
    const localDateTime = `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}T${pad(
      Math.floor(minuteOfDay / 60),
    )}:${pad(minuteOfDay % 60)}`;
    // 避開日光節約時間切換時「不存在」或「出現兩次」的時間，免得兩邊輸入時解讀不同
    if (!isPlainLocalTime(localDateTime, p.tzId)) continue;
    cases.push({ id: `C${pad(cases.length + 1, 3)}`, category: "隨機", place: p, localDateTime, note: "" });
  }
  return cases;
}
