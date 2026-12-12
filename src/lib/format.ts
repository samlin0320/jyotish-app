// SPDX-License-Identifier: AGPL-3.0-only
import { utcToLocal } from "@/core/time";

/** 12.5 → 12°30′ */
export function formatDegree(degree: number): string {
  const totalMinutes = Math.floor(degree * 60 + 1e-9);
  const d = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(d).padStart(2, "0")}°${String(m).padStart(2, "0")}′`;
}

/** 23.5527 → 23°33′10″ */
export function formatDms(degree: number): string {
  const totalSeconds = Math.round(degree * 3600);
  const d = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${d}°${String(m).padStart(2, "0")}′${String(s).padStart(2, "0")}″`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 以指定時區顯示日期 */
export function formatDate(utcMs: number, tzId: string): string {
  const t = utcToLocal(utcMs, tzId);
  return `${t.year}-${pad(t.month)}-${pad(t.day)}`;
}

export function formatTime(utcMs: number, tzId: string): string {
  const t = utcToLocal(utcMs, tzId);
  return `${pad(t.hour)}:${pad(t.minute)}`;
}

export function formatDateTime(utcMs: number, tzId: string): string {
  return `${formatDate(utcMs, tzId)} ${formatTime(utcMs, tzId)}`;
}

export function formatOffset(minutes: number): string {
  // 先四捨五入到整分鐘再拆成時與分，否則 479.6 分會寫成「7:60」
  const rounded = Math.round(minutes);
  const sign = rounded < 0 ? "−" : "+";
  const abs = Math.abs(rounded);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? `:${pad(m)}` : ""}`;
}

export function formatCoordinate(latitude: number, longitude: number): string {
  const lat = `${latitude >= 0 ? "北緯" : "南緯"} ${Math.abs(latitude).toFixed(2)}°`;
  const lon = `${longitude >= 0 ? "東經" : "西經"} ${Math.abs(longitude).toFixed(2)}°`;
  return `${lon}　${lat}`;
}

/** 兩個時間點之間的長度，以「幾年幾個月」或「幾個月幾天」表示 */
export function formatSpan(ms: number): string {
  const days = ms / 86_400_000;
  const years = Math.floor(days / 365.25);
  const months = Math.floor((days - years * 365.25) / 30.4375);
  if (years >= 1) return months ? `${years} 年 ${months} 個月` : `${years} 年`;
  const d = Math.round(days - months * 30.4375);
  if (months >= 1) return d ? `${months} 個月 ${d} 天` : `${months} 個月`;
  return `${Math.max(1, Math.round(days))} 天`;
}
