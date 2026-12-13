// SPDX-License-Identifier: AGPL-3.0-only
// 行運頁的篩選列。「危險日期」是五個欄位各自多選，加上凶星凶宮；
// 「重要日期」只有那張表有的四欄（行運星、相位、本命星、行運星狀態）。兩邊都能把篩選組合存起來。
// 選單最上面的「整組勾選」一次把一組值全部選起來（凶星、命主星、凶宮主星、凶宮）。
"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AspectGlyph, PointGlyph } from "@/components/western/Glyph";
import {
  EMPTY_EVENT_FILTER,
  EVENT_TYPES,
  MALEFIC_TAGS,
  MAX_PRESET_NAME,
  MOTIONS,
  isFilterActive,
  sameFilter,
  type EventFilter,
  type FilterPreset,
  type MotionId,
} from "@/western/eventFilters";
import { MALEFIC_HOUSES } from "@/western/malefic";
import { ASPECT_ANGLE, ASPECT_ZH, POINT_ZH } from "@/western/names";
import type { PointId } from "@/western/types";
import { MALEFIC_TAG_HINT_ZH, MALEFIC_TAG_ZH, houseNoteZh } from "./maleficNames";

const HOUSES = Array.from({ length: 12 }, (_, i) => i + 1);

/** 宮位選單的一項；凶宮後面帶別名與順序，例如「第 8 宮 危險宮(死亡順序3)」 */
function houseOption(house: number): ReactNode {
  const note = houseNoteZh(house);
  return (
    <>
      第 {house} 宮{note ? <span className="t-house-note small">{note}</span> : null}
    </>
  );
}

const MOTION_ZH: Record<MotionId, string> = { direct: "順行", retrograde: "逆行" };

const ASPECT_ONLY = EVENT_TYPES.filter((id) => id !== "ingress");

function toggled<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

export interface ChoiceGroup<T> {
  label: string;
  members: T[];
}

/** 整組勾選：全部選到是打勾，選到一部分是半勾；按下去全選，已全選時全部取消 */
function GroupCheck<T>({
  group,
  selected,
  onChange,
}: {
  group: ChoiceGroup<T>;
  selected: T[];
  onChange: (next: T[]) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const hit = group.members.filter((m) => selected.includes(m)).length;
  const all = hit === group.members.length;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = hit > 0 && !all;
  }, [hit, all]);
  return (
    <label>
      <input
        ref={ref}
        type="checkbox"
        checked={all}
        onChange={() =>
          onChange(
            all
              ? selected.filter((x) => !group.members.includes(x))
              : [...selected, ...group.members.filter((m) => !selected.includes(m))],
          )
        }
      />
      <strong>{group.label}</strong>
    </label>
  );
}

/** 一個欄位的多選選單。同一組 name 的 <details> 一次只會開一個 */
function Choice<T extends string | number>({
  label,
  options,
  selected,
  onChange,
  render,
  columns,
  groups = [],
}: {
  label: string;
  options: T[];
  selected: T[];
  onChange: (next: T[]) => void;
  render: (option: T) => ReactNode;
  columns?: boolean;
  /** 整組勾選；成員不在選項裡的會先濾掉，濾完沒有成員的那一組不顯示 */
  groups?: ChoiceGroup<T>[];
}) {
  const usable = groups
    .map((g) => ({ ...g, members: g.members.filter((m) => options.includes(m)) }))
    .filter((g) => g.members.length > 0);
  return (
    <details className="t-filter" name="t-event-filter">
      <summary>
        {label}
        {selected.length > 0 ? (
          <span className="t-filter-count" aria-label={`已選 ${selected.length} 項`}>
            {selected.length}
          </span>
        ) : null}
      </summary>
      <div className="t-filter-panel">
        {usable.length > 0 ? (
          <fieldset className="t-filter-groups">
            <legend>整組勾選</legend>
            {usable.map((g) => (
              <GroupCheck key={g.label} group={g} selected={selected} onChange={onChange} />
            ))}
          </fieldset>
        ) : null}
        <fieldset className={columns ? "t-filter-grid" : undefined}>
          <legend className="sr-only">{label}</legend>
          {options.map((option) => (
            <label key={option}>
              <input
                type="checkbox"
                checked={selected.includes(option)}
                onChange={() => onChange(toggled(selected, option))}
              />
              {render(option)}
            </label>
          ))}
        </fieldset>
        <button type="button" className="link-button" disabled={selected.length === 0} onClick={() => onChange([])}>
          不限
        </button>
      </div>
    </details>
  );
}

function pointLabel(id: PointId) {
  return (
    <span className="w-name">
      <PointGlyph id={id} />
      <span>{POINT_ZH[id]}</span>
    </span>
  );
}

