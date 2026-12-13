// SPDX-License-Identifier: AGPL-3.0-only
// 行星逆行頁面。上半是選定行星的四階段節奏（順行期、逆行前陰影期、逆行期、順行後陰影期），
// 下半是一段期間內所有行星「留」的日期表。
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Tabs } from "@/components/Tabs";
import { PHASE_HINT_ZH, PHASE_ZH, RETROGRADE_PLANET_ZH, STATION_ZH } from "@/components/western/advanced/names";
import { ChartContextNotice, nowToMinute, useChartContext } from "@/components/western/advanced/useChartContext";
import { julianDayToUtc, utcToJulianDay } from "@/core/time";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Profile } from "@/lib/storage";
import {
  RETROGRADE_PLANETS,
  SYNODIC_DAYS,
  findStations,
  phaseIndexAt,
  phaseProgress,
  phasesOf,
  retrogradeCycles,
  type LongitudeSample,
  type RetrogradePhase,
  type RetrogradePhaseKind,
  type RetrogradePlanetId,
  type Station,
} from "@/western/advanced/retrograde";
import { computeWesternChart } from "@/western/chart";
import type { WesternEphemeris } from "@/western/ephemeris";
import { houseOfLongitude } from "@/western/houses";
import { HOUSE_SYSTEM_SHORT, formatZodiac } from "@/western/names";
import type { WesternSettings } from "@/western/types";

/** 階段表最多列幾段 */
const MAX_PHASES = 8;
/** 留的日期表一次最多跨幾年 */
const MAX_TABLE_YEARS = 10;

export function RetrogradeView() {
  const context = useChartContext();
  if (context.status !== "ready") return <ChartContextNotice context={context} />;
  return <RetrogradeBody profile={context.profile} settings={context.settings} eph={context.eph} />;
}

