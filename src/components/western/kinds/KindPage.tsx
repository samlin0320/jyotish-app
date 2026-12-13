// SPDX-License-Identifier: AGPL-3.0-only
// 盤種分頁的共用版面：上方盤種切換列、該盤種的控制項、圓盤（單盤或雙圈盤）、資料表。
// 每一種盤只提供一個「怎麼算出這張盤」的函式，其餘版面都走這裡。
// 計算全部在瀏覽器裡完成，出生資料不會離開這台裝置。
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { formatDateTime, formatOffset } from "@/lib/format";
import { useProfiles, type Profile } from "@/lib/storage";
import { loadWesternEphemeris } from "@/western/ephemerisClient";
import type { WesternEphemeris } from "@/western/ephemeris";
import type { ChartPlace } from "@/western/kinds/place";
import type { ChartKindId } from "@/western/kinds/registry";
import { chartKindById } from "@/western/kinds/registry";
import { ASPECT_ZH, POINT_ZH } from "@/western/names";
import { settingsFromPrefs, useWesternPrefs } from "@/western/prefs";
import { computeWesternChart } from "@/western/chart";
import {
  findCrossAspects,
  movingAspectInputs,
  natalAspectInputs,
  type CrossAspect,
  type MovingPosition,
} from "@/western/transits";
import type { PointId, WesternChart, WesternSettings } from "@/western/types";
import { AspectGrid } from "../AspectGrid";
import { WheelSvg } from "../WheelSvg";
import { AspectTable, HouseTable, PlanetTable, PointCard } from "../tables";
import { BiWheelSvg, type WheelSelection } from "../transit/BiWheelSvg";
import { MomentPicker } from "../transit/MomentPicker";
import { KindTabs } from "./KindTabs";
import { PlaceForm } from "./PlaceForm";
import { setKindPrefs, useKindPrefs } from "./prefs";
import "./kinds.css";

const MINUTE_MS = 60_000;

/** 這一頁要算什麼。回傳 null 代表這張命盤算不出這個盤種（例如出生時間不明） */
export interface KindComputation {
  chart: WesternChart;
  /** 圓盤與表格上方的一行說明，例如推運日數或太陽弧 */
  summary?: ReactNode;
}

export interface KindPageProps {
  kind: ChartKindId;
  /** 頁面標題，預設用盤種名稱 */
  title?: string;
  /** 這個盤種需要的控制項 */
  needs: {
    /** 時刻選擇器 */
    moment?: boolean;
    /** 地點編輯器；字串是編輯器的標題 */
    place?: string;
    /** 允許切換單盤／雙圈盤 */
    dual?: boolean;
  };
  /** 標題下方的說明文字 */
  intro: ReactNode;
  /** 盤種特有的控制項，放在共用控制項後面 */
  extraControls?: (ctx: { profile: Profile }) => ReactNode;
  compute: (ctx: {
    profile: Profile;
    natal: WesternChart;
    settings: WesternSettings;
    eph: WesternEphemeris;
    moment: number;
    place: ChartPlace;
  }) => KindComputation | null;
}

/** 把衍生盤的點轉成雙圈盤需要的格式 */
function toMovingPositions(chart: WesternChart): MovingPosition[] {
  return chart.points
    .filter((p) => p.id !== "dsc" && p.id !== "ic")
    .map((p) => ({
      id: p.id,
      kind: p.kind,
      longitude: p.longitude,
      latitude: p.latitude,
      speed: p.speed,
      sign: p.sign,
      degree: p.degree,
      house: p.house,
      retrograde: p.retrograde,
    }));
}

