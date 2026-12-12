// SPDX-License-Identifier: AGPL-3.0-only
// 合盤頁面。用 ?a=<id>&b=<id> 指定兩張已存的命盤，沒帶參數時讓使用者從下拉選單挑。
// 由上到下：兩人的資料 → 雙圈圓盤 → 四個分頁（雙人相位、互落宮位、組合中點盤、Davison 盤）。
"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { Tabs } from "@/components/Tabs";
import { orderedPoints } from "@/components/western/tables";
import { CrossGrid } from "@/components/western/synastry/CrossGrid";
import { SingleWheel } from "@/components/western/synastry/SingleWheel";
import {
  SynastryWheel,
  type SynastrySelection,
} from "@/components/western/synastry/SynastryWheel";
import type { WheelMark } from "@/components/western/synastry/geometry";
import { useSynastryPrefs } from "@/components/western/synastry/prefs";
import {
  CrossAspectList,
  MarkTable,
  OverlayTable,
  StatsPanel,
  SynastrySettingsForm,
} from "@/components/western/synastry/tables";
import { formatCoordinate, formatTime } from "@/lib/format";
import { useProfiles, type Profile } from "@/lib/storage";
import { computeWesternChart } from "@/western/chart";
import { loadWesternEphemeris } from "@/western/ephemerisClient";
import { ASPECT_ZH, HOUSE_SYSTEM_SHORT, WESTERN_WARNING_ZH } from "@/western/names";
import { settingsFromPrefs, useWesternPrefs } from "@/western/prefs";
import {
  SYNASTRY_POINTS,
  compositeChart,
  crossAspects,
  cuspLongitudes,
  davisonChart,
  houseOverlays,
  interactionStats,
  type DavisonResult,
} from "@/western/synastry";
import type { Orbs, PointId, WesternChart } from "@/western/types";

const ASPECT_ORDER = ["conjunction", "opposition", "trine", "square", "sextile"] as const;

/** 組合盤的星體表排列順序，與本命盤的行星表一致 */
const TABLE_ORDER: PointId[] = [
  "sun",
  "moon",
  "mercury",
  "venus",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
  "asc",
  "ic",
  "dsc",
  "mc",
  "northNode",
  "southNode",
  "lilith",
  "fortune",
];

interface Computed {
  key: string;
  a?: WesternChart;
  b?: WesternChart;
  davison?: DavisonResult | null;
  error?: string;
}

