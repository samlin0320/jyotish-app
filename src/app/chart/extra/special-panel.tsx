// SPDX-License-Identifier: AGPL-3.0-only
// 「特殊點」分頁：特殊上升點、Varnada、Sphuta（組合點）與其他衍生點。
// 公式與出處見 src/core/jyotish/specialPoints.ts；日出日落的定義見 src/core/jyotish/specialSunrise.ts。
// 可以切到分盤看：各點換到分盤的規則（含 Varnada 的兩種基準）見 specialChart.ts 的 specialPointsInVarga()。
"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  chartSpecialPoints,
  placePoint,
  specialPointsInVarga,
  type ChartSpecialPoints,
  type ComboPoint,
  type SunRef,
  type VarnadaBasis,
} from "@/core/jyotish/specialChart";
import type { SpecialGroup, SpecialKey } from "@/core/jyotish/specialPoints";
import { loadSpecialAstro } from "@/core/jyotish/specialSunrise";
import { VARGA_INFO, VARGA_NUMBERS, isVargaNumber, type VargaNumber } from "@/core/varga";
import { vargaPositionWith } from "@/core/vargaMethods";
import { DEFAULT_PREFS, usePrefs } from "@/lib/storage";
import { Glyph, nakshatraName, signDegree, useTerm, type ExtraPanelProps } from "./shared";
import { SunriseLine, SunriseModeSelect, frameLabel, useHouseOf, useSpecialSettings, type ChartFrameProps } from "./upagraha-panel";

type Filter = "all" | SpecialGroup;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "全部特殊點" },
  { id: "lagna", label: "特殊上升點" },
  { id: "varnada", label: "Varnada" },
  { id: "sphuta", label: "組合點（Sphuta）" },
  { id: "derived", label: "其他衍生點" },
];

const SUN_REF_ZH: Record<SunRef, string> = { sunrise: "日出時的太陽黃經", birth: "出生時的太陽黃經" };
const COMBO_NAME: Record<ComboPoint, string> = { gulika: "Gulika", mandi: "Mandi" };
const VARNADA_BASIS_ZH: Record<VarnadaBasis, string> = {
  current: "用這張分盤自己的上升星座與 Hora Lagna 星座重算，度數沿用上升在分盤裡的度數",
  natal: "把本命 D1 算好的 Varnada 和其他點一樣換到分盤",
};

interface NameContext {
  lagnaSunRef: SunRef;
  pranapadaSunRef: SunRef;
  comboPoint: ComboPoint;
}

