// SPDX-License-Identifier: AGPL-3.0-only
// 雙圈盤：內盤是本命盤，外圈是另一張盤。
// Gochara：外圈是指定時刻的行運；日返：外圈是太陽回到本命位置那一刻的盤；月返：月亮回到本命位置那一刻的盤。
// Transit：同一組時間控制，但只畫那一刻的盤（用當時的上升當第一宮），沒有內盤。
"use client";

import { useEffect, useState, useId } from "react";
import { ChartSvg } from "@/components/ChartSvg";
import { computeChart } from "@/core/chart";
import { computeMoment, findReturn, type MomentFacts } from "@/core/moment";
import { offsetMinutesAt, parseLocalDateTime, utcToLocal, zonedToUtc } from "@/core/time";
import type { ChartFacts, GrahaPosition } from "@/core/types";
import { houseFrom } from "@/core/zodiac";
import {
  CHART_KINDS,
  buildChartModel,
  buildMomentItems,
  buildOuterItems,
  buildVargaOuterItems,
  charaKarakas,
  chartKindLabel,
  vargaOf,
  vargaRows,
  type ChartKind,
} from "@/lib/chartItems";
import { loadEphemeris } from "@/lib/ephemerisClient";
import { formatCoordinate, formatDateTime, formatOffset } from "@/lib/format";
import { RASHI_ZH } from "@/lib/names";
import { PLACES, placeLabel } from "@/lib/places";
import type { ChartStyle, Prefs, Profile } from "@/lib/storage";
import { Glyph, nakshatraName, signDegree } from "./extra/shared";
import { momentProfile, type OuterChart } from "./outer-chart";

/** 雙盤可以選的盤：只列分盤（D1 到 D150） */
const VARGA_KINDS = CHART_KINDS.filter((k) => k !== "moon" && k !== "bhava");