export function SynastryView() {
  const params = useSearchParams();
  const router = useRouter();
  const profiles = useProfiles();
  const prefs = useWesternPrefs();
  const synPrefs = useSynastryPrefs();

  const aId = params.get("a");
  const bId = params.get("b");
  const aProfile = profiles?.find((p) => p.id === aId) ?? null;
  const bProfile = profiles?.find((p) => p.id === bId) ?? null;

  const settingsKey = prefs ? JSON.stringify(settingsFromPrefs(prefs)) : null;
  const key =
    aProfile && bProfile && settingsKey
      ? `${aProfile.id}:${aProfile.updatedAt}:${bProfile.id}:${bProfile.updatedAt}:${settingsKey}`
      : null;

  const [computed, setComputed] = useState<Computed | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!aProfile || !bProfile || !prefs || !key) return;
    let cancelled = false;
    loadWesternEphemeris()
      .then((eph) => {
        if (cancelled) return;
        const settings = settingsFromPrefs(prefs);
        setComputed({
          key,
          a: computeWesternChart(aProfile.birth, settings, eph),
          b: computeWesternChart(bProfile.birth, settings, eph),
          davison: davisonChart(aProfile.birth, bProfile.birth, settings, eph),
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) setComputed({ key, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [aProfile, bProfile, prefs, key, refresh]);

  const choose = (nextA: string | null, nextB: string | null) => {
    const search = new URLSearchParams();
    if (nextA) search.set("a", nextA);
    if (nextB) search.set("b", nextB);
    const query = search.toString();
    router.replace(query ? `/western/synastry?${query}` : "/western/synastry");
  };

  if (profiles === null || prefs === null || synPrefs === null) return <p className="muted">讀取中…</p>;

  if (profiles.length === 0) {
    return (
      <div className="stack w-syn">
        <h1>合盤</h1>
        <p>合盤需要兩張命盤。這台裝置上還沒有任何命盤。</p>
        <Link className="button primary" href="/new">
          建立命盤
        </Link>
      </div>
    );
  }

  const picker = (
    <Picker profiles={profiles} aId={aId} bId={bId} onChoose={choose} missing={!aProfile || !bProfile} />
  );

  if (!aProfile || !bProfile) {
    return (
      <div className="stack w-syn">
        <h1>合盤</h1>
        <p className="muted">
          挑兩張已存的命盤來比對。
          {profiles.length === 1 ? "這台裝置上只有一張命盤，可以先建立第二張，或是先讓這張盤和自己合盤看看畫面。" : null}
        </p>
        {aId && !aProfile ? <p className="error-box">找不到第一張命盤，它可能已經被刪除。</p> : null}
        {bId && !bProfile ? <p className="error-box">找不到第二張命盤，它可能已經被刪除。</p> : null}
        {picker}
        <p className="muted small">
          挑好之後網址會變成 ?a=…&amp;b=…，可以把網址存成書籤。出生資料只留在這台裝置上，網址裡只有命盤的編號。
        </p>
      </div>
    );
  }

  const current = computed && computed.key === key ? computed : null;
  if (current?.error) {
    return (
      <div className="stack w-syn">
        <h1>合盤</h1>
        <p className="error-box">計算時發生錯誤：{current.error}</p>
        <button type="button" className="button" onClick={() => setRefresh((n) => n + 1)}>
          再試一次
        </button>
      </div>
    );
  }
  if (!current?.a || !current.b) {
    return (
      <div className="stack w-syn">
        <h1>合盤</h1>
        <p className="muted" role="status">
          正在載入星曆並計算兩張盤…
        </p>
      </div>
    );
  }

  return (
    <SynastryBody
      aProfile={aProfile}
      bProfile={bProfile}
      aChart={current.a}
      bChart={current.b}
      davison={current.davison ?? null}
      orbs={synPrefs.orbs}
      showDegrees={synPrefs.showDegrees}
      picker={picker}
      settingsForm={<SynastrySettingsForm prefs={synPrefs} />}
    />
  );
}

function Picker({
  profiles,
  aId,
  bId,
  onChoose,
  missing,
}: {
  profiles: Profile[];
  aId: string | null;
  bId: string | null;
  onChoose: (a: string | null, b: string | null) => void;
  missing: boolean;
}) {
  const options = (
    <>
      <option value="">請選擇…</option>
      {profiles.map((p) => (
        <option key={p.id} value={p.id}>
          {p.label}
        </option>
      ))}
    </>
  );
  const body = (
    <div className="w-syn-picker">
      <div className="field">
        <label htmlFor="w-syn-a">第一張命盤（內圈）</label>
        <select id="w-syn-a" value={aId ?? ""} onChange={(e) => onChoose(e.target.value || null, bId)}>
          {options}
        </select>
      </div>
      <div className="field">
        <label htmlFor="w-syn-b">第二張命盤（外圈）</label>
        <select id="w-syn-b" value={bId ?? ""} onChange={(e) => onChoose(aId, e.target.value || null)}>
          {options}
        </select>
      </div>
      <div className="field">
        <span>&nbsp;</span>
        <button type="button" className="button" onClick={() => onChoose(bId, aId)} disabled={!aId || !bId}>
          內外圈互換
        </button>
      </div>
    </div>
  );
  if (missing) return body;
  return (
    <details className="w-syn-details">
      <summary>更換命盤</summary>
      {body}
    </details>
  );
}

function SynastryBody({
  aProfile,
  bProfile,
  aChart,
  bChart,
  davison,
  orbs,
  showDegrees,
  picker,
  settingsForm,
}: {
  aProfile: Profile;
  bProfile: Profile;
  aChart: WesternChart;
  bChart: WesternChart;
  davison: DavisonResult | null;
  orbs: Orbs;
  showDegrees: boolean;
  picker: React.ReactNode;
  settingsForm: React.ReactNode;
}) {
  const [tab, setTab] = useState("aspects");
  const [view, setView] = useState<"wheel" | "grid">("wheel");
  const [selected, setSelected] = useState<SynastrySelection | null>(null);
  const [compositePoint, setCompositePoint] = useState<PointId | null>(null);
  const [davisonPoint, setDavisonPoint] = useState<PointId | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const aLabel = aProfile.label;
  const bLabel = bProfile.label;
  const samePerson = aProfile.id === bProfile.id;

  const aspects = useMemo(() => crossAspects(aChart, bChart, orbs), [aChart, bChart, orbs]);
  const overlays = useMemo(() => houseOverlays(aChart, bChart), [aChart, bChart]);
  const composite = useMemo(() => compositeChart(aChart, bChart, orbs), [aChart, bChart, orbs]);
  const stats = useMemo(() => interactionStats(aspects), [aspects]);

  // 內圈用自己的宮位，外圈的星體標成「落在內圈那張盤的第幾宮」
  const overlayHouse = new Map((overlays.bInA ?? []).map((x) => [x.point, x.house]));
  const innerMarks: WheelMark[] = aChart.points.filter((p) => SYNASTRY_POINTS.includes(p.id));
  const outerMarks: WheelMark[] = bChart.points
    .filter((p) => SYNASTRY_POINTS.includes(p.id))
    .map((p) => ({ ...p, house: overlayHouse.get(p.id) ?? null }));

  const base = aChart.houses ? aChart.houses.ascendant : 0;
  const rows = SYNASTRY_POINTS.filter((id) => aChart.points.some((p) => p.id === id));
  const cols = SYNASTRY_POINTS.filter((id) => bChart.points.some((p) => p.id === id));

  const compositeMarks = TABLE_ORDER.flatMap((id) => composite.points.filter((p) => p.id === id));
  const ambiguous = new Set(composite.points.filter((p) => p.ambiguous).map((p) => p.id));

  const toggle = (next: SynastrySelection) =>
    setSelected((cur) => (cur && cur.side === next.side && cur.id === next.id ? null : next));

  const warnings = [
    ...aChart.meta.warnings.map((w) => `${aLabel}：${WESTERN_WARNING_ZH[w]}`),
    ...bChart.meta.warnings.map((w) => `${bLabel}：${WESTERN_WARNING_ZH[w]}`),
  ];

  return (
    <div className="stack w-wide w-syn">
      <header className="stack">
        <div className="row">
          <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>
            {aLabel} × {bLabel}
          </h1>
          <button type="button" className="button compact" onClick={() => setSettingsOpen(true)}>
            合盤設定
          </button>
        </div>
        <p className="w-kind-line" aria-label="盤種">
          <strong>合盤</strong>
          <span className="muted small">雙人相位、互落宮位、組合中點盤與時空中點盤（Davison）。</span>
        </p>
        <div className="w-syn-people">
          {(
            [
              ["a", aProfile],
              ["b", bProfile],
            ] as const
          ).map(([side, profile]) => {
            const [date, time] = profile.birth.localDateTime.split("T");
            return (
              <p key={side} className={`w-syn-person w-syn-${side}`}>
                <span className="w-syn-swatch" aria-hidden="true" />
                <strong>{profile.label}</strong>
                <span className="muted small">
                  {side === "a" ? "內圈" : "外圈"}　{date}
                  {profile.birth.timePrecision === "unknown"
                    ? "　時間不明"
                    : ` ${time.slice(0, 5)}${profile.birth.timePrecision === "approx" ? "（大約）" : ""}`}
                  　{profile.placeName || formatCoordinate(profile.birth.latitude, profile.birth.longitude)}
                </span>
                <Link className="w-syn-link" href={`/western/chart?id=${encodeURIComponent(profile.id)}`}>
                  看本命盤
                </Link>
              </p>
            );
          })}
        </div>
        {picker}
      </header>

      {samePerson ? (
        <div className="notice" role="note">
          <p>
            這兩張是同一張命盤。所有星體都與自己正合、互落宮位等於本命盤的落宮、組合盤與本命盤相同——這組結果可以用來檢查畫面，
            但在占星上沒有意義。
          </p>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="notice" role="note" aria-label="這兩張盤需要留意的地方">
          <ul>
            {warnings.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="w-layout">
        <section className="stack w-wheel-col" aria-label="合盤圖">
          <div className="w-toolbar">
            <div className="w-chips">
              <span className="w-chip">
                {aChart.houses ? HOUSE_SYSTEM_SHORT[aChart.houses.used] : "無宮位"}
              </span>
              <span className="w-chip">回歸黃道</span>
              <span className="w-chip">
                合相容許度 {orbs.conjunction}°／其餘 {orbs.trine}°
              </span>
            </div>
            <div className="segmented" role="group" aria-label="顯示方式">
              <button type="button" aria-pressed={view === "wheel"} onClick={() => setView("wheel")}>
                圓盤
              </button>
              <button type="button" aria-pressed={view === "grid"} onClick={() => setView("grid")}>
                相位方格
              </button>
            </div>
          </div>

          {view === "wheel" ? (
            <figure className="w-wheel-box">
              <SynastryWheel
                title={`${aLabel}與${bLabel}的合盤。內圈是${aLabel}，外圈是${bLabel}，${
                  aChart.houses ? `宮位與軸線是${aLabel}的，上升在左方` : `${aLabel}的出生時間不明，牡羊座 0 度在左方`
                }`}
                base={base}
                inner={innerMarks}
                outer={outerMarks}
                cusps={aChart.houses ? cuspLongitudes(aChart.houses) : null}
                axes={aChart.houses ? { ascendant: aChart.houses.ascendant, mc: aChart.houses.mc } : null}
                aspects={aspects}
                orbs={orbs}
                innerLabel={aLabel}
                outerLabel={bLabel}
                selected={selected}
                onSelect={toggle}
                showDegrees={showDegrees}
              />
              <figcaption className="muted small">
                內圈與宮位是{aLabel}的盤，外圈是{bLabel}的星體。中間的線是兩人之間的相位。點星體可以只看它的相位。
              </figcaption>
            </figure>
          ) : (
            <CrossGrid
              rows={rows}
              cols={cols}
              aspects={aspects}
              aLabel={aLabel}
              bLabel={bLabel}
              selected={selected}
              onSelect={toggle}
            />
          )}

          <ul className="w-legend" aria-label="相位線的顏色">
            {ASPECT_ORDER.map((t) => (
              <li key={t}>
                <span className={`w-legend-line w-aspect-${t}`} aria-hidden="true" />
                <span>{ASPECT_ZH[t]}</span>
                <span className="muted">{orbs[t]}°</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="w-data-col" aria-label="合盤資料">
          <Tabs
            label="合盤資料"
            selected={tab}
            onSelect={setTab}
            tabs={[
              {
                id: "aspects",
                label: "雙人相位",
                focusablePanel: true,
                render: () => (
                  <div className="stack">
                    <CrossAspectList
                      aspects={aspects}
                      aLabel={aLabel}
                      bLabel={bLabel}
                      selected={selected}
                      onSelect={toggle}
                    />
                    <StatsPanel stats={stats} aLabel={aLabel} bLabel={bLabel} />
                  </div>
                ),
              },
              {
                id: "overlay",
                label: "互落宮位",
                focusablePanel: true,
                render: () => (
                  <div className="stack">
                    <h3>
                      {aLabel}的星體落在{bLabel}盤的宮位
                    </h3>
                    <OverlayTable entries={overlays.aInB} fromLabel={aLabel} toLabel={bLabel} />
                    <h3>
                      {bLabel}的星體落在{aLabel}盤的宮位
                    </h3>
                    <OverlayTable entries={overlays.bInA} fromLabel={bLabel} toLabel={aLabel} />
                  </div>
                ),
              },
              {
                id: "composite",
                label: "組合中點盤",
                focusablePanel: true,
                render: () => (
                  <div className="stack">
                    <p className="muted small">
                      兩人同名星體取<strong>較短弧</strong>的中點（350° 與 10° 的中點是 0°，不是 180°）。上升與天頂也一樣取中點，
                      再由中點上升與中點天頂推出 Porphyry 宮頭。
                    </p>
                    {composite.ascendant === null ? (
                      <p className="notice">
                        其中一人的出生時間不明，算不出上升與天頂，所以這張組合盤沒有軸點與宮位，只有星體的中點。
                      </p>
                    ) : null}
                    {composite.ascendant !== null && !composite.cuspsOrdered ? (
                      <p className="error-box">
                        中點上升與中點天頂配不出一組依黃道順序遞增的宮頭（中點天頂落在中點上升與中點天底之間），
                        所以這張組合盤不顯示宮位。星體的中點本身不受影響。
                      </p>
                    ) : null}
                    {ambiguous.size > 0 ? (
                      <p className="notice">
                        有星體在兩人盤上正好相差 180°，中點有兩個候選、無法只取一個，表格中以「中點不唯一」標示。
                      </p>
                    ) : null}
                    <figure className="w-wheel-box">
                      <SingleWheel
                        title={`${aLabel}與${bLabel}的組合中點盤`}
                        base={composite.ascendant ?? 0}
                        points={compositeMarks}
                        cusps={composite.cusps}
                        axes={
                          composite.ascendant !== null && composite.mc !== null
                            ? { ascendant: composite.ascendant, mc: composite.mc }
                            : null
                        }
                        aspects={composite.aspects}
                        orbs={orbs}
                        selected={compositePoint}
                        onSelect={(id) => setCompositePoint((cur) => (cur === id ? null : id))}
                        showDegrees={showDegrees}
                      />
                    </figure>
                    <MarkTable
                      points={compositeMarks}
                      caption="組合中點盤的星體位置"
                      selected={compositePoint}
                      onSelect={(id) => setCompositePoint((cur) => (cur === id ? null : id))}
                      ambiguous={ambiguous}
                    />
                  </div>
                ),
              },
              {
                id: "davison",
                label: "Davison 盤",
                focusablePanel: true,
                render: () =>
                  davison === null ? (
                    <p className="notice">
                      其中一人的出生時間不明，算不出兩人出生時刻的中間時刻，所以沒有 Davison 盤。
                    </p>
                  ) : (
                    <div className="stack">
                      <p className="muted small">
                        取兩人出生時刻的中間時刻與兩地的<strong>大圓中點</strong>（球面中點，不是經緯度的算術平均），
                        再用和本命盤完全相同的方式排一張真盤。時刻以 UTC 表示。
                      </p>
                      <dl className="w-syn-counts">
                        <div>
                          <dt>中間時刻</dt>
                          <dd className="num">{formatTime(davison.setup.utc, "UTC")} UTC</dd>
                        </div>
                        <div>
                          <dt>地理中點</dt>
                          <dd className="num">{formatCoordinate(davison.setup.latitude, davison.setup.longitude)}</dd>
                        </div>
                      </dl>
                      {davison.setup.antipodal ? (
                        <p className="error-box">
                          兩個出生地正好在地球的正對面，大圓中點不唯一（有無限多個），這裡退回經緯度的算術平均，
                          宮位與軸點只能當作參考。
                        </p>
                      ) : null}
                      {davison.chart.meta.warnings.length > 0 ? (
                        <div className="notice">
                          <ul>
                            {davison.chart.meta.warnings.map((w) => (
                              <li key={w}>{WESTERN_WARNING_ZH[w]}</li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      <figure className="w-wheel-box">
                        <SingleWheel
                          title={`${aLabel}與${bLabel}的 Davison 盤`}
                          base={davison.chart.houses ? davison.chart.houses.ascendant : 0}
                          points={orderedPoints(davison.chart)}
                          cusps={davison.chart.houses ? cuspLongitudes(davison.chart.houses) : null}
                          axes={
                            davison.chart.houses
                              ? { ascendant: davison.chart.houses.ascendant, mc: davison.chart.houses.mc }
                              : null
                          }
                          aspects={davison.chart.aspects}
                          orbs={davison.chart.meta.orbs}
                          selected={davisonPoint}
                          onSelect={(id) => setDavisonPoint((cur) => (cur === id ? null : id))}
                          showDegrees={showDegrees}
                        />
                      </figure>
                      <MarkTable
                        points={orderedPoints(davison.chart)}
                        caption="Davison 盤的星體位置"
                        selected={davisonPoint}
                        onSelect={(id) => setDavisonPoint((cur) => (cur === id ? null : id))}
                      />
                    </div>
                  ),
              },
            ]}
          />
        </section>
      </div>

      <p className="muted small">
        計算方式：回歸黃道・
        {aChart.houses ? `${HOUSE_SYSTEM_SHORT[aChart.houses.used]}宮位制` : "不計算宮位"}・
        {aChart.meta.node === "mean" ? "平均交點" : "真實交點"}・雙人相位的容許度另設一組・
        組合盤取較短弧中點並以 Porphyry 配宮・Davison 取中間時刻與大圓中點・星曆 {aChart.meta.ephemeris}{" "}
        {aChart.meta.ephemerisVersion}・計算核心 {aChart.meta.engineVersion}。 度數無條件捨去到分。
        這一版不含凱龍與小行星。這裡只呈現位置與次數，不做吉凶評分，也不產生關係建議。
        內容僅供文化學習與自我探索參考，不是專業建議。
      </p>

      <Modal open={settingsOpen} title="合盤設定" onClose={() => setSettingsOpen(false)}>
        {settingsForm}
      </Modal>
    </div>
  );
}
