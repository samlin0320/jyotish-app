// SPDX-License-Identifier: AGPL-3.0-only
// 設定頁：歲差選「自訂」時輸入要扣掉的度數。
"use client";

import { useId, useState } from "react";
import { CUSTOM_AYANAMSA_MAX, CUSTOM_AYANAMSA_MIN, validCustomAyanamsa } from "@/core/ownAyanamsa";
import { formatDms } from "@/lib/format";

export function CustomAyanamsaField({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  // 輸入中的文字；合法才會存進設定
  const [draft, setDraft] = useState<{ base: number; text: string }>({ base: value, text: String(value) });
  const text = draft.base === value ? draft.text : String(value);
  const parsed = text.trim() === "" ? Number.NaN : Number(text);
  const invalid = !validCustomAyanamsa(parsed);
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="field">
      <label htmlFor={id}>自訂歲差（度）</label>
      <span className="hint">
        以這個度數當作平均歲差；實際從回歸黃經扣掉的量是它加上當時的章動（最多約 18 角秒）。可以輸入小數，例如 23.85；0 等於不扣歲差。目前是 {formatDms(value)}。
      </span>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step="0.0001"
        min={CUSTOM_AYANAMSA_MIN}
        max={CUSTOM_AYANAMSA_MAX}
        value={text}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(e) => {
          const next = e.target.value;
          const n = next.trim() === "" ? Number.NaN : Number(next);
          if (validCustomAyanamsa(n)) {
            setDraft({ base: n, text: next });
            onChange(n);
          } else {
            setDraft({ base: value, text: next });
          }
        }}
      />
      {invalid ? (
        <p id={errorId} className="error-box small" role="alert" style={{ margin: 0 }}>
          請輸入 {CUSTOM_AYANAMSA_MIN} 到 {CUSTOM_AYANAMSA_MAX} 之間的數字。命盤先沿用上一個合法的數值（{formatDms(value)}）。
        </p>
      ) : null}
    </div>
  );
}
