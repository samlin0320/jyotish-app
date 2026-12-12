// SPDX-License-Identifier: AGPL-3.0-only
// 原生 <dialog> 的薄包裝。焦點管理、Esc 關閉、背景停用都交給瀏覽器。
"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

export type CloseBehavior = "any" | "closerequest" | "none";

/** 讓元素帶有真正的 autofocus 屬性，showModal() 會把焦點放到它身上 */
export function autofocusRef(el: HTMLElement | null) {
  el?.setAttribute("autofocus", "");
}

export function Modal({
  open,
  title,
  closedBy = "any",
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  closedBy?: CloseBehavior;
  /** value 是 <form method="dialog"> 中按鈕的 value；以 Esc 或點背景關閉時為空字串 */
  onClose: (value: string) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // closedby 是漸進增強：不支援的瀏覽器仍可用 Esc 與對話框內的按鈕關閉
      {...({ closedby: closedBy } as Record<string, string>)}
      onClose={(e) => {
        const dialog = e.currentTarget;
        const value = dialog.returnValue;
        dialog.returnValue = "";
        onClose(value);
      }}
    >
      {open ? (
        <div className="stack">
          <h1 id={titleId}>{title}</h1>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