export function EventFilters({
  filter,
  onChange,
  movingOptions,
  natalOptions,
  starGroups,
  hasHouses,
  presets,
  onSavePreset,
  onDeletePreset,
  matched,
  total,
  variant = "danger",
}: {
  /** danger ＝ 危險日期（含宮位、進宮、凶星凶宮）；basic ＝ 重要日期（只有表格上的四欄） */
  variant?: "danger" | "basic";
  filter: EventFilter;
  onChange: (next: EventFilter) => void;
  movingOptions: PointId[];
  natalOptions: PointId[];
  /** 星體的整組勾選：凶星、命主星、凶宮主星 */
  starGroups: ChoiceGroup<PointId>[];
  /** 出生時間不明時沒有宮位，兩個宮位篩選不顯示 */
  hasHouses: boolean;
  presets: FilterPreset[];
  onSavePreset: (name: string) => void;
  onDeletePreset: (name: string) => void;
  matched: number;
  total: number;
}) {
  const [name, setName] = useState("");
  const nameId = useId();
  const basic = variant === "basic";
  const active = isFilterActive(filter);
  const alreadySaved = presets.some((p) => sameFilter(p.filter, filter));
  const patch = (part: Partial<EventFilter>) => onChange({ ...filter, ...part });
  const houseGroups: ChoiceGroup<number>[] = [{ label: `凶宮（第 ${MALEFIC_HOUSES.join("、")} 宮）`, members: MALEFIC_HOUSES }];
  const tagOptions = MALEFIC_TAGS.filter(
    (t) => hasHouses || t === "natalMalefic" || t === "movingMalefic",
  );

  return (
    <section className="t-filters" aria-label={basic ? "篩選重要日期" : "篩選危險日期"}>
      <div className="t-filter-bar">
        <Choice
          label="行運星"
          options={movingOptions}
          selected={filter.moving}
          onChange={(moving) => patch({ moving })}
          render={pointLabel}
          groups={starGroups}
        />
        {hasHouses && !basic ? (
          <Choice
            label="行運宮位"
            options={HOUSES}
            selected={filter.movingHouses}
            onChange={(movingHouses) => patch({ movingHouses })}
            render={houseOption}
            columns
            groups={houseGroups}
          />
        ) : null}
        <Choice
          label={basic ? "相位" : "相位／進宮"}
          options={
            basic
              ? ASPECT_ONLY
              : hasHouses
                ? EVENT_TYPES
                : EVENT_TYPES.filter((id) => id !== "ingress" || filter.aspects.includes(id))
          }
          selected={filter.aspects}
          onChange={(aspects) => patch({ aspects })}
          render={(id) =>
            id === "ingress" ? (
              <span>
                進宮<span className="muted small">　行運星進入本命宮位</span>
              </span>
            ) : (
              <span className={`w-name w-aspect-${id}`}>
                <AspectGlyph type={id} />
                <span>
                  {ASPECT_ZH[id]} {ASPECT_ANGLE[id]}°
                </span>
              </span>
            )
          }
        />
        <Choice
          label="本命星"
          options={natalOptions}
          selected={filter.natal}
          onChange={(natal) => patch({ natal })}
          render={pointLabel}
          columns
          groups={starGroups}
        />
        {hasHouses && !basic ? (
          <Choice
            label="本命宮位"
            options={HOUSES}
            selected={filter.natalHouses}
            onChange={(natalHouses) => patch({ natalHouses })}
            render={houseOption}
            columns
            groups={houseGroups}
          />
        ) : null}
        {basic ? (
          <Choice
            label="行運星狀態"
            options={MOTIONS}
            selected={filter.motion}
            onChange={(motion) => patch({ motion })}
            render={(m) => MOTION_ZH[m]}
          />
        ) : (
          <Choice
            label="凶星凶宮"
            options={tagOptions}
            selected={filter.malefic}
            onChange={(malefic) => patch({ malefic })}
            groups={[{ label: "凶星、凶宮全部", members: tagOptions }]}
            render={(t) => (
              <span>
                {MALEFIC_TAG_ZH[t]}
                <span className="muted small">　{MALEFIC_TAG_HINT_ZH[t]}</span>
              </span>
            )}
          />
        )}
        <button
          type="button"
          className="button compact"
          disabled={!active}
          onClick={() => onChange(EMPTY_EVENT_FILTER)}
        >
          清除篩選
        </button>
      </div>

      <div className="t-preset-bar">
        <span className="muted small">我的篩選</span>
        {presets.length === 0 ? (
          <span className="muted small">還沒有。勾好條件後可以取名存起來，下次一按就套用。</span>
        ) : (
          presets.map((p) => (
            <span className="t-preset" key={p.name}>
              <button
                type="button"
                className="t-preset-apply"
                aria-pressed={sameFilter(p.filter, filter)}
                onClick={() => onChange(p.filter)}
              >
                {p.name}
              </button>
              <button
                type="button"
                className="t-preset-delete"
                aria-label={`刪除「${p.name}」`}
                title={`刪除「${p.name}」`}
                onClick={() => onDeletePreset(p.name)}
              >
                ×
              </button>
            </span>
          ))
        )}
        {active && !alreadySaved ? (
          <form
            className="t-preset-save"
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim()) return;
              onSavePreset(name);
              setName("");
            }}
          >
            <label className="sr-only" htmlFor={nameId}>
              這組篩選的名稱
            </label>
            <input
              id={nameId}
              type="text"
              value={name}
              maxLength={MAX_PRESET_NAME}
              placeholder="幫這組篩選取名"
              onChange={(event) => setName(event.target.value)}
            />
            <button type="submit" className="button compact" disabled={!name.trim()}>
              存起來
            </button>
          </form>
        ) : null}
      </div>

      <p className="muted small" style={{ margin: 0 }} role="status">
        {active ? `符合 ${matched} 筆，全部 ${total} 筆。` : `共 ${total} 筆。`}
        同一欄勾幾個是「其中之一」，不同欄是「同時符合」
        {basic ? "。" : "；「凶星凶宮」勾幾項是有其中一項標記就算。"}
      </p>
    </section>
  );
}
