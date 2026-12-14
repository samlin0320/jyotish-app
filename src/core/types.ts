// SPDX-License-Identifier: AGPL-3.0-only
// 計算核心的資料型別。這一層不依賴 React 或瀏覽器 API，可以在瀏覽器與 Node 執行。

export type GrahaId =
  | "sun"
  | "moon"
  | "mars"
  | "mercury"
  | "jupiter"
  | "venus"
  | "saturn"
  | "rahu"
  | "ketu";

/** 可選的歲差（Ayanamsa）。定義採 Swiss Ephemeris 的同名模式 */
export const AYANAMSA_IDS = [
  "lahiri",
  "trueCitra",
  "galacticCenterGilBrand",
  "sss",
  "galacticEquatorMidMula",
  "trueRevati",
  "truePushya",
  "faganBradley",
  "deLuce",
  "raman",
  "ushashashi",
  "krishnamurti",
  "djwhalKhul",
  "yukteshwar",
  "jnBhasin",
  "custom",
] as const;
export type AyanamsaId = (typeof AYANAMSA_IDS)[number];
/** 本程式自己算、不交給星曆程式庫的歲差 */
export type OwnAyanamsaId = "sss";
export type NodeType = "true" | "mean";
/** 行星位置：apparent = 視位置（含光行時修正），true = 真實（幾何）位置 */
export type PositionMode = "apparent" | "true";
/** 黃道：sidereal = 恆星黃道（扣除歲差），tropical = 回歸黃道 */
export type ZodiacMode = "sidereal" | "tropical";
/** 以上升點與中天劃分的分宮制 */
export const QUADRANT_HOUSE_SYSTEMS = [
  "porphyry",
  "placidus",
  "koch",
  "regiomontanus",
  "campanus",
  "axial",
  "topocentric",
  "alcabitus",
] as const;
export type QuadrantHouseSystem = (typeof QUADRANT_HOUSE_SYSTEMS)[number];
export type OuterPlanetId = "uranus" | "neptune" | "pluto";
export type TimePrecision = "exact" | "approx" | "unknown";

export interface BirthInput {
  /** 當地民用時間，格式 YYYY-MM-DDTHH:mm 或 YYYY-MM-DDTHH:mm:ss，不含時區 */
  localDateTime: string;
  timePrecision: TimePrecision;
  /** IANA 時區識別碼，例如 Asia/Taipei */
  tzId: string;
  /** 北緯為正 */
  latitude: number;
  /** 東經為正 */
  longitude: number;
  /**
   * 不套用日光節約時間（夏令時間）：時區資料顯示出生當時實施日光節約時間時，
   * 仍把輸入的時間當成標準時間換算。沒有設定就照時區資料自動套用。
   */
  ignoreDst?: boolean;
}

export interface ChartSettings {
  ayanamsa: AyanamsaId;
  /** 歲差選「自訂」時扣掉的度數 */
  customAyanamsa?: number;
  node: NodeType;
  /** Dasha 一年算幾天；省略時為 365.25 */
  dashaYearDays?: number;
  /** 行星位置；省略時為視位置 */
  positions?: PositionMode;
  /** 黃道；省略時為恆星黃道 */
  zodiac?: ZodiacMode;
}

export const DEFAULT_SETTINGS: ChartSettings = { ayanamsa: "lahiri", node: "true" };

export type Dignity =
  | "exalted"
  | "moolatrikona"
  | "own"
  | "friend"
  | "neutral"
  | "enemy"
  | "debilitated"
  | "none";

export interface NakshatraPosition {
  /** 0 到 26 */
  index: number;
  /** 1 到 4 */
  pada: number;
  lord: GrahaId;
  /** 在該宿內已走過的比例，0 到 1 */
  fraction: number;
}

export interface GrahaPosition {
  id: GrahaId;
  /** 恆星黃經，0 到 360 */
  longitude: number;
  /** 星座，0 = Mesha 到 11 = Meena */
  rashi: number;
  /** 星座內度數，0 到 30 */
  degree: number;
  /** 整宮制宮位，1 到 12；出生時間不明時為 null */
  house: number | null;
  /** 每日黃經速度（度） */
  speed: number;
  /** 黃緯（度）；較舊的資料或手工組的測試資料可能沒有 */
  latitude?: number;
  retrograde: boolean;
  combust: boolean;
  dignity: Dignity;
  nakshatra: NakshatraPosition;
  /** Navamsa 星座，0 到 11 */
  navamsaRashi: number;
  vargottama: boolean;
}

