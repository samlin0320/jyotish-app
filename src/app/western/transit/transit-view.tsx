// SPDX-License-Identifier: AGPL-3.0-only
// 行運與推運頁面。由上到下：檔案資料 → 技法與時刻 → 雙圈圓盤 → 資料表格（位置、相位、重要日期、危險日期）。
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { Tabs } from "@/components/Tabs";
import { BiWheelSvg, type WheelSelection } from "@/components/western/transit/BiWheelSvg";
import { DangerPanel, MAX_EVENT_ROWS } from "@/components/western/transit/DangerPanel";
import { EventRange } from "@/components/western/transit/EventRange";
import { MomentPicker } from "@/components/western/transit/MomentPicker";
import { eventSummary } from "@/components/western/transit/eventText";
import { TransitSettingsForm } from "@/components/western/transit/SettingsForm";
import { TECHNIQUE_HINT_ZH, TECHNIQUE_ZH, MOVING_LABEL_ZH } from "@/components/western/transit/names";
import { useTransitPrefs } from "@/components/western/transit/prefs";
import { CrossAspectTable, EventTable, MovingTable } from "@/components/western/transit/tables";
import { offsetMinutesAt } from "@/core/time";
import { formatCoordinate, formatDateTime, formatOffset } from "@/lib/format";
import { useProfiles, type Profile } from "@/lib/storage";
import { computeWesternChart } from "@/western/chart";
import { windowAround, type EventRow, type MaleficContext } from "@/western/eventFilters";
import { rangeToDates, resolveDateRange, type DateRange } from "@/western/eventRange";
import { houseRoles, maleficReport } from "@/western/malefic";
import { HOUSE_SYSTEM_SHORT, POINT_ZH, WESTERN_WARNING_ZH } from "@/western/names";
import { loadWesternEphemeris } from "@/western/ephemerisClient";
import type { WesternEphemeris } from "@/western/ephemeris";
import { settingsFromPrefs, useWesternPrefs } from "@/western/prefs";
import {
  TRANSIT_TECHNIQUES,
  computeTransitChart,
  eventBodies,
  findHouseIngresses,
  findTransitEvents,
  shiftMonths,
  type HouseIngressSearch,
  type TransitEventSearch,
  type TransitPrefs,
  type TransitTechnique,
} from "@/western/transits";
import type { WesternChart, WesternSettings } from "@/western/types";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/**
 * 日期清單最多搜尋幾筆。納入月亮時前後各 12 個月大約五千筆，
 * 上限要高過這個數字，篩選才不會因為清單被截斷而漏掉事件。
 */
const MAX_SEARCH_EVENTS = 20000;
/** 進宮事件的搜尋上限；含月亮時十年約兩千筆 */
const MAX_INGRESS_EVENTS = 5000;

/**
 * 時刻一律對齊到整分鐘。
 * 畫面上的選擇器只到分，而且 formatOffset 遇到帶毫秒的時間會算出「UTC+7:60」這種時差。
 */
