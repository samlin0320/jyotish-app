// SPDX-License-Identifier: AGPL-3.0-only
// 盤種清單：命盤卡片下方那一列連結，以及各盤種頁面上方的切換列，都讀這一份。
// 只有資料，沒有 React 也沒有計算。
export type ChartKindId =
  | "synastry"
  | "natal"
  | "transit"
  | "sky"
  | "secondary"
  | "tertiary"
  | "solarReturn"
  | "lunarReturn"
  | "solarArc"
  | "division12"
  | "division13"
  | "firdaria"
  | "profection"
  | "relocation"
  | "draconic"
  | "harmonic"
  | "dial"
  | "localSpace"
  | "lines"
  | "directions"
  | "eclipses"
  | "retrograde";

export interface ChartKind {
  id: ChartKindId;
  /** 分頁上顯示的名稱 */
  label: string;
  /** 一句話說明，放在頁面標題下方與連結的 title */
  hint: string;
  /** 路由，不含命盤 id */
  path: string;
  /** 命盤 id 要放在哪個查詢參數裡 */
  idParam: "id" | "a";
  /** 路由之外還要帶的查詢參數 */
  query?: Record<string, string>;
}

/**
 * 順序照愛占星公開版面那一列：
 * 合盤｜本命盤、行運盤、天象盤、次限盤、三限盤、日返盤、月返盤、日弧盤、
 * 12 分盤、13 分盤、法達、小限、重置盤、龍首。
 */
export const CHART_KINDS: ChartKind[] = [
  { id: "synastry", label: "合盤", hint: "兩個人的盤互相比較", path: "/western/synastry", idParam: "a" },
  { id: "natal", label: "本命盤", hint: "出生那一刻的盤", path: "/western/chart", idParam: "id" },
  { id: "transit", label: "行運盤", hint: "此刻天上的行星對本命的影響", path: "/western/transit", idParam: "id" },
  { id: "sky", label: "天象盤", hint: "指定時刻、指定地點的天空，不以本命為底", path: "/western/sky", idParam: "id" },
  { id: "secondary", label: "次限盤", hint: "一日抵一年的推運", path: "/western/progression", idParam: "id", query: { mode: "secondary" } },
  { id: "tertiary", label: "三限盤", hint: "一日抵一個恆星月的推運", path: "/western/progression", idParam: "id", query: { mode: "tertiary" } },
  { id: "solarReturn", label: "日返盤", hint: "太陽回到本命位置的那一刻", path: "/western/return", idParam: "id" },
  { id: "lunarReturn", label: "月返盤", hint: "月亮回到本命位置的那一刻", path: "/western/return", idParam: "id" },
  { id: "solarArc", label: "日弧盤", hint: "本命每一點都加上同一個太陽弧", path: "/western/solar-arc", idParam: "id" },
  { id: "division12", label: "12 分盤", hint: "每個星座切成十二份的分盤", path: "/western/division", idParam: "id", query: { n: "12" } },
  { id: "division13", label: "13 分盤", hint: "每個星座切成十三份的分盤", path: "/western/division", idParam: "id", query: { n: "13" } },
  { id: "firdaria", label: "法達", hint: "古典的時間主星週期", path: "/western/techniques", idParam: "id", query: { tab: "firdaria" } },
  { id: "profection", label: "小限", hint: "一年走一宮的年主星", path: "/western/techniques", idParam: "id", query: { tab: "profection" } },
  { id: "relocation", label: "重置盤", hint: "出生時刻不變，換一個地點重算宮位", path: "/western/relocation", idParam: "id" },
  { id: "draconic", label: "龍首", hint: "整張盤轉到北交點為牡羊 0°", path: "/western/draconic", idParam: "id" },
];

/**
 * 進階盤種：愛占星把這些放在首頁的功能入口，不在盤種那一列，所以這裡也分開。
 * 對方列出九項，其中固定星只是排盤設定的選項（已在 /western/techniques 的恆星分頁），
 * 月相盤沒有獨立頁面，所以這裡是七項。
 */
export const ADVANCED_KINDS: ChartKind[] = [
  { id: "harmonic", label: "泛音盤", hint: "黃經乘上倍數後重排的盤", path: "/western/advanced/harmonic", idParam: "id" },
  { id: "dial", label: "90 度盤", hint: "漢堡學派：把 360° 壓成 90° 看軸接觸", path: "/western/advanced/dial", idParam: "id" },
  { id: "localSpace", label: "地平占星", hint: "各星體在出生地的方位羅盤", path: "/western/advanced/local-space", idParam: "id" },
  { id: "lines", label: "地點占星", hint: "各星體的上升、下降、天頂、天底線落在地球上哪裡", path: "/western/advanced/lines", idParam: "id" },
  { id: "directions", label: "古典推運", hint: "主限推運、繞行、希臘十年、次限日返", path: "/western/advanced/directions", idParam: "id" },
  { id: "eclipses", label: "日月食", hint: "日食與月食的時刻、食分與對本命的相位", path: "/western/advanced/eclipses", idParam: "id" },
  { id: "retrograde", label: "行星逆行", hint: "各行星的逆行、停滯與陰影期", path: "/western/advanced/retrograde", idParam: "id" },
];

/** 這個盤種的連結網址 */
export function chartKindHref(kind: ChartKind, profileId: string): string {
  const params = new URLSearchParams({ [kind.idParam]: profileId, ...(kind.query ?? {}) });
  return `${kind.path}?${params.toString()}`;
}

export function chartKindById(id: ChartKindId): ChartKind | undefined {
  return CHART_KINDS.find((k) => k.id === id);
}
