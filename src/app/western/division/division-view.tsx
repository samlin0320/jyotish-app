// SPDX-License-Identifier: AGPL-3.0-only
// 分盤：把每個星座切成 N 等分，從該星座本身開始往下數。
// 愛占星的盤種列上有 12 分盤與 13 分盤兩個分頁，這一頁用查詢參數 n 區分，份數也可以自己改。
"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { KindPage, type KindComputation, type KindPageProps } from "@/components/western/kinds/KindPage";
import {
  MAX_DIVISION_PARTS,
  MIN_DIVISION_PARTS,
  computeDivisionChart,
  sanitizeDivisionParts,
} from "@/western/kinds/division";

type ComputeContext = Parameters<KindPageProps["compute"]>[0];

export function DivisionView() {
  const params = useSearchParams();
  const [parts, setParts] = useState(() => sanitizeDivisionParts(params.get("n")));

  const compute = useCallback(
    ({ natal, settings }: ComputeContext): KindComputation => ({
      chart: computeDivisionChart(natal, parts, settings.orbs),
      summary: (
        <>
          每個星座切成 {parts} 份，每份 {(30 / parts).toFixed(4)} 度；星座內的度數因此放大了 {parts} 倍。
          宮頭沿用本命盤，所以分盤的上升不一定落在第一宮。
        </>
      ),
    }),
    [parts],
  );

  const extraControls = useCallback(
    () => (
      <span className="k-parts">
        <label htmlFor="division-parts">份數</label>
        <input
          id="division-parts"
          type="number"
          min={MIN_DIVISION_PARTS}
          max={MAX_DIVISION_PARTS}
          value={parts}
          onChange={(e) => setParts(sanitizeDivisionParts(e.target.value))}
        />
        <button type="button" className="button compact" aria-pressed={parts === 12} onClick={() => setParts(12)}>
          12
        </button>
        <button type="button" className="button compact" aria-pressed={parts === 13} onClick={() => setParts(13)}>
          13
        </button>
      </span>
    ),
    [parts],
  );

  return (
    <KindPage
      kind={parts === 13 ? "division13" : "division12"}
      title={`${parts} 分盤`}
      needs={{ dual: true }}
      intro={
        <>
          分盤把每個星座等分成 N 份，第一份對應該星座本身，第二份對應下一個星座，依序數下去——
          和印度占星的十二分盤同一個規則，只是這裡算的是回歸黃經。份數可以自己改，1 份時就等於本命盤。
        </>
      }
      extraControls={extraControls}
      compute={compute}
    />
  );
}
