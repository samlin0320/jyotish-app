// SPDX-License-Identifier: AGPL-3.0-only
// 返照設定：返照地點（沿用本命地點或自訂現居地）與返照對本命的相位容許度。
// 改了就立刻套用並存在這台裝置上；座標與時區不會離開這台裝置。
"use client";

import { useId, useState } from "react";
import tzlookup from "tz-lookup";
import { isValidTimeZone } from "@/core/time";
import { formatCoordinate } from "@/lib/format";
import { ASPECTS, MAX_ORB } from "@/western/constants";
import { ASPECT_ANGLE, ASPECT_ZH } from "@/western/names";
import { DEFAULT_RETURN_ORBS, type ReturnPlace } from "@/western/returns";
import { resetReturnPrefs, setReturnPrefs, type ReturnPrefs } from "./prefs";

const ZONES: string[] = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];

function lookupZone(latitude: number, longitude: number): string | null {
  try {
    return tzlookup(latitude, longitude);
  } catch {
    return null;
  }
}

export function ReturnSettingsForm({
  prefs,
  natalPlace,
  natalPlaceName,
}: {
  prefs: ReturnPrefs;
  natalPlace: ReturnPlace;
  natalPlaceName: string;
}) {
  const uid = useId();
  const [custom, setCustom] = useState(prefs.place !== null);
  const [name, setName] = useState(prefs.place?.name ?? "");
  const [latitude, setLatitude] = useState(String(prefs.place?.latitude ?? natalPlace.latitude));
  const [longitude, setLongitude] = useState(String(prefs.place?.longitude ?? natalPlace.longitude));
  const [zoneOverride, setZoneOverride] = useState("");

  const lat = Number(latitude);
  const lon = Number(longitude);
  const coordsOk =
    latitude.trim() !== "" &&
    longitude.trim() !== "" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180;
  const autoZone = coordsOk ? lookupZone(lat, lon) : null;
  const tzId = zoneOverride || autoZone || "";
  const zoneOptions = tzId && !ZONES.includes(tzId) ? [tzId, ...ZONES] : ZONES;

  /** 欄位合法時才套用；不合法就先留在畫面上，不動已經存好的設定 */
  const apply = (next: { name?: string; latitude?: string; longitude?: string; zone?: string }) => {
    const n = next.name ?? name;
    const la = Number(next.latitude ?? latitude);
    const lo = Number(next.longitude ?? longitude);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return;
    const zone = next.zone ?? zoneOverride ?? "";
    const resolved = zone || lookupZone(la, lo) || "";
    if (!resolved || !isValidTimeZone(resolved)) return;
    setReturnPrefs({ place: { name: n.trim(), tzId: resolved, latitude: la, longitude: lo } });
  };

  return (
    <div className="stack">
      <fieldset className="field">
        <legend>返照地點</legend>
        <div className="choices">
          <label>
            <input
              type="radio"
              name={`${uid}-place`}
              checked={!custom}
              onChange={() => {
                setCustom(false);
                setReturnPrefs({ place: null });
              }}
            />
            沿用本命地點
          </label>
          <label>
            <input
              type="radio"
              name={`${uid}-place`}
              checked={custom}
              onChange={() => {
                setCustom(true);
                apply({});
              }}
            />
            自訂地點（現居地）
          </label>
        </div>
        <span className="hint">
          本命地點：{natalPlaceName || formatCoordinate(natalPlace.latitude, natalPlace.longitude)}　{natalPlace.tzId}
          。換地點只會改宮位與上升、天頂，行星的黃道經度完全不變。
        </span>
      </fieldset>

      {custom ? (
        <div className="stack wr-place-fields">
          <div className="field">
            <label htmlFor={`${uid}-name`}>地名（選填）</label>
            <input
              id={`${uid}-name`}
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                apply({ name: e.target.value });
              }}
            />
          </div>
          <div className="wr-coord-row">
            <div className="field">
              <label htmlFor={`${uid}-lat`}>緯度（北緯為正）</label>
              <input
                id={`${uid}-lat`}
                type="number"
                inputMode="decimal"
                step="0.0001"
                min={-90}
                max={90}
                value={latitude}
                onChange={(e) => {
                  setLatitude(e.target.value);
                  setZoneOverride("");
                  apply({ latitude: e.target.value, zone: "" });
                }}
              />
            </div>
            <div className="field">
              <label htmlFor={`${uid}-lon`}>經度（東經為正）</label>
              <input
                id={`${uid}-lon`}
                type="number"
                inputMode="decimal"
                step="0.0001"
                min={-180}
                max={180}
                value={longitude}
                onChange={(e) => {
                  setLongitude(e.target.value);
                  setZoneOverride("");
                  apply({ longitude: e.target.value, zone: "" });
                }}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-zone`}>時區</label>
            <select
              id={`${uid}-zone`}
              value={tzId}
              onChange={(e) => {
                setZoneOverride(e.target.value);
                apply({ zone: e.target.value });
              }}
            >
              {tzId === "" ? <option value="">請先填座標</option> : null}
              {zoneOptions.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            <span className="hint">
              座標填好後會自動帶出時區（{autoZone ?? "尚未判定"}），需要時可以自己改。時區只影響顯示出來的當地時間，不影響宮位。
            </span>
          </div>
          {!coordsOk ? <p className="error-msg">緯度要在 −90 到 90 之間，經度要在 −180 到 180 之間。</p> : null}
        </div>
      ) : null}

      <fieldset className="field">
        <legend>返照對本命的相位容許度（度）</legend>
        <div className="w-orb-grid">
          {ASPECTS.map(({ id }) => (
            <label key={id} className="w-orb-field">
              <span>
                {ASPECT_ZH[id]} {ASPECT_ANGLE[id]}°
              </span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={MAX_ORB}
                step={0.5}
                value={prefs.orbs[id]}
                onChange={(e) => {
                  const v = e.target.valueAsNumber;
                  if (Number.isFinite(v)) setReturnPrefs({ orbs: { ...prefs.orbs, [id]: v } });
                }}
              />
            </label>
          ))}
        </div>
        <span className="hint">
          跨盤比對用的容許度比本命盤小一些（預設合相 {DEFAULT_RETURN_ORBS.conjunction}°、對分相{" "}
          {DEFAULT_RETURN_ORBS.opposition}°、三分相與四分相 {DEFAULT_RETURN_ORBS.trine}°、六分相{" "}
          {DEFAULT_RETURN_ORBS.sextile}°），這是行運與返照常見的做法：容許度放寬之後，盤上幾乎每個點都會有相位，反而看不出重點。
          返照盤自己盤內的相位沿用本命盤的排盤設定。
        </span>
      </fieldset>

      <div className="row">
        <button
          type="button"
          className="button compact"
          onClick={() => {
            resetReturnPrefs();
            setCustom(false);
            setName("");
            setLatitude(String(natalPlace.latitude));
            setLongitude(String(natalPlace.longitude));
            setZoneOverride("");
          }}
        >
          恢復預設值
        </button>
      </div>
    </div>
  );
}
