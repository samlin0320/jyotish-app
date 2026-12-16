// SPDX-License-Identifier: AGPL-3.0-only
// 盤種切換列：十五個分頁，和參考站公開版面同一個順序。
// 目前這一頁的分頁不做成連結，其餘都是連到該盤種的頁面。
"use client";

import Link from "next/link";
import { CHART_KINDS, chartKindHref, type ChartKindId } from "@/western/kinds/registry";
import "./kinds.css";

interface KindTabsProps {
  /** 目前這一頁是哪一個盤種；不屬於任何盤種的頁面傳 null，整列都是連結 */
  current: ChartKindId | null;
  profileId: string;
}

export function KindTabs({ current, profileId }: KindTabsProps) {
  return (
    <nav className="k-tabs" aria-label="盤種">
      <ul>
        {CHART_KINDS.map((kind) => (
          <li key={kind.id}>
            {kind.id === current ? (
              <span className="k-tab is-current" aria-current="page">
                {kind.label}
              </span>
            ) : (
              <Link className="k-tab" href={chartKindHref(kind, profileId)} title={kind.hint}>
                {kind.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