export function nowToMinute(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

export function TransitView() {
  const params = useSearchParams();
  const profiles = useProfiles();
  const basePrefs = useWesternPrefs();
  const prefs = useTransitPrefs();
  const id = params.get("id");
  const profile = profiles?.find((p) => p.id === id) ?? null;

  const [eph, setEph] = useState<WesternEphemeris | null>(null);
  const [ephError, setEphError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  // 「現在」要等到瀏覽器端才取，伺服器端算出來的時刻會和瀏覽器不一致
  const [moment, setMoment] = useState<number | null>(null);

  // 「現在」與星曆都只能在瀏覽器端取得，一律在回呼裡才寫入狀態
  useEffect(() => {
    const timer = setTimeout(() => setMoment(nowToMinute()), 0);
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
  }, [retry]);

  if (profiles === null || basePrefs === null || prefs === null || moment === null) {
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
        <button
          type="button"
          className="button"
          onClick={() => {
            setEphError(null);
            setRetry((n) => n + 1);
          }}
        >
          再試一次
        </button>
      </div>
    );
  }

  if (!eph) {
    return (
      <div className="stack">
        <h1>{profile.label}</h1>
        <p className="muted" role="status">
          正在載入星曆…
        </p>
      </div>
    );
  }

  return (
    <TransitBody
      profile={profile}
      prefs={prefs}
      settings={settingsFromPrefs(basePrefs)}
      eph={eph}
      initialMoment={moment}
    />
  );
}

function TransitBody({
  profile,
  prefs,
  settings,
  eph,
  initialMoment,
}: {
  profile: Profile;
  prefs: TransitPrefs;
  settings: WesternSettings;
  eph: WesternEphemeris;
  initialMoment: number;
}) {
  const [moment, setMoment] = useState(initialMoment);
  const [technique, setTechnique] = useState<TransitTechnique>(prefs.technique);
  const [selected, setSelected] = useState<WheelSelection | null>(null);
  const [tab, setTab] = useState("points");
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 日期清單的期間：null 是跟著上方的時刻（往前、往後各幾個月），否則是使用者自己指定的起訖日期
  const [range, setRange] = useState<DateRange | null>(null);
  // 在危險日期裡點了哪一筆的日期：開視窗看那一刻的星盤
  const [dayRow, setDayRow] = useState<EventRow | null>(null);

  const tzId = profile.birth.tzId;
  const settingsKey = JSON.stringify(settings);

  const natal = useMemo<{ chart?: WesternChart; error?: string }>(() => {
    try {
      return { chart: computeWesternChart(profile.birth, settings, eph) };
    } catch (error: unknown) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
    // settingsKey 代表 settings 的內容；settings 每次 render 都是新物件
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.birth, settingsKey, eph]);

  // 凶星的規則指定用整宮制與 Placidus，和頁面目前選的宮位制無關，所以另外各算一張本命盤；
  // 命主星與凶宮主星則用頁面這張本命盤的宮頭
  const malefic = useMemo<MaleficContext | null>(() => {
    if (!natal.chart) return null;
    try {
      const whole = computeWesternChart(profile.birth, { ...settings, houseSystem: "wholeSign" }, eph);
      const placidus = computeWesternChart(profile.birth, { ...settings, houseSystem: "placidus" }, eph);
      return { report: maleficReport(whole, placidus), roles: houseRoles(natal.chart) };
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natal.chart, profile.birth, settingsKey, eph]);

  const orbsKey = JSON.stringify(prefs.orbs);
  const chart = useMemo(() => {
    if (!natal.chart) return null;
    return computeTransitChart(natal.chart, moment, technique, settings, prefs.orbs, eph);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natal.chart, moment, technique, settingsKey, orbsKey, eph]);

  // 點了某一筆日期時，那一刻的行運盤
  const dayChart = useMemo(() => {
    if (!natal.chart || !dayRow) return null;
    return computeTransitChart(natal.chart, dayRow.utc, "transit", settings, prefs.orbs, eph);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natal.chart, dayRow, settingsKey, orbsKey, eph]);

  // 重要行運的搜尋要掃上千次星曆，交給下一個 tick 做，畫面才不會卡住。
  // 沒有自訂期間時以「當天」為中心，所以在同一天裡調整時刻不會重算。
  const anchor = Math.floor(moment / DAY_MS) * DAY_MS;
  const custom = range ? resolveDateRange(range, tzId) : null;
  const spanFrom = custom?.ok ? custom.from : shiftMonths(anchor, -prefs.monthsBefore);
  const spanTo = custom?.ok ? custom.to : shiftMonths(anchor, prefs.monthsAfter);
  const shownRange = rangeToDates(spanFrom, spanTo, tzId);
  const eventKey = [spanFrom, spanTo, prefs.includeFast, prefs.includeMoon, settingsKey].join("|");
  const [events, setEvents] = useState<{
    key: string;
    value: TransitEventSearch;
    ingress: HouseIngressSearch;
  } | null>(null);
  useEffect(() => {
    if (!natal.chart) return;
    const chartForEvents = natal.chart;
    const timer = setTimeout(() => {
      setEvents({
        key: eventKey,
        value: findTransitEvents(
          {
            natal: chartForEvents,
            from: spanFrom,
            to: spanTo,
            settings,
            bodies: eventBodies(prefs.includeFast, prefs.includeMoon),
            maxEvents: MAX_SEARCH_EVENTS,
          },
          eph,
        ),
        ingress: findHouseIngresses(
          {
            natal: chartForEvents,
            from: spanFrom,
            to: spanTo,
            settings,
            bodies: eventBodies(prefs.includeFast, prefs.includeMoon),
            maxEvents: MAX_INGRESS_EVENTS,
          },
          eph,
        ),
      });
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natal.chart, eventKey, eph]);
  // 設定或期間改了之後，舊的結果不算數
  const eventsReady = events && events.key === eventKey ? events.value : null;
  const ingressReady = events && events.key === eventKey ? events.ingress : null;

  const [date, time] = profile.birth.localDateTime.split("T");
  const houses = natal.chart?.houses ?? null;
  const toggle = (next: WheelSelection) =>
    setSelected((cur) => (cur && cur.ring === next.ring && cur.id === next.id ? null : next));

  const rangeControl = (
    <EventRange
      // 期間換了就重新帶入日期欄位
      key={`${shownRange.from}|${shownRange.to}`}
      tzId={tzId}
      shown={shownRange}
      custom={custom?.ok ? range : null}
      relativeHint={`往前 ${prefs.monthsBefore} 個月、往後 ${prefs.monthsAfter} 個月`}
      onApply={setRange}
    />
  );
  const searching = (
    <div className="stack">
      {rangeControl}
      <p className="muted" role="status">
        正在搜尋 {shownRange.from.replaceAll("-", "/")} 到 {shownRange.to.replaceAll("-", "/")} 的正相位日期…
      </p>
    </div>
  );
  const notTransitNote =
    technique === "transit" ? null : (
      <p className="muted small" style={{ margin: 0 }}>
        這張表一律是行運（天上實際的行星）對本命的日期，和目前選的{TECHNIQUE_ZH[technique]}無關。
      </p>
    );

  return (
    <div className="stack w-wide t-root">
      <header className="stack">
        <div className="row">
          <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>{profile.label}</h1>
          <Link className="button compact" href={`/western/chart?id=${encodeURIComponent(profile.id)}`}>
            本命盤
          </Link>
          <Link className="button compact" href={`/chart?id=${encodeURIComponent(profile.id)}`}>
            印度占星盤
          </Link>
          <Link className="button compact" href={`/new?id=${encodeURIComponent(profile.id)}`}>
            修改資料
          </Link>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          {date}
          {profile.birth.timePrecision === "unknown"
            ? "　時間不明"
            : ` ${time.slice(0, 5)}${profile.birth.timePrecision === "approx" ? "（大約）" : ""}`}
          　{profile.placeName || formatCoordinate(profile.birth.latitude, profile.birth.longitude)}　{tzId}
          {natal.chart ? `（${formatOffset(natal.chart.meta.utcOffsetMinutes)}）` : ""}
        </p>
        <p className="w-kind-line" aria-label="盤種">
          <strong>{TECHNIQUE_ZH[technique]}</strong>
          <span className="muted small">{TECHNIQUE_HINT_ZH[technique]}</span>
        </p>
      </header>

      {natal.error || !natal.chart || !chart ? (
        <p className="error-box">計算本命盤時發生錯誤：{natal.error ?? "未知的原因"}</p>
      ) : (
        <>
          {natal.chart.meta.warnings.length > 0 ? (
            <div className="notice" role="note" aria-label="這張盤需要留意的地方">
              <ul>
                {natal.chart.meta.warnings.map((w) => (
                  <li key={w}>{WESTERN_WARNING_ZH[w]}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="t-controls">
            <div className="segmented" role="group" aria-label="技法">
              {TRANSIT_TECHNIQUES.map((t) => (
                <button key={t} type="button" aria-pressed={technique === t} onClick={() => setTechnique(t)}>
                  {TECHNIQUE_ZH[t]}
                </button>
              ))}
            </div>
            <button type="button" className="button compact" onClick={() => setSettingsOpen(true)}>
              行運設定
            </button>
          </div>

          <MomentPicker
            value={moment}
            tzId={tzId}
            onChange={setMoment}
            offsetLabel={formatOffset(offsetMinutesAt(moment, tzId))}
          />

          <div className="w-layout">
            <section className="stack" aria-label="雙圈星盤圖">
              <div className="t-chips">
                <span className="w-chip t-chip-moving">外圈：{TECHNIQUE_ZH[technique]}</span>
                <span className="w-chip">內圈：本命</span>
                <span className="w-chip">{houses ? `${HOUSE_SYSTEM_SHORT[houses.used]}宮位制` : "無宮位"}</span>
                <span className="w-chip">回歸黃道</span>
                <span className="w-chip">{settings.node === "mean" ? "平均交點" : "真實交點"}</span>
              </div>

              <figure className="t-wheel-box">
                <BiWheelSvg
                  natal={natal.chart}
                  moving={chart.points}
                  aspects={chart.aspects}
                  ringLabel={TECHNIQUE_ZH[technique]}
                  title={`${profile.label}的${TECHNIQUE_ZH[technique]}雙圈盤，${formatDateTime(moment, tzId)}${
                    houses ? "，本命上升在左方" : "，出生時間不明，牡羊座 0 度在左方"
                  }`}
                  selected={selected}
                  onSelect={toggle}
                  showDegrees={prefs.showDegrees}
                  maxOrb={Math.max(...Object.values(prefs.orbs), 0.5)}
                />
                <figcaption className="muted small">
                  由外到內：星座、{TECHNIQUE_ZH[technique]}星體、本命宮位、本命星體。
                  中間的線是{TECHNIQUE_ZH[technique]}對本命的相位，有小圓點的那一端是{TECHNIQUE_ZH[technique]}星體。
                  點星體可以只看它的相位。
                </figcaption>
              </figure>

              <dl className="t-summary">
                <div>
                  <dt>指定時刻</dt>
                  <dd>{formatDateTime(moment, tzId)}</dd>
                </div>
                {chart.elapsedYears !== null ? (
                  <div>
                    <dt>經過</dt>
                    <dd>{chart.elapsedYears.toFixed(2)} 回歸年</dd>
                  </div>
                ) : null}
                {chart.technique === "secondary" ? (
                  <div>
                    <dt>推運日</dt>
                    <dd>出生後第 {chart.elapsedYears!.toFixed(2)} 天</dd>
                  </div>
                ) : null}
                {chart.arc !== null ? (
                  <div>
                    <dt>太陽弧</dt>
                    <dd>{chart.arc.toFixed(3)}°</dd>
                  </div>
                ) : null}
                <div>
                  <dt>相位數</dt>
                  <dd>{chart.aspects.length}</dd>
                </div>
              </dl>

              {selected ? (
                <p className="muted small" style={{ margin: 0 }}>
                  已選取{selected.ring === "moving" ? MOVING_LABEL_ZH[technique] : "本命"}
                  {POINT_ZH[selected.id]}。
                  <button type="button" className="link-button" onClick={() => setSelected(null)}>
                    取消選取
                  </button>
                </p>
              ) : null}
            </section>

            <section className="w-data-col" aria-label="星盤資料">
              <Tabs
                label="星盤資料"
                selected={tab}
                onSelect={setTab}
                tabs={[
                  {
                    id: "points",
                    label: MOVING_LABEL_ZH[technique],
                    focusablePanel: true,
                    render: () => (
                      <MovingTable chart={chart} natal={natal.chart!} selected={selected} onSelect={toggle} />
                    ),
                  },
                  {
                    id: "aspects",
                    label: "對本命相位",
                    focusablePanel: true,
                    render: () => <CrossAspectTable chart={chart} selected={selected} onSelect={toggle} />,
                  },
                  {
                    id: "events",
                    label: "重要日期",
                    focusablePanel: true,
                    render: () => {
                      if (eventsReady === null) return searching;
                      const shown = windowAround(eventsReady.events, moment, MAX_EVENT_ROWS);
                      return (
                        <div className="stack">
                          {notTransitNote}
                          {rangeControl}
                          <EventTable
                            events={shown.rows}
                            total={eventsReady.events.length}
                            omittedBefore={shown.before}
                            omittedAfter={shown.after}
                            truncated={eventsReady.truncated}
                            tzId={tzId}
                            now={moment}
                          />
                        </div>
                      );
                    },
                  },
                  {
                    id: "danger",
                    label: "危險日期",
                    focusablePanel: true,
                    render: () =>
                      eventsReady === null || ingressReady === null ? (
                        searching
                      ) : (
                        <div className="stack">
                          {notTransitNote}
                          <DangerPanel
                            search={eventsReady}
                            ingress={ingressReady}
                            natal={natal.chart!}
                            malefic={malefic}
                            bodies={eventBodies(prefs.includeFast, prefs.includeMoon)}
                            tzId={tzId}
                            now={moment}
                            shownRange={shownRange}
                            calendarName={`${profile.label} 危險日期`}
                            uidPrefix={profile.id}
                            rangeControl={rangeControl}
                            onOpenDay={setDayRow}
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
            {houses ? `${HOUSE_SYSTEM_SHORT[houses.used]}宮位制（推運與行運都用本命宮頭）` : "不計算宮位"}・
            {settings.node === "mean" ? "平均交點" : "真實交點"}・二次推運一日一年，一年取回歸年 365.24219 日・
            太陽弧等於推運太陽減本命太陽・重要日期以二分搜尋逼近到一小時・星曆 {natal.chart.meta.ephemeris}{" "}
            {natal.chart.meta.ephemerisVersion}。度數無條件捨去到分。
            表格裡的交點依速度標逆行（本命盤的表格不標）。這一版不含凱龍與小行星。
            內容僅供文化學習與自我探索參考，不是專業建議。
          </p>
        </>
      )}

      <Modal open={settingsOpen} title="行運設定" onClose={() => setSettingsOpen(false)}>
        <TransitSettingsForm prefs={prefs} />
      </Modal>

      <Modal
        open={dayRow !== null}
        title={dayRow ? `${formatDateTime(dayRow.utc, tzId)} 的行運盤` : "行運盤"}
        onClose={() => setDayRow(null)}
      >
        {dayRow && dayChart && natal.chart ? (
          <div className="stack t-day">
            <p style={{ margin: 0 }}>{eventSummary(dayRow)}</p>
            <figure className="t-wheel-box">
              <BiWheelSvg
                natal={natal.chart}
                moving={dayChart.points}
                aspects={dayChart.aspects}
                ringLabel={TECHNIQUE_ZH.transit}
                title={`${profile.label}的行運雙圈盤，${formatDateTime(dayRow.utc, tzId)}`}
                selected={null}
                onSelect={() => {}}
                showDegrees={prefs.showDegrees}
                maxOrb={Math.max(...Object.values(prefs.orbs), 0.5)}
              />
              <figcaption className="muted small">外圈是這一刻天上的行星，內圈是本命。</figcaption>
            </figure>
            <MovingTable chart={dayChart} natal={natal.chart} selected={null} onSelect={() => {}} />
            <div className="row">
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  setMoment(Math.floor(dayRow.utc / MINUTE_MS) * MINUTE_MS);
                  setTechnique("transit");
                  setDayRow(null);
                }}
              >
                把頁面的時刻改成這一刻
              </button>
              <button type="button" className="button" onClick={() => setDayRow(null)}>
                關閉
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
