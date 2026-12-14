// SPDX-License-Identifier: AGPL-3.0-only
// 本機儲存：命盤檔案與偏好設定只存在這台裝置的瀏覽器裡，不會傳到任何伺服器。
"use client";

import { useSyncExternalStore } from "react";
import type { BhavaAnchor, BhavaSystem } from "@/core/bhava";
import { DEFAULT_NADIAMSA_NAMING, isNadiamsaNaming } from "@/core/nadiamsaNames";
import { DEFAULT_CUSTOM_AYANAMSA, validCustomAyanamsa } from "@/core/ownAyanamsa";
import { DEFAULT_RASHI_DASHA_OPTIONS, validRashiDashaOptions, type RashiDashaOptions } from "@/core/rashiDashaOptions";
import type { AyanamsaId, BirthInput, GrahaId, NodeType, PositionMode, ZodiacMode } from "@/core/types";

export type ChartStyle = "north" | "south" | "east";
export type TermDisplay = "glyph" | "zh" | "abbr";
export type Theme = "dark" | "light" | "system";

export interface Profile {
  id: string;
  label: string;
  placeName: string;
  birth: BirthInput;
  /** 自己寫的備註；只存在這台裝置，圖片與文字摘要都不會帶出去 */
  note?: string;
  createdAt: number;
  updatedAt: number;
}

/** 備註最多幾個字 */
export const MAX_PROFILE_NOTE = 500;

export interface Prefs {
  /** 尚未選擇時為 null，首次排盤後會請使用者選 */
  chartStyle: ChartStyle | null;
  node: NodeType;
  termDisplay: TermDisplay;
  /** 外觀：深色、淺色或跟隨裝置 */
  theme: Theme;
  /** 盤面上依火、土、風、水替星座上淺色底 */
  elementTint: boolean;
  /** 歲差（Ayanamsa） */
  ayanamsa: AyanamsaId;
  /** 歲差選「自訂」時扣掉的度數 */
  customAyanamsa: number;
  /** Jaimini 指標星：8 = 七曜加羅睺，7 = 只用七曜 */
  karakaScheme: "8" | "7";
  /** 排指標星時羅睺的度數：reverse = 從星座尾端倒著算，direct = 照一般算 */
  rahuKaraka: "reverse" | "direct";
  /** Dasha 一年算幾天 */
  dashaYearDays: number;
  /** 偏好設定的版本；舊資料沒有這一欄 */
  prefsVersion?: number;
  /** 主盤上標出每顆星的度數 */
  chartDegrees: boolean;
  /** 主盤上標出指標星（行星角標） */
  chartKarakas: boolean;
  /** 顯示兩張輔助盤 */
  auxCharts: boolean;
  /** 行星位置：視位置或真實位置 */
  positions: PositionMode;
  /** 黃道：恆星或回歸 */
  zodiac: ZodiacMode;
  /** Bhava 盤的分宮制 */
  bhavaSystem: BhavaSystem;
  /** Bhava 盤基於第幾分盤（1 = Rasi） */
  bhavaVarga: number;
  /** Bhava 盤的參考點 */
  bhavaRef: "lagna" | GrahaId;
  /** 參考點在第一宮的中點或起點 */
  bhavaAnchor: BhavaAnchor;
  /** 參考點是羅睺、計都時，度數從星座尾端倒著算 */
  bhavaNodeReverse: boolean;
  /** 盤上的數字：sign = 星座序號，house = 宮位 */
  houseNumbers: "sign" | "house";
  /** 盤上標出 AL、UL、HL、GL、SL、IL、Gulika、Maandi */
  showSpecialPoints: boolean;
  /** 顯示天王星、海王星、冥王星 */
  showOuterPlanets: boolean;
  /** 大運的體系 */
  dashaSystem: string;
  /** 大運從哪一點的星宿起算 */
  dashaStart: string;
  /** Narayana 等五種星座大運的細部選項 */
  rashiDasha: RashiDashaOptions;
  /** 大運表的樣式：table = 兩層表格，tree = 可逐層展開 */
  dashaStyle: "table" | "tree";
  /** 大運表在運主旁標出星宿關係（命、榮、衰、安、危、成、壞、友、親） */
  dashaTara: boolean;
  /** 各分盤選用的算法：分盤編號 → 算法代號；沒有列的用預設算法 */
  vargaMethods: Record<string, string>;
  /** D150 的 Nadiamsa 名稱用哪一套名單 */
  nadiamsaNaming: string;
  /** 日出日落以太陽的中心或上緣為準 */
  sunriseMode: "center" | "limb";
  /** 日出日落是否計入大氣折射 */
  sunriseRefraction: boolean;
  /** Bhava Lagna、Hora Lagna、Ghati Lagna、Vighati Lagna 用日出時或出生時的太陽 */
  lagnaSunRef: "sunrise" | "birth";
  /** Pranapada 用日出時或出生時的太陽 */
  pranapadaSunRef: "sunrise" | "birth";
  /** Varnada 的計算基準：current = 目前這張盤的上升與 Hora Lagna，natal = 本命 D1 的 Varnada 投影 */
  varnadaBasis: "current" | "natal";
  /** Kaala 等六個虛星取所屬時段的起點、中點或終點；沒有列的用預設 */
  kalaMoments: Record<string, "start" | "middle" | "end">;
  /** 需要 Gulika 的組合點改用 Gulika 或 Maandi */
  comboPoint: "gulika" | "mandi";
}

