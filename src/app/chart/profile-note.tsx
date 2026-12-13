// SPDX-License-Identifier: AGPL-3.0-only
// 命盤備註：寫給自己看的文字，跟著這筆命盤存在這台裝置上。
"use client";

import { useId, useState } from "react";
import { MAX_PROFILE_NOTE, setProfileNote, type Profile } from "@/lib/storage";

export function ProfileNote({ profile }: { profile: Profile }) {
  const saved = profile.note ?? "";
  // 換一筆命盤、或備註在別處被改過時，草稿跟著換成那一筆存好的內容
  const [draft, setDraft] = useState<{ id: string; base: string; text: string }>({ id: profile.id, base: saved, text: saved });
  const current = draft.id === profile.id && draft.base === saved ? draft.text : saved;
  const dirty = current.trim() !== saved;
  const id = useId();
  const edit = (text: string) => setDraft({ id: profile.id, base: saved, text });

  return (
    <details className="profile-note" open={saved !== "" || undefined}>
      <summary>
        備註{saved ? <span className="muted small">（已有內容）</span> : null}
      </summary>
      <div className="stack">
        <label className="sr-only" htmlFor={id}>
          這筆命盤的備註
        </label>
        <textarea
          id={id}
          rows={3}
          maxLength={MAX_PROFILE_NOTE}
          value={current}
          placeholder="例如：出生時間的來源、校正的依據"
          onChange={(e) => edit(e.target.value)}
        />
        <div className="row">
          <button type="button" disabled={!dirty} onClick={() => setProfileNote(profile.id, current)}>
            儲存備註
          </button>
          <button type="button" disabled={!dirty} onClick={() => edit(saved)}>
            還原
          </button>
          <span className="muted small" role="status">
            {dirty ? "有尚未儲存的修改" : saved ? "已儲存" : "還沒有備註"}・{current.length}／{MAX_PROFILE_NOTE} 字
          </span>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          備註只存在這台裝置上，備份檔會包含它；下載的圖片與文字摘要不會帶出備註。
        </p>
      </div>
    </details>
  );
}
