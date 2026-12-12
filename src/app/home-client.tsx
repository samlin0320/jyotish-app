// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import Link from "next/link";
import { useState } from "react";
import { BackupControls } from "@/components/BackupControls";
import { Modal, autofocusRef } from "@/components/Modal";
import { deleteProfile, useProfiles, type Profile } from "@/lib/storage";

const PRECISION_TEXT = { exact: "", approx: "（大約）", unknown: "" } as const;

function birthLine(p: Profile): string {
  const [date, time] = p.birth.localDateTime.split("T");
  const when = p.birth.timePrecision === "unknown" ? `${date}　時間不明` : `${date} ${time.slice(0, 5)}${PRECISION_TEXT[p.birth.timePrecision]}`;
  return p.placeName ? `${when}　${p.placeName}` : when;
}

export function HomeClient() {
  const profiles = useProfiles();
  const [pendingDelete, setPendingDelete] = useState<Profile | null>(null);

  if (profiles === null) return <p className="muted">讀取中…</p>;

  if (profiles.length === 0) {
    return (
      <div className="stack">
        <h1>用繁體中文看懂自己的印度占星命盤</h1>
        <p>
          輸入出生日期、時間與地點，就能看到 Rashi 盤、Navamsa 盤、月宿、Vimshottari Dasha、Yoga
          與今日過運。每一項結果都會說明是怎麼算出來的。
        </p>
        <ul>
          <li>不必註冊，打開就能用。</li>
          <li>計算全部在你的裝置上完成，出生資料不會離開這台裝置。</li>
          <li>北印、南印、東印三種盤式都有，可以隨時切換。</li>
        </ul>
        <div className="row">
          <Link className="button primary" href="/new">
            建立第一張命盤
          </Link>
        </div>
        <section className="card stack" aria-labelledby="restore-title">
          <h2 id="restore-title">已經有備份檔？</h2>
          <BackupControls canExport={false} />
        </section>
      </div>
    );
  }

  const sorted = [...profiles].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <div className="stack">
      <div className="row">
        <h1 style={{ marginInlineEnd: "auto", marginBlockEnd: 0 }}>我的命盤</h1>
        <Link className="button primary" href="/new">
          新增命盤
        </Link>
      </div>

      <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {sorted.map((p) => (
          <li key={p.id} className="card">
            <h2>
              <Link href={`/chart?id=${encodeURIComponent(p.id)}`}>{p.label}</Link>
            </h2>
            <p className="muted small">{birthLine(p)}</p>
            <div className="row">
              <Link className="button compact" href={`/chart?id=${encodeURIComponent(p.id)}`}>
                開啟
              </Link>
              <Link className="button compact" href={`/new?id=${encodeURIComponent(p.id)}`}>
                修改
              </Link>
              <button type="button" className="button compact danger" onClick={() => setPendingDelete(p)}>
                刪除
              </button>
            </div>
          </li>
        ))}
      </ul>

      <section className="card stack" aria-labelledby="backup-title">
        <h2 id="backup-title">備份</h2>
        <p className="muted small">
          命盤只存在這台裝置的瀏覽器裡。清除瀏覽資料或換裝置前，請先匯出備份檔。
        </p>
        <BackupControls canExport />
      </section>

      <Modal
        open={pendingDelete !== null}
        title="刪除這張命盤？"
        closedBy="closerequest"
        onClose={(value) => {
          if (value === "delete" && pendingDelete) deleteProfile(pendingDelete.id);
          setPendingDelete(null);
        }}
      >
        <p>
          「{pendingDelete?.label}」會從這台裝置上移除，無法復原。如果之後還想看，請先匯出備份。
        </p>
        <form method="dialog" className="row">
          <button className="button" value="cancel" ref={autofocusRef}>
            保留
          </button>
          <button className="button danger" value="delete">
            刪除
          </button>
        </form>
      </Modal>
    </div>
  );
}
