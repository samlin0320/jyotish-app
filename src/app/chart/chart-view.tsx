// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChartSvg, type ChartItem } from "@/components/ChartSvg";
import { Modal } from "@/components/Modal";
import { Tabs } from "@/components/Tabs";
import { computeChart } from "@/core/chart";
import type { ChartFacts, GrahaId, GrahaPosition } from "@/core/types";
import { localAsUtcMs, parseLocalDateTime } from "@/core/time";
import {
  CHART_KINDS,
  buildChartModel,
  chartKindLabel,
  chartKindShort,
  drishtiSources,
  drishtiTargets,
  vargaOf,
  type ChartKind,
} from "@/lib/chartItems";
import { chartSettings, chartSettingsKey, modelOptions } from "@/lib/chartOptions";
import { BHAVA_ANCHOR_LABEL, BHAVA_SYSTEM_LABEL } from "@/lib/settingsOptions";
import { useChartPoints } from "./chart-points";
import { useSpecialSettings } from "./extra/upagraha-panel";
import { loadEphemeris } from "@/lib/ephemerisClient";
import { formatCoordinate, formatDegree, formatDms, formatOffset } from "@/lib/format";
import {
  AYANAMSA_LABEL,
  DIGNITY_ZH,
  GRAHA_SANSKRIT,
  GRAHA_ZH,
  NAKSHATRA_SANSKRIT,
  NAKSHATRA_ZH,
  RASHI_SANSKRIT,
  RASHI_ZH,
  WARNING_ZH,
} from "@/lib/names";
import { saveProfile, usePrefs, useProfiles, type ChartStyle, type Prefs, type Profile } from "@/lib/storage";
import { vargaMethodsOf } from "@/core/vargaMethods";
import { DashaPanel } from "./dasha-panel";
import { HousesPanel, NakshatraPanel, PanchangPanel, PlanetsPanel } from "./panels";
import { YogaPanel } from "./extra/yoga-panel";
import { ArudhaPanel } from "./extra/arudha-panel";
import { AshtakavargaPanel } from "./extra/ashtakavarga-panel";
import { FriendshipPanel } from "./extra/friendship-panel";
import { KpPanel } from "./extra/kp-panel";
import { ShadbalaPanel } from "./extra/shadbala-panel";
import { SpecialPointsPanel } from "./extra/special-panel";
import { UpagrahaPanel } from "./extra/upagraha-panel";
import { DualPanel, TwinPanel, type DualMode } from "./dual-panel";
import { NadiamsaPanel } from "./extra/nadiamsa-panel";
import { ExportPanel } from "./export-panel";
import type { OuterChart } from "./outer-chart";
import { PAIR_NAME, PairPanel, type PairMode } from "./pair-panel";
import { ProfileNote } from "./profile-note";
import { SharePanel } from "./share";

const STYLE_LABEL: Record<ChartStyle, string> = { north: "北印", south: "南印", east: "東印" };

interface Computed {
  key: string;
  profileId: string;
  chart?: ChartFacts;
  now?: number;
  error?: string;
}

/** 把當地時間往前或往後移動若干分鐘（微調出生時間用） */
function shiftLocal(localDateTime: string, minutes: number): string {
  if (minutes === 0) return localDateTime;
  const t = parseLocalDateTime(localDateTime);
  const shifted = new Date(localAsUtcMs(t) + minutes * 60_000).toISOString();
  return shifted.slice(0, t.second ? 19 : 16);
}

