// SPDX-License-Identifier: AGPL-3.0-only
// 日月食頁面。上面是搜尋條件（起始時刻、地點、類型、範圍、方向、筆數），
// 下面是結果清單：食別、食分、食甚時刻、各階段，以及這次食對本命盤的位置與相位。
"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EclipseList } from "@/components/western/advanced/EclipseList";
import { ChartContextNotice, nowToMinute, useChartContext } from "@/components/western/advanced/useChartContext";
import { offsetMinutesAt, utcToJulianDay } from "@/core/time";
import { formatCoordinate, formatOffset } from "@/lib/format";
import type { Profile } from "@/lib/storage";
import { loadEclipseEngine } from "@/western/advanced/eclipseEngineClient";
import {
  DEFAULT_ECLIPSE_RESULTS,
  MAX_ECLIPSE_RESULTS,
  searchEclipses,
  type EclipseDirection,
  type EclipseEngine,
  type EclipseEvent,
  type EclipseKind,
  type EclipseScope,
} from "@/western/advanced/eclipses";
import { computeWesternChart } from "@/western/chart";
import { ASPECT_POINTS } from "@/western/constants";
import type { WesternEphemeris } from "@/western/ephemeris";
import { HOUSE_SYSTEM_SHORT } from "@/western/names";
import type { WesternChart, WesternSettings } from "@/western/types";
import { useEffect } from "react";

type KindChoice = "all" | "solar" | "lunar";

const KIND_LABEL: Record<KindChoice, string> = { all: "全部", solar: "日食", lunar: "月食" };
const SCOPE_LABEL: Record<EclipseScope, string> = { local: "當地可見", global: "全球事件" };
const DIRECTION_LABEL: Record<EclipseDirection, string> = { forward: "向後搜尋", backward: "向前搜尋" };

export function EclipsesView() {
  const context = useChartContext();
  if (context.status !== "ready") return <ChartContextNotice context={context} />;
  return <EclipsesBody profile={context.profile} settings={context.settings} eph={context.eph} />;
}

/** 把毫秒時間轉成 datetime-local 輸入框要的字串（指定時區的當地時間） */
function toLocalInput(utcMs: number, tzId: string): string {
  const shifted = new Date(utcMs + offsetMinutesAt(utcMs, tzId) * 60_000);
  return shifted.toISOString().slice(0, 16);
}

/** 把 datetime-local 的字串當成指定時區的當地時間，換回毫秒 */
function fromLocalInput(text: string, tzId: string): number | null {
  const asUtc = Date.parse(`${text}:00Z`);
  if (!Number.isFinite(asUtc)) return null;
  // 先用該時刻的時差估一次，再用估出來的結果修正一次，足以處理日光節約時間的邊界
  const first = asUtc - offsetMinutesAt(asUtc, tzId) * 60_000;
  return asUtc - offsetMinutesAt(first, tzId) * 60_000;
}