/** 雙盤：同一張命盤的兩張分盤，內盤與外盤各自選（預設內盤 D1、外盤 D9） */
export function TwinPanel({
  chart,
  chartStyle,
  prefs,
  firstHouse,
  onKinds,
}: {
  chart: ChartFacts;
  chartStyle: ChartStyle;
  prefs: Prefs;
  firstHouse: number;
  /** 內盤、外盤選了哪兩張分盤（下方表格切換用） */
  onKinds?: (inner: ChartKind, outer: ChartKind) => void;
}) {
  const [inner, setInner] = useState<ChartKind>("d1");
  const [outer, setOuter] = useState<ChartKind>("d9");
  useEffect(() => {
    onKinds?.(inner, outer);
  }, [inner, outer, onKinds]);
  const term = prefs.termDisplay;
  const model = buildChartModel(chart, inner, term, firstHouse, { scheme: prefs.karakaScheme, rahu: prefs.rahuKaraka, vargaMethods: prefs.vargaMethods });
  const innerItems = model.items.map((item) => ({ ...item, sub: undefined, sup: undefined, selectable: false }));
  const outerN = vargaOf(outer);
  const rows = vargaRows(chart, outerN, prefs.vargaMethods);
  const picker = (label: string, value: ChartKind, onChange: (kind: ChartKind) => void) => (
    <label className="pill">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value as ChartKind)}>
        {VARGA_KINDS.map((k) => (
          <option key={k} value={k}>
            {chartKindLabel(k)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="stack">
      <div className="row">
        {picker("內盤：", inner, setInner)}
        {picker("外盤：", outer, setOuter)}
      </div>
      <figure className="chart-box" style={{ marginBlock: 0 }}>
        <ChartSvg
          chartStyle={chartStyle}
          refRashi={model.refRashi}
          items={innerItems}
          outerItems={buildVargaOuterItems(chart, outerN, term, undefined, prefs.vargaMethods)}
          termDisplay={term}
          title={`雙盤：內盤 ${chartKindLabel(inner)}，外圈 ${chartKindLabel(outer)}，第一宮為${RASHI_ZH[model.refRashi]}`}
          centerLabel="雙盤"
          elementTint={prefs.elementTint}
        />
      </figure>
      <div className="table-wrap data-table">
        <table>
          <caption className="sr-only">外盤 {chartKindLabel(outer)} 各星的位置</caption>
          <thead>
            <tr>
              <th scope="col">外盤 D{outerN}</th>
              <th scope="col">黃道經度</th>
              <th scope="col">速度</th>
              <th scope="col">內盤宮位</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const g = row.id === "lagna" ? null : chart.grahas.find((x) => x.id === row.id)!;
              return (
                <tr key={row.id}>
                  <th scope="row">{g ? <Glyph id={g.id} withName /> : <span className="glyph asc">{term === "abbr" ? "As" : "Asc"}</span>}</th>
                  <td className="num">{signDegree(row.position.rashi, row.position.degree, term)}</td>
                  <td>{g?.retrograde ? "逆" : "順"}</td>
                  <td className="num">{houseFrom(model.refRashi, row.position.rashi)}宮</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        內盤與外盤是同一張命盤的兩張分盤。外圈的星放在內盤相同星座的外側，方便對照同一顆星在兩張盤裡落在哪裡。
      </p>
    </div>
  );
}

export type DualMode = "gochara" | "solar" | "lunar";

/** 面板的模式：三種雙圈盤，加上只畫行運那一刻的 Transit */
export type MomentMode = DualMode | "transit";

const MODE_NAME: Record<MomentMode, string> = { gochara: "行運", solar: "日返", lunar: "月返", transit: "行運" };

type StepUnit = "hour" | "day" | "week" | "month" | "year";

const STEP_LABEL: Record<StepUnit, string> = { hour: "1 小時", day: "1 天", week: "1 週", month: "1 個月", year: "1 年" };
const DEFAULT_STEP: Record<MomentMode, StepUnit> = { gochara: "day", solar: "year", lunar: "month", transit: "day" };
const FIXED_MS: Partial<Record<StepUnit, number>> = { hour: 3_600_000, day: 86_400_000, week: 7 * 86_400_000 };

function shiftUtc(utc: number, unit: StepUnit, direction: 1 | -1): number {
  const fixed = FIXED_MS[unit];
  if (fixed) return utc + direction * fixed;
  const d = new Date(utc);
  if (unit === "month") d.setUTCMonth(d.getUTCMonth() + direction);
  else d.setUTCFullYear(d.getUTCFullYear() + direction);
  return d.getTime();
}

const pad = (n: number) => String(n).padStart(2, "0");

/** datetime-local 輸入框用的字串（出生地時區的當地時間） */
function toInputValue(utc: number, tzId: string): string {
  const t = utcToLocal(utc, tzId);
  return `${String(t.year).padStart(4, "0")}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}`;
}

/**
 * 「運」那一刻用的地點：birth ＝ 出生地；數字 ＝ 內建地點清單的序號；custom ＝ 自己輸入的經緯度。
 * 內建地點用它自己的時區顯示時間，其餘用出生地的時區。
 */
type PlaceChoice = { kind: "birth" } | { kind: "listed"; index: number } | { kind: "custom"; latitude: number; longitude: number };

const PLACE_REGIONS = [...new Set(PLACES.map((p) => p.region))];

function validCoordinate(value: number, limit: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= limit;
}

interface Result {
  key: string;
  moment?: MomentFacts;
  error?: string;
}

export function DualPanel({
  chart,
  profile,
  mode,
  chartStyle,
  prefs,
  firstHouse,
  onOuter,
}: {
  chart: ChartFacts;
  profile: Profile;
  mode: MomentMode;
  chartStyle: ChartStyle;
  prefs: Prefs;
  /** 轉宮：以第幾宮當作第一宮 */
  firstHouse: number;
  /** 外盤算好時通知（下方表格切換用） */
  onOuter?: (outer: OuterChart | null) => void;
}) {
  const [at, setAt] = useState(() => Date.now());
  const [step, setStep] = useState<StepUnit>(DEFAULT_STEP[mode]);
  const [result, setResult] = useState<Result | null>(null);
  const [place, setPlace] = useState<PlaceChoice>({ kind: "birth" });
  // 自訂經緯度輸入中的文字；合法才會套用到盤上
  const [latText, setLatText] = useState("");
  const [lonText, setLonText] = useState("");

  const listed = place.kind === "listed" ? PLACES[place.index] : null;
  const tzId = listed ? listed.tzId : profile.birth.tzId;
  const latitude = listed ? listed.latitude : place.kind === "custom" ? place.latitude : profile.birth.latitude;
  const longitude = listed ? listed.longitude : place.kind === "custom" ? place.longitude : profile.birth.longitude;
  const placeName = listed ? placeLabel(listed) : place.kind === "custom" ? "自訂經緯度" : profile.placeName || "出生地";
  const latInvalid = place.kind === "custom" && (latText.trim() === "" || !validCoordinate(Number(latText), 90));
  const lonInvalid = place.kind === "custom" && (lonText.trim() === "" || !validCoordinate(Number(lonText), 180));
  const customInvalid = latInvalid || lonInvalid;
  const coordinateErrorId = useId();

  const choosePlace = (value: string) => {
    if (value === "birth") setPlace({ kind: "birth" });
    else if (value === "custom") {
      // 從目前的地點開始改，不用從頭輸入
      setLatText(latitude.toFixed(4));
      setLonText(longitude.toFixed(4));
      setPlace({ kind: "custom", latitude, longitude });
    } else setPlace({ kind: "listed", index: Number(value) });
  };
  const editCoordinate = (which: "lat" | "lon", text: string) => {
    const nextLat = which === "lat" ? text : latText;
    const nextLon = which === "lon" ? text : lonText;
    if (which === "lat") setLatText(text);
    else setLonText(text);
    const lat = Number(nextLat);
    const lon = Number(nextLon);
    if (nextLat.trim() !== "" && nextLon.trim() !== "" && validCoordinate(lat, 90) && validCoordinate(lon, 180)) {
      setPlace({ kind: "custom", latitude: lat, longitude: lon });
    }
  };
  const { ayanamsa, customAyanamsa, node, positions, zodiac, dashaYearDays } = chart.meta;
  const outerName = MODE_NAME[mode];
  const natalSun = chart.grahas.find((g) => g.id === "sun")!.longitude;
  const natalMoon = chart.grahas.find((g) => g.id === "moon")!.longitude;
  const key = `${mode}:${at}:${chart.meta.utc}:${ayanamsa}:${customAyanamsa ?? ""}:${node}:${positions}:${zodiac}:${latitude}:${longitude}`;

  useEffect(() => {
    let cancelled = false;
    loadEphemeris()
      .then((eph) => {
        if (cancelled) return;
        const settings = { ayanamsa, customAyanamsa, node, positions, zodiac };
        const utc =
          mode === "gochara" || mode === "transit" ? at : findReturn(mode === "solar" ? "sun" : "moon", mode === "solar" ? natalSun : natalMoon, at, settings, eph);
        setResult({ key, moment: computeMoment(utc, latitude, longitude, settings, eph) });
        if (onOuter) {
          const outerProfile = momentProfile(utc, tzId, latitude, longitude, placeName, outerName);
          onOuter({ chart: computeChart(outerProfile.birth, { ...settings, dashaYearDays }, eph), profile: outerProfile, label: outerName });
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setResult({ key, error: error instanceof Error ? error.message : String(error) });
        onOuter?.(null);
      });
    return () => {
      cancelled = true;
    };
  }, [key, mode, at, ayanamsa, customAyanamsa, node, positions, zodiac, dashaYearDays, latitude, longitude, natalSun, natalMoon, onOuter, tzId, placeName, outerName]);

  const term = prefs.termDisplay;
  const name = MODE_NAME[mode];
  const model = buildChartModel(chart, "d1", term, firstHouse, { scheme: prefs.karakaScheme, rahu: prefs.rahuKaraka });
  // 內盤縮小了，只標名稱，不標度數與指標星
  const innerItems = model.items.map((item) => ({ ...item, sub: undefined, sup: undefined, selectable: false }));
  // 新的還沒算好時先留著上一次的結果，畫面才不會閃
  const moment = result?.moment ?? null;
  const stale = result?.key !== key;
  const single = mode === "transit";
  const karakaOptions = { scheme: prefs.karakaScheme, rahu: prefs.rahuKaraka };
  const karakas = single && moment ? charaKarakas(moment.grahas as unknown as GrahaPosition[], karakaOptions) : null;
  // Transit 的宮位從當時的上升起算；雙圈盤的「內盤宮位」從本命上升（沒有就用本命月亮）起算
  const refRashi = single && moment ? moment.lagna.rashi : (chart.lagna?.rashi ?? chart.grahas.find((g) => g.id === "moon")!.rashi);
  const singleRef = moment ? (moment.lagna.rashi + firstHouse - 1) % 12 : model.refRashi;
  const singleItems = moment
    ? buildMomentItems(moment, term, name, prefs.chartKarakas && karakas ? karakas : {}).map((item) => ({
        ...item,
        sub: prefs.chartDegrees ? item.sub : undefined,
      }))
    : [];
  const offset = formatOffset(offsetMinutesAt(at, tzId));

  return (
    <div className="stack">
      {result?.error ? <p className="error-box">計算時發生錯誤：{result.error}</p> : null}
      <figure className="chart-box" style={{ marginBlock: 0 }} aria-busy={stale}>
        {single ? (
          <ChartSvg
            chartStyle={chartStyle}
            refRashi={singleRef}
            items={singleItems}
            termDisplay={term}
            title={`Transit 盤：「運」那一刻的上升與九曜，第一宮為${RASHI_ZH[singleRef]}`}
            centerLabel="Transit"
            detail={prefs.chartDegrees || prefs.chartKarakas}
            elementTint={prefs.elementTint}
          />
        ) : (
          <ChartSvg
            chartStyle={chartStyle}
            refRashi={model.refRashi}
            items={innerItems}
            outerItems={moment ? buildOuterItems(moment, term, name) : []}
            termDisplay={term}
            title={`${mode === "gochara" ? "Gochara" : name}雙圈盤：內盤是本命盤，外圈是${name}，第一宮為${RASHI_ZH[model.refRashi]}`}
            centerLabel={name}
            elementTint={prefs.elementTint}
          />
        )}
      </figure>

      <div className="time-adjust" role="group" aria-label={`${name}的時間與地點`}>
        <div className="time-adjust-row dual-controls">
          <button type="button" aria-label="往前" onClick={() => setAt((t) => shiftUtc(t, step, -1))}>
            ‹
          </button>
          <label className="dual-time">
            <span className="dual-tag">運</span>
            <input
              type="datetime-local"
              aria-label={listed ? `運的時間（${placeName}的時區）` : "運的時間（出生地時區）"}
              value={toInputValue(at, tzId)}
              onChange={(e) => {
                if (!e.target.value) return;
                setAt(zonedToUtc(parseLocalDateTime(e.target.value), tzId).utc);
              }}
            />
          </label>
          <select aria-label="每次移動的間隔" value={step} onChange={(e) => setStep(e.target.value as StepUnit)}>
            {(Object.keys(STEP_LABEL) as StepUnit[]).map((unit) => (
              <option key={unit} value={unit}>
                {STEP_LABEL[unit]}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => setAt(Date.now())}>
            現在
          </button>
          <button type="button" aria-label="往後" onClick={() => setAt((t) => shiftUtc(t, step, 1))}>
            ›
          </button>
        </div>
        <div className="time-adjust-row dual-place">
          <label className="dual-place-pick">
            地點
            <select
              value={place.kind === "listed" ? String(place.index) : place.kind}
              onChange={(e) => choosePlace(e.target.value)}
            >
              <option value="birth">出生地{profile.placeName ? `（${profile.placeName}）` : ""}</option>
              {PLACE_REGIONS.map((region) => (
                <optgroup key={region} label={region}>
                  {PLACES.map((p, index) =>
                    p.region === region ? (
                      <option key={`${p.zh}-${p.en}`} value={index}>
                        {p.zh}
                      </option>
                    ) : null,
                  )}
                </optgroup>
              ))}
              <option value="custom">自訂經緯度…</option>
            </select>
          </label>
          {place.kind === "custom" ? (
            <>
              <label className="dual-place-pick">
                緯度
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.0001"
                  min={-90}
                  max={90}
                  value={latText}
                  aria-invalid={latInvalid}
                  aria-describedby={latInvalid ? coordinateErrorId : undefined}
                  onChange={(e) => editCoordinate("lat", e.target.value)}
                />
              </label>
              <label className="dual-place-pick">
                經度
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.0001"
                  min={-180}
                  max={180}
                  value={lonText}
                  aria-invalid={lonInvalid}
                  aria-describedby={lonInvalid ? coordinateErrorId : undefined}
                  onChange={(e) => editCoordinate("lon", e.target.value)}
                />
              </label>
            </>
          ) : null}
          <span>{formatCoordinate(latitude, longitude)}</span>
          <span>時區 {offset}</span>
        </div>
        {customInvalid ? (
          <p id={coordinateErrorId} className="error-box small" role="alert" style={{ margin: 0 }}>
            緯度要在 -90 到 90 之間（南緯為負），經度要在 -180 到 180 之間（西經為負）。盤面先沿用上一個合法的經緯度。
          </p>
        ) : null}
        {place.kind === "custom" ? (
          <p className="muted small" style={{ margin: 0 }}>
            自訂經緯度時，時間仍以出生地的時區顯示。
          </p>
        ) : null}
        {single ? null : (
          <div className="time-adjust-row dual-place">
            <span>
              <span className="dual-tag">內盤</span> {profile.label}
            </span>
            <span>
              <span className="dual-tag">外盤</span> {name}
              {moment && mode !== "gochara" ? `　${name}時刻 ${formatDateTime(moment.utc, tzId)}` : ""}
            </span>
          </div>
        )}
      </div>

      {moment ? (
        <div className="table-wrap data-table">
          <table>
            <caption className="sr-only">{single ? "行運各星的位置" : `外圈（${name}）各星的位置`}</caption>
            <thead>
              <tr>
                <th scope="col">{single ? "行運" : "外盤"}</th>
                <th scope="col">黃道經度</th>
                <th scope="col">速度</th>
                <th scope="col">{single ? "宮位" : "內盤宮位"}</th>
                <th scope="col">星宿</th>
                <th scope="col">pada</th>
                {karakas ? <th scope="col">指標</th> : null}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">
                  <span className="glyph asc">{term === "abbr" ? "As" : "Asc"}</span>
                </th>
                <td className="num">{signDegree(moment.lagna.rashi, moment.lagna.degree, term)}</td>
                <td>順</td>
                <td className="num">{houseFrom(refRashi, moment.lagna.rashi)}宮</td>
                <td>{nakshatraName(moment.lagna.nakshatra.index, term)}</td>
                <td className="num">{moment.lagna.nakshatra.pada}</td>
                {karakas ? <td /> : null}
              </tr>
              {moment.grahas.map((g) => (
                <tr key={g.id}>
                  <th scope="row">
                    <Glyph id={g.id} withName />
                  </th>
                  <td className="num">{signDegree(g.rashi, g.degree, term)}</td>
                  <td>{g.retrograde ? "逆" : "順"}</td>
                  <td className="num">{houseFrom(refRashi, g.rashi)}宮</td>
                  <td>{nakshatraName(g.nakshatra.index, term)}</td>
                  <td className="num">{g.nakshatra.pada}</td>
                  {karakas ? <td>{karakas[g.id] ?? ""}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">計算中…</p>
      )}
      <p className="muted small">
        {single
          ? "Transit：「運」那個時刻天上的星，宮位從當時、所選地點的上升起算（和本命盤無關）。地點預設是出生地，可以在上方改。要看行運落在本命的第幾宮，請看 Gochara。"
          : mode === "gochara"
          ? "外圈是「運」那個時刻天上的星與當時所選地點的上升，放在內盤相同星座的外側。地點預設是出生地，可以在上方改。"
          : mode === "solar"
            ? "日返：太陽回到本命位置的那一刻起的盤，用的是「運」那個時刻之前最近的一次（每年生日前後一次）。上升依上方所選的地點計算，預設是出生地。"
            : "月返：月亮回到本命位置的那一刻起的盤，用的是「運」那個時刻之前最近的一次（大約每 27 天一次）。上升依上方所選的地點計算，預設是出生地。"}
        {single ? "" : chart.lagna ? "內盤宮位從本命上升的星座起算。" : "出生時間不明，內盤宮位從本命月亮的星座起算。"}
      </p>
    </div>
  );
}