export function ChartView() {
  const params = useSearchParams();
  const profiles = useProfiles();
  const prefs = usePrefs();
  const id = params.get("id");
  const profile = profiles?.find((p) => p.id === id) ?? null;
  const node = prefs?.node ?? null;
  const settingsKey = chartSettingsKey(prefs);

  // 微調：只影響畫面上的計算，按「儲存微調」才會寫回命盤
  const [adjust, setAdjust] = useState<{ id: string; minutes: number } | null>(null);
  const shift = profile && adjust?.id === profile.id ? adjust.minutes : 0;
  const birth = useMemo(
    () => (profile ? { ...profile.birth, localDateTime: shiftLocal(profile.birth.localDateTime, shift) } : null),
    [profile, shift],
  );
  const key = profile && node ? `${profile.id}:${profile.updatedAt}:${settingsKey}:${shift}` : null;

  const [computed, setComputed] = useState<Computed | null>(null);
  // 計算失敗後按「再試一次」用
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!profile || !birth || !node || !key) return;
    let cancelled = false;
    const profileId = profile.id;
    loadEphemeris()
      .then((eph) => {
        if (cancelled) return;
        const chart = computeChart(birth, chartSettings(prefs), eph);
        setComputed({ key, profileId, chart, now: Date.now() });
      })
      .catch((error: unknown) => {
        if (!cancelled) setComputed({ key, profileId, error: error instanceof Error ? error.message : String(error) });
      });
    return () => {
      cancelled = true;
    };
    // prefs 裡會影響計算的欄位都已經在 key 裡
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, birth, node, key, refresh]);

  if (profiles === null || prefs === null) return <p className="muted">讀取中…</p>;
  if (!profile || !birth) {
    return (
      <div className="stack">
        <h1>找不到這張命盤</h1>
        <p>這張命盤可能已經被刪除，或是存在另一台裝置上。命盤只存在建立它的那台裝置裡。</p>
        <Link className="button" href="/vedic">
          回到命盤清單
        </Link>
      </div>
    );
  }

  // 微調時先留著上一次的結果，新的算好再換上去，畫面才不會閃
  const ready = computed && computed.profileId === profile.id ? computed : null;
  if (ready?.error) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="error-box">計算時發生錯誤：{ready.error}</p>
        <div className="row">
          <button
            type="button"
            className="button"
            onClick={() => {
              setAdjust(null);
              setRefresh((n) => n + 1);
            }}
          >
            再試一次
          </button>
          <Link className="button" href={`/new?id=${encodeURIComponent(profile.id)}`}>
            檢查出生資料
          </Link>
        </div>
      </div>
    );
  }
  if (!ready?.chart || ready.now === undefined) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="muted" role="status">
          正在載入星曆並計算…
        </p>
      </div>
    );
  }

  return (
    <ChartBody
      key={profile.id}
      profile={profile}
      prefs={prefs}
      chart={ready.chart}
      now={ready.now}
      localDateTime={birth.localDateTime}
      shift={shift}
      onShift={(minutes) => setAdjust({ id: profile.id, minutes: shift + minutes })}
      onResetShift={() => setAdjust(null)}
      onSaveShift={() => {
        saveProfile({ id: profile.id, label: profile.label, placeName: profile.placeName, birth });
        setAdjust(null);
      }}
    />
  );
}

function GrahaCard({ chart, graha, showDrishti }: { chart: ChartFacts; graha: GrahaPosition; showDrishti: boolean }) {
  const targets = drishtiTargets(graha);
  const sources = drishtiSources(chart.grahas, graha.rashi).filter((s) => s !== graha.id);
  const house = (rashi: number) =>
    chart.lagna ? `第 ${((rashi - chart.lagna.rashi + 12) % 12) + 1} 宮${RASHI_ZH[rashi]}` : RASHI_ZH[rashi];
  const flags = [
    graha.retrograde ? "逆行" : null,
    graha.combust ? "燃燒" : null,
    graha.vargottama ? "Vargottama" : null,
  ].filter(Boolean);
  return (
    <section className="card stack" aria-live="polite" aria-labelledby="graha-card-title">
      <h2 id="graha-card-title">
        {GRAHA_ZH[graha.id]} <span className="muted small">{GRAHA_SANSKRIT[graha.id]}</span>
      </h2>
      <dl className="facts">
        <dt>位置</dt>
        <dd>
          {RASHI_ZH[graha.rashi]}（{RASHI_SANSKRIT[graha.rashi]}）{formatDegree(graha.degree)}
          {graha.house !== null ? `，第 ${graha.house} 宮` : ""}
        </dd>
        <dt>月宿</dt>
        <dd>
          {NAKSHATRA_SANSKRIT[graha.nakshatra.index]}（{NAKSHATRA_ZH[graha.nakshatra.index]}）第{" "}
          {graha.nakshatra.pada} 足
        </dd>
        <dt>Navamsa</dt>
        <dd>{RASHI_ZH[graha.navamsaRashi]}</dd>
        {graha.dignity !== "none" ? (
          <>
            <dt>尊貴</dt>
            <dd>{DIGNITY_ZH[graha.dignity]}</dd>
          </>
        ) : null}
        {flags.length > 0 ? (
          <>
            <dt>狀態</dt>
            <dd>{flags.join("、")}</dd>
          </>
        ) : null}
        {showDrishti ? (
          <>
            <dt>發出 Drishti</dt>
            <dd>
              {targets.length > 0
                ? targets.map(house).join("、")
                : "羅睺與計都的 Drishti 各派說法不一，這裡不計算。"}
            </dd>
            <dt>受到 Drishti</dt>
            <dd>{sources.length > 0 ? sources.map((s) => GRAHA_ZH[s]).join("、") : "沒有"}</dd>
          </>
        ) : null}
      </dl>
    </section>
  );
}

