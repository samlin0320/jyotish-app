// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import { useRef, useState } from "react";
import { exportBackup, importBackup } from "@/lib/storage";

/** 匯出與匯入備份檔（JSON）。檔案只在這台裝置上讀寫。 */
export function BackupControls({ canExport }: { canExport: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  function onExport() {
    const backup = exportBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jyotish-backup-${backup.exportedAt.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage({ kind: "ok", text: `已匯出 ${backup.profiles.length} 張命盤。備份檔含有出生資料，請自行妥善保管。` });
  }

  async function onImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const count = importBackup(JSON.parse(await file.text()));
      setMessage({ kind: "ok", text: `已匯入 ${count} 張命盤。` });
    } catch (error) {
      setMessage({
        kind: "error",
        text: error instanceof SyntaxError ? "無法讀取：這不是有效的 JSON 檔。" : `無法匯入：${(error as Error).message}`,
      });
    }
  }

  return (
    <div className="stack">
      <div className="row">
        <button type="button" className="button" onClick={onExport} disabled={!canExport}>
          匯出備份
        </button>
        <button type="button" className="button" onClick={() => fileRef.current?.click()}>
          匯入備份
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onImport}
        />
      </div>
      <p className={message?.kind === "error" ? "error-box" : "muted small"} role="status">
        {message?.text ?? ""}
      </p>
    </div>
  );
}
