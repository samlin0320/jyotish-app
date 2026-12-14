// SPDX-License-Identifier: AGPL-3.0-only
// 「虛星（Upagraha）」分頁：
// 可以跟著命盤頁目前看的盤：分盤時把各虛星的黃經換到那張分盤（specialChart.ts 的 upagrahasInVarga()），
// 月亮盤與 Bhava 盤只改宮位欄的起算方式。
// 由太陽黃經推算的 Dhuma、Vyatipata、Parivesha、Indrachapa、Upaketu，
// 以及依星期與晝夜分段的 Kaala、Mrityu、Artha Praharaka、Yama Ghantaka、Gulika、Mandi。
// 規則說明見 src/core/jyotish/upagraha.ts；日出日落的定義見 src/core/jyotish/specialSunrise.ts。
"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  chartUpagrahas,
  placePoint,
  upagrahasInVarga,
  type ChartSunrise,
  type ChartUpagrahas,
  type SpecialOptions,
} from "@/core/jyotish/specialChart";
import { loadSpecialAstro, type SunriseMode } from "@/core/jyotish/specialSunrise";
import { sunUpagrahas, type PartScheme, type SunUpagrahaKey, type UpagrahaItem, type UpagrahaKey } from "@/core/jyotish/upagraha";
import { julianDayToUtc } from "@/core/time";
import type { ChartFacts } from "@/core/types";
import type { VargaNumber } from "@/core/varga";
import { vargaMethodsOf, vargaPositionWith } from "@/core/vargaMethods";
import { houseFrom, norm360, rashiOf } from "@/core/zodiac";
import { bhavaView } from "@/lib/chartOptions";
import { formatTime } from "@/lib/format";
import { VARA_ZH } from "@/lib/names";
import { DEFAULT_PREFS, setPrefs, usePrefs } from "@/lib/storage";
import { Glyph, nakshatraName, signDegree, useTerm, type ExtraPanelProps } from "./shared";

/* ---------- 跟著命盤頁目前看的盤（「虛星」與「特殊點」兩個分頁共用） ---------- */

/**
 * 宮位欄從哪裡起算：
 * - lagna：上升所在的星座（在分盤就是上升在那張分盤的星座）
 * - moon：月亮所在的星座（月亮盤）
 * - bhava：Bhava 盤的十二宮（依設定的宮位制，看黃經落在哪一段，不看星座）
 */
export type HouseBase = "lagna" | "moon" | "bhava";

/** 兩個分頁共用、都可以省略的 props */
export interface ChartFrameProps {
  /** 要看哪一張分盤（1 是本命 D1） */
  varga?: VargaNumber;
  /** 宮位欄的起算方式；省略時是 lagna */
  houseBase?: HouseBase;
}

/** 這張分盤如果選了預設以外的算法，回傳那個算法的名稱 */
export function vargaMethodLabel(varga: VargaNumber, methodId: string | undefined): string {
  const list = vargaMethodsOf(varga);
  const hit = methodId ? list.find((m) => m.id === methodId) : undefined;
  return hit && hit !== list[0] ? hit.label : "";
}

/** 分頁右上角的標示：本命 D9、本命 Mo、本命 Bhava */
export function frameLabel(varga: VargaNumber, houseBase: HouseBase, methodId: string | undefined): string {
  if (houseBase === "moon") return "本命 Mo";
  if (houseBase === "bhava") return "本命 Bhava";
  const note = vargaMethodLabel(varga, methodId);
  return `本命 D${varga}${note ? `・${note}` : ""}`;
}

/**
 * 回傳「這個點落在第幾宮」的函式。shown 是表格上列的黃經（已經換到分盤），natal 是它在本命 D1 的黃經。
 * 算不出來（沒有上升）時回傳 null。
 * @param lagnaRashi 上升在這張分盤裡的星座；沒有上升時為 null
 */
export function useHouseOf(
  chart: ChartFacts,
  houseBase: HouseBase,
  varga: VargaNumber,
  lagnaRashi: number | null,
): (shown: number, natal: number) => number | null {
  const prefs = usePrefs() ?? DEFAULT_PREFS;
  if (houseBase === "bhava") {
    const view = bhavaView(chart, prefs);
    return (_shown, natal) => (view ? view.houseOf(natal) : null);
  }
  const moon = chart.grahas.find((g) => g.id === "moon");
  const moonRashi = moon ? vargaPositionWith(moon.longitude, varga, prefs.vargaMethods[String(varga)]).rashi : null;
  const refRashi = houseBase === "moon" ? moonRashi : lagnaRashi;
  return (shown) => (refRashi === null ? null : houseFrom(refRashi, rashiOf(norm360(shown))));
}

