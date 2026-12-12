// SPDX-License-Identifier: AGPL-3.0-only
// 「危險日期」分頁：凶星凶宮的判定、期間、篩選列、匯出行事曆、事件表格。
"use client";

import { useMemo, useState, type ReactNode } from "react";
import { pointOf } from "@/western/chart";
import { buildCalendar } from "@/western/calendar";
import { ASPECT_POINTS } from "@/western/constants";
import {
  EMPTY_FILTER_STORE,
  eventRows,
  filterEventRows,
  windowAround,
  type EventRow,
  type MaleficContext,
} from "@/western/eventFilters";
import type { DateRange } from "@/western/eventRange";
import { POINT_ZH } from "@/western/names";
import type { HouseIngressSearch, TransitEventSearch } from "@/western/transits";
import type { PointId, WesternChart } from "@/western/types";
import { EventFilters, type ChoiceGroup } from "./EventFilters";
import { MaleficPanel } from "./MaleficPanel";
import { toCalendarEvent } from "./eventText";
import { deleteFilterPreset, saveFilterPreset, setEventFilter, useFilterStore } from "./filters";
import { reasonsZh } from "./maleficNames";
import { DangerTable } from "./tables";

/** 畫面上一次最多列出幾筆；再多表格會拖慢整頁 */
export const MAX_EVENT_ROWS = 2000;
/** 一次最多匯出幾筆到行事曆；再多手機的行事曆會匯入得很慢 */
export const MAX_EXPORT_EVENTS = 3000;

/** 選單裡的排列順序：行星 → 交點 → 虛點 → 軸點 */
const OPTION_ORDER: PointId[] = [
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
  "northNode",
  "southNode",
  "lilith",
  "fortune",
  "asc",
  "mc",
];

/** 選項之外、但已經被勾選的值也要列出來，不然使用者沒辦法取消它 */
function options(available: PointId[], selected: PointId[]): PointId[] {
  const all = new Set<PointId>([...available, ...selected]);
  return OPTION_ORDER.filter((id) => all.has(id));
}

const ALARM_CHOICES: { value: string; label: string; minutes: number | null }[] = [
  { value: "1440", label: "前一天", minutes: 1440 },
  { value: "4320", label: "前三天", minutes: 4320 },
  { value: "10080", label: "前一週", minutes: 10080 },
  { value: "60", label: "前一小時", minutes: 60 },
  { value: "0", label: "準時", minutes: 0 },
  { value: "none", label: "不提醒", minutes: null },
];

