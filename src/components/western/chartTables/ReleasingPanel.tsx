// SPDX-License-Identifier: AGPL-3.0-only
// 福點／精神點分頁：以該點為起點的黃道釋放（主期、次期與起始日期）。
"use client";

import { PointGlyph, SignGlyph } from "@/components/western/Glyph";
import { formatDate } from "@/lib/format";
import { POINT_ZH, SIGN_ZH, formatArc } from "@/western/names";
import {
  activeReleasing,
  zodiacalReleasing,
  type ReleasingLevel1,
  type ReleasingPeriod,
} from "@/western/tables/releasing";

const YEARS_AHEAD_MS = 100 * 365.2425 * 86_400_000;

function SignName({ sign }: { sign: number }) {
  return (
    <span className="w-name">
      <SignGlyph sign={sign} />
      <span>{SIGN_ZH[sign]}</span>
    </span>
  );
}

function Ruler({ period }: { period: ReleasingPeriod }) {
  return (
    <span className="w-name">
      <PointGlyph id={period.ruler} />
      <span>{POINT_ZH[period.ruler]}</span>
    </span>
  );
}

export function ReleasingPanel({
  label,
  longitude,
  birthUtc,
  now,
  tzId,
}: {
  label: string;
  longitude: number;
  birthUtc: number;
  now: number | null;
  tzId: string;
}) {
  const at = now ?? birthUtc;
  const periods: ReleasingLevel1[] = zodiacalReleasing(longitude, birthUtc, birthUtc + YEARS_AHEAD_MS);
  const active = activeReleasing(periods, at);
  const sign = Math.floor((((longitude % 360) + 360) % 360) / 30) % 12;
  const degree = (((longitude % 360) + 360) % 360) - sign * 30;

  return (
    <div className="stack">
      <p>
        {label}在
        <SignName sign={sign} />
        <span className="num">{formatArc(degree)}</span>
        ，黃道釋放就從這個星座起算。
      </p>

      {now === null ? (
        <p className="muted small">正在讀取現在時間……</p>
      ) : (
        <p role="status">
          {active.level1 ? (
            <>
              現在走到主期 <b>{SIGN_ZH[active.level1.sign]}</b>
              {active.level2 ? (
                <>
                  ，次期 <b>{SIGN_ZH[active.level2.sign]}</b>
                </>
              ) : null}
              。
            </>
          ) : (
            <span className="muted">現在不在排出的這段期間裡。</span>
          )}
        </p>
      )}

      <div className="stack">
        {periods.map((period) => {
          const isNow = period === active.level1;
          return (
            <details key={period.startUtc} className="t-details" open={isNow}>
              <summary>
                <SignName sign={period.sign} />
                <span className="muted small">
                  　{period.length} 年　{formatDate(period.startUtc, tzId)} ～ {formatDate(period.endUtc, tzId)}
                </span>
                {period.loosing ? <span className="tag t-tag">解縛</span> : null}
                {isNow ? <span className="tag t-tag">現在</span> : null}
              </summary>
              <div className="table-wrap">
                <table className="w-table">
                  <caption className="sr-only">
                    {SIGN_ZH[period.sign]}主期底下的次期
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">次期</th>
                      <th scope="col">守護星</th>
                      <th scope="col">起始日期</th>
                      <th scope="col" className="num">
                        月數
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {period.sub.map((sub) => (
                      <tr key={sub.startUtc} className={sub === active.level2 ? "ct-now" : undefined}>
                        <th scope="row">
                          <SignName sign={sub.sign} />
                          {sub.loosing ? <span className="tag t-tag">解縛</span> : null}
                        </th>
                        <td>
                          <Ruler period={sub} />
                        </td>
                        <td className="num">{formatDate(sub.startUtc, tzId)}</td>
                        <td className="num">
                          {sub.length}
                          {sub.truncated ? <span className="muted">（被主期截斷）</span> : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          );
        })}
      </div>

      <p className="muted small">
        採 Vettius Valens 一系的算法：主期依黃道順序一星座一段，長度是該星座古典守護星的小年；次期在同一段主期裡以月為單位，
        由主期的星座起算，最後一段會被主期的結尾截斷。走滿十二個星座之後解縛，跳到該圈起點的對宮再往下走。
        曆法用傳統的概略年（360 日）與概略月（30 日）。
      </p>
    </div>
  );
}