type View = ChartKind | "transit" | DualMode | "twin" | PairMode;

/** 表格看外盤時，點行星列不改本命盤上的選取 */
const ignoreSelect = () => {};
/** 雙盤一開始的兩張盤，和 TwinPanel 的預設一致 */
const TWIN_DEFAULT: { inner: ChartKind; outer: ChartKind } = { inner: "d1", outer: "d9" };

/** 這張分盤如果選了預設以外的算法，在盤下方註明 */
function vargaMethodNote(view: View, methods: Readonly<Record<string, string>>): string {
  if (!/^d\d+$/.test(view)) return "";
  const n = vargaOf(view as ChartKind);
  const id = methods[String(n)];
  const list = vargaMethodsOf(n);
  const hit = id ? list.find((m) => m.id === id) : undefined;
  return hit && hit !== list[0] ? `・${hit.label}` : "";
}
const isPair = (view: View): view is PairMode => view in PAIR_NAME;

const DUAL_VIEWS: Record<DualMode, string> = { gochara: "Gochara", solar: "日返", lunar: "月返" };
const isDual = (view: View): view is DualMode => view in DUAL_VIEWS;

/** 盤面上方的盤種分頁。沒有 view 的盤種還沒有計算功能，先列出來但不能選 */
const CHART_TABS: { id: string; label: string; view?: View }[] = [
  { id: "d1", label: "Rasi", view: "d1" },
  { id: "d9", label: "D9", view: "d9" },
  { id: "moon", label: "Mo", view: "moon" },
  { id: "bhava", label: "Bhava", view: "bhava" },
  { id: "transit", label: "Transit", view: "transit" },
  ...CHART_KINDS.filter((k) => k !== "d1" && k !== "d9" && k !== "moon" && k !== "bhava").map((k) => ({
    id: k,
    label: chartKindShort(k),
    view: k as View,
  })),
  ...(Object.keys(PAIR_NAME) as PairMode[]).map((mode) => ({ id: mode, label: PAIR_NAME[mode], view: mode as View })),
  ...(Object.keys(DUAL_VIEWS) as DualMode[]).map((mode) => ({ id: mode, label: DUAL_VIEWS[mode], view: mode as View })),
  { id: "twin", label: "雙盤", view: "twin" },
];

const STEP_OPTIONS: [number, string][] = [
  [1, "間隔 1 分鐘"],
  [5, "間隔 5 分鐘"],
  [10, "間隔 10 分鐘"],
  [60, "間隔 1 小時"],
  [1440, "間隔 1 天"],
];