function download(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DangerPanel({
  search,
  ingress,
  natal,
  malefic,
  bodies,
  tzId,
  now,
  shownRange,
  calendarName,
  uidPrefix,
  rangeControl,
  onOpenDay,
}: {
  search: TransitEventSearch;
  /** 行運星進入本命宮位的時刻；出生時間不明時是空的 */
  ingress: HouseIngressSearch;
  natal: WesternChart;
  malefic: MaleficContext | null;
  /** 這次搜尋掃了哪些行運星體 */
  bodies: PointId[];
  tzId: string;
  now: number;
  /** 清單涵蓋的起訖日期，用在匯出的檔名 */
  shownRange: DateRange;
  calendarName: string;
  /** 行事曆事件識別碼的開頭，用來區分不同命盤 */
  uidPrefix: string;
  rangeControl: ReactNode;
  onOpenDay: (row: EventRow) => void;
}) {
  const store = useFilterStore() ?? EMPTY_FILTER_STORE;
  const filter = store.current;
  const hasHouses = natal.houses !== null;
  const [alarm, setAlarm] = useState("1440");

  const rows = useMemo(
    () => eventRows(search.events, natal, malefic, ingress.events),
    [search.events, ingress.events, natal, malefic],
  );
  const truncated = search.truncated || ingress.truncated;
  const matched = useMemo(() => filterEventRows(rows, filter), [rows, filter]);
  const shown = useMemo(() => windowAround(matched, now, MAX_EVENT_ROWS), [matched, now]);

  const natalReasons = useMemo(() => {
    const map = new Map<PointId, string>();
    if (!malefic) return map;
    for (const p of malefic.report.planets) map.set(p.id, reasonsZh(p.reasons));
    return map;
  }, [malefic]);

  const starGroups = useMemo<ChoiceGroup<PointId>[]>(() => {
    if (!malefic) return [];
    const list = (ids: PointId[]) => ids.map((id) => POINT_ZH[id]).join("、");
    const groups: ChoiceGroup<PointId>[] = [];
    const stars = malefic.report.planets.map((p) => p.id);
    if (stars.length > 0) groups.push({ label: `凶星（${list(stars)}）`, members: stars });
    if (malefic.roles) {
      groups.push({ label: `命主星（${list(malefic.roles.chartRulers)}）`, members: malefic.roles.chartRulers });
      groups.push({
        label: `3、6、8、12 宮主星（${list(malefic.roles.maleficHouseRulers)}）`,
        members: malefic.roles.maleficHouseRulers,
      });
    }
    return groups;
  }, [malefic]);

  const natalOptions = options(
    ASPECT_POINTS.filter((id) => pointOf(natal, id) !== undefined),
    filter.natal,
  );

  const exportCalendar = () => {
    const choice = ALARM_CHOICES.find((c) => c.value === alarm) ?? ALARM_CHOICES[0];
    const text = buildCalendar(
      matched.map((row) =>
        toCalendarEvent(row, tzId, uidPrefix, row.kind === "aspect" ? natalReasons.get(row.natal) : undefined),
      ),
      { name: calendarName, alarmMinutes: choice.minutes, stamp: Date.now() },
    );
    download(text, `danger-dates-${shownRange.from.replaceAll("-", "")}-${shownRange.to.replaceAll("-", "")}.ics`);
  };

  return (
    <div className="stack">
      {malefic ? <MaleficPanel report={malefic.report} roles={malefic.roles} natal={natal} /> : null}
      {rangeControl}

      {rows.length === 0 ? (
        <p className="muted">這段期間裡沒有成立的正相位，也沒有行運星進宮。可以把期間拉長，或在設定裡納入走得快的星體。</p>
      ) : (
        <>
          <EventFilters
            filter={filter}
            onChange={setEventFilter}
            movingOptions={options(bodies, filter.moving)}
            natalOptions={natalOptions}
            starGroups={starGroups}
            hasHouses={hasHouses}
            presets={store.presets}
            onSavePreset={(name) => saveFilterPreset(name, filter)}
            onDeletePreset={deleteFilterPreset}
            matched={matched.length}
            total={rows.length}
          />

          <div className="t-export">
            <label htmlFor="t-export-alarm">提醒時間</label>
            <select id="t-export-alarm" value={alarm} onChange={(e) => setAlarm(e.target.value)}>
              {ALARM_CHOICES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="button compact primary"
              disabled={matched.length === 0 || matched.length > MAX_EXPORT_EVENTS}
              onClick={exportCalendar}
            >
              匯出行事曆檔（{matched.length} 筆）
            </button>
            <span className="muted small">
              {matched.length > MAX_EXPORT_EVENTS
                ? `一次最多匯出 ${MAX_EXPORT_EVENTS} 筆，請先用篩選或縮短期間。`
                : "下載的 .ics 檔在手機上打開，就能加進行事曆並依提醒時間通知；每一筆都寫明落在第幾宮。"}
            </span>
          </div>

          <p className="muted small" style={{ margin: 0 }}>
            依日期排列，點日期可以看那一刻的星盤。
            {truncated ? "搜尋的筆數已達上限，有些事件沒有列出；請縮短期間，或在設定裡不納入月亮。" : ""}
            同一個相位在外行星逆行時會成立三次（順行、逆行、再順行）。
            {hasHouses
              ? "宮位用本命宮頭；行運宮位是相位成立那一刻行運星所在的宮。「進入」是行運星跨過本命宮頭的時刻，行運宮位寫成「原本的宮 → 進入的宮」；行星逆行跨回前一宮寫「退回」。進宮沒有本命星，勾了本命星或本命宮位就不會列出。"
              : ""}
          </p>
          {matched.length === 0 ? (
            <p className="muted">沒有符合篩選條件的日期。可以少勾幾項，或按「清除篩選」。</p>
          ) : (
            <DangerTable
              rows={shown.rows}
              omittedBefore={shown.before}
              omittedAfter={shown.after}
              hasHouses={hasHouses}
              tzId={tzId}
              now={now}
              natalReasons={natalReasons}
              onOpenDay={onOpenDay}
            />
          )}
        </>
      )}
    </div>
  );
}
