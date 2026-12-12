// SPDX-License-Identifier: AGPL-3.0-only
// 把「外觀」設定套到 <html> 上；樣式表依 data-theme 切換深色與淺色。
"use client";

import { useEffect } from "react";
import { usePrefs } from "@/lib/storage";

export function ThemeSync() {
  const theme = usePrefs()?.theme;
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
  }, [theme]);
  return null;
}
