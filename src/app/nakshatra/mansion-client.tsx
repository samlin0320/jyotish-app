// SPDX-License-Identifier: AGPL-3.0-only
// 星宿關係頁：從存在這台裝置上的命盤裡選一個人或兩個人，看本命宿、值日宿與互看的關係。
// 這一頁的選項只留在畫面上，不寫進本機儲存。
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_MANSION_OPTIONS,
  MANSION_METHODS,
  SOLAR_TIME_MODES,
  type MansionMethod,
  type MansionOptions,
  type MansionSettings,
  type SolarTimeMode,
} from "@/core/jyotish/mansion";
import { loadEphemeris } from "@/lib/ephemerisClient";
import {
  MANSION_METHOD_LABEL,
  MANSION_METHOD_NOTE,
  SOLAR_TIME_LABEL,
  mansionFactsOfBirth,
  type MansionFactsByMethod,
} from "@/lib/mansionView";
import { usePrefs, useProfiles, type Profile } from "@/lib/storage";
import { PairView, SingleView, VIEW_LABEL, type MansionViewKind, type PersonMansions } from "./mansion-views";

type Mode = "single" | "pair";

type Result = { key: string; a: MansionFactsByMethod; b: MansionFactsByMethod | null } | { key: string; error: string };

const MODE_LABEL: Record<Mode, string> = { single: "單人", pair: "雙人" };
const VIEWS: MansionViewKind[] = ["natal", "day"];

/** 網址上的 ?id=（第一個人）與 ?with=（第二個人）；只在瀏覽器端讀 */
function queryParam(name: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(name);
}

function personOf(profile: Profile, facts: MansionFactsByMethod): PersonMansions {
  return { label: profile.label, facts, timeUnknown: profile.birth.timePrecision === "unknown" };
}

function Segmented<T extends string>({ label, values, labels, value, onChange }: { label: string; values: readonly T[]; labels: Record<T, string>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {values.map((v) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {labels[v]}
        </button>
      ))}
    </div>
  );
}

