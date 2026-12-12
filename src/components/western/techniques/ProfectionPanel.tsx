// SPDX-License-Identifier: AGPL-3.0-only
// 小限（annual profection）：年、月、日三層，標出每年的年主星與「現在」。
"use client";

import { useState } from "react";
import { PointGlyph, SignGlyph } from "@/components/western/Glyph";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  profectionAt,
  profectionMonths,
  profectionYears,
  type ProfectionLevel,
} from "@/western/classical/timeLords";
import { POINT_ZH, SIGN_ZH } from "@/western/names";

const YEARS_SHOWN = 90;

function LevelCard({ title, level, tzId, withTime }: { title: string; level: ProfectionLevel; tzId: string; withTime?: boolean }) {
  return (
    <div className="card t-level">
      <h3>{title}</h3>
      <p className="t-level-main">
        第 <b>{level.house}</b> 宮
        <span className="w-position">
          <SignGlyph sign={level.sign} />
          {SIGN_ZH[level.sign]}
        </span>
      </p>
      <p>
        主星{" "}
        <span className="w-name">
          <PointGlyph id={level.lord} />
          <b>{POINT_ZH[level.lord]}</b>
        </span>
      </p>
      <p className="muted small">
        {withTime ? formatDateTime(level.startUtc, tzId) : formatDate(level.startUtc, tzId)} ～{" "}
        {withTime ? formatDateTime(level.endUtc, tzId) : formatDate(level.endUtc, tzId)}
      </p>
    </div>
  );
}

export function ProfectionPanel({
  birthUtc,
  ascSign,
  now,
  tzId,
}: {
  birthUtc: number;
  ascSign: number;
  now: number;
  tzId: string;
}) {
  const current = profectionAt(birthUtc, ascSign, now);
  const years = profectionYears(birthUtc, ascSign, 0, YEARS_SHOWN);
  const [openYear, setOpenYear] = useState<number | null>(current ? current.year.index : null);
  const months = openYear === null ? [] : profectionMonths(years[openYear] ?? years[0], ascSign);

  return (
    <div className="stack">
      {current ? (
        <div className="t-levels" role="status">
          <LevelCard title={`現在：${current.year.index} 歲`} level={current.year} tzId={tzId} />
          <LevelCard title={`第 ${current.month.index + 1} 個月`} level={current.month} tzId={tzId} />
          <LevelCard title={`第 ${current.day.index + 1} 個日段`} level={current.day} tzId={tzId} withTime />
        </div>
      ) : (
        <p className="muted">現在的時間在出生之前，算不出小限。</p>
      )}

      <div className="table-wrap t-scroll">
        <table className="w-table">
          <caption className="sr-only">每一個小限年的宮位、星座與年主星</caption>
          <thead>
            <tr>
              <th scope="col" className="num">
                歲
              </th>
              <th scope="col" className="num">
                宮
              </th>
              <th scope="col">星座</th>
              <th scope="col">年主星</th>
              <th scope="col">起</th>
              <th scope="col">迄</th>
              <th scope="col">月小限</th>
            </tr>
          </thead>
          <tbody>
            {years.map((year) => {
              const isNow = current !== null && year.index === current.year.index;
              return (
                <tr key={year.index} className={isNow ? "selected" : undefined}>
                  <th scope="row" className="num">
                    {year.index}
                    {isNow ? <span className="tag t-tag">現在</span> : null}
                  </th>
                  <td className="num">{year.house}</td>
                  <td>
                    <span className="w-position">
                      <SignGlyph sign={year.sign} />
                      {SIGN_ZH[year.sign]}
                    </span>
                  </td>
                  <td>
                    <span className="w-name">
                      <PointGlyph id={year.lord} />
                      {POINT_ZH[year.lord]}
                    </span>
                  </td>
                  <td>{formatDate(year.startUtc, tzId)}</td>
                  <td>{formatDate(year.endUtc, tzId)}</td>
                  <td>
                    <button
                      type="button"
                      className="link-button"
                      aria-expanded={openYear === year.index}
                      onClick={() => setOpenYear(openYear === year.index ? null : year.index)}
                    >
                      {openYear === year.index ? "收起" : "展開"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {openYear !== null && months.length > 0 ? (
        <section className="stack" aria-label={`${openYear} 歲那一年的月小限`}>
          <h3>{openYear} 歲：十二個月小限</h3>
          <div className="table-wrap">
            <table className="w-table">
              <caption className="sr-only">這一年的十二個月小限</caption>
              <thead>
                <tr>
                  <th scope="col" className="num">
                    月
                  </th>
                  <th scope="col" className="num">
                    宮
                  </th>
                  <th scope="col">星座</th>
                  <th scope="col">月主星</th>
                  <th scope="col">起</th>
                  <th scope="col">迄</th>
                </tr>
              </thead>
              <tbody>
                {months.map((month) => {
                  const isNow =
                    current !== null &&
                    current.year.index === openYear &&
                    current.month.index === month.index;
                  return (
                    <tr key={month.index} className={isNow ? "selected" : undefined}>
                      <th scope="row" className="num">
                        {month.index + 1}
                        {isNow ? <span className="tag t-tag">現在</span> : null}
                      </th>
                      <td className="num">{month.house}</td>
                      <td>
                        <span className="w-position">
                          <SignGlyph sign={month.sign} />
                          {SIGN_ZH[month.sign]}
                        </span>
                      </td>
                      <td>
                        <span className="w-name">
                          <PointGlyph id={month.lord} />
                          {POINT_ZH[month.lord]}
                        </span>
                      </td>
                      <td>{formatDate(month.startUtc, tzId)}</td>
                      <td>{formatDate(month.endUtc, tzId)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <div className="t-notes stack">
        <p className="muted small">
          小限一年走一個星座（一宮），由上升起算：0 歲在第一宮，12 歲回到第一宮。年主星是小限所在星座的古典守護星。
          月小限把一年等分成十二段，由當年的星座再往前推；日小限再把一個月等分成十二段。
        </p>
        <p className="muted small">
          每一年的起點用 365.2421988 日的平回歸年推算，和真正的太陽返照相差不到一天；真正的生日當天如果剛好在
          交界附近，請以太陽返照的時刻為準。這裡只呈現切分結果，不做判斷。
        </p>
      </div>
    </div>
  );
}
