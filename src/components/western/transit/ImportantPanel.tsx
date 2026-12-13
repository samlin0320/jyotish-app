// SPDX-License-Identifier: AGPL-3.0-only
// 「重要日期」分頁：篩選列加上原本的五欄表格。
// 篩選只有表格上有的四欄（行運星、相位、本命星、行運星狀態），和「危險日期」的篩選分開存。
"use client";

import { useMemo } from "react";
import { pointOf } from "@/western/chart";
import { ASPECT_POINTS } from "@/western/constants";
import { EMPTY_FILTER_STORE, filterTransitEvents, windowAround } from "@/western/eventFilters";
import type { TransitEventSearch } from "@/western/transits";
import type { PointId, WesternChart } from "@/western/types";
import { MAX_EVENT_ROWS, pointOptions } from "./DangerPanel";
import { EventFilters } from "./EventFilters";
import { importantFilters } from "./filters";
import { EventTable } from "./tables";

export function ImportantPanel({
  search,
  natal,
  bodies,
  tzId,
  now,
}: {
  search: TransitEventSearch;
  natal: WesternChart;
  /** 這次搜尋掃了哪些行運星體 */
  bodies: PointId[];
  tzId: string;
  now: number;
}) {
  const store = importantFilters.use() ?? EMPTY_FILTER_STORE;
  const filter = store.current;
  const matched = useMemo(() => filterTransitEvents(search.events, filter), [search.events, filter]);
  const shown = useMemo(() => windowAround(matched, now, MAX_EVENT_ROWS), [matched, now]);

  if (search.events.length === 0) {
    return <EventTable events={[]} total={0} omittedBefore={0} omittedAfter={0} truncated={search.truncated} tzId={tzId} now={now} />;
  }

  return (
    <div className="stack">
      <EventFilters
        variant="basic"
        filter={filter}
        onChange={importantFilters.setFilter}
        movingOptions={pointOptions(bodies, filter.moving)}
        natalOptions={pointOptions(
          ASPECT_POINTS.filter((id) => pointOf(natal, id) !== undefined),
          filter.natal,
        )}
        starGroups={[]}
        hasHouses={false}
        presets={store.presets}
        onSavePreset={(name) => importantFilters.savePreset(name, filter)}
        onDeletePreset={importantFilters.deletePreset}
        matched={matched.length}
        total={search.events.length}
      />
      {matched.length === 0 ? (
        <p className="muted">沒有符合篩選條件的日期。可以少勾幾項，或按「清除篩選」。</p>
      ) : (
        <EventTable
          events={shown.rows}
          total={matched.length}
          omittedBefore={shown.before}
          omittedAfter={shown.after}
          truncated={search.truncated}
          tzId={tzId}
          now={now}
        />
      )}
    </div>
  );
}
