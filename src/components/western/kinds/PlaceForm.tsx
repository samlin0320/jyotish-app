// SPDX-License-Identifier: AGPL-3.0-only
// 天象盤與重置盤的觀測地點：經度、緯度、時區。
// 預設沿用這張命盤的出生地，改過之後存在 western.kinds.v1，不會動到命盤檔案。
"use client";

import { useId, useState } from "react";
import { isValidTimeZone } from "@/core/time";
import { formatCoordinate } from "@/lib/format";
import type { ChartPlace } from "@/western/kinds/place";

function numberOrNull(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

export function PlaceForm({
  place,
  birthPlaceName,
  isCustom,
  onChange,
  onReset,
  label,
}: {
  place: ChartPlace;
  birthPlaceName: string;
  isCustom: boolean;
  onChange: (place: ChartPlace) => void;
  onReset: () => void;
  /** 「天象地點」或「重置地點」 */
  label: string;
}) {
  // 外面換了地點（例如按「回到出生地」）就用 key 重建輸入框，不必在 effect 裡回寫狀態。
  const fieldsKey = `${place.latitude}|${place.longitude}|${place.tzId}`;

  return (
    <div className="k-place">
      <div className="k-place-row">
        <strong>{label}</strong>
        <span className="muted small">
          {isCustom ? "自訂地點" : `出生地${birthPlaceName ? `：${birthPlaceName}` : ""}`}
          　{formatCoordinate(place.latitude, place.longitude)}
        </span>
        {isCustom ? (
          <button type="button" className="button compact" onClick={onReset}>
            回到出生地
          </button>
        ) : null}
      </div>
      <PlaceFields key={fieldsKey} place={place} onChange={onChange} />
    </div>
  );
}

/** 三個輸入框與「套用」。key 一換就重建，所以初始值永遠跟著目前的地點。 */
function PlaceFields({ place, onChange }: { place: ChartPlace; onChange: (place: ChartPlace) => void }) {
  const id = useId();
  const [latText, setLatText] = useState(String(place.latitude));
  const [lonText, setLonText] = useState(String(place.longitude));
  const [tzText, setTzText] = useState(place.tzId);

  const latValue = numberOrNull(latText);
  const lonValue = numberOrNull(lonText);
  const latBad = latValue === null || latValue < -90 || latValue > 90;
  const lonBad = lonValue === null || lonValue < -180 || lonValue > 180;
  const tzBad = !isValidTimeZone(tzText);
  const anyBad = latBad || lonBad || tzBad;

  const commit = () => {
    if (anyBad) return;
    onChange({ latitude: latValue, longitude: lonValue, tzId: tzText, name: place.name });
  };

  return (
    <>
      <div className="k-place-fields">
        <span className="k-field">
          <label htmlFor={`${id}-lat`}>緯度</label>
          <input
            id={`${id}-lat`}
            inputMode="decimal"
            value={latText}
            aria-invalid={latBad}
            onChange={(e) => setLatText(e.target.value)}
            onBlur={commit}
          />
        </span>
        <span className="k-field">
          <label htmlFor={`${id}-lon`}>經度</label>
          <input
            id={`${id}-lon`}
            inputMode="decimal"
            value={lonText}
            aria-invalid={lonBad}
            onChange={(e) => setLonText(e.target.value)}
            onBlur={commit}
          />
        </span>
        <span className="k-field">
          <label htmlFor={`${id}-tz`}>時區</label>
          <input
            id={`${id}-tz`}
            value={tzText}
            aria-invalid={tzBad}
            onChange={(e) => setTzText(e.target.value)}
            onBlur={commit}
          />
        </span>
        <button type="button" className="button compact" disabled={anyBad} onClick={commit}>
          套用
        </button>
      </div>
      <p className="muted small">
        北緯與東經為正，南緯與西經為負（例如倫敦是 51.5 / −0.13）。時區用 IANA 名稱，例如 Asia/Taipei。
        {anyBad ? <span className="k-bad">　輸入的值還不是有效的地點。</span> : null}
      </p>
    </>
  );
}
