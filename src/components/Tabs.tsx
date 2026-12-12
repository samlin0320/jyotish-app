// SPDX-License-Identifier: AGPL-3.0-only
// 分頁元件。採 WAI-ARIA tabs 模式：方向鍵移動、選取跟著焦點走。
"use client";

import { useId, useRef, type ReactNode } from "react";

export interface TabDef {
  id: string;
  label: string;
  /** 面板內沒有可聚焦元素時設為 true，讓鍵盤可以停在面板上 */
  focusablePanel?: boolean;
  render: () => ReactNode;
}

export function Tabs({
  label,
  tabs,
  selected,
  onSelect,
}: {
  label: string;
  tabs: TabDef[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const base = useId();
  const listRef = useRef<HTMLDivElement>(null);

  function move(to: number) {
    const next = tabs[(to + tabs.length) % tabs.length];
    onSelect(next.id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    if (e.key === "ArrowRight") move(index + 1);
    else if (e.key === "ArrowLeft") move(index - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(tabs.length - 1);
    else return;
    e.preventDefault();
  }

  return (
    <div>
      <div className="tablist" role="tablist" aria-label={label} ref={listRef}>
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${base}-${tab.id}-tab`}
            data-tab={tab.id}
            aria-selected={tab.id === selected}
            tabIndex={tab.id === selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => {
        const active = tab.id === selected;
        return (
          <div
            key={tab.id}
            role="tabpanel"
            aria-labelledby={`${base}-${tab.id}-tab`}
            hidden={!active}
            tabIndex={active && tab.focusablePanel ? 0 : undefined}
          >
            {active ? <div className="tabpanel-body">{tab.render()}</div> : null}
          </div>
        );
      })}
    </div>
  );
}