/** 各特殊點的名稱與提示；提示裡的起算太陽、Gulika／Mandi 跟著目前的設定寫 */
function fixedNames({ lagnaSunRef, pranapadaSunRef, comboPoint }: NameContext): Partial<Record<SpecialKey, { name: string; hint: string }>> {
  const from = SUN_REF_ZH[lagnaSunRef];
  const combo = COMBO_NAME[comboPoint];
  return {
    bhavaLagna: { name: "Bhava Lagna", hint: `${from}起，日出後每 2 小時走一個星座` },
    horaLagna: { name: "Hora Lagna", hint: `${from}起，日出後每 1 小時走一個星座` },
    ghatiLagna: { name: "Ghati Lagna", hint: `${from}起，日出後每 24 分鐘（1 ghati）走一個星座` },
    vighatiLagna: {
      name: "Vighati Lagna",
      hint: `${from}起，日出後每 24 秒（1 vighati）走一個星座；出生時間差 1 秒就差 1.25°`,
    },
    pranapada: {
      name: "Pranapada Lagna",
      hint: `${SUN_REF_ZH[pranapadaSunRef]}起，日出後每 6 分鐘走一個星座；太陽在固定星座再加 240°，在變動星座再加 120°`,
    },
    sreeLagna: { name: "Sree Lagna", hint: "上升 + 月亮在所在月宿走過的比例 × 360°" },
    induLagna: { name: "Indu Lagna", hint: "由上升與月亮各自第九宮主的 Kala 數相加，從月亮星座起數；只到星座，度數沿用月亮" },
    savayavaHoraLagna: {
      name: "Savayava Hora Lagna",
      hint: "從上升起，白天（或夜晚）等分成 30 ghati，每 2.5 ghati 走一個星座；上升在奇數星座順數，在偶數星座逆數",
    },
    savayavaGhatiLagna: {
      name: "Savayava Ghati Lagna",
      hint: "從上升起，白天（或夜晚）等分成 30 ghati，每 1 ghati 走一個星座；上升在奇數星座順數，在偶數星座逆數",
    },
    bhriguBindu: { name: "Bhrigu Bindu", hint: "Rahu 順行到月亮的中點" },
    pranaSphuta: { name: "Prana Sphuta", hint: `上升 × 5 + ${combo}` },
    dehaSphuta: { name: "Deha Sphuta", hint: `月亮 × 8 + ${combo}` },
    mrityuSphuta: { name: "Mrityu Sphuta", hint: `${combo} × 7 + 太陽` },
    sookshmaTriSphuta: { name: "Sookshma Tri Sphuta", hint: "Prana Sphuta + Deha Sphuta + Mrityu Sphuta" },
    tithiSphuta: { name: "Tithi Sphuta", hint: "月亮 − 太陽" },
    yogaSphuta: { name: "Yoga Sphuta", hint: "太陽 + 月亮" },
    rahuTithiSphuta: { name: "Rahu Tithi Sphuta", hint: "Rahu − 太陽" },
    kshetraSphuta: { name: "Kshetra Sphuta", hint: "月亮 + 火星 + 木星" },
    beejaSphuta: { name: "Beeja Sphuta", hint: "太陽 + 金星 + 木星" },
    triSphuta: { name: "Tri Sphuta", hint: `上升 + 月亮 + ${combo}` },
    chatusSphuta: { name: "Chatus Sphuta", hint: "Tri Sphuta + 太陽" },
    panchaSphuta: { name: "Pancha Sphuta", hint: "Chatus Sphuta + Rahu" },
    kunda: { name: "Kunda", hint: "上升 × 81" },
    yogi: { name: "Yogi 點", hint: "太陽 + 月亮 + 93°20′；所在月宿的宿主就是 Yogi 星" },
    avayogi: { name: "Avayogi 點", hint: "Yogi 點 + 186°40′；所在月宿的宿主就是 Avayogi 星" },
  };
}

function nameOf(key: SpecialKey, fixed: Partial<Record<SpecialKey, { name: string; hint: string }>>): { name: string; hint: string } {
  const hit = fixed[key];
  if (hit) return hit;
  // v1 到 v12
  const house = Number(key.slice(1));
  return {
    name: `V${house}`,
    hint: house === 1 ? "Varnada Lagna：由上升與 Hora Lagna 的星座推算；只到星座，度數沿用上升" : `第 ${house} 宮的 Varnada`,
  };
}

type Loaded = { key: string; data: ChartSpecialPoints | null; failed: boolean };

/** varga 省略時由面板自己的選單決定要看哪一張分盤；houseBase 省略時宮位從上升起算 */
export interface SpecialPointsPanelProps extends ExtraPanelProps, ChartFrameProps {}