function EclipsesBody({
  profile,
  settings,
  eph,
}: {
  profile: Profile;
  settings: WesternSettings;
  eph: WesternEphemeris;
}) {
  const tzId = profile.birth.tzId;
  const settingsKey = JSON.stringify(settings);

  const [engine, setEngine] = useState<EclipseEngine | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  // 「現在」只取一次：元件只在瀏覽器端渲染（要先讀到本機命盤才會走到這裡），
  // 每次 render 都呼叫 Date.now() 會讓畫面不穩定
  const [nowMs] = useState(() => nowToMinute());
  const [start, setStart] = useState(() => toLocalInput(nowMs, tzId));
  const [latitude, setLatitude] = useState(String(profile.birth.latitude));
  const [longitude, setLongitude] = useState(String(profile.birth.longitude));
  const [kind, setKind] = useState<KindChoice>("all");
  const [scope, setScope] = useState<EclipseScope>("local");
  const [direction, setDirection] = useState<EclipseDirection>("forward");
  const [count, setCount] = useState(DEFAULT_ECLIPSE_RESULTS);
  const [results, setResults] = useState<EclipseEvent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadEclipseEngine()
      .then((loaded) => {
        if (!cancelled) setEngine(loaded);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setEngineError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const natal = useMemo<{ chart?: WesternChart; error?: string }>(() => {
    try {
      return { chart: computeWesternChart(profile.birth, settings, eph) };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    // settingsKey 代表 settings 的內容；settings 每次 render 都是新物件
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.birth, settingsKey, eph]);

  function runSearch() {
    if (!engine) return;
    const startMs = fromLocalInput(start, tzId);
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (startMs === null) {
      setProblem("起始時刻看不懂，請重新選一次。");
      return;
    }
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      setProblem("緯度要在 −90 到 90 之間，經度要在 −180 到 180 之間。");
      return;
    }
    setProblem(null);
    setBusy(true);
    // 同步算完才更新畫面；一次最多 24 筆，在裝置上大約一兩秒
    const found = searchEclipses(engine, {
      fromJulianDay: utcToJulianDay(startMs),
      kinds: kind === "all" ? (["solar", "lunar"] as EclipseKind[]) : [kind],
      scope,
      place: { longitude: lon, latitude: lat },
      direction,
      count,
    });
    setResults(found);
    setBusy(false);
  }

  const natalPoints = useMemo(
    () =>
      natal.chart
        ? natal.chart.points
            .filter((p) => ASPECT_POINTS.includes(p.id))
            .map((p) => ({ id: p.id, longitude: p.longitude, speed: p.speed }))
        : [],
    [natal.chart],
  );
  const cusps = natal.chart?.houses?.cusps.map((c) => c.longitude) ?? null;

  return (
    <div className="a-root stack">
      <div className="a-head">
        <h1>日月食</h1>
        <Link className="button" href={`/western/chart?id=${profile.id}`}>
          回到本命盤
        </Link>
      </div>
      <p className="a-sub">
        {profile.label}　回歸黃道．{HOUSE_SYSTEM_SHORT[settings.houseSystem]}　
        時刻以 {tzId}（{formatOffset(offsetMinutesAt(nowMs, tzId))}）顯示
      </p>

      {natal.error ? <p className="error-box">排本命盤時發生錯誤：{natal.error}</p> : null}
      {engineError ? <p className="error-box">載入日月食計算器時發生錯誤：{engineError}</p> : null}

      <fieldset className="a-form">
        <legend>搜尋條件</legend>
        <label>
          起始時刻
          <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          緯度（北為正）
          <input
            type="number"
            inputMode="decimal"
            step="0.0001"
            value={latitude}
            onChange={(e) => setLatitude(e.target.value)}
          />
        </label>
        <label>
          經度（東為正）
          <input
            type="number"
            inputMode="decimal"
            step="0.0001"
            value={longitude}
            onChange={(e) => setLongitude(e.target.value)}
          />
        </label>
        <label>
          類型
          <select value={kind} onChange={(e) => setKind(e.target.value as KindChoice)}>
            {(Object.keys(KIND_LABEL) as KindChoice[]).map((id) => (
              <option key={id} value={id}>
                {KIND_LABEL[id]}
              </option>
            ))}
          </select>
        </label>
        <label>
          範圍
          <select value={scope} onChange={(e) => setScope(e.target.value as EclipseScope)}>
            {(Object.keys(SCOPE_LABEL) as EclipseScope[]).map((id) => (
              <option key={id} value={id}>
                {SCOPE_LABEL[id]}
              </option>
            ))}
          </select>
        </label>
        <label>
          方向
          <select value={direction} onChange={(e) => setDirection(e.target.value as EclipseDirection)}>
            {(Object.keys(DIRECTION_LABEL) as EclipseDirection[]).map((id) => (
              <option key={id} value={id}>
                {DIRECTION_LABEL[id]}
              </option>
            ))}
          </select>
        </label>
        <label>
          筆數
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_ECLIPSE_RESULTS}
            value={count}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (Number.isInteger(value) && value >= 1 && value <= MAX_ECLIPSE_RESULTS) setCount(value);
            }}
          />
        </label>
      </fieldset>

      <p className="muted">
        「當地可見」是指至少有一部分過程能在上面那個座標看到；「全球事件」不管看不看得到，取全球的食甚。
        目前的座標是 {formatCoordinate(Number(latitude) || 0, Number(longitude) || 0)}
        （預設帶入這張命盤的出生地，可以改成別的地方）。
      </p>

      {problem ? <p className="error-box">{problem}</p> : null}

      <div>
        <button type="button" className="button primary" onClick={runSearch} disabled={!engine || busy}>
          {engine ? "搜尋日月食" : "正在載入計算器…"}
        </button>
      </div>

      {results === null ? (
        <p className="muted">選好條件後按「搜尋日月食」。</p>
      ) : results.length === 0 ? (
        <p className="muted">這個方向找不到符合條件的食。</p>
      ) : (
        <EclipseList events={results} tzId={tzId} eph={eph} natalPoints={natalPoints} cusps={cusps} orbs={settings.orbs} />
      )}

      <p className="muted">
        食的時刻以世界時計算後換算成上面的時區。Moshier 星曆的月亮位置誤差約一角秒，
        換算成時刻大約在一分鐘以內，不要拿去做秒級的比對。
      </p>
    </div>
  );
}
