// SPDX-License-Identifier: AGPL-3.0-only
// 西洋占星的命盤清單。讀的是與印度占星同一批存在這台裝置上的命盤檔案。
"use client";

import Link from "next/link";
import { useProfiles, type Profile } from "@/lib/storage";

function birthLine(p: Profile): string {
  const [date, time] = p.birth.localDateTime.split("T");
  const when =
    p.birth.timePrecision === "unknown"
      ? `${date}　時間不明`
      : `${date} ${time.slice(0, 5)}${p.birth.timePrecision === "approx" ? "（大約）" : ""}`;
  return p.placeName ? `${when}　${p.placeName}` : when;
}

export function WesternHome() {
  const profiles = useProfiles();

  if (profiles === null) return <p className="muted">讀取中…</p>;

  if (profiles.length === 0) {
    return (
      <div className="stack">
        <h1>西洋占星本命盤</h1>
        <p>
          輸入出生日期、時間與地點，就能看到回歸黃道的本命盤：星盤圖、行星落座與宮位、宮頭與相位表。
        </p>
        <ul>
          <li>不必註冊，打開就能用。</li>
          <li>計算全部在你的裝置上完成，出生資料不會離開這台裝置。</li>
          <li>命盤檔案與印度占星共用，建立一次，兩邊都能看。</li>
        </ul>
        <div className="row">
          <Link className="button primary" href="/new">
            建立第一張命盤
          </Link>
        </div>
      </div>
    );
  }

  const sorted = [...profiles].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="stack">
      <div className="row">
        <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>西洋占星命盤</h1>
        <Link className="button primary" href="/new">
          新增命盤
        </Link>
      </div>
      <p className="muted small">
        這裡列出存在這台裝置上的命盤，與印度占星共用同一批檔案。新增或修改出生資料後，回到這一頁就能開啟西洋本命盤。
      </p>

      <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {sorted.map((p) => (
          <li key={p.id} className="card">
            <h2>
              <Link href={`/western/chart?id=${encodeURIComponent(p.id)}`}>{p.label}</Link>
            </h2>
            <p className="muted small">{birthLine(p)}</p>
            <div className="row">
              <Link className="button compact" href={`/western/chart?id=${encodeURIComponent(p.id)}`}>
                西洋本命盤
              </Link>
              <Link className="button compact" href={`/chart?id=${encodeURIComponent(p.id)}`}>
                印度占星盤
              </Link>
              <Link className="button compact" href={`/new?id=${encodeURIComponent(p.id)}`}>
                修改
              </Link>
            </div>
            <p className="row small" aria-label="其他西洋盤種">
              <Link href={`/western/transit?id=${encodeURIComponent(p.id)}`}>行運與推運</Link>
              <Link href={`/western/return?id=${encodeURIComponent(p.id)}`}>返照盤</Link>
              <Link href={`/western/synastry?a=${encodeURIComponent(p.id)}`}>合盤</Link>
              <Link href={`/western/techniques?id=${encodeURIComponent(p.id)}`}>古典技法</Link>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