export function KindPage(props: KindPageProps) {
  const params = useSearchParams();
  const profiles = useProfiles();
  const basePrefs = useWesternPrefs();
  const kindPrefs = useKindPrefs();
  const id = params.get("id");
  const profile = profiles?.find((p) => p.id === id) ?? null;

  const [eph, setEph] = useState<WesternEphemeris | null>(null);
  const [ephError, setEphError] = useState<string | null>(null);
  const [moment, setMoment] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setMoment(Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadWesternEphemeris()
      .then((loaded) => {
        if (!cancelled) setEph(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) setEphError(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (profiles === null || basePrefs === null || kindPrefs === null || moment === null) {
    return <p className="muted">讀取中…</p>;
  }

  if (!profile) {
    return (
      <div className="stack">
        <h1>找不到這張命盤</h1>
        <p>這張命盤可能已經被刪除，或是存在另一台裝置上。命盤只存在建立它的那台裝置裡。</p>
        <Link className="button" href="/western">
          回到命盤清單
        </Link>
      </div>
    );
  }

  if (ephError) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="error-box">載入星曆時發生錯誤：{ephError}</p>
        <Link className="button" href="/western">
          回到命盤清單
        </Link>
      </div>
    );
  }

  if (!eph) return <p className="muted">載入星曆中…</p>;

  return (
    <KindBody
      {...props}
      profile={profile}
      settings={settingsFromPrefs(basePrefs)}
      eph={eph}
      initialMoment={moment}
      prefs={kindPrefs}
    />
  );
}

function KindBody({
  kind,
  title,
  needs,
  intro,
  extraControls,
  compute,
  profile,
  settings,
  eph,
  initialMoment,
  prefs,
}: KindPageProps & {
  profile: Profile;
  settings: WesternSettings;
  eph: WesternEphemeris;
  initialMoment: number;
  prefs: NonNullable<ReturnType<typeof useKindPrefs>>;
}) {
  const [moment, setMoment] = useState(initialMoment);
  const [selected, setSelected] = useState<PointId | null>(null);
  const [dualSelected, setDualSelected] = useState<WheelSelection | null>(null);
  const [tab, setTab] = useState<"points" | "houses" | "aspects" | "cross">("points");

  const meta = chartKindById(kind)!;
  const settingsKey = JSON.stringify(settings);
  const birthPlace: ChartPlace = {
    latitude: profile.birth.latitude,
    longitude: profile.birth.longitude,
    tzId: profile.birth.tzId,
  };
  const place = prefs.place ?? birthPlace;
  const dual = needs.dual === true && prefs.dual;

  const natal = useMemo<{ chart?: WesternChart; error?: string }>(() => {
    try {
      return { chart: computeWesternChart(profile.birth, settings, eph) };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.birth, settingsKey, eph]);

  const placeKey = `${place.latitude},${place.longitude},${place.tzId}`;
  const result = useMemo<KindComputation | null>(() => {
    if (!natal.chart) return null;
    try {
      return compute({ profile, natal: natal.chart, settings, eph, moment, place });
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natal.chart, settingsKey, eph, moment, placeKey, profile, compute]);

  const cross = useMemo<CrossAspect[]>(() => {
    if (!natal.chart || !result) return [];
    return findCrossAspects(
      movingAspectInputs(toMovingPositions(result.chart)),
      natalAspectInputs(natal.chart),
      settings.orbs,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natal.chart, result, settingsKey]);

  if (natal.error) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="error-box">算不出本命盤：{natal.error}</p>
      </div>
    );
  }

  const chart = result?.chart ?? null;
  const tzId = needs.place ? place.tzId : profile.birth.tzId;
  const offsetLabel = chart ? formatOffset(chart.meta.utcOffsetMinutes) : "";
  const point = selected && chart ? chart.points.find((p) => p.id === selected) : undefined;

  return (
    <div className="k-root stack">
      <header className="k-head">
        <h1>
          {title ?? meta.label}
          <span className="k-profile">{profile.label}</span>
        </h1>
        <p className="row small">
          <Link href={`/western/chart?id=${encodeURIComponent(profile.id)}`}>西洋本命盤</Link>
          <Link href={`/chart?id=${encodeURIComponent(profile.id)}`}>印度占星盤</Link>
          <Link href="/western">命盤清單</Link>
        </p>
      </header>

      <KindTabs current={kind} profileId={profile.id} />

      <p className="muted small k-intro">{intro}</p>

      <div className="k-controls">
        {needs.moment ? (
          <MomentPicker value={moment} tzId={tzId} onChange={setMoment} offsetLabel={offsetLabel} />
        ) : null}
        <div className="k-toggles">
          {needs.dual ? (
            <span className="k-seg" role="group" aria-label="圓盤樣式">
              <button
                type="button"
                className="button compact"
                aria-pressed={!dual}
                onClick={() => setKindPrefs({ dual: false })}
              >
                單盤
              </button>
              <button
                type="button"
                className="button compact"
                aria-pressed={dual}
                onClick={() => setKindPrefs({ dual: true })}
              >
                雙盤
              </button>
            </span>
          ) : null}
          <label className="k-check">
            <input
              type="checkbox"
              checked={prefs.showDegrees}
              onChange={(e) => setKindPrefs({ showDegrees: e.target.checked })}
            />
            圓盤標出度數
          </label>
        </div>
        {extraControls ? extraControls({ profile }) : null}
      </div>

      {needs.place ? (
        <PlaceForm
          label={needs.place}
          place={place}
          birthPlaceName={profile.placeName}
          isCustom={prefs.place !== null}
          onChange={(next) => setKindPrefs({ place: next })}
          onReset={() => setKindPrefs({ place: null })}
        />
      ) : null}

      {!chart ? (
        <p className="muted">
          這張命盤算不出{meta.label}
          {profile.birth.timePrecision === "unknown" ? "：出生時間不明時沒有宮位與軸點。" : "。"}
        </p>
      ) : (
        <>
          {result?.summary ? <p className="k-summary small">{result.summary}</p> : null}

          <div className="k-wheel">
            {dual && natal.chart ? (
              <BiWheelSvg
                natal={natal.chart}
                moving={toMovingPositions(chart)}
                aspects={cross}
                ringLabel={meta.label}
                title={`${profile.label}的${meta.label}雙圈盤`}
                selected={dualSelected}
                onSelect={(s) => {
                  setDualSelected(s);
                  setSelected(s.ring === "moving" ? s.id : null);
                }}
                showDegrees={prefs.showDegrees}
              />
            ) : (
              <WheelSvg
                chart={chart}
                title={`${profile.label}的${meta.label}`}
                selected={selected}
                onSelect={(pointId) => setSelected((prev) => (prev === pointId ? null : pointId))}
                showDegrees={prefs.showDegrees}
              />
            )}
          </div>

          {point ? <PointCard chart={chart} point={point} onClose={() => setSelected(null)} /> : null}

          <div className="k-tabs-data" role="tablist" aria-label="資料">
            {(
              [
                ["points", "星體"],
                ["houses", "宮位"],
                ["aspects", "相位"],
                ...(dual ? ([["cross", "對本命相位"]] as const) : []),
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                className="button compact"
                aria-selected={tab === value}
                onClick={() => setTab(value)}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "points" ? <PlanetTable chart={chart} selected={selected} onSelect={setSelected} /> : null}
          {tab === "houses" ? <HouseTable chart={chart} onSelect={setSelected} /> : null}
          {tab === "aspects" ? (
            <div className="stack">
              <AspectGrid chart={chart} selected={selected} onSelect={setSelected} />
              <AspectTable chart={chart} selected={selected} onSelect={setSelected} />
            </div>
          ) : null}
          {tab === "cross" ? <CrossTable aspects={cross} kindLabel={meta.label} /> : null}

          <p className="muted small">
            盤面時刻 {formatDateTime(chart.meta.utc, tzId)}（{tzId}）。
            計算在這台裝置上完成，出生資料不會離開這台裝置。
          </p>
        </>
      )}
    </div>
  );
}

function CrossTable({ aspects, kindLabel }: { aspects: CrossAspect[]; kindLabel: string }) {
  if (aspects.length === 0) return <p className="muted">容許度之內沒有相位。</p>;
  return (
    <div className="table-wrap">
      <table className="w-table">
        <caption className="sr-only">{kindLabel}對本命的相位</caption>
        <thead>
          <tr>
            <th scope="col">{kindLabel}</th>
            <th scope="col">相位</th>
            <th scope="col">本命</th>
            <th scope="col">差距</th>
            <th scope="col">入出相</th>
          </tr>
        </thead>
        <tbody>
          {aspects
            .slice()
            .sort((a, b) => a.orb - b.orb)
            .map((a) => (
              <tr key={`${a.moving}-${a.natal}-${a.type}`}>
                <td>{POINT_ZH[a.moving]}</td>
                <td>{ASPECT_ZH[a.type]}</td>
                <td>{POINT_ZH[a.natal]}</td>
                <td className="num">{a.orb.toFixed(2)}°</td>
                <td>{a.phase === "applying" ? "入相" : a.phase === "separating" ? "出相" : "正相位"}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
