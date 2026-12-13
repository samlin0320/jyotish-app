// SPDX-License-Identifier: AGPL-3.0-only
// 設定頁的「日月升落與特殊點演算法」群組：日出日落的定義、特殊上升點起算的太陽、
// 分盤裡 Varnada 的計算基準、六個分段虛星各取時段的哪個時刻、組合點裡代入 Gulika 或 Mandi。
// 這幾項影響命盤頁的「虛星」與「特殊點」兩個分頁；計算規則見 src/core/jyotish/specialChart.ts。
"use client";

import { KALA_UPAGRAHAS, kalaMomentOf, type KalaUpagrahaKey, type PartMoment } from "@/core/jyotish/upagraha";
import { DEFAULT_PREFS, setPrefs, usePrefs } from "@/lib/storage";

function SelectField<T extends string>({
  id,
  label,
  hint,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint ? <span className="hint">{hint}</span> : null}
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

function Choice<T extends string>({
  legend,
  hint,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  hint?: string;
  name: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      {hint ? <span className="hint">{hint}</span> : null}
      <div className="choices">
        {options.map(([v, text]) => (
          <label key={v}>
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type SunRef = "sunrise" | "birth";

const SUN_REF_OPTIONS = [
  ["sunrise", "日出時的太陽（預設）"],
  ["birth", "出生時的太陽"],
] as const;

const MOMENT_LABEL: Record<PartMoment, string> = { start: "時段的起點", middle: "時段的中點", end: "時段的終點" };

const KALA_FIELDS: { key: KalaUpagrahaKey; name: string; hint?: string }[] = [
  { key: "kaala", name: "Kaala", hint: "太陽的時段。" },
  { key: "mrityu", name: "Mrityu", hint: "火星的時段。" },
  { key: "arthaPraharaka", name: "Artha Praharaka", hint: "水星的時段。" },
  { key: "yamaGhantaka", name: "Yama Ghantaka", hint: "木星的時段。" },
  { key: "gulika", name: "Gulika", hint: "土星的時段。Brihat Parashara Hora Shastra 的寫法是時段開始時升起的度數。" },
  { key: "mandi", name: "Mandi", hint: "同樣是土星的時段；和 Gulika 取同一個時刻時，兩者的位置相同。" },
];

/** 設定頁的一個可收合群組；直接放進設定頁即可，不需要傳入任何屬性 */
export function SpecialSettings() {
  const prefs = usePrefs() ?? DEFAULT_PREFS;
  const defaultMoment = (key: KalaUpagrahaKey) => KALA_UPAGRAHAS.find((def) => def.key === key)!.moment;

  return (
    <details className="settings-group">
      <summary>日月升落與特殊點演算法</summary>
      <div className="stack">
        <p className="muted small">
          影響命盤頁的「虛星」與「特殊點」兩個分頁，以及盤面上標示的特殊點。日出日落的定義和行星用視位置或真位置是分開的設定。
        </p>
        <Choice<"center" | "limb">
          legend="日出日落以太陽的哪個部位為準"
          hint="日輪中心在地平線上是印度曆書的慣例；改用上緣，日出大約早 1 分鐘、日落晚 1 分鐘。"
          name="sunriseMode"
          value={prefs.sunriseMode}
          options={[
            ["center", "日輪中心（預設）"],
            ["limb", "日輪上緣"],
          ]}
          onChange={(sunriseMode) => setPrefs({ sunriseMode })}
        />
        <Choice<"off" | "on">
          legend="日出日落計入大氣折射"
          hint="大氣折射讓太陽看起來比實際位置高，計入之後日出大約早 2 分半鐘、日落晚 2 分半鐘（以氣壓 1013.25 hPa、氣溫 20 °C 計）。"
          name="sunriseRefraction"
          value={prefs.sunriseRefraction ? "on" : "off"}
          options={[
            ["off", "不計入（預設）"],
            ["on", "計入"],
          ]}
          onChange={(v) => setPrefs({ sunriseRefraction: v === "on" })}
        />
        <Choice<SunRef>
          legend="Bhava、Hora、Ghati、Vighati Lagna 起算的太陽"
          hint="這幾個上升點從太陽的黃經出發，依日出後經過的時間往前推。太陽一天大約走 1°，所以兩種做法最多差 1° 左右。"
          name="lagnaSunRef"
          value={prefs.lagnaSunRef}
          options={SUN_REF_OPTIONS}
          onChange={(lagnaSunRef) => setPrefs({ lagnaSunRef })}
        />
        <Choice<SunRef>
          legend="Pranapada 起算的太陽"
          hint="固定星座加 240°、變動星座加 120° 的修正，看的也是這裡選的太陽所在的星座。"
          name="pranapadaSunRef"
          value={prefs.pranapadaSunRef}
          options={SUN_REF_OPTIONS}
          onChange={(pranapadaSunRef) => setPrefs({ pranapadaSunRef })}
        />
        <Choice<"current" | "natal">
          legend="Varnada 計算基準"
          hint="只影響「特殊點」分頁看分盤（D2 以上）時的 V1 到 V12：前者用那張分盤自己的上升星座與 Hora Lagna 星座重算，後者把本命 D1 算好的 Varnada 和其他點一樣換到分盤。在本命 D1 上兩者相同；月亮盤與 Bhava 盤用的也是 D1 的位置，同樣沒有差別。"
          name="varnadaBasis"
          value={prefs.varnadaBasis}
          options={[
            ["current", "當前盤的上升與 Hora Lagna（預設）"],
            ["natal", "本命 D1 的 Varnada 投影"],
          ]}
          onChange={(varnadaBasis) => setPrefs({ varnadaBasis })}
        />
        <p className="muted small">
          下面六個虛星各自對應白天或夜晚八個時段裡的一段，位置是那一段某個時刻在出生地升起的上升點。取起點、中點或終點各派不同；相鄰兩個時刻的上升點通常差
          10 度上下。
        </p>
        {KALA_FIELDS.map(({ key, name, hint }) => (
          <SelectField<PartMoment>
            key={key}
            id={`kalaMoment-${key}`}
            label={`${name} 取時段的哪個時刻`}
            hint={hint}
            value={kalaMomentOf(key, prefs.kalaMoments)}
            options={(["start", "middle", "end"] as const).map(
              (m) => [m, MOMENT_LABEL[m] + (m === defaultMoment(key) ? "（預設）" : "")] as const,
            )}
            onChange={(moment) => setPrefs({ kalaMoments: { ...prefs.kalaMoments, [key]: moment } })}
          />
        ))}
        <Choice<"gulika" | "mandi">
          legend="組合點（Sphuta）裡代入 Gulika 或 Mandi"
          hint="影響 Prana、Deha、Mrityu、Sookshma Tri、Tri、Chatus、Pancha 七個 Sphuta。代入的數值就是「虛星」分頁上那一個，所以也跟著上面的時刻設定走。"
          name="comboPoint"
          value={prefs.comboPoint}
          options={[
            ["gulika", "Gulika（預設）"],
            ["mandi", "Mandi"],
          ]}
          onChange={(comboPoint) => setPrefs({ comboPoint })}
        />
      </div>
    </details>
  );
}