/* ---------- 演算法選項（「虛星」與「特殊點」兩個分頁共用，存在偏好設定裡） ---------- */

export interface SpecialPanelSettings {
  mode: SunriseMode;
  options: Required<SpecialOptions>;
  /** 會影響計算結果的設定串成一個字串，給 useEffect 當相依項 */
  key: string;
}

/** 從偏好設定讀出日出定義與各演算法選項；設定頁的「日月升落與特殊點演算法」改的就是這幾項 */
export function useSpecialSettings(): SpecialPanelSettings {
  const prefs = usePrefs() ?? DEFAULT_PREFS;
  const options: Required<SpecialOptions> = {
    refraction: prefs.sunriseRefraction,
    lagnaSunRef: prefs.lagnaSunRef,
    pranapadaSunRef: prefs.pranapadaSunRef,
    kalaMoments: prefs.kalaMoments,
    comboPoint: prefs.comboPoint,
  };
  return { mode: prefs.sunriseMode, options, key: `${prefs.sunriseMode}|${JSON.stringify(options)}` };
}

/** 日出定義的選單：以日輪中心或上緣為準、要不要計入大氣折射。改的是偏好設定，兩個分頁與設定頁同步 */
export function SunriseModeSelect() {
  const prefs = usePrefs() ?? DEFAULT_PREFS;
  return (
    <>
      <label className="pill">
        日出：
        <select value={prefs.sunriseMode} onChange={(e) => setPrefs({ sunriseMode: e.target.value as SunriseMode })}>
          <option value="center">日輪中心</option>
          <option value="limb">日輪上緣</option>
        </select>
      </label>
      <label className="pill">
        <input
          type="checkbox"
          checked={prefs.sunriseRefraction}
          onChange={(e) => setPrefs({ sunriseRefraction: e.target.checked })}
        />
        計入折射
      </label>
    </>
  );
}

/** 「日輪中心、不計折射」這類說明文字 */
export function sunriseLabel(mode: SunriseMode, refraction: boolean): string {
  return `${mode === "center" ? "日輪中心" : "日輪上緣"}、${refraction ? "計入折射" : "不計折射"}`;
}

/** 「當天日出 06:04、日落 18:03……」這一行說明 */
export function SunriseLine({ sunrise, tzId }: { sunrise: ChartSunrise; tzId: string }) {
  const { context } = sunrise;
  const at = (jd: number) => formatTime(julianDayToUtc(jd), tzId);
  return (
    <>
      這張盤屬於{VARA_ZH[context.weekday]}（以日出為一日之始），{context.isNight ? "夜晚" : "白天"}出生；日出 {at(context.sunrise)}、日落{" "}
      {at(context.sunset)}、次日日出 {at(context.nextSunrise)}（{sunriseLabel(sunrise.mode, sunrise.refraction)}）。
    </>
  );
}

/* ---------- 虛星 ---------- */

const UPAGRAHA_NAME: Record<UpagrahaKey, string> = {
  dhuma: "Dhuma",
  vyatipata: "Vyatipata",
  parivesha: "Parivesha",
  indrachapa: "Indrachapa",
  upaketu: "Upaketu",
  kaala: "Kaala",
  mrityu: "Mrityu",
  arthaPraharaka: "Artha Praharaka",
  yamaGhantaka: "Yama Ghantaka",
  gulika: "Gulika",
  mandi: "Mandi",
};

const UPAGRAHA_HINT: Record<SunUpagrahaKey, string> = {
  dhuma: "太陽 + 133°20′",
  vyatipata: "360° − Dhuma",
  parivesha: "Vyatipata + 180°",
  indrachapa: "360° − Parivesha",
  upaketu: "Indrachapa + 16°40′",
};

const MOMENT_ZH = { start: "起點", middle: "中點", end: "終點" } as const;

type Loaded = { key: string; data: ChartUpagrahas | null };

