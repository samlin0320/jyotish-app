// SPDX-License-Identifier: AGPL-3.0-only
// 泛音盤頁面。三種決定倍數的方式：倍數泛音、行星泛音、年紀泛音。
// 盤面與相位表直接重用本命盤的 WheelSvg 與 AspectGrid：泛音盤是一張衍生的 WesternChart。
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Tabs } from "@/components/Tabs";
import { WheelSvg } from "@/components/western/WheelSvg";
import { AspectList } from "@/components/western/advanced/AspectList";
import { AGE_BASIS_NOTE, AGE_BASIS_ZH } from "@/components/western/advanced/names";
import { ChartContextNotice, nowToMinute, useChartContext } from "@/components/western/advanced/useChartContext";
import { offsetMinutesAt } from "@/core/time";
import { formatDateTime } from "@/lib/format";
import type { Profile } from "@/lib/storage";
import {
  HARMONIC_MULTIPLES,
  MAX_HARMONIC,
  MIN_HARMONIC,
  ageHarmonic,
  ageInYears,
  harmonicChart,
  planetHarmonic,
  type AgeYearBasis,
  type HarmonicMode,
} from "@/western/advanced/harmonic";
import { computeWesternChart } from "@/western/chart";
import { PLANETS } from "@/western/constants";
import type { WesternEphemeris } from "@/western/ephemeris";
import { HOUSE_SYSTEM_SHORT, POINT_ZH, formatZodiac } from "@/western/names";
import type { PlanetId, PointId, WesternSettings } from "@/western/types";

/** 年紀泛音的目標年份可以往前後各調幾年 */
const AGE_YEAR_RANGE = 120;
const MINUTE_MS = 60_000;

export function HarmonicView() {
  const context = useChartContext();
  if (context.status !== "ready") return <ChartContextNotice context={context} />;
  return <HarmonicBody profile={context.profile} settings={context.settings} eph={context.eph} />;
}