export const DEFAULT_PREFS: Prefs = {
  chartStyle: null,
  node: "true",
  termDisplay: "abbr",
  theme: "dark",
  elementTint: true,
  ayanamsa: "lahiri",
  customAyanamsa: DEFAULT_CUSTOM_AYANAMSA,
  karakaScheme: "8",
  rahuKaraka: "reverse",
  dashaYearDays: 365.256364,
  chartDegrees: true,
  chartKarakas: true,
  auxCharts: true,
  positions: "apparent",
  zodiac: "sidereal",
  bhavaSystem: "equal",
  bhavaVarga: 1,
  bhavaRef: "lagna",
  bhavaAnchor: "middle",
  bhavaNodeReverse: true,
  houseNumbers: "sign",
  showSpecialPoints: false,
  showOuterPlanets: false,
  dashaSystem: "vimsottari",
  dashaStart: "moon",
  dashaStyle: "table",
  dashaTara: false,
  vargaMethods: {},
  nadiamsaNaming: DEFAULT_NADIAMSA_NAMING,
  rashiDasha: DEFAULT_RASHI_DASHA_OPTIONS,
  sunriseMode: "center",
  sunriseRefraction: false,
  lagnaSunRef: "sunrise",
  pranapadaSunRef: "sunrise",
  varnadaBasis: "current",
  kalaMoments: {},
  comboPoint: "gulika",
};

const PROFILES_KEY = "jyotish.profiles.v1";
const PREFS_KEY = "jyotish.prefs.v1";

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function emit() {
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = () => listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** 讀取並快取解析結果；原始字串沒變時回傳同一個物件，讓 useSyncExternalStore 的快照穩定 */
function read<T>(key: string, fallback: T): T {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return fallback;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value = fallback;
  if (raw) {
    try {
      value = JSON.parse(raw) as T;
    } catch {
      value = fallback;
    }
  }
  cache.set(key, { raw, value });
  return value;
}

function write(key: string, value: unknown) {
  window.localStorage.setItem(key, JSON.stringify(value));
  emit();
}

const EMPTY_PROFILES: Profile[] = [];

export function getProfiles(): Profile[] {
  return read<Profile[]>(PROFILES_KEY, EMPTY_PROFILES);
}

const PREFS_VERSION = 3;

/**
 * 把存起來的偏好設定補上預設值。
 * 第 2 版把大運年天數的預設從 365.25 改成恆星年 365.256364：舊資料裡的 365.25 是當時的預設值，
 * 不是使用者自己選的，所以一併換成新的預設；之後再選 365.25 就會照存。
 */
export function mergePrefs(stored: Partial<Prefs>): Prefs {
  const merged = { ...DEFAULT_PREFS, ...stored };
  if (stored.prefsVersion === undefined && stored.dashaYearDays === 365.25) {
    merged.dashaYearDays = DEFAULT_PREFS.dashaYearDays;
  }
  // 第 3 版以前「計入折射」還沒有任何地方可以改，存下來的值只是當時的預設
  if ((stored.prefsVersion ?? 0) < 3) merged.sunriseRefraction = DEFAULT_PREFS.sunriseRefraction;
  // 存下來的自訂歲差不合法（被手動改壞、舊版沒有這一項）就退回預設
  if (!validCustomAyanamsa(merged.customAyanamsa)) merged.customAyanamsa = DEFAULT_PREFS.customAyanamsa;
  if (!isNadiamsaNaming(merged.nadiamsaNaming)) merged.nadiamsaNaming = DEFAULT_PREFS.nadiamsaNaming;
  merged.rashiDasha = validRashiDashaOptions(merged.rashiDasha);
  return merged;
}

export function getPrefs(): Prefs {
  const stored = read<Partial<Prefs> | null>(PREFS_KEY, null);
  if (!stored) return DEFAULT_PREFS;
  const hit = cache.get(`${PREFS_KEY}#merged`);
  if (hit && hit.raw === JSON.stringify(stored)) return hit.value as Prefs;
  const merged = mergePrefs(stored);
  cache.set(`${PREFS_KEY}#merged`, { raw: JSON.stringify(stored), value: merged });
  return merged;
}

export function saveProfile(input: Omit<Profile, "id" | "createdAt" | "updatedAt"> & { id?: string }): Profile {
  const now = Date.now();
  const all = getProfiles();
  const existing = input.id ? all.find((p) => p.id === input.id) : undefined;
  const profile: Profile = {
    id: existing?.id ?? crypto.randomUUID(),
    label: input.label,
    placeName: input.placeName,
    birth: input.birth,
    // 沒有傳備註時沿用原本的（修改出生資料、儲存微調都不該把備註洗掉）
    ...noteField(input.note ?? existing?.note),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  write(PROFILES_KEY, existing ? all.map((p) => (p.id === profile.id ? profile : p)) : [...all, profile]);
  return profile;
}

/** 整理備註：去掉頭尾空白、限制長度；空的就不存這個欄位 */
function noteField(note: unknown): { note?: string } {
  if (typeof note !== "string") return {};
  const clean = note.trim().slice(0, MAX_PROFILE_NOTE);
  return clean ? { note: clean } : {};
}

/** 只改備註，不動出生資料；updatedAt 不變，所以不會觸發重新計算 */
export function setProfileNote(id: string, note: string) {
  const all = getProfiles();
  if (!all.some((p) => p.id === id)) return;
  write(
    PROFILES_KEY,
    all.map((p) => {
      if (p.id !== id) return p;
      const { note: _old, ...rest } = p;
      void _old;
      return { ...rest, ...noteField(note) };
    }),
  );
}

export function deleteProfile(id: string) {
  write(
    PROFILES_KEY,
    getProfiles().filter((p) => p.id !== id),
  );
}

/** 這個站存在瀏覽器裡的鍵都用這兩個開頭（印度盤與西洋盤的命盤、設定） */
export const LOCAL_KEY_PREFIXES = ["jyotish.", "western."] as const;

export function clearAllLocalData() {
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key && LOCAL_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) keys.push(key);
  }
  for (const key of keys) window.localStorage.removeItem(key);
  emit();
}

