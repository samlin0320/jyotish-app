// SPDX-License-Identifier: AGPL-3.0-only
// 日月食的結果清單：每一筆列出食別、食分、食甚時刻，展開後有各階段與對本命盤的位置與相位。
"use client";

import { useState } from "react";
import { julianDayToUtc } from "@/core/time";
import { formatDateTime, formatTime } from "@/lib/format";
import type { AspectInput } from "@/western/aspects";
import {
  aspectsToNatal,
  displayMagnitude,
  type EclipseContacts,
  type EclipseEvent,
} from "@/western/advanced/eclipses";
import type { WesternEphemeris } from "@/western/ephemeris";
import { houseOfLongitude } from "@/western/houses";
import { ASPECT_ZH, POINT_ZH, formatZodiac } from "@/western/names";
import type { Orbs } from "@/western/types";
import { eclipseTypeName } from "./names";

/** 各階段在畫面上的名稱。日食與月食共用同一組欄位，但有些階段只有其中一種會有 */
const CONTACT_ZH: { key: keyof EclipseContacts; solar: string; lunar: string }[] = [
  { key: "penumbralBegin", solar: "半影食始", lunar: "半影食始" },
  { key: "partialBegin", solar: "初虧", lunar: "初虧" },
  { key: "totalBegin", solar: "食既", lunar: "食既" },
  { key: "maximum", solar: "食甚", lunar: "食甚" },
  { key: "totalEnd", solar: "生光", lunar: "生光" },
  { key: "partialEnd", solar: "復圓", lunar: "復圓" },
  { key: "penumbralEnd", solar: "半影食終", lunar: "半影食終" },
];

export function EclipseList({
  events,
  tzId,
  eph,
  natalPoints,
  cusps,
  orbs,
}: {
  events: EclipseEvent[];
  tzId: string;
  eph: WesternEphemeris;
  natalPoints: AspectInput[];
  cusps: number[] | null;
  orbs: Orbs;
}) {
  return (
    <ul className="a-list">
      {events.map((event) => (
        <EclipseCard
          key={`${event.kind}-${event.contacts.maximum}`}
          event={event}
          tzId={tzId}
          eph={eph}
          natalPoints={natalPoints}
          cusps={cusps}
          orbs={orbs}
        />
      ))}
    </ul>
  );
}

function EclipseCard({
  event,
  tzId,
  eph,
  natalPoints,
  cusps,
  orbs,
}: {
  event: EclipseEvent;
  tzId: string;
  eph: WesternEphemeris;
  natalPoints: AspectInput[];
  cusps: number[] | null;
  orbs: Orbs;
}) {
  const [open, setOpen] = useState(false);
  const magnitude = displayMagnitude(event);
  const maximumMs = julianDayToUtc(event.contacts.maximum);
  // 日食看太陽的位置，月食看月亮的位置
  const body = event.kind === "solar" ? "sun" : "moon";
  const longitude = eph.body(event.contacts.maximum, body).longitude;
  const house = cusps ? houseOfLongitude(longitude, cusps) : null;
  const hits = aspectsToNatal(longitude, natalPoints, orbs);

  return (
    <li className="a-card">
      <div className="a-card-title">
        <span>{formatDateTime(maximumMs, tzId)}</span>
        <span className={event.kind === "solar" ? "a-tag a-tag-shadow" : "a-tag a-tag-direct"}>
          {eclipseTypeName(event)}
        </span>
        <span>
          {magnitude.penumbral ? "半影食分" : "食分"} {magnitude.value.toFixed(3)}
        </span>
      </div>
      <p className="a-card-note">
        {event.kind === "solar" ? "太陽" : "月亮"}在 {formatZodiac(longitude)}
        {house === null ? "" : `，本命第 ${house} 宮`}
        {event.altitude === null ? "" : `；食甚時地平高度 ${event.altitude.toFixed(1)}°`}
        {event.sarosSeries === null ? "" : `；沙羅 ${event.sarosSeries} 之 ${event.sarosMember}`}
      </p>
      <button type="button" className="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? "收起各階段" : "各階段與相位"}
      </button>
      {open ? (
        <div className="stack a-detail">
          <div className="table-wrap">
            <table className="w-table a-table">
              <caption className="a-wrap">各階段的時刻（{tzId}）</caption>
              <thead>
                <tr>
                  <th scope="col">階段</th>
                  <th scope="col">時刻</th>
                </tr>
              </thead>
              <tbody>
                {CONTACT_ZH.map(({ key, solar, lunar }) => {
                  const at = event.contacts[key];
                  if (at === null) return null;
                  return (
                    <tr key={key}>
                      <th scope="row">{event.kind === "solar" ? solar : lunar}</th>
                      <td>{formatDateTime(julianDayToUtc(at), tzId)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {hits.length === 0 ? (
            <p className="muted">這次食沒有落在本命盤任何一點的容許度內。</p>
          ) : (
            <div className="table-wrap">
              <table className="w-table a-table">
                <caption className="a-wrap">食的度數對本命盤的相位（用目前設定的容許度）</caption>
                <thead>
                  <tr>
                    <th scope="col">本命點</th>
                    <th scope="col">相位</th>
                    <th scope="col">容許度</th>
                  </tr>
                </thead>
                <tbody>
                  {hits.map((hit) => (
                    <tr key={`${hit.b}-${hit.type}`}>
                      <th scope="row">{POINT_ZH[hit.b]}</th>
                      <td>{ASPECT_ZH[hit.type]}</td>
                      <td>{hit.orb.toFixed(2)}°</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted">食甚 {formatTime(maximumMs, tzId)}。</p>
        </div>
      ) : null}
    </li>
  );
}
