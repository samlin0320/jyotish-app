// SPDX-License-Identifier: AGPL-3.0-only
// 法達（Firdaria）：七十五年的大期與次期，標出「現在」落在哪一段。
"use client";

import { PointGlyph } from "@/components/western/Glyph";
import { firdariaLordZh, formatYears } from "@/western/classical/names";
import { activeFirdaria, type FirdariaPeriod } from "@/western/classical/timeLords";
import { formatDate } from "@/lib/format";

export function FirdariaPanel({
  periods,
  now,
  tzId,
  isDayChart,
}: {
  periods: FirdariaPeriod[];
  now: number;
  tzId: string;
  isDayChart: boolean;
}) {
  const active = activeFirdaria(periods, now);
  const total = periods.reduce((sum, p) => sum + p.years, 0);

  return (
    <div className="stack">
      <p role="status">
        {active ? (
          <>
            現在是 <b>{firdariaLordZh(active.period.lord)}</b> 的大期
            {active.sub ? (
              <>
                ，次期主星 <b>{firdariaLordZh(active.sub.subLord)}</b>
              </>
            ) : (
              "（交點的期間不分次期）"
            )}
            。
          </>
        ) : (
          <span className="muted">現在已經走完整串法達（共 {total} 年）。</span>
        )}
      </p>

      <ol className="t-timeline" aria-label="法達大期的長度比例">
        {periods.map((p) => (
          <li
            key={p.lord}
            className={p === active?.period ? "t-now" : undefined}
            style={{ flexGrow: p.years }}
            title={`${firdariaLordZh(p.lord)}　${p.years} 年`}
          >
            <span className="t-timeline-label">{firdariaLordZh(p.lord)}</span>
          </li>
        ))}
      </ol>

      <div className="stack">
        {periods.map((period) => {
          const isNow = period === active?.period;
          return (
            <details key={period.lord} className="t-details" open={isNow}>
              <summary>
                <span className="w-name">
                  <PointGlyph id={period.lord} />
                  {firdariaLordZh(period.lord)}
                </span>
                <span className="muted small">
                  　{period.years} 年　{formatDate(period.startUtc, tzId)} ～ {formatDate(period.endUtc, tzId)}
                </span>
                {isNow ? <span className="tag t-tag">現在</span> : null}
              </summary>
              {period.subPeriods.length === 0 ? (
                <p className="muted small">交點的期間依傳統不分次期。</p>
              ) : (
                <div className="table-wrap">
                  <table className="w-table">
                    <caption className="sr-only">{firdariaLordZh(period.lord)}大期的七個次期</caption>
                    <thead>
                      <tr>
                        <th scope="col">次期主星</th>
                        <th scope="col">長度</th>
                        <th scope="col">起</th>
                        <th scope="col">迄</th>
                      </tr>
                    </thead>
                    <tbody>
                      {period.subPeriods.map((sub) => (
                        <tr key={sub.subLord} className={sub === active?.sub ? "selected" : undefined}>
                          <th scope="row">
                            <span className="w-name">
                              <PointGlyph id={sub.subLord} />
                              {firdariaLordZh(sub.subLord)}
                            </span>
                            {sub === active?.sub ? <span className="tag t-tag">現在</span> : null}
                          </th>
                          <td>{formatYears(sub.years)}</td>
                          <td>{formatDate(sub.startUtc, tzId)}</td>
                          <td>{formatDate(sub.endUtc, tzId)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </details>
          );
        })}
      </div>

      <div className="t-notes stack">
        <p className="muted small">
          這張盤是{isDayChart ? "日生盤，順序由太陽起算" : "夜生盤，順序由月亮起算"}：
          {isDayChart ? "日 10、金 8、水 13、月 9、土 11、木 12、火 7" : "月 9、土 11、木 12、火 7、日 10、金 8、水 13"}，
          之後接北交點 3 年、南交點 2 年，合計 {total} 年。
        </p>
        <p className="muted small">
          七顆行星的大期各自均分成七個次期，由大期主星自己起算，依同一個行星循環往下輪；兩個交點的期間不分次期。
          年長用 365.25 日的朱利安年（波斯傳統的做法），日期只到日，不另外算時刻。
        </p>
        <p className="muted small">採用波斯傳統的順序（Abu Ma&apos;shar 一系，Lilly《Christian Astrology》所載的那一份）。</p>
      </div>
    </div>
  );
}