function AuxChart({
  chart,
  kind,
  onKind,
  label,
  chartStyle,
  prefs,
}: {
  chart: ChartFacts;
  kind: ChartKind;
  onKind: (kind: ChartKind) => void;
  label: string;
  chartStyle: ChartStyle;
  prefs: Prefs;
}) {
  const model = buildChartModel(chart, kind, prefs.termDisplay, 1, modelOptions(chart, prefs));
  return (
    <div className="aux-chart">
      <select className="pill ghost" aria-label={label} value={kind} onChange={(e) => onKind(e.target.value as ChartKind)}>
        {CHART_KINDS.map((k) => (
          <option key={k} value={k}>
            {chartKindLabel(k)}
          </option>
        ))}
      </select>
      <ChartSvg
        chartStyle={chartStyle}
        refRashi={model.refRashi}
        items={model.items}
        termDisplay={prefs.termDisplay}
        title={`${chartKindLabel(kind)}，第一宮為${RASHI_ZH[model.refRashi]}`}
        centerLabel={chartKindShort(kind)}
        elementTint={prefs.elementTint}
        houseNumbers={prefs.houseNumbers === "house"}
      />
    </div>
  );
}

function ChartBody({
  profile,
  prefs,
  chart,
  now,
  localDateTime,
  shift,
  onShift,
  onResetShift,
  onSaveShift,
}: {
  profile: Profile;
  prefs: Prefs;
  chart: ChartFacts;
  now: number;
  /** 目前用來計算的當地時間（含微調） */
  localDateTime: string;
  /** 微調了幾分鐘 */
  shift: number;
  onShift: (minutes: number) => void;
  onResetShift: () => void;
  onSaveShift: () => void;
}) {
  const [view, setView] = useState<View>("d1");
  // 雙圈盤：下方的表格看內盤還是外盤。null 表示還沒選，用該盤種的預設
  const [tableSide, setTableSide] = useState<"inner" | "outer" | null>(null);
  const [outer, setOuter] = useState<OuterChart | null>(null);
  const [twinKinds, setTwinKinds] = useState<{ inner: ChartKind; outer: ChartKind }>(TWIN_DEFAULT);
  const reportTwinKinds = useCallback((inner: ChartKind, outerKind: ChartKind) => setTwinKinds({ inner, outer: outerKind }), []);
  const [auxA, setAuxA] = useState<ChartKind>("d9");
  const [auxB, setAuxB] = useState<ChartKind>("moon");
  const [step, setStep] = useState(1);
  const [firstHouse, setFirstHouse] = useState(1);
  const [selected, setSelected] = useState<GrahaId | null>(null);
  const special = useSpecialSettings();
  const points = useChartPoints(
    chart,
    profile.birth.latitude,
    profile.birth.longitude,
    prefs.showSpecialPoints,
    special.mode,
    special.options,
    special.key,
  );
  const [tab, setTab] = useState("planets");
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  const chartStyle: ChartStyle = prefs.chartStyle ?? "north";
  const term = prefs.termDisplay;
  const tzId = profile.birth.tzId;
  const [date, time] = localDateTime.split("T");
  const timeKnown = profile.birth.timePrecision !== "unknown";
  const selectedGraha = selected ? (chart.grahas.find((g) => g.id === selected) ?? null) : null;
  const toggle = (id: GrahaId) => setSelected((cur) => (cur === id ? null : id));
  const mainKind: ChartKind = view === "transit" || view === "twin" || isDual(view) || isPair(view) ? "d1" : view;
  // 表格要看哪一張盤：Transit 只畫行運那一刻的盤，所以預設看它；其餘雙圈盤預設看內盤
  const sideAvailable = view === "twin" || outer !== null;
  const showOuter = sideAvailable && (tableSide ?? (view === "transit" ? "outer" : "inner")) === "outer";
  const outerShown = showOuter && view !== "twin" ? outer : null;
  const tableChart = outerShown ? outerShown.chart : chart;
  const tableProfile = outerShown ? outerShown.profile : profile;
  const tableKind: ChartKind = view === "twin" ? (showOuter ? twinKinds.outer : twinKinds.inner) : mainKind;
  const tableTz = tableProfile.birth.tzId;
  const innerSideLabel = view === "twin" ? `內盤 ${chartKindLabel(twinKinds.inner)}` : view === "transit" ? `本命：${profile.label}` : `內盤：${profile.label}`;
  const outerSideLabel = view === "twin" ? `外盤 ${chartKindLabel(twinKinds.outer)}` : view === "transit" ? "行運那一刻" : `外盤：${outer?.label ?? ""}`;
  // 月亮盤與 Bhava 盤的位置和 D1 相同，只有宮位的起算方式不同
  const tableHouseBase = tableKind === "moon" || tableKind === "bhava" ? tableKind : "lagna";
  const natalOnlyNote = outerShown ? <p className="muted small">這張表只依本命盤計算，切到外盤時仍顯示本命盤的結果。</p> : null;

  function renderChart(kind: ChartKind) {
    const model = buildChartModel(chart, kind, term, firstHouse, modelOptions(chart, prefs));
    // 設定裡關掉度數或角標時，把對應的小字拿掉
    const items: ChartItem[] = model.items.map((item) => ({
      ...item,
      sub: prefs.chartDegrees ? item.sub : undefined,
      sup: prefs.chartKarakas ? item.sup : undefined,
    }));
    // 特殊點只標在以本命星座排的盤上
    if (kind === "d1" || kind === "moon") items.push(...points);
    // Drishti 以 Rashi 盤的星座位置判定；分盤上只標示所在位置
    const aspected = selectedGraha && vargaOf(kind) === 1 ? drishtiTargets(selectedGraha) : [];
    return (
      <figure className="chart-box" style={{ marginBlock: 0 }}>
        <ChartSvg
          chartStyle={chartStyle}
          refRashi={model.refRashi}
          items={items}
          termDisplay={term}
          title={`${chartKindLabel(kind)}，${STYLE_LABEL[chartStyle]}盤式，第一宮為${RASHI_ZH[model.refRashi]}`}
          centerLabel={chartKindShort(kind)}
          aspectedRashis={aspected}
          selectedKey={selected}
          onSelect={(k) => toggle(k as GrahaId)}
          detail={prefs.chartDegrees || prefs.chartKarakas}
          elementTint={prefs.elementTint}
          houseNumbers={prefs.houseNumbers === "house"}
        />
        {kind === "moon" || model.refIsMoonFallback ? (
          <figcaption className="muted small">
            {kind === "moon" ? "以月亮所在的星座為第一宮。" : "出生時間不明，暫以月亮所在的星座為第一宮。"}
          </figcaption>
        ) : null}
      </figure>
    );
  }

  const notReady = (name: string) => (
    <p className="notice" role="note">
      「{name}」這一項本程式還沒有做，目前只是先把位置排出來。
    </p>
  );

  return (
    <div className="stack chart-page">
      <header className="chart-head">
        <h1>{profile.label}</h1>
        <span className="muted small">
          {date}
          {!timeKnown ? "　時間不明" : ` ${time.slice(0, 5)}${profile.birth.timePrecision === "approx" ? "（大約）" : ""}`}
          {shift !== 0 ? "（微調中）" : ""}
        </span>
        <span className="spacer" />
        <button type="button" className="pill" onClick={() => setShareOpen(true)}>
          分享
        </button>
        <button type="button" className="pill" onClick={() => setExportOpen(true)}>
          匯出
        </button>
        <Link className="pill" href={`/new?id=${encodeURIComponent(profile.id)}`}>
          修改資料
        </Link>
      </header>

      <div className="chart-tabs" role="group" aria-label="要看的盤">
        {CHART_TABS.map((t) =>
          t.view ? (
            <button
              key={t.id}
              type="button"
              aria-pressed={view === t.view}
              onClick={() => {
                setView(t.view!);
                setTableSide(null);
                setOuter(null);
                setTwinKinds(TWIN_DEFAULT);
                setPending(null);
              }}
            >
              {t.label}
            </button>
          ) : (
            <button
              key={t.id}
              type="button"
              className="pending"
              aria-pressed={pending === t.label}
              title="還沒有做"
              onClick={() => setPending(t.label)}
            >
              {t.label}
            </button>
          ),
        )}
      </div>

      {pending ? notReady(pending) : null}

      <div className={prefs.auxCharts ? "chart-grid" : "chart-grid no-aux"}>
      <section className="stack chart-main" aria-label="盤面">
        <div className="chart-toolbar">
          <strong>{view === "transit" ? "Transit" : view === "twin" ? "雙盤" : isPair(view) ? PAIR_NAME[view] : isDual(view) ? DUAL_VIEWS[view] : chartKindLabel(view)}</strong>
          <select
            className="pill"
            aria-label="轉宮：以第幾宮當作第一宮"
            value={firstHouse}
            onChange={(e) => setFirstHouse(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1}H Rising
              </option>
            ))}
          </select>
          <span className="spacer" />
          <Link className="pill" href="/glossary">
            說明
          </Link>
          <Link className="pill" href="/settings">
            設定
          </Link>
        </div>

        {view === "transit" || isDual(view) ? (
          <DualPanel key={view} chart={chart} profile={profile} mode={view} chartStyle={chartStyle} prefs={prefs} firstHouse={firstHouse} onOuter={setOuter} />
        ) : isPair(view) ? (
          <PairPanel chart={chart} profile={profile} mode={view} chartStyle={chartStyle} prefs={prefs} firstHouse={firstHouse} onOuter={setOuter} />
        ) : view === "twin" ? (
          <TwinPanel chart={chart} chartStyle={chartStyle} prefs={prefs} firstHouse={firstHouse} onKinds={reportTwinKinds} />
        ) : (
          renderChart(view)
        )}

        <p className="ayanamsa-line muted small">
          歲差 {AYANAMSA_LABEL[chart.meta.ayanamsa]} {formatDms(chart.meta.ayanamsa === "custom" ? chart.meta.ayanamsaValue : chart.meta.ayanamsaApplied)}　{chart.meta.node === "true" ? "真實交點" : "平均交點"}・{view === "bhava" ? `${BHAVA_SYSTEM_LABEL[prefs.bhavaSystem]}・${BHAVA_ANCHOR_LABEL[prefs.bhavaAnchor]}` : "整宮制"}
          {vargaMethodNote(view, prefs.vargaMethods)}
          {chart.meta.zodiac === "tropical" ? "・回歸黃道" : ""}
          {chart.meta.positions === "true" ? "・真實位置" : ""}　
          {profile.placeName || formatCoordinate(profile.birth.latitude, profile.birth.longitude)}（
          {formatOffset(chart.meta.utcOffsetMinutes)}）
        </p>
        {view === "d150" ? (
          <details className="settings-group">
            <summary>Nadiamsa 名稱</summary>
            <NadiamsaPanel chart={chart} methodId={prefs.vargaMethods["150"]} naming={prefs.nadiamsaNaming} />
          </details>
        ) : null}

        {selectedGraha ? <GrahaCard chart={chart} graha={selectedGraha} showDrishti /> : null}

        {chart.meta.warnings.length > 0 ? (
          <div className="notice" role="note" aria-label="這張盤需要留意的地方">
            <ul>
              {chart.meta.warnings.map((w) => (
                <li key={w}>{WARNING_ZH[w]}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {prefs.auxCharts ? (
        <section className="chart-aux" aria-label="輔助盤">
          <AuxChart chart={chart} kind={auxA} onKind={setAuxA} label="第一張輔助盤" chartStyle={chartStyle} prefs={prefs} />
          <AuxChart chart={chart} kind={auxB} onKind={setAuxB} label="第二張輔助盤" chartStyle={chartStyle} prefs={prefs} />
        </section>
      ) : null}

      <section className="stack chart-data" aria-label="資料">
      <div className="time-adjust" role="group" aria-label="微調出生時間">
        <div className="time-adjust-row">
          <button type="button" aria-label="往前調" disabled={!timeKnown} onClick={() => onShift(-step)}>
            −
          </button>
          <span className="time-adjust-now">
            {date} {timeKnown ? time.slice(0, 5) : "時間不明"}
          </span>
          <select aria-label="每次調整的間隔" value={step} onChange={(e) => setStep(Number(e.target.value))}>
            {STEP_OPTIONS.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
          <button type="button" aria-label="往後調" disabled={!timeKnown} onClick={() => onShift(step)}>
            ＋
          </button>
        </div>
        <div className="time-adjust-row">
          <button type="button" disabled={shift === 0} onClick={onSaveShift}>
            儲存微調
          </button>
          <button type="button" disabled={shift === 0} onClick={onResetShift}>
            一鍵還原
          </button>
          <span className="muted small" role="status">
            {shift === 0 ? "未微調" : `已微調 ${shift > 0 ? "+" : "−"}${Math.abs(shift)} 分鐘`}
          </span>
        </div>
        <ProfileNote profile={profile} />
      </div>

      {sideAvailable ? (
        <div className="table-side" role="group" aria-label="下方表格要看哪一張盤">
          <span className="muted small">表格：</span>
          <div className="segmented">
            <button type="button" aria-pressed={!showOuter} onClick={() => setTableSide("inner")}>
              {innerSideLabel}
            </button>
            <button type="button" aria-pressed={showOuter} onClick={() => setTableSide("outer")}>
              {outerSideLabel}
            </button>
          </div>
        </div>
      ) : null}
      <Tabs
        label="命盤內容"
        selected={tab}
        onSelect={setTab}
        tabs={[
          {
            id: "planets",
            label: "行星",
            render: () => <PlanetsPanel chart={tableChart} kind={tableKind} selected={outerShown ? null : selected} onSelect={outerShown ? ignoreSelect : toggle} />,
          },
          { id: "upagraha", label: "虛星", focusablePanel: true, render: () => <UpagrahaPanel chart={tableChart} profile={tableProfile} node={prefs.node} varga={vargaOf(tableKind)} houseBase={tableHouseBase} /> },
          { id: "special", label: "特殊點", focusablePanel: true, render: () => <SpecialPointsPanel chart={tableChart} profile={tableProfile} node={prefs.node} varga={vargaOf(tableKind)} houseBase={tableHouseBase} /> },
          { id: "arudha", label: "映射", focusablePanel: true, render: () => <ArudhaPanel chart={tableChart} profile={tableProfile} node={prefs.node} /> },
          { id: "ashtakavarga", label: "八分點", focusablePanel: true, render: () => <AshtakavargaPanel chart={tableChart} profile={tableProfile} node={prefs.node} /> },
          { id: "shadbala", label: "星力", focusablePanel: true, render: () => (
              <div className="stack">
                {natalOnlyNote}
                <ShadbalaPanel chart={chart} profile={profile} node={prefs.node} />
              </div>
            ),
          },
          { id: "dasha", label: "大運", render: () => (
              <div className="stack">
                {natalOnlyNote}
                <DashaPanel chart={chart} now={now} tzId={tzId} />
              </div>
            ),
          },
          { id: "friendship", label: "敵友", focusablePanel: true, render: () => <FriendshipPanel chart={tableChart} profile={tableProfile} node={prefs.node} /> },
          { id: "yoga", label: "瑜伽", focusablePanel: true, render: () => <YogaPanel chart={tableChart} varga={vargaOf(tableKind)} /> },
          { id: "houses", label: "宮", focusablePanel: true, render: () => <HousesPanel chart={tableChart} kind={tableKind} /> },
          { id: "kp", label: "KP", focusablePanel: true, render: () => <KpPanel chart={tableChart} profile={tableProfile} node={prefs.node} /> },
          {
            id: "other",
            label: "其他",
            focusablePanel: true,
            render: () => (
              <div className="stack">
                <PanchangPanel chart={tableChart} tzId={tableTz} />
                <NakshatraPanel chart={tableChart} />
              </div>
            ),
          },
        ]}
      />
      </section>
      </div>

      <p className="muted small">
        星曆 {chart.meta.ephemeris} {chart.meta.ephemerisVersion}・計算核心 {chart.meta.engineVersion}。
      </p>

      <Modal open={exportOpen} title="匯出命盤資料" onClose={() => setExportOpen(false)}>
        {exportOpen ? <ExportPanel profile={profile} chart={chart} now={now} chartStyle={chartStyle} prefs={prefs} /> : null}
      </Modal>
      <Modal open={shareOpen} title="分享這張盤" onClose={() => setShareOpen(false)}>
        <SharePanel profile={profile} chart={chart} now={now} chartStyle={chartStyle} termDisplay={term} />
      </Modal>
    </div>
  );
}