export interface UpagrahaPanelProps extends ExtraPanelProps, ChartFrameProps {}

export function UpagrahaPanel({ chart, profile, varga = 1, houseBase = "lagna" }: UpagrahaPanelProps) {
  const term = useTerm();
  const prefs = usePrefs() ?? DEFAULT_PREFS;
  const { mode, options, key: settingsKey } = useSpecialSettings();
  const [scheme, setScheme] = useState<PartScheme>("eightfold");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const { latitude, longitude, tzId } = profile.birth;
  const timeKnown = chart.lagna !== null;
  const key = `${chart.meta.julianDay}|${latitude}|${longitude}|${timeKnown ? "t" : "n"}|${scheme}|${settingsKey}`;

  useEffect(() => {
    let cancelled = false;
    loadSpecialAstro()
      .then((astro) => {
        if (!cancelled) setLoaded({ key, data: chartUpagrahas(chart, latitude, longitude, mode, scheme, astro, options) });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, data: null });
      });
    return () => {
      cancelled = true;
    };
    // key 已經涵蓋 chart 裡會影響結果的欄位
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = loaded && loaded.key === key ? loaded : null;
  const sunrise = current?.data?.sunrise ?? null;
  // 星曆還沒載入時，先列出只需要太陽黃經的五個
  const sun = chart.grahas.find((g) => g.id === "sun")!;
  const fallback: UpagrahaItem[] = (Object.entries(sunUpagrahas(sun.longitude)) as [SunUpagrahaKey, number][]).map(
    ([k, lon]) => ({ key: k, longitude: lon, parent: null }),
  );
  // natalItems 是本命 D1 的位置；表格列的是換到目前這張分盤之後的位置（D1 時兩者相同）
  const natalItems = current?.data?.items ?? fallback;
  const methodId = prefs.vargaMethods[String(varga)];
  const view = upagrahasInVarga(natalItems, chart.lagna ? chart.lagna.longitude : null, varga, methodId);
  const items = view.items;
  const houseOf = useHouseOf(chart, houseBase, varga, view.lagnaRashi);
  const at = (jd: number) => formatTime(julianDayToUtc(jd), tzId);

  function hint(item: UpagrahaItem): string {
    if (!item.part) return UPAGRAHA_HINT[item.key as SunUpagrahaKey];
    const period = sunrise?.context.isNight ? "夜晚" : "白天";
    return `${period}第 ${item.part.index} 段的${MOMENT_ZH[item.part.moment]}（${at(item.part.julianDay)}）升起的上升點`;
  }

  let status: ReactNode = null;
  if (!timeKnown) {
    status = (
      <p className="notice" role="note">
        出生時間不明：Kaala、Mrityu、Artha Praharaka、Yama Ghantaka、Gulika、Mandi 要用到日出日落與上升點，無法推算；下表只列出由太陽黃經推算的五個（以當地正午的太陽位置計算）。
      </p>
    );
  } else if (!current) {
    status = <p className="muted small">正在計算日出日落與各段落的上升點……</p>;
  } else if (!current.data) {
    status = (
      <p className="notice" role="note">
        星曆載入失敗，目前只能列出由太陽黃經推算的五個。請重新整理頁面再試一次。
      </p>
    );
  } else if (!sunrise) {
    status = (
      <p className="notice" role="note">
        這個地點在出生當天沒有日出或日落（永晝或永夜），無法把晝夜分成八段，下表只列出由太陽黃經推算的五個。
      </p>
    );
  }

  return (
    <div className="stack">
      <div className="row">
        <SunriseModeSelect />
        <label className="pill">
          段落排法：
          <select value={scheme} onChange={(e) => setScheme(e.target.value as PartScheme)}>
            <option value="eightfold">八段循環</option>
            <option value="classical">古典（第八段無主）</option>
          </select>
        </label>
        <span className="spacer" />
        <span className="muted small">{frameLabel(varga, houseBase, methodId)}</span>
      </div>

      {status}

      <div className="table-wrap data-table">
        <table>
          <caption className="sr-only">各虛星的位置</caption>
          <thead>
            <tr>
              <th scope="col">名稱</th>
              <th scope="col">黃道經度</th>
              <th scope="col">宮位</th>
              <th scope="col">星宿</th>
              <th scope="col">宿主</th>
              <th scope="col">Pada</th>
              <th scope="col">所屬行星</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const p = placePoint(item.longitude, null);
              const house = houseOf(item.longitude, natalItems[index].longitude);
              return (
                <tr key={item.key}>
                  <th scope="row" title={hint(item)}>
                    {UPAGRAHA_NAME[item.key]}
                  </th>
                  <td className="num">{signDegree(p.rashi, p.degree, term)}</td>
                  <td className="num">{house === null ? "—" : `${house}宮`}</td>
                  <td>{nakshatraName(p.nakshatra.index, term)}</td>
                  <td>
                    <Glyph id={p.nakshatra.lord} />
                  </td>
                  <td className="num">{p.nakshatra.pada}</td>
                  <td>{item.parent ? <Glyph id={item.parent} /> : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="muted small stack">
        {sunrise ? (
          <p>
            <SunriseLine sunrise={sunrise} tzId={tzId} />
            {items
              .filter((i) => i.part)
              .map((i) => `${UPAGRAHA_NAME[i.key]} 取第 ${i.part!.index} 段${MOMENT_ZH[i.part!.moment]} ${at(i.part!.julianDay)}`)
              .join("；")}
            。
          </p>
        ) : null}
        {varga === 1 ? null : (
          <p>
            目前看的是 D{varga}：每個虛星都先在本命 D1 算好，再把黃經換到這張分盤（星座、度數、星宿都是分盤裡的位置），宮位從上升在這張分盤的星座起算。下面各段說的公式與時刻都是
            D1 的算法。
          </p>
        )}
        {houseBase === "moon" ? <p>目前看的是月亮盤：位置與本命 D1 相同，宮位改從月亮所在的星座起算。</p> : null}
        {houseBase === "bhava" ? (
          <p>目前看的是 Bhava 盤：位置與本命 D1 相同，宮位改看黃經落在 Bhava 盤十二宮的哪一段（宮位制依「設定」裡 Bhava 盤的選項）。</p>
        ) : null}
        <p>
          前五個只看太陽的黃經（Brihat Parashara Hora Shastra 第 3 章）：Dhuma ＝ 太陽 + 133°20′，Vyatipata ＝ 360° − Dhuma，Parivesha ＝ Vyatipata + 180°，Indrachapa ＝
          360° − Parivesha，Upaketu ＝ Indrachapa + 16°40′。
        </p>
        <p>
          後六個把白天（日出到日落）或夜晚（日落到次日日出）分成八等分，各段依日、月、火、水、木、金、土的順序輪流歸給七曜，另有一段無主。白天從當日的星期主星起排，夜晚改從星期主星起算的第五個開始。
          太陽的段落是 Kaala、火星是 Mrityu、水星是 Artha Praharaka、木星是 Yama Ghantaka、土星是 Gulika；虛星的黃經就是那一段某個時刻在出生地升起的上升點。
        </p>
        <p>
          取段落的哪個時刻各派不同，六個都可以在「設定 › 日月升落與特殊點演算法」各自改成起點、中點或終點，實際取用的時刻列在上面。預設：Gulika
          取土星段的起點（BPHS 的明文），Mandi 取土星段的中點（另一派用 Phaladeepika 的固定 ghati 數，會落在土星段的中後段，最多可差到 10 度左右），其餘四個取各自段落的中點。
        </p>
        <p>
          無主的那一段排在哪裡有兩種做法，可以用上方的「段落排法」切換。預設的「八段循環」把無主段接在土星後面，和七曜一起循環，所以排在土星之後的行星會晚一段。「古典」是
          BPHS 的寫法：前七段依序有主，第八段固定無主，傳統的 Yamaganda 時段表就是這樣排的。兩種排法的 Gulika 與 Mandi 相同，其餘四個只在段落繞過土星時才不同，差一段大約是 20 到 30 度。
        </p>
        <p>
          日出日落預設採印度曆書的慣例（日輪中心在地平線上、不計大氣折射），可以用上方的選單改成以日輪上緣為準，或計入大氣折射（以氣壓 1013.25 hPa、氣溫 20 °C
          計）。改用上緣大約早 1 分鐘，計入折射大約再早 2 分半鐘，上升點因此差不到 1 度。
        </p>
      </div>
    </div>
  );
}