export function SpecialPointsPanel({ chart, profile, varga: vargaProp, houseBase = "lagna" }: SpecialPointsPanelProps) {
  const term = useTerm();
  const prefs = usePrefs() ?? DEFAULT_PREFS;
  const { mode, options, key: settingsKey } = useSpecialSettings();
  const [filter, setFilter] = useState<Filter>("all");
  const [ownVarga, setOwnVarga] = useState<VargaNumber>(1);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const { latitude, longitude, tzId } = profile.birth;
  const timeKnown = chart.lagna !== null;
  const varga = vargaProp ?? ownVarga;
  const methodId = prefs.vargaMethods[String(varga)];
  const lagnaRashi = chart.lagna ? vargaPositionWith(chart.lagna.longitude, varga, methodId).rashi : null;
  const houseOf = useHouseOf(chart, houseBase, varga, lagnaRashi);
  const key = `${chart.meta.julianDay}|${chart.meta.node}|${latitude}|${longitude}|${timeKnown ? "t" : "n"}|${settingsKey}`;

  useEffect(() => {
    if (!timeKnown) return;
    let cancelled = false;
    loadSpecialAstro()
      .then((astro) => {
        if (!cancelled) setLoaded({ key, data: chartSpecialPoints(chart, latitude, longitude, mode, astro, options), failed: false });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, data: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
    // key 已經涵蓋 chart 裡會影響結果的欄位
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!chart.lagna) {
    return (
      <p className="muted">
        出生時間不明：特殊上升點、Varnada 與多數 Sphuta 都要用到上升點或日出後經過的時間，無法推算。
      </p>
    );
  }

  const current = loaded && loaded.key === key ? loaded : null;
  const data = current?.data ?? null;
  const view = data ? specialPointsInVarga(data.points, chart.lagna.longitude, varga, methodId, prefs.varnadaBasis) : null;
  // natal 是本命 D1 的黃經（Bhava 盤的宮位要用它），point 是換到目前這張分盤之後的位置
  const rows = view
    ? view.points.map((point, index) => ({ point, natal: data!.points[index].longitude })).filter((r) => filter === "all" || r.point.group === filter)
    : [];
  const names = fixedNames(options);
  const comboName = COMBO_NAME[options.comboPoint];

  let status: ReactNode = null;
  if (!current) {
    status = <p className="muted small">正在計算日出時刻與各特殊點……</p>;
  } else if (current.failed) {
    status = (
      <p className="notice" role="note">
        星曆載入失敗，無法推算特殊點。請重新整理頁面再試一次。
      </p>
    );
  } else if (!data) {
    status = (
      <p className="notice" role="note">
        這個地點在出生當天沒有日出或日落（永晝或永夜），由日出推算的特殊點無法計算。
      </p>
    );
  }

  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          篩選：
          <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            {FILTERS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <SunriseModeSelect />
        {vargaProp === undefined ? (
          <label className="pill">
            分盤：
            <select
              value={varga}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (isVargaNumber(n)) setOwnVarga(n);
              }}
            >
              {VARGA_NUMBERS.map((n) => (
                <option key={n} value={n}>
                  D{n} {VARGA_INFO[n].name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <span className="spacer" />
        <span className="muted small">{frameLabel(varga, houseBase, methodId)}</span>
      </div>

      {status}

      {data ? (
        <div className="table-wrap data-table">
          <table>
            <caption className="sr-only">各特殊點的位置</caption>
            <thead>
              <tr>
                <th scope="col">名稱</th>
                <th scope="col">黃道經度</th>
                <th scope="col">宮位</th>
                <th scope="col">星宿</th>
                <th scope="col">宿主</th>
                <th scope="col">Pada</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ point, natal }) => {
                const p = placePoint(point.longitude, null);
                const { name, hint } = nameOf(point.key, names);
                return (
                  <tr key={point.key}>
                    <th scope="row" title={hint}>
                      {name}
                    </th>
                    <td className="num">{signDegree(p.rashi, p.degree, term)}</td>
                    <td className="num">{houseOf(point.longitude, natal) ?? "—"}</td>
                    <td>{nakshatraName(p.nakshatra.index, term)}</td>
                    <td>
                      <Glyph id={p.nakshatra.lord} />
                    </td>
                    <td className="num">{p.nakshatra.pada}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {data ? (
        <div className="muted small stack">
          <p>
            <SunriseLine sunrise={data.sunrise} tzId={tzId} />
            出生時距離日出 {Math.floor(data.sunrise.context.minutesSinceSunrise / 60)} 小時{" "}
            {Math.floor(data.sunrise.context.minutesSinceSunrise % 60)} 分。把游標停在名稱上可以看到那一項的公式。
          </p>
          <p>
            特殊上升點（Brihat Parashara Hora Shastra）：Bhava、Hora、Ghati Lagna 從日出時的太陽黃經出發，依日出後經過的時間，分別每 2 小時、1 小時、24
            分鐘走一個星座；Pranapada 每 6 分鐘走一個星座，太陽在固定星座再加 240°、在變動星座再加 120°。Vighati Lagna 是同一條規則往下延伸到每 24 秒一個星座，BPHS
            本身沒有列；它對出生時間極敏感（差 1 秒就差 1.25°），各家軟體的數字常常不同，請當作參考。
            {options.lagnaSunRef === "birth" || options.pranapadaSunRef === "birth"
              ? `目前的設定：Bhava／Hora／Ghati／Vighati Lagna 從${SUN_REF_ZH[options.lagnaSunRef]}起算，Pranapada 從${SUN_REF_ZH[options.pranapadaSunRef]}起算（時間仍從日出算起）。`
              : "起算的太陽可以在「設定 › 日月升落與特殊點演算法」改成出生時的太陽。"}
          </p>
          <p>
            Sree Lagna ＝ 上升 + 月亮在所在月宿走過的比例 × 360°。Indu Lagna 與 Varnada（V1 到 V12）在典籍裡只算到星座，表中的度數分別沿用月亮與上升的度數。Varnada
            的算法：上升與 Hora Lagna 各自換成數字（奇數星座從牡羊順數、偶數星座從雙魚逆數），同奇同偶相加、一奇一偶相減，再依上升的奇偶從牡羊順數或從雙魚逆數；第 n
            宮的 Varnada 是把兩者各往後移 n − 1 個星座再算一次。
          </p>
          <p>
            Savayava Hora Lagna 與 Savayava Ghati Lagna 是 Jaimini 一系的算法：白天（日出到日落）或夜晚（日落到次日日出）不管實際長短，各自等分成 30 ghati，從上升的黃經出發，Hora 每
            2.5 ghati、Ghati 每 1 ghati 走一個星座；上升在奇數星座順數，在偶數星座逆數。這條規則是對照其他排盤程式的數值歸納出來的（各家注本對起數的地方說法不一），
            不是照某一本典籍的條文寫的。它不用太陽，所以不受「起算的太陽」設定影響。
          </p>
          {houseBase === "moon" ? <p>目前看的是月亮盤：位置與本命 D1 相同，宮位改從月亮所在的星座起算。</p> : null}
          {houseBase === "bhava" ? (
            <p>目前看的是 Bhava 盤：位置與本命 D1 相同，宮位改看黃經落在 Bhava 盤十二宮的哪一段（宮位制依「設定」裡 Bhava 盤的選項）。</p>
          ) : null}
          {varga === 1 ? null : (
            <p>
              目前看的是 D{varga}：每個點都是把本命 D1 的黃經換到這張分盤（星座、度數、星宿都是分盤裡的位置），宮位從上升在這張分盤的星座起算。Varnada
              依「設定 › 日月升落與特殊點演算法 › Varnada 計算基準」處理，目前是{VARNADA_BASIS_ZH[prefs.varnadaBasis]}。
            </p>
          )}
          <p>
            組合點（Sphuta）是幾個黃經相加減的結果，公式見各列的提示；其中代入的是 {comboName}（與「虛星」分頁同一個數值，取土星段的哪個時刻也跟著設定走），可以在設定頁改成{" "}
            {options.comboPoint === "gulika" ? "Mandi" : "Gulika"}。Bhrigu Bindu 是 Rahu
            順行到月亮的中點，會跟著交點設定（真實／平均）改變。Yogi 點 ＝ 太陽 + 月亮 + 93°20′，Avayogi 點再加 186°40′，表中「宿主」那一欄就是 Yogi 星與 Avayogi 星。
          </p>
          <p>
            日出預設採日輪中心在地平線上、不計大氣折射（印度曆書的慣例），可以用上方的選單改成以日輪上緣為準，或計入大氣折射。改用上緣大約早 1 分鐘，計入折射大約再早 2
            分半鐘；日出每早 1 分鐘，Ghati Lagna 多 1.25 度，Pranapada 多 5 度。
          </p>
        </div>
      ) : null}
    </div>
  );
}
