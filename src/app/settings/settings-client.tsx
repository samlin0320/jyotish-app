// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useState } from "react";
import { BackupControls } from "@/components/BackupControls";
import { Modal, autofocusRef } from "@/components/Modal";
import { BHAVA_SYSTEMS, type BhavaAnchor, type BhavaSystem } from "@/core/bhava";
import { DASHA_START_POINTS, DASHA_SYSTEMS } from "@/core/dashaSystems";
import { AYANAMSA_IDS, type AyanamsaId, type GrahaId, type NodeType, type PositionMode, type ZodiacMode } from "@/core/types";
import { VARGA_INFO, VARGA_NUMBERS } from "@/core/varga";
import { NADIAMSA_NAMINGS } from "@/core/nadiamsaNames";
import { isVargaMethod, vargaMethodsOf } from "@/core/vargaMethods";
import { DASHA_START_LABEL, validDashaStart, validDashaSystem } from "@/lib/dashaView";
import { BHAVA_ANCHOR_LABEL, BHAVA_REF_OPTIONS, BHAVA_SYSTEM_LABEL } from "@/lib/settingsOptions";
import { CustomAyanamsaField } from "./custom-ayanamsa";
import { RashiDashaSettings } from "./rashi-dasha-settings";
import { SpecialSettings } from "./special-settings";
import { AYANAMSA_LABEL } from "@/lib/names";
import {
  clearAllLocalData,
  setPrefs,
  usePrefs,
  useProfiles,
  type ChartStyle,
  type TermDisplay,
  type Theme,
} from "@/lib/storage";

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
  value: T | null;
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

