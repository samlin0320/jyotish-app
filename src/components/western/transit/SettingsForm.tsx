// SPDX-License-Identifier: AGPL-3.0-only
// 行運設定：相位容許度、事件清單的期間與納入的星體、圓盤上的度數。
// 改了就立刻套用並存在這台裝置上（鍵 western.transit.v1），不會動到本命盤的設定。
"use client";

import { ASPECTS, MAX_ORB } from "@/western/constants";
import { ASPECT_ANGLE, ASPECT_ZH } from "@/western/names";
import {
  DEFAULT_TRANSIT_ORBS,
  MAX_TRANSIT_MONTHS,
  type TransitPrefs,
} from "@/western/transits";
import { resetTransitPrefs, setTransitPrefs } from "./prefs";

export function TransitSettingsForm({ prefs }: { prefs: TransitPrefs }) {
  return (
    <div className="stack">
      <fieldset className="field">
        <legend>相位容許度（度）</legend>
        <span className="hint">
          行運的容許度比本命小得多：差一度就差好幾天。預設是合相、對分相、三分相、四分相各 2°，六分相 1.5°。
          這裡的設定只影響行運與推運，本命盤的容許度另外設定。
        </span>
        <div className="w-orb-grid">
          {ASPECTS.map(({ id }) => (
            <label key={id} className="w-orb-field">
              <span>
                {ASPECT_ZH[id]} {ASPECT_ANGLE[id]}°
              </span>
              <input
                type="number"
                min={0}
                max={MAX_ORB}
                step={0.5}
                value={prefs.orbs[id]}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setTransitPrefs({ orbs: { ...prefs.orbs, [id]: v } });
                }}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>重要行運的期間</legend>
        <span className="hint">以指定時刻為中心，往前與往後各看幾個月（1 到 {MAX_TRANSIT_MONTHS} 個月）。</span>
        <div className="w-orb-grid">
          <label className="w-orb-field">
            <span>往前（月）</span>
            <input
              type="number"
              min={1}
              max={MAX_TRANSIT_MONTHS}
              step={1}
              value={prefs.monthsBefore}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) setTransitPrefs({ monthsBefore: v });
              }}
            />
          </label>
          <label className="w-orb-field">
            <span>往後（月）</span>
            <input
              type="number"
              min={1}
              max={MAX_TRANSIT_MONTHS}
              step={1}
              value={prefs.monthsAfter}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) setTransitPrefs({ monthsAfter: v });
              }}
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>重要行運納入的星體</legend>
        <span className="hint">
          預設只看火星到冥王星與北交點。太陽、水星、金星一年就把所有相位走過一輪，月亮一個月走完一輪，納入後清單會很長，計算也會變慢。
        </span>
        <div className="choices">
          <label>
            <input
              type="checkbox"
              checked={prefs.includeFast}
              onChange={(e) => setTransitPrefs({ includeFast: e.target.checked })}
            />
            <span>納入太陽、水星、金星</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={prefs.includeMoon}
              onChange={(e) => setTransitPrefs({ includeMoon: e.target.checked })}
            />
            <span>納入月亮</span>
          </label>
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>圓盤</legend>
        <div className="choices">
          <label>
            <input
              type="checkbox"
              checked={prefs.showDegrees}
              onChange={(e) => setTransitPrefs({ showDegrees: e.target.checked })}
            />
            <span>在星體旁標出星座內的整數度數</span>
          </label>
        </div>
      </fieldset>

      <div className="row">
        <button type="button" className="button" onClick={() => resetTransitPrefs()}>
          回復預設值
        </button>
        <span className="muted small">
          預設容許度：合相 {DEFAULT_TRANSIT_ORBS.conjunction}°、六分相 {DEFAULT_TRANSIT_ORBS.sextile}°。
        </span>
      </div>
    </div>
  );
}