export interface LagnaPosition {
  longitude: number;
  rashi: number;
  degree: number;
  nakshatra: NakshatraPosition;
  navamsaRashi: number;
  vargottama: boolean;
}

export interface DashaPeriod {
  lord: GrahaId;
  /** 1 = Mahadasha，2 = Antardasha，3 = Pratyantardasha */
  level: number;
  /** UTC 毫秒時間戳 */
  start: number;
  end: number;
  children: DashaPeriod[];
}

export interface YogaResult {
  /** 規則代號，對應說明文字 */
  rule: string;
  matched: boolean;
  /** 成立的依據，結構化資料，由介面轉成文字 */
  because: YogaReason[];
  /** 減輕或例外條件 */
  notes: YogaReason[];
  /** 這條規則檢查到的星體（不論成立與否）；較舊的資料沒有 */
  involved?: GrahaId[];
}

export interface YogaReason {
  code: string;
  grahas?: GrahaId[];
  houses?: number[];
  rashis?: number[];
}

export interface PanchangFacts {
  /** 0 = 日曜日 到 6 = 土曜日；以日出為一日之始 */
  vara: number;
  /** 判定 Vara 時是否成功取得日出時刻 */
  varaBySunrise: boolean;
  /** 1 到 30；1 到 15 為白分，16 到 30 為黑分 */
  tithi: number;
  /** 0 到 26 */
  nakshatra: number;
  /** 0 到 26 */
  yoga: number;
  /** 0 到 59 的半 Tithi 序號 */
  karanaIndex: number;
  /** Karana 名稱序號，0 到 10 */
  karana: number;
  sunrise: number | null;
  sunset: number | null;
}

export type WarningCode =
  | "time_unknown"
  | "time_approximate"
  | "lagna_near_sign_boundary"
  | "moon_near_nakshatra_boundary"
  | "local_time_ambiguous"
  | "local_time_nonexistent"
  | "dst_ignored"
  | "sunrise_unavailable";

export interface ChartMeta {
  engineVersion: string;
  ephemeris: string;
  ephemerisVersion: string;
  ayanamsa: AyanamsaId;
  /** 歲差選「自訂」時扣掉的度數 */
  customAyanamsa?: number;
  /** 平均歲差值（度） */
  ayanamsaValue: number;
  /** 實際從回歸黃經扣除的量（含章動，度）；畫面上顯示的是這個值 */
  ayanamsaApplied: number;
  /** Dasha 一年算幾天 */
  dashaYearDays: number;
  node: NodeType;
  positions: PositionMode;
  zodiac: ZodiacMode;
  /** 出生時刻的 UTC 毫秒時間戳 */
  utc: number;
  julianDay: number;
  utcOffsetMinutes: number;
  warnings: WarningCode[];
}

export interface ChartFacts {
  meta: ChartMeta;
  /** 出生時間不明時為 null */
  lagna: LagnaPosition | null;
  grahas: GrahaPosition[];
  dasha: { system: "vimshottari"; periods: DashaPeriod[] };
  yogas: YogaResult[];
  panchang: PanchangFacts;
  /** 天王星、海王星、冥王星（預設不顯示，設定頁可以打開） */
  outer: OuterPlanetPosition[];
  /** 各象限分宮制的十二個宮頭（已換成和盤面相同的黃道）；出生時間不明或高緯度算不出來時沒有 */
  houseCusps: Partial<Record<QuadrantHouseSystem, number[]>>;
}

export interface OuterPlanetPosition {
  id: OuterPlanetId;
  longitude: number;
  rashi: number;
  degree: number;
  /** 每日黃經速度（度） */
  speed?: number;
  /** 黃緯（度） */
  latitude?: number;
  retrograde: boolean;
  nakshatra: NakshatraPosition;
}

export interface TransitGraha {
  id: GrahaId;
  longitude: number;
  rashi: number;
  degree: number;
  retrograde: boolean;
  nakshatra: NakshatraPosition;
  /** 從本命上升星座起算的宮位 */
  houseFromLagna: number | null;
  /** 從本命月亮星座起算的宮位 */
  houseFromMoon: number;
}

export interface TransitFacts {
  utc: number;
  grahas: TransitGraha[];
}