export function SettingsClient() {
  const prefs = usePrefs();
  const profiles = useProfiles();
  const [confirmClear, setConfirmClear] = useState(false);
  const [cleared, setCleared] = useState(false);

  if (prefs === null || profiles === null) return <p className="muted">讀取中…</p>;

  return (
    <div className="stack">
      <h1>設定</h1>
      <p className="muted small">設定只存在這台裝置的瀏覽器裡，變更後立刻生效。</p>

      <section className="card stack" aria-labelledby="display-title">
        <h2 id="display-title">顯示</h2>
        <Choice<ChartStyle>
          legend="盤式"
          hint="三種盤式畫的是同一張命盤，只是排列方式不同。"
          name="chartStyle"
          value={prefs.chartStyle}
          options={[
            ["north", "北印（宮位固定）"],
            ["south", "南印（星座固定，順時針）"],
            ["east", "東印（星座固定，逆時針）"],
          ]}
          onChange={(chartStyle) => setPrefs({ chartStyle })}
        />
        <Choice<TermDisplay>
          legend="盤面上的星怎麼標示"
          name="termDisplay"
          value={prefs.termDisplay}
          options={[
            ["abbr", "英文縮寫（Su、Mo、Ma…，預設）"],
            ["glyph", "占星符號（☉、☽、♂…）"],
            ["zh", "中文單字（日、月、火…）"],
          ]}
          onChange={(termDisplay) => setPrefs({ termDisplay })}
        />
        <Choice<Theme>
          legend="外觀"
          name="theme"
          value={prefs.theme}
          options={[
            ["dark", "深色（預設）"],
            ["light", "淺色"],
            ["system", "跟隨裝置"],
          ]}
          onChange={(theme) => setPrefs({ theme })}
        />
        <Choice<"on" | "off">
          legend="星盤行星度數"
          hint="在主盤每顆星旁邊標出度數。"
          name="chartDegrees"
          value={prefs.chartDegrees ? "on" : "off"}
          options={[
            ["on", "顯示（預設）"],
            ["off", "不顯示"],
          ]}
          onChange={(v) => setPrefs({ chartDegrees: v === "on" })}
        />
        <Choice<"on" | "off">
          legend="行星角標"
          hint="在主盤每顆星旁邊標出 Jaimini 指標星（Ak、Amk…）。"
          name="chartKarakas"
          value={prefs.chartKarakas ? "on" : "off"}
          options={[
            ["on", "顯示（預設）"],
            ["off", "不顯示"],
          ]}
          onChange={(v) => setPrefs({ chartKarakas: v === "on" })}
        />
        <Choice<"on" | "off">
          legend="輔助盤"
          hint="主盤旁邊的兩張小盤（預設是 D9 與月亮盤）。"
          name="auxCharts"
          value={prefs.auxCharts ? "on" : "off"}
          options={[
            ["on", "顯示（預設）"],
            ["off", "不顯示"],
          ]}
          onChange={(v) => setPrefs({ auxCharts: v === "on" })}
        />
        <Choice<"sign" | "house">
          legend="宮內數字的意思"
          hint="盤上每一格的數字可以是星座序號（1 = 牡羊），或是宮位（1 = 第一宮）。選宮位時，星座改用符號標在原本數字的位置。"
          name="houseNumbers"
          value={prefs.houseNumbers}
          options={[
            ["sign", "代表星座（預設）"],
            ["house", "代表宮位"],
          ]}
          onChange={(houseNumbers) => setPrefs({ houseNumbers })}
        />
        <Choice<"on" | "off">
          legend="顯示 AL 及部分特殊點、虛星"
          hint="在主盤標出 AL、UL、HL、GL、SL、IL、Gulika（gl）、Maandi（mn）。"
          name="showSpecialPoints"
          value={prefs.showSpecialPoints ? "on" : "off"}
          options={[
            ["off", "不顯示（預設）"],
            ["on", "顯示"],
          ]}
          onChange={(v) => setPrefs({ showSpecialPoints: v === "on" })}
        />
        <Choice<"on" | "off">
          legend="顯示天海冥"
          hint="在盤面與行星表加上天王星、海王星、冥王星。傳統 Jyotish 不用這三顆星，它們沒有指標星，也不參與大運與 Yoga。"
          name="showOuterPlanets"
          value={prefs.showOuterPlanets ? "on" : "off"}
          options={[
            ["off", "不顯示（預設）"],
            ["on", "顯示"],
          ]}
          onChange={(v) => setPrefs({ showOuterPlanets: v === "on" })}
        />
        <Choice<"table" | "tree">
          legend="大運顯示樣式"
          name="dashaStyle"
          value={prefs.dashaStyle}
          options={[
            ["table", "固定兩層表格（預設）"],
            ["tree", "可逐層展開的樹狀列表"],
          ]}
          onChange={(dashaStyle) => setPrefs({ dashaStyle })}
        />
        <Choice<"on" | "off">
          legend="大運顯示星宿關係"
          hint="在每個運主旁邊標出它和月亮星宿的關係：命、榮、衰、安、危、成、壞、友、親（Navatara）。"
          name="dashaTara"
          value={prefs.dashaTara ? "on" : "off"}
          options={[
            ["off", "不顯示（預設）"],
            ["on", "顯示"],
          ]}
          onChange={(v) => setPrefs({ dashaTara: v === "on" })}
        />
        <Choice<"on" | "off">
          legend="星座底色"
          hint="依火、土、風、水四種元素，替盤面上每個星座上一層淺色。"
          name="elementTint"
          value={prefs.elementTint ? "on" : "off"}
          options={[
            ["on", "上色（預設）"],
            ["off", "不上色"],
          ]}
          onChange={(v) => setPrefs({ elementTint: v === "on" })}
        />
      </section>

      <section className="card stack" aria-labelledby="calc-title">
        <h2 id="calc-title">計算</h2>
        <div className="field">
          <label htmlFor="ayanamsa">歲差（Ayanamsa）</label>
          <span className="hint">
            恆星黃道與回歸黃道的差。換一種歲差，所有星的度數會一起平移，星座、星宿與大運都可能跟著變。變更後所有命盤會重新計算。
          </span>
          <select id="ayanamsa" value={prefs.ayanamsa} onChange={(e) => setPrefs({ ayanamsa: e.target.value as AyanamsaId })}>
            {AYANAMSA_IDS.map((id) => (
              <option key={id} value={id}>
                {AYANAMSA_LABEL[id]}
                {id === "lahiri" ? "（預設）" : ""}
              </option>
            ))}
          </select>
        </div>
        {prefs.ayanamsa === "custom" ? (
          <CustomAyanamsaField value={prefs.customAyanamsa} onChange={(customAyanamsa) => setPrefs({ customAyanamsa })} />
        ) : null}
        {prefs.ayanamsa === "sss" ? (
          <p className="muted small" style={{ margin: 0 }}>
            Sri Surya Siddhanta（SSS）：每年增加 54 角秒的直線，零點在西元 499 年。這條直線由兩個時刻（2000 年、2026 年）的數值歸納而來，其他年代沒有另外驗證。
          </p>
        ) : null}
        <Choice<ZodiacMode>
          legend="黃道"
          hint="印度占星用恆星黃道。選回歸黃道時不扣歲差，上面選的歲差就沒有作用。"
          name="zodiac"
          value={prefs.zodiac}
          options={[
            ["sidereal", "恆星黃道（預設）"],
            ["tropical", "回歸黃道"],
          ]}
          onChange={(zodiac) => setPrefs({ zodiac })}
        />
        <Choice<PositionMode>
          legend="行星位置"
          hint="表面位置是從地球上看到的方向（光從行星走到地球需要時間）；真實位置是行星當下實際所在的方向。兩者最多相差幾十角秒，通常不會改變星座或星宿。"
          name="positions"
          value={prefs.positions}
          options={[
            ["apparent", "Apparent 表面（預設）"],
            ["true", "True 真實"],
          ]}
          onChange={(positions) => setPrefs({ positions })}
        />
        <Choice<NodeType>
          legend="羅睺與計都（月亮交點）"
          hint="真實交點包含月球軌道的短週期擺動，平均交點是平滑後的位置，兩者可以相差一度多。變更後所有命盤會重新計算。"
          name="node"
          value={prefs.node}
          options={[
            ["true", "真實交點（預設）"],
            ["mean", "平均交點"],
          ]}
          onChange={(node) => setPrefs({ node })}
        />
        <Choice<"8" | "7">
          legend="Jaimini 指標星是否考慮北交點"
          hint="考慮：七曜加羅睺共八個指標星（多一個 Pik）。不考慮：只用七曜，共七個。"
          name="karakaScheme"
          value={prefs.karakaScheme}
          options={[
            ["8", "考慮北交點（八個，預設）"],
            ["7", "不考慮（七個）"],
          ]}
          onChange={(karakaScheme) => setPrefs({ karakaScheme })}
        />
        <Choice<"reverse" | "direct">
          legend="排指標星時羅睺的度數"
          hint="羅睺永遠逆行，傳統上從星座尾端倒著算（30° 減去星座內度數）。只在考慮北交點時有作用。"
          name="rahuKaraka"
          value={prefs.rahuKaraka}
          options={[
            ["reverse", "從星座尾端倒著算（預設）"],
            ["direct", "照星座內度數算"],
          ]}
          onChange={(rahuKaraka) => setPrefs({ rahuKaraka })}
        />
        <Choice<"365.256364" | "365.25" | "365.2422" | "360">
          legend="大運（Dasha）的年天數"
          hint="一年算幾天會影響每段大運的起訖日期，離出生越久差越多。"
          name="dashaYearDays"
          value={String(prefs.dashaYearDays) as "365.256364" | "365.25" | "365.2422" | "360"}
          options={[
            ["365.256364", "365.256364 天（恆星年，預設）"],
            ["365.25", "365.25 天"],
            ["365.2422", "365.2422 天（回歸年）"],
            ["360", "360 天（古用）"],
          ]}
          onChange={(v) => setPrefs({ dashaYearDays: Number(v) })}
        />
        <SelectField
          id="dasha-system"
          label="大運類型"
          hint="「大運」分頁用哪一種 Dasha 體系；也可以在分頁上直接切換。"
          value={validDashaSystem(prefs.dashaSystem)}
          options={DASHA_SYSTEMS.map((s) => [s.id, s.id === "vimshottari" ? `${s.name}（預設）` : s.name] as const)}
          onChange={(v) => setPrefs({ dashaSystem: v })}
        />
        <SelectField
          id="dasha-start"
          label="大運起點"
          hint="用哪一個點所在的星宿決定第一段大運與它已經走掉的比例。傳統用月亮。"
          value={validDashaStart(prefs.dashaStart)}
          options={DASHA_START_POINTS.map((id) => [id, id === "moon" ? `${DASHA_START_LABEL[id]}（預設）` : DASHA_START_LABEL[id]] as const)}
          onChange={(v) => setPrefs({ dashaStart: v })}
        />
        <details className="settings-group">
          <summary>星座大運的細部選項（Narayana、Sudasa、Lagna Kendradi、Drig、Chara）</summary>
          <div className="stack">
            <RashiDashaSettings value={prefs.rashiDasha} onChange={(rashiDasha) => setPrefs({ rashiDasha })} />
          </div>
        </details>
        <details className="settings-group">
          <summary>Bhava/Chalit 宮位演算法</summary>
          <div className="stack">
            <p className="muted small">只影響「Bhava」盤與它的行星表、宮位表；Rasi 盤與各分盤一律是整宮制。</p>
            <SelectField<BhavaSystem>
              id="bhavaSystem"
              label="分宮制"
              hint="Porphyry 以下八種以上升點與中天劃分，宮的寬度不等；高緯度出生地有些算不出來，這時會退回等宮制。"
              value={prefs.bhavaSystem}
              options={BHAVA_SYSTEMS.map((id) => [id, BHAVA_SYSTEM_LABEL[id] + (id === "equal" ? "（預設）" : "")] as const)}
              onChange={(bhavaSystem) => setPrefs({ bhavaSystem })}
            />
            <SelectField<string>
              id="bhavaVarga"
              label="基於分盤"
              hint="用哪一張分盤裡的位置來分宮。選 D1 以外的分盤時，分宮制一律用等宮制。"
              value={String(prefs.bhavaVarga)}
              options={VARGA_NUMBERS.map((n) => [String(n), n === 1 ? "D1 Rasi（預設）" : `D${n}`] as const)}
              onChange={(v) => setPrefs({ bhavaVarga: Number(v) })}
            />
            <SelectField<"lagna" | GrahaId>
              id="bhavaRef"
              label="參考點"
              hint="選上升點以外的星時，宮頭落在每個星座裡「那顆星的星座內度數」，第一宮是包住上升點的那一宮，每宮 30°。"
              value={prefs.bhavaRef}
              options={BHAVA_REF_OPTIONS.map(([id, text]) => [id, text + (id === "lagna" ? "（預設）" : "")] as const)}
              onChange={(bhavaRef) => setPrefs({ bhavaRef })}
            />
            <Choice<BhavaAnchor>
              legend="第一宮參考點位置"
              name="bhavaAnchor"
              value={prefs.bhavaAnchor}
              options={[
                ["middle", BHAVA_ANCHOR_LABEL.middle + "（預設）"],
                ["start", BHAVA_ANCHOR_LABEL.start],
              ]}
              onChange={(bhavaAnchor) => setPrefs({ bhavaAnchor })}
            />
            <Choice<"on" | "off">
              legend="羅睺、計都反黃道起算"
              hint="參考點選羅睺或計都時，度數從星座尾端倒著算（30° 減去星座內度數）。"
              name="bhavaNodeReverse"
              value={prefs.bhavaNodeReverse ? "on" : "off"}
              options={[
                ["on", "倒著算（預設）"],
                ["off", "照星座內度數算"],
              ]}
              onChange={(v) => setPrefs({ bhavaNodeReverse: v === "on" })}
            />
          </div>
        </details>
        <details className="settings-group">
          <summary>分盤演算法</summary>
          <div className="stack">
            <p className="muted small">
              同一張分盤各派有不同排法。這裡的選擇會用在該分盤的盤面、行星表、雙盤，以及「Bhava 基於分盤」的計算；沒有列出的分盤只有一種排法。
            </p>
            {VARGA_NUMBERS.filter((n) => vargaMethodsOf(n).length > 1).map((n) => {
              const methods = vargaMethodsOf(n);
              const stored = prefs.vargaMethods[String(n)];
              const current = stored && isVargaMethod(n, stored) ? stored : methods[0].id;
              const note = methods.find((m) => m.id === current)?.note;
              return (
                <SelectField
                  key={n}
                  id={`varga-method-${n}`}
                  label={`D${n} ${VARGA_INFO[n].name}`}
                  hint={note}
                  value={current}
                  options={methods.map((m, i) => [m.id, i === 0 ? `${m.label}（預設）` : m.label] as const)}
                  onChange={(v) => setPrefs({ vargaMethods: { ...prefs.vargaMethods, [String(n)]: v } })}
                />
              );
            })}
            <SelectField
              id="nadiamsa-naming"
              label="D150 名稱體系"
              hint={`${NADIAMSA_NAMINGS.find((n) => n.id === prefs.nadiamsaNaming)?.note ?? ""}　劃分方式決定每顆星落在第幾號，名稱體系決定那一號叫什麼；結果在 D150 盤面下方的名稱表。`}
              value={prefs.nadiamsaNaming}
              options={NADIAMSA_NAMINGS.map((n, i) => [n.id, i === 0 ? `${n.label}（預設）` : n.label] as const)}
              onChange={(v) => setPrefs({ nadiamsaNaming: v })}
            />
          </div>
        </details>
        <SpecialSettings />
        <dl className="facts">
          <dt>宮位制</dt>
          <dd>Rasi 盤與各分盤用整宮制：上升所在的整個星座是第一宮。Bhava 盤依上面的設定。</dd>
          <dt>還沒有的選項</dt>
          <dd>
            瑜伽的燃燒條件與「星宿關係」頁面的算法選項可以在各自的畫面上切換，但還不會記住，重新整理後回到預設。Chara 大運的 Rangacharya
            流派在上升落在雙子、處女、射手、雙魚時，順逆與順序是推測，還沒有可以核對的資料。
          </dd>
        </dl>
      </section>

      <section className="card stack" aria-labelledby="data-title">
        <h2 id="data-title">我的資料</h2>
        <p className="muted small">
          這台裝置上目前存有 {profiles.length} 張命盤。資料沒有上傳到任何地方，所以清除瀏覽資料或換裝置前，請先匯出備份。
        </p>
        <BackupControls canExport={profiles.length > 0} />
        <div className="row">
          <button type="button" className="button danger" onClick={() => setConfirmClear(true)}>
            清除本機資料
          </button>
        </div>
        <p className="muted small" role="status">
          {cleared ? "這台裝置上的命盤與設定都已清除。" : ""}
        </p>
      </section>

      <Modal
        open={confirmClear}
        title="清除這台裝置上的所有資料？"
        closedBy="closerequest"
        onClose={(value) => {
          if (value === "clear") {
            clearAllLocalData();
            setCleared(true);
          }
          setConfirmClear(false);
        }}
      >
        <p>
          {profiles.length} 張命盤與所有設定都會從這台裝置上移除，無法復原。如果之後還想看，請先匯出備份。
        </p>
        <form method="dialog" className="row">
          <button className="button" value="cancel" ref={autofocusRef}>
            保留
          </button>
          <button className="button danger" value="clear">
            全部清除
          </button>
        </form>
      </Modal>
    </div>
  );
}
