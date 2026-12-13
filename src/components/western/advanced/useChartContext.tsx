// SPDX-License-Identifier: AGPL-3.0-only
// 進階盤種頁面共用的前置作業：從網址的 id 取出本機命盤、載入星曆、取得排盤設定。
// 六個進階頁面都要做同一件事，集中在這裡，各頁只處理自己的內容。
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useProfiles, type Profile } from "@/lib/storage";
import type { WesternEphemeris } from "@/western/ephemeris";
import { loadWesternEphemeris } from "@/western/ephemerisClient";
import { settingsFromPrefs, useWesternPrefs } from "@/western/prefs";
import type { WesternSettings } from "@/western/types";

export type ChartContext =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error"; message: string; retry: () => void }
  | { status: "ready"; profile: Profile; settings: WesternSettings; eph: WesternEphemeris };

/** 一分鐘的毫秒數。時刻一律對齊到整分鐘，避免 formatOffset 印出「UTC+7:60」 */
const MINUTE_MS = 60_000;

/** 現在的時刻，對齊到整分鐘 */
export function nowToMinute(): number {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

export function useChartContext(): ChartContext {
  const params = useSearchParams();
  const profiles = useProfiles();
  const prefs = useWesternPrefs();
  const id = params.get("id");

  const [eph, setEph] = useState<WesternEphemeris | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadWesternEphemeris()
      .then((loaded) => {
        if (!cancelled) setEph(loaded);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (error !== null) {
    return {
      status: "error",
      message: error,
      retry: () => {
        setError(null);
        setAttempt((n) => n + 1);
      },
    };
  }
  if (profiles === null || prefs === null) return { status: "loading" };
  const profile = profiles.find((p) => p.id === id) ?? null;
  if (!profile) return { status: "missing" };
  if (!eph) return { status: "loading" };
  return { status: "ready", profile, settings: settingsFromPrefs(prefs), eph };
}

/** 還沒準備好時要顯示的內容。status 為 ready 時回傳 null */
export function ChartContextNotice({ context }: { context: ChartContext }): ReactNode {
  if (context.status === "ready") return null;
  if (context.status === "loading") {
    return (
      <p className="muted" role="status">
        讀取中…
      </p>
    );
  }
  if (context.status === "missing") {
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
  return (
    <div className="stack">
      <p className="error-box">載入星曆時發生錯誤：{context.message}</p>
      <button type="button" className="button" onClick={context.retry}>
        再試一次
      </button>
    </div>
  );
}
