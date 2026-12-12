// SPDX-License-Identifier: AGPL-3.0-only
// 排盤設定：宮位制、交點種類、相位容許度、圓盤上的度數。改了就立刻套用並存在這台裝置上。
"use client";

import { ASPECTS, HOUSE_SYSTEMS, MAX_ORB } from "@/western/constants";
import { ASPECT_ANGLE, ASPECT_ZH, HOUSE_SYSTEM_ZH } from "@/western/names";
import { resetWesternPrefs, setWesternPrefs, type WesternPrefs } from "@/western/prefs";
import type { HouseSystemId } from "@/western/types";

export function SettingsForm({ prefs }: { prefs: WesternPrefs }) {
  return (
    <div className="stack">
      <div className="field">
        <span id="w-zodiac-label" style={{ fontWeight: 600 }}>
          黃道
        </span>
        <span aria-labelledby="w-zodiac-label">回歸黃道（Tropical）</span>
        <span className="hint">這一版只提供回歸黃道。恆星黃道的命盤請看印度占星的排盤。</span>
      </div>

      <div className="field">
        <label htmlFor="w-house-system">宮位制</label>
        <select
          id="w-house-system"
          value={prefs.houseSystem}
          onChange={(e) => setWesternPrefs({ houseSystem: e.target.value as HouseSystemId })}
        >
          {HOUSE_SYSTEMS.map((id) => (
            <option key={id} value={id}>
              {HOUSE_SYSTEM_ZH[id]}
            </option>
          ))}
        </select>
        <span className="hint">
          Placidus 與 Koch 在極圈內（緯度約 66.5° 以上）算不出來，遇到時會自動改用 Porphyry 並在盤面上方提醒。
        </span>
      </div>

      <fieldset className="field">
        <legend>月亮交點</legend>
        <div className="choices">
          <label>
            <input
              type="radio"
              name="w-node"
              checked={prefs.node === "mean"}
              onChange={() => setWesternPrefs({ node: "mean" })}
            />
            平均交點
          </label>
          <label>
            <input
              type="radio"
              name="w-node"
              checked={prefs.node === "true"}
              onChange={() => setWesternPrefs({ node: "true" })}
            />
            真實交點
          </label>
        </div>
        <span className="hint">兩者最多相差約 1.5 度。</span>
      </fieldset>

      <fieldset className="field">
        <legend>相位容許度（度）</legend>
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
                  if (Number.isFinite(v)) setWesternPrefs({ orbs: { ...prefs.orbs, [id]: v } });
                }}
              />
            </label>
          ))}
        </div>
        <span className="hint">差距在容許度以內（含剛好相等）就算成相位。可設定 0 到 {MAX_ORB} 度。</span>
      </fieldset>

      <div className="field">
        <label style={{ fontWeight: 400, display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
          <input
            type="checkbox"
            checked={prefs.showDegrees}
            onChange={(e) => setWesternPrefs({ showDegrees: e.target.checked })}
          />
          在圓盤的星體旁標出度數
        </label>
      </div>

      <div className="row">
        <form method="dialog">
          <button className="button primary">完成</button>
        </form>
        <button type="button" className="button" onClick={() => resetWesternPrefs()}>
          回復預設值
        </button>
      </div>
    </div>
  );
}