function RetrogradeBody({
  profile,
  settings,
  eph,
}: {
  profile: Profile;
  settings: WesternSettings;
  eph: WesternEphemeris;
}) {
  const [planet, setPlanet] = useState<RetrogradePlanetId>("mercury");
  const [tab, setTab] = useState("rhythm");
  const [moment] = useState(() => nowToMinute());
  const tzId = profile.birth.tzId;
  const settingsKey = JSON.stringify(settings);

  const natal = useMemo<{ cusps?: number[]; error?: string }>(() => {
    try {
      const chart = computeWesternChart(profile.birth, settings, eph);
      return { cusps: chart.houses?.cusps.map((c) => c.longitude) };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    // settingsKey 代表 settings 的內容；settings 每次 render 都是新物件
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.birth, settingsKey, eph]);

  const sample = useMemo<LongitudeSample>(
    () => (jd: number) => {
      const state = eph.body(jd, planet);
      return { longitude: state.longitude, speed: state.speed };
    },
    [eph, planet],
  );

  const rhythm = useMemo(() => {
    const nowJd = utcToJulianDay(moment);
    const synodic = SYNODIC_DAYS[planet];
    const cycles = retrogradeCycles(sample, planet, nowJd - 1.2 * synodic, nowJd + 2.2 * synodic);
    const phases = phasesOf(sample, cycles);
    const current = phaseIndexAt(phases, nowJd);
    return { phases, current, nowJd };
  }, [sample, planet, moment]);

  const houseOf = (longitude: number) =>
    natal.cusps ? houseOfLongitude(longitude, natal.cusps) : null;

  return (
    <div className="a-root stack">
      <div className="a-head">
        <h1>行星逆行</h1>
        <Link className="button" href={`/western/chart?id=${profile.id}`}>
          回到本命盤
        </Link>
      </div>
      <p className="a-sub">
        {profile.label}　{profile.placeName}　回歸黃道．{HOUSE_SYSTEM_SHORT[settings.houseSystem]}
        {natal.cusps ? "" : "（出生時間不明，不顯示本命宮位）"}
      </p>
      {natal.error ? <p className="error-box">排本命盤時發生錯誤：{natal.error}</p> : null}

      <div className="a-planets" role="group" aria-label="選擇行星">
        {RETROGRADE_PLANETS.map((id) => (
          <button
            key={id}
            type="button"
            className="a-planet"
            aria-pressed={id === planet}
            onClick={() => setPlanet(id)}
          >
            {RETROGRADE_PLANET_ZH[id]}
          </button>
        ))}
      </div>

      <Tabs
        label="行星逆行的檢視方式"
        selected={tab}
        onSelect={setTab}
        tabs={[
          {
            id: "rhythm",
            label: "行星節奏",
            focusablePanel: true,
            render: () => (
              <RhythmPanel
                planet={planet}
                phases={rhythm.phases}
                current={rhythm.current}
                nowJd={rhythm.nowJd}
                tzId={tzId}
                houseOf={houseOf}
              />
            ),
          },
          {
            id: "stations",
            label: "留的日期表",
            focusablePanel: true,
            render: () => <StationPanel eph={eph} moment={moment} tzId={tzId} houseOf={houseOf} />,
          },
        ]}
      />

      <p className="muted">
        階段的定義：逆行期是從逆留到順留；逆行前陰影期是行星順行時第一次走到「這次順留的那個度數」起算；
        順行後陰影期到行星重新走回「這次逆留的那個度數」為止。時刻以
        {profile.placeName} 的時區顯示，計算用回歸黃道。
      </p>
    </div>
  );
}

/* ---------- 行星節奏 ---------- */

function phaseTagClass(kind: RetrogradePhaseKind): string {
  if (kind === "retrograde") return "a-tag a-tag-retrograde";
  if (kind === "direct") return "a-tag a-tag-direct";
  return "a-tag a-tag-shadow";
}

function RhythmPanel({
  planet,
  phases,
  current,
  nowJd,
  tzId,
  houseOf,
}: {
  planet: RetrogradePlanetId;
  phases: RetrogradePhase[];
  current: number;
  nowJd: number;
  tzId: string;
  houseOf: (longitude: number) => number | null;
}) {
  if (phases.length === 0) {
    return <p className="muted">這段期間找不到完整的逆行週期。</p>;
  }
  const from = current >= 0 ? current : 0;
  const shown = phases.slice(from, from + MAX_PHASES);
  const now = current >= 0 ? phases[current] : null;

  return (
    <div className="stack">
      {now ? (
        <div className="a-card">
          <p className="a-card-title">
            <span>
              {RETROGRADE_PLANET_ZH[planet]}．{PHASE_ZH[now.kind]}
            </span>
            <span className={phaseTagClass(now.kind)}>{now.kind === "retrograde" ? "逆行中" : "順行中"}</span>
          </p>
          <p className="a-card-note">{PHASE_HINT_ZH[now.kind]}</p>
          <p className="a-span">
            <span>
              {formatZodiac(now.startLongitude)} → {formatZodiac(now.endLongitude)}
            </span>
            <span>
              還有 {Math.max(0, Math.round(now.endJulianDay - nowJd))} 天進入
              {PHASE_ZH[phases[current + 1]?.kind ?? "direct"]}
            </span>
          </p>
          <div className="a-bar" aria-hidden="true">
            <span style={{ inlineSize: `${Math.round(phaseProgress(now, nowJd) * 100)}%` }} />
          </div>
          <p className="a-span">
            <span>{formatDateTime(julianDayToUtc(now.startJulianDay), tzId)}</span>
            <span>階段進度 {Math.round(phaseProgress(now, nowJd) * 100)}%</span>
            <span>{formatDateTime(julianDayToUtc(now.endJulianDay), tzId)}</span>
          </p>
        </div>
      ) : (
        <p className="muted">目前這一刻不在算得出來的階段裡。</p>
      )}

      <div className="table-wrap">
        <table className="w-table a-table">
          <caption className="a-wrap">
            {RETROGRADE_PLANET_ZH[planet]}接下來的階段。度數是階段起訖的黃經，宮位是本命盤的宮位。
          </caption>
          <thead>
            <tr>
              <th scope="col">階段</th>
              <th scope="col">開始</th>
              <th scope="col">結束</th>
              <th scope="col">天數</th>
              <th scope="col">黃經</th>
              <th scope="col">本命宮位</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((phase) => {
              const startHouse = houseOf(phase.startLongitude);
              const endHouse = houseOf(phase.endLongitude);
              return (
                <tr key={`${phase.kind}-${phase.startJulianDay}`}>
                  <th scope="row">
                    <span className={phaseTagClass(phase.kind)}>{PHASE_ZH[phase.kind]}</span>
                  </th>
                  <td>{formatDate(julianDayToUtc(phase.startJulianDay), tzId)}</td>
                  <td>{formatDate(julianDayToUtc(phase.endJulianDay), tzId)}</td>
                  <td>{Math.round(phase.endJulianDay - phase.startJulianDay)}</td>
                  <td>
                    {formatZodiac(phase.startLongitude)}
                    {phase.kind === "retrograde" ? " ↶ " : " → "}
                    {formatZodiac(phase.endLongitude)}
                  </td>
                  <td>
                    {startHouse === null
                      ? "—"
                      : startHouse === endHouse
                        ? `第 ${startHouse} 宮`
                        : `第 ${startHouse} 宮 → 第 ${endHouse} 宮`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- 留的日期表 ---------- */

interface StationRow extends Station {
  planet: RetrogradePlanetId;
}

function StationPanel({
  eph,
  moment,
  tzId,
  houseOf,
}: {
  eph: WesternEphemeris;
  moment: number;
  tzId: string;
  houseOf: (longitude: number) => number | null;
}) {
  const thisYear = new Date(moment).getUTCFullYear();
  const [fromYear, setFromYear] = useState(thisYear);
  const [years, setYears] = useState(2);

  const rows = useMemo<StationRow[]>(() => {
    const start = utcToJulianDay(Date.UTC(fromYear, 0, 1));
    const end = utcToJulianDay(Date.UTC(fromYear + years, 0, 1));
    const all: StationRow[] = [];
    for (const planet of RETROGRADE_PLANETS) {
      const sample: LongitudeSample = (jd: number) => {
        const state = eph.body(jd, planet);
        return { longitude: state.longitude, speed: state.speed };
      };
      for (const station of findStations(sample, start, end)) {
        all.push({ ...station, planet });
      }
    }
    return all.sort((a, b) => a.julianDay - b.julianDay);
  }, [eph, fromYear, years]);

  return (
    <div className="stack">
      <div className="a-planets">
        <label>
          起始年
          <input
            type="number"
            inputMode="numeric"
            value={fromYear}
            min={1800}
            max={2400}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (Number.isInteger(value) && value >= 1800 && value <= 2400) setFromYear(value);
            }}
          />
        </label>
        <label>
          年數
          <input
            type="number"
            inputMode="numeric"
            value={years}
            min={1}
            max={MAX_TABLE_YEARS}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (Number.isInteger(value) && value >= 1 && value <= MAX_TABLE_YEARS) setYears(value);
            }}
          />
        </label>
      </div>
      <div className="table-wrap">
        <table className="w-table a-table">
          <caption className="a-wrap">
            {fromYear} 年起 {years} 年內，八顆行星的留，共 {rows.length} 筆。
          </caption>
          <thead>
            <tr>
              <th scope="col">日期</th>
              <th scope="col">行星</th>
              <th scope="col">留</th>
              <th scope="col">黃經</th>
              <th scope="col">本命宮位</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const house = houseOf(row.longitude);
              return (
                <tr key={`${row.planet}-${row.julianDay}`}>
                  <th scope="row">{formatDate(julianDayToUtc(row.julianDay), tzId)}</th>
                  <td>{RETROGRADE_PLANET_ZH[row.planet]}</td>
                  <td>
                    <span className={row.kind === "retrograde" ? "a-tag a-tag-retrograde" : "a-tag a-tag-direct"}>
                      {STATION_ZH[row.kind]}
                    </span>
                  </td>
                  <td>{formatZodiac(row.longitude)}</td>
                  <td>{house === null ? "—" : `第 ${house} 宮`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted">
        一天取樣一次找出速度變號的位置，再用二分法收斂到秒。超過 {MAX_TABLE_YEARS} 年的區間請分次查。
        日期用 {tzId} 顯示。
      </p>
    </div>
  );
}