function OptionsCard({ options, onChange }: { options: MansionOptions; onChange: (o: MansionOptions) => void }) {
  return (
    <details className="card">
      <summary>計算設定</summary>
      <div className="mw-options" style={{ marginBlockStart: "0.75rem" }}>
        <label className="pill">
          時間：
          <select value={options.solarTime} onChange={(e) => onChange({ ...options, solarTime: e.target.value as SolarTimeMode })}>
            {SOLAR_TIME_MODES.map((m) => (
              <option key={m} value={m}>
                {SOLAR_TIME_LABEL[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="pill">
          值日輪到牛宿：
          <select value={options.oxAs} onChange={(e) => onChange({ ...options, oxAs: e.target.value as MansionOptions["oxAs"] })}>
            <option value="女">當成女宿</option>
            <option value="斗">當成斗宿</option>
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={options.lateZiSameDay} onChange={(e) => onChange({ ...options, lateZiSameDay: e.target.checked })} />
          區分早晚子時（23 點到 24 點仍算當天）
        </label>
        <label className="check">
          <input type="checkbox" checked={options.weekdayFromSunrise} onChange={(e) => onChange({ ...options, weekdayFromSunrise: e.target.checked })} />
          本命曜以日出為一天的開始
        </label>
        <button type="button" className="button compact" onClick={() => onChange(DEFAULT_MANSION_OPTIONS)}>
          恢復預設
        </button>
      </div>
      <p className="muted small" style={{ marginBlockEnd: 0 }}>
        真太陽時依出生地的經度與當天的均時差修正鐘面時間；平太陽時只修正經度。日期與時刻落在午夜（或 23 點）前後時，這些設定會讓農曆日、值日宿差一天。這些設定只在這一頁有效，不會存起來。
      </p>
    </details>
  );
}

function HowToRead() {
  return (
    <details className="card">
      <summary>這張盤怎麼排</summary>
      <ul className="small">
        <li>從起點的宿順時針數：命、榮、衰、安、危、成、壞、友、親，九宿一輪。第二輪的第一宿叫「業」，第三輪的第一宿叫「胎」。</li>
        <li>關係是成對的：你看對方是「榮」，對方看你就是「親」；「友」對「衰」、「安」對「壞」、「危」對「成」；「命」對「命」、「業」對「胎」。</li>
        <li>距離：離起點四宿以內是近距離，再過去四宿是中距離，業之九那一輪是遠距離；命、業、胎不分距離。</li>
        <li>二十七宿沒有牛宿；值日宿用的是含牛宿的二十八宿，和星期同步輪值。</li>
        <li>這一頁只列出排法與結果，不提供吉凶解讀。</li>
      </ul>
    </details>
  );
}

export function MansionClient() {
  const profiles = useProfiles();
  const prefs = usePrefs();
  const [aId, setAId] = useState<string | null>(() => queryParam("id"));
  const [bId, setBId] = useState<string | null>(() => queryParam("with"));
  const [mode, setMode] = useState<Mode>(() => (queryParam("with") ? "pair" : "single"));
  const [method, setMethod] = useState<MansionMethod>("calendar");
  const [view, setView] = useState<MansionViewKind>("natal");
  const [options, setOptions] = useState<MansionOptions>(DEFAULT_MANSION_OPTIONS);
  const [result, setResult] = useState<Result | null>(null);

  const sorted = useMemo(() => [...(profiles ?? [])].sort((x, y) => y.updatedAt - x.updatedAt), [profiles]);
  const a = sorted.find((p) => p.id === aId) ?? sorted[0] ?? null;
  const others = sorted.filter((p) => p.id !== a?.id);
  const b = mode === "pair" ? (others.find((p) => p.id === bId) ?? others[0] ?? null) : null;

  const ayanamsa = prefs?.ayanamsa ?? "lahiri";
  const customAyanamsa = ayanamsa === "custom" ? prefs?.customAyanamsa : undefined;
  const settings = useMemo<MansionSettings>(() => ({ ayanamsa, customAyanamsa }), [ayanamsa, customAyanamsa]);
  const key = a ? [a.id, a.updatedAt, b?.id ?? "", b?.updatedAt ?? "", JSON.stringify(options), ayanamsa, customAyanamsa ?? ""].join(":") : null;

  useEffect(() => {
    if (!a || !key) return;
    let cancelled = false;
    loadEphemeris()
      .then((eph) => {
        if (cancelled) return;
        setResult({
          key,
          a: mansionFactsOfBirth(a.birth, options, eph, settings),
          b: b ? mansionFactsOfBirth(b.birth, options, eph, settings) : null,
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) setResult({ key, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [a, b, key, options, settings]);

  if (profiles === null) return <p className="muted">讀取中…</p>;

  if (!a) {
    return (
      <div className="stack mw-page">
        <h1>星宿關係</h1>
        <p>先建立一張命盤，就能看二十七宿的本命宿、出生那天的值日宿，以及和另一個人互看的關係。</p>
        <div className="row">
          <Link className="button primary" href="/new">
            建立命盤
          </Link>
        </div>
      </div>
    );
  }

  const current = result && result.key === key ? result : null;
  const personA = current && "a" in current ? personOf(a, current.a) : null;
  const personB = current && "a" in current && current.b && b ? personOf(b, current.b) : null;
  const timeUnknown = [a, b].filter((p): p is Profile => p !== null && p.birth.timePrecision === "unknown");

  return (
    <div className="stack mw-page">
      <div className="row">
        <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>星宿關係</h1>
        <Segmented label="人數" values={["single", "pair"] as const} labels={MODE_LABEL} value={mode} onChange={setMode} />
      </div>
      <p className="muted small">
        二十七宿（宿曜）的本命宿、出生那天的值日宿與本命曜；雙人時列出兩個宿互看的「三九」關係。計算全部在你的裝置上完成。
      </p>

      <div className="row">
        <label className="pill">
          {mode === "pair" ? "第一個人：" : "命盤："}
          <select value={a.id} onChange={(e) => setAId(e.target.value)}>
            {sorted.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {mode === "pair" && b ? (
          <label className="pill">
            第二個人：
            <select value={b.id} onChange={(e) => setBId(e.target.value)}>
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <span className="spacer" />
        <Segmented label="輪盤的起點" values={VIEWS} labels={VIEW_LABEL} value={view} onChange={setView} />
      </div>

      <Segmented label="本命宿的算法" values={MANSION_METHODS} labels={MANSION_METHOD_LABEL} value={method} onChange={setMethod} />
      <p className="muted small" aria-live="polite">
        {MANSION_METHOD_NOTE[method]}
      </p>

      {mode === "pair" && !b ? (
        <div className="notice stack" role="note">
          <p style={{ margin: 0 }}>雙人需要兩張命盤，目前只有一張。</p>
          <div className="row">
            <Link className="button compact" href="/new">
              再建立一張命盤
            </Link>
          </div>
        </div>
      ) : null}

      {timeUnknown.length > 0 ? (
        <p className="notice" role="note">
          {timeUnknown.map((p) => p.label).join("、")}的出生時間不明，以當地正午計算。月日法只看日期，通常不受影響；用月亮黃經的兩種算法，月亮一天走大約一宿，結果可能差到相鄰的一宿。
        </p>
      ) : null}

      {current && "error" in current ? <p className="error-box" role="alert">計算失敗：{current.error}</p> : null}
      {!current ? <p className="muted">計算中…</p> : null}
      {personA && mode === "single" ? <SingleView person={personA} method={method} view={view} options={options} /> : null}
      {personA && personB && mode === "pair" ? <PairView a={personA} b={personB} method={method} view={view} options={options} /> : null}

      <OptionsCard options={options} onChange={setOptions} />
      <HowToRead />
    </div>
  );
}