export function setPrefs(patch: Partial<Prefs>) {
  write(PREFS_KEY, { ...getPrefs(), ...patch, prefsVersion: PREFS_VERSION });
}

export interface BackupFile {
  format: "jyotish-backup";
  version: 1;
  exportedAt: string;
  profiles: Profile[];
}

export function exportBackup(): BackupFile {
  return { format: "jyotish-backup", version: 1, exportedAt: new Date().toISOString(), profiles: getProfiles() };
}

function isProfile(x: unknown): x is Profile {
  if (!x || typeof x !== "object") return false;
  const p = x as Record<string, unknown>;
  const b = p.birth as Record<string, unknown> | undefined;
  return (
    typeof p.id === "string" &&
    typeof p.label === "string" &&
    !!b &&
    typeof b.localDateTime === "string" &&
    typeof b.tzId === "string" &&
    typeof b.latitude === "number" &&
    typeof b.longitude === "number" &&
    (b.timePrecision === "exact" || b.timePrecision === "approx" || b.timePrecision === "unknown") &&
    (b.ignoreDst === undefined || typeof b.ignoreDst === "boolean")
  );
}

/** 匯入備份：以 id 合併，備份中的資料覆蓋同 id 的現有資料。回傳匯入的筆數 */
export function importBackup(data: unknown): number {
  const file = data as Partial<BackupFile> | null;
  if (!file || file.format !== "jyotish-backup" || !Array.isArray(file.profiles)) {
    throw new Error("這不是本程式匯出的備份檔");
  }
  const byId = new Map(getProfiles().map((p) => [p.id, p]));
  const incoming = file.profiles.filter(isProfile).map((p) => ({
    id: p.id,
    label: String(p.label).slice(0, 40),
    placeName: typeof p.placeName === "string" ? p.placeName.slice(0, 80) : "",
    birth: {
      localDateTime: p.birth.localDateTime,
      timePrecision: p.birth.timePrecision,
      tzId: p.birth.tzId,
      latitude: p.birth.latitude,
      longitude: p.birth.longitude,
      ...(p.birth.ignoreDst === true ? { ignoreDst: true } : {}),
    },
    // 備份檔沒有備註（較舊的備份）時，保留這台裝置上原本的備註
    ...noteField(p.note ?? byId.get(p.id)?.note),
    createdAt: Number(p.createdAt) || Date.now(),
    updatedAt: Number(p.updatedAt) || Date.now(),
  }));
  for (const p of incoming) byId.set(p.id, p);
  write(PROFILES_KEY, Array.from(byId.values()));
  return incoming.length;
}

/** 伺服器端與第一次 hydrate 時回傳 null，代表「還沒讀到本機資料」 */
export function useProfiles(): Profile[] | null {
  return useSyncExternalStore(subscribe, getProfiles, () => null);
}

export function usePrefs(): Prefs | null {
  return useSyncExternalStore(subscribe, getPrefs, () => null);
}
