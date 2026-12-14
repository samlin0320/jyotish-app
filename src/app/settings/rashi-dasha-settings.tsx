// SPDX-License-Identifier: AGPL-3.0-only
// 設定頁的「星座運的細部算法」群組：Narayana、Sudasa、Lagna Kendradi、Drig、Chara 五種大運的排法選項。
// 欄位、選項文字與預設值都定義在 src/core/rashiDashaOptions.ts；這個元件只負責畫出來，
// 目前的值與寫回的方法由上層傳入（存在哪裡由上層決定）。
"use client";

import { RASHI_DASHA_IDS, RASHI_DASHA_NAMES, type RashiDashaId } from "@/core/rashiDasha";
import {
  DEFAULT_RASHI_DASHA_OPTIONS,
  RASHI_DASHA_OPTION_FIELDS,
  type RashiDashaOptionField,
  type RashiDashaOptions,
} from "@/core/rashiDashaOptions";

interface RashiDashaSettingsProps {
  value: RashiDashaOptions;
  onChange: (value: RashiDashaOptions) => void;
  /** 只列出某一種體系用得到的選項（命盤頁用）；不給則列出全部（設定頁用） */
  system?: RashiDashaId;
  /** 同一頁放兩份時用來區分各欄位的 id */
  idPrefix?: string;
}

/** 這一項在目前的選項下會影響哪些體系 */
function systemsOf(field: RashiDashaOptionField, options: RashiDashaOptions): RashiDashaId[] {
  return RASHI_DASHA_IDS.filter((id) => field.appliesTo(id, options));
}

function isDefault(options: RashiDashaOptions): boolean {
  return RASHI_DASHA_OPTION_FIELDS.every((field) => options[field.key] === DEFAULT_RASHI_DASHA_OPTIONS[field.key]);
}

export function RashiDashaSettings({ value, onChange, system, idPrefix = "rashi-dasha" }: RashiDashaSettingsProps) {
  const fields = RASHI_DASHA_OPTION_FIELDS.map((field) => ({ field, systems: systemsOf(field, value) })).filter(
    ({ systems }) => (system ? systems.includes(system) : systems.length > 0),
  );

  return (
    <>
      {fields.map(({ field, systems }) => {
        const id = `${idPrefix}-${field.key}`;
        const selected = Math.max(
          0,
          field.choices.findIndex((choice) => choice.value === value[field.key]),
        );
        const hinted = !system || Boolean(field.hint);
        return (
          <div className="field" key={field.key}>
            <label htmlFor={id}>{field.label}</label>
            {hinted ? (
              <span className="hint" id={`${id}-hint`}>
                {system ? "" : `用在 ${systems.map((s) => RASHI_DASHA_NAMES[s]).join("、")}。`}
                {field.hint ?? ""}
              </span>
            ) : null}
            <select
              id={id}
              aria-describedby={hinted ? `${id}-hint` : undefined}
              value={selected}
              onChange={(e) => onChange({ ...value, [field.key]: field.choices[Number(e.target.value)].value })}
            >
              {field.choices.map((choice, index) => (
                <option key={String(choice.value)} value={index}>
                  {choice.label}
                  {index === 0 ? "（預設）" : ""}
                </option>
              ))}
            </select>
          </div>
        );
      })}
      <div className="field">
        <button type="button" disabled={isDefault(value)} onClick={() => onChange({ ...DEFAULT_RASHI_DASHA_OPTIONS })}>
          星座運的選項全部改回預設
        </button>
      </div>
    </>
  );
}