function HarmonicBody({
  profile,
  settings,
  eph,
}: {
  profile: Profile;
  settings: WesternSettings;
  eph: WesternEphemeris;
}) {
  const [mode, setMode] = useState<HarmonicMode>("multiple");
  const [multiple, setMultiple] = useState(5);
  const [planet, setPlanet] = useState<PlanetId>("sun");
  const [basis, setBasis] = useState<AgeYearBasis>("anniversary");
  const [selected, setSelected] = useState<PointId | null>(null);
  // 只在元件掛載時取一次現在的時刻；這一頁只在瀏覽器裡 render
  const [nowMs] = useState(() => nowToMinute());
  const [ageTarget, setAgeTarget] = useState(() => nowToMinute());

  const tzId = profile.birth.tzId;
  const settingsKey = JSON.stringify(settings);

  const natal = useMemo<{ chart?: ReturnType<typeof computeWesternChart>; error?: string }>(() => {
    try {
      return { chart: computeWesternChart(profile.birth, settings, eph) };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    // settingsKey 代表 settings 的內容；settings 每次 render 都是新物件
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.birth, settingsKey, eph]);

  if (natal.error || !natal.chart) {
    return (
      <main className="a-root container stack">
        <p className="error-box">排本命盤時發生錯誤：{natal.error ?? "未知的錯誤"}</p>
        <Link className="button" href="/western">
          回到命盤清單
        </Link>
      </main>
    );
  }
  const chart = natal.chart;

  // 本命時刻與目標時刻都換算成當地時間，年紀泛音只看日期，不換算會在跨時區時差一天
  const toLocal = (utc: number) => utc + offsetMinutesAt(utc, tzId) * MINUTE_MS;
  const birthLocal = toLocal(chart.meta.utc);
  const targetLocal = toLocal(ageTarget);

  const planetLongitude = chart.points.find((p) => p.id === planet)?.longitude ?? 0;
  const activeMultiple =
    mode === "multiple"
      ? multiple
      : mode === "planet"
        ? planetHarmonic(planetLongitude)
        : ageHarmonic(birthLocal, targetLocal, basis);

  const safeMultiple = Math.min(MAX_HARMONIC, Math.max(MIN_HARMONIC, activeMultiple));
  const derived = harmonicChart(chart, safeMultiple);
  const multipleText = Number.isInteger(safeMultiple) ? String(safeMultiple) : safeMultiple.toFixed(4);

  const ageYears = ageInYears(birthLocal, targetLocal, basis);
  const targetYear = new Date(targetLocal).getUTCFullYear();

  const setTargetYear = (year: number) => {
    const d = new Date(targetLocal);
    const shifted = Date.UTC(year, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
    setAgeTarget(shifted - offsetMinutesAt(ageTarget, tzId) * MINUTE_MS);
  };

  return (
    <main className="a-root container stack">
      <div className="a-head">
        <h1>泛音盤</h1>
        <Link className="button" href={`/western/chart?id=${profile.id}`}>
          回到本命盤
        </Link>
      </div>
      <p className="a-sub">
        {profile.label}　{profile.placeName}　回歸黃道．{HOUSE_SYSTEM_SHORT[settings.houseSystem]}
      </p>

      <Tabs
        label="決定泛音倍數的方式"
        selected={mode}
        onSelect={(id) => setMode(id as HarmonicMode)}
        tabs={[
          {
            id: "multiple",
            label: "倍數泛音",
            render: () => (
              <div className="a-form">
                <label>
                  <span>倍數</span>
                  <select value={multiple} onChange={(e) => setMultiple(Number(e.target.value))}>
                    {HARMONIC_MULTIPLES.map((n) => (
                      <option key={n} value={n}>
                        {n} 倍
                      </option>
                    ))}
                  </select>
                </label>
                <p className="muted">把每一個點的黃經乘以這個倍數，再取模 360。倍數 1 就是本命盤本身。</p>
              </div>
            ),
          },
          {
            id: "planet",
            label: "行星泛音",
            render: () => (
              <div className="a-form">
                <label>
                  <span>行星</span>
                  <select value={planet} onChange={(e) => setPlanet(e.target.value as PlanetId)}>
                    {PLANETS.map((id) => (
                      <option key={id} value={id}>
                        {POINT_ZH[id]}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="muted">
                  倍數 = 1 + 這顆星的本命黃經 ÷ 360，目前是 {POINT_ZH[planet]} {formatZodiac(planetLongitude)}
                  ，得到 {multipleText} 倍。
                </p>
              </div>
            ),
          },
          {
            id: "age",
            label: "年紀泛音",
            render: () => (
              <div className="a-form">
                <label>
                  <span>目標年份</span>
                  <input
                    type="number"
                    value={targetYear}
                    min={new Date(birthLocal).getUTCFullYear()}
                    max={new Date(birthLocal).getUTCFullYear() + AGE_YEAR_RANGE}
                    onChange={(e) => setTargetYear(Number(e.target.value))}
                  />
                </label>
                <label>
                  <span>年齡算法</span>
                  <select value={basis} onChange={(e) => setBasis(e.target.value as AgeYearBasis)}>
                    {(["anniversary", "exact"] as AgeYearBasis[]).map((id) => (
                      <option key={id} value={id}>
                        {AGE_BASIS_ZH[id]}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="muted">
                  {formatDateTime(targetLocal - offsetMinutesAt(ageTarget, tzId) * MINUTE_MS, tzId)} 時年齡{" "}
                  {ageYears.toFixed(4)} 歲，倍數 = 年齡 + 1 = {multipleText}。
                </p>
                <p className="muted">{AGE_BASIS_NOTE[basis]}</p>
              </div>
            ),
          },
        ]}
      />

      <p className="a-note">
        目前倍數 <strong>{multipleText}</strong>。
        泛音盤<strong>不畫宮位</strong>：參考來源的泛音盤畫面上有宮位，但無法確認它是把本命宮位照搬、
        還是由泛音上升重算，兩種做法會給出不同的宮位，所以這裡不用猜的算法湊一個數字。
        盤面以牡羊 0° 起算，相位與廟旺陷弱都依泛音位置重算。
      </p>

      <div className="a-wheel">
        <WheelSvg
          chart={derived}
          title={`${profile.label} 的 ${multipleText} 倍泛音盤`}
          selected={selected}
          onSelect={(id) => setSelected((prev) => (prev === id ? null : id))}
          showDegrees
        />
      </div>

      <h2>泛音位置</h2>
      <div className="a-wrap">
        <table className="a-table">
          <thead>
            <tr>
              <th scope="col">點</th>
              <th scope="col">本命位置</th>
              <th scope="col">泛音位置</th>
            </tr>
          </thead>
          <tbody>
            {derived.points.map((p) => {
              const source = chart.points.find((x) => x.id === p.id);
              return (
                <tr key={p.id} className={p.id === selected ? "selected" : undefined}>
                  <th scope="row">{POINT_ZH[p.id]}</th>
                  <td>{source ? formatZodiac(source.longitude) : "—"}</td>
                  <td>{formatZodiac(p.longitude)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2>泛音盤的相位</h2>
      <AspectList
        aspects={derived.aspects}
        caption="泛音盤上各點之間的相位"
        selected={selected}
        onSelect={(id) => setSelected((prev) => (prev === id ? null : id))}
      />
      <p className="muted">本命時刻 {formatDateTime(chart.meta.utc, tzId)}；本頁於 {formatDateTime(nowMs, tzId)} 載入。</p>
    </main>
  );
}
