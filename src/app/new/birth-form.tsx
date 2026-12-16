// SPDX-License-Identifier: AGPL-3.0-only
"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import tzlookup from "tz-lookup";
import { birthZonedToUtc, isValidTimeZone, parseLocalDateTime } from "@/core/time";
import type { TimePrecision } from "@/core/types";
import { formatCoordinate, formatOffset } from "@/lib/format";
import { PLACES, placeLabel, searchPlaces, type Place } from "@/lib/places";
import { chartPathAfterSave } from "@/lib/site";
import { saveProfile, useProfiles, type Profile } from "@/lib/storage";

const ZONES: string[] = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];

function findPlace(profile: Profile): Place | null {
  return (
    PLACES.find(
      (p) =>
        Math.abs(p.latitude - profile.birth.latitude) < 1e-6 &&
        Math.abs(p.longitude - profile.birth.longitude) < 1e-6 &&
        placeLabel(p) === profile.placeName,
    ) ?? null
  );
}

function lookupZone(latitude: number, longitude: number): string | null {
  try {
    return tzlookup(latitude, longitude);
  } catch {
    return null;
  }
}

interface ZoneInfo {
  /** 實際採用的時差 */
  offsetMinutes: number;
  /** 照時區資料自動套用時的時差 */
  autoOffsetMinutes: number;
  status: "ok" | "ambiguous" | "nonexistent";
  /** 時區資料顯示當時實施日光節約時間 */
  dst: boolean;
  /** 已依設定改用標準時間 */
  dstIgnored: boolean;
}

/** 指定的當地日期時間在該時區的 UTC 時差，以及當時是否處於日光節約時間 */
function zoneInfoAt(date: string, time: string, tzId: string, ignoreDst: boolean): ZoneInfo | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isValidTimeZone(tzId)) return null;
  try {
    const local = parseLocalDateTime(`${date}T${time || "12:00"}`);
    const auto = birthZonedToUtc(local, tzId, false);
    const zoned = ignoreDst ? birthZonedToUtc(local, tzId, true) : auto;
    return {
      offsetMinutes: zoned.offsetMinutes,
      autoOffsetMinutes: auto.offsetMinutes,
      status: zoned.status,
      dst: auto.dst,
      dstIgnored: zoned.dstIgnored,
    };
  } catch {
    return null;
  }
}

export function BirthForm() {
  const params = useSearchParams();
  const profiles = useProfiles();
  const id = params.get("id");

  if (profiles === null) return <p className="muted">讀取中…</p>;
  const existing = id ? profiles.find((p) => p.id === id) : undefined;
  if (id && !existing) {
    return (
      <div className="stack">
        <h1>找不到這張命盤</h1>
        <p>這張命盤可能已經被刪除，或是存在另一台裝置上。</p>
        <Link className="button" href="/">
          回到命盤清單
        </Link>
      </div>
    );
  }
  return <FormInner key={existing?.id ?? "new"} existing={existing} returnTo={params.get("to")} />;
}

interface FormInnerProps {
  existing?: Profile;
  /** 網址上的 ?to=：存檔後回哪一邊的命盤（見 chartPathAfterSave） */
  returnTo: string | null;
}

function FormInner({ existing, returnTo }: FormInnerProps) {
  const router = useRouter();
  const uid = useId();
  const searchRef = useRef<HTMLInputElement>(null);

  const initialPlace = existing ? findPlace(existing) : null;
  const [initialDate = "", initialTime = ""] = existing ? existing.birth.localDateTime.split("T") : [];

  const [label, setLabel] = useState(existing?.label ?? "");
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(existing?.birth.timePrecision === "unknown" ? "" : initialTime.slice(0, 5));
  const [precision, setPrecision] = useState<TimePrecision>(existing?.birth.timePrecision ?? "exact");
  const [query, setQuery] = useState(initialPlace ? initialPlace.zh : "");
  const [place, setPlace] = useState<Place | null>(initialPlace);
  const [manual, setManual] = useState(!!existing && !initialPlace);
  const [latitude, setLatitude] = useState(existing && !initialPlace ? String(existing.birth.latitude) : "");
  const [longitude, setLongitude] = useState(existing && !initialPlace ? String(existing.birth.longitude) : "");
  const [manualName, setManualName] = useState(existing && !initialPlace ? existing.placeName : "");
  const [zoneOverride, setZoneOverride] = useState(() => {
    if (!existing) return "";
    const auto = initialPlace
      ? initialPlace.tzId
      : lookupZone(existing.birth.latitude, existing.birth.longitude);
    return auto === existing.birth.tzId ? "" : existing.birth.tzId;
  });
  const [ignoreDst, setIgnoreDst] = useState(existing?.birth.ignoreDst === true);
  const [invalid, setInvalid] = useState<Record<string, boolean>>({});

  const lat = Number(latitude);
  const lon = Number(longitude);
  const manualOk =
    latitude.trim() !== "" && longitude.trim() !== "" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  const coords = manual ? (manualOk ? { latitude: lat, longitude: lon } : null) : place;
  const autoZone = manual ? (manualOk ? lookupZone(lat, lon) : null) : (place?.tzId ?? null);
  const tzId = zoneOverride || autoZone;
  const timeKnown = precision !== "unknown";
  const info = tzId ? zoneInfoAt(date, timeKnown ? time : "12:00", tzId, ignoreDst) : null;
  const results = manual || (place && query === place.zh) ? [] : searchPlaces(query, 8);

  // 沒選地點時，讓原生表單驗證擋下送出，並把焦點帶到搜尋欄
  useEffect(() => {
    searchRef.current?.setCustomValidity(manual || place ? "" : "請從清單中選一個地點");
  }, [manual, place]);

  function track(e: React.SyntheticEvent<HTMLInputElement>) {
    const el = e.currentTarget;
    const bad = el.matches(":user-invalid");
    setInvalid((prev) => (!!prev[el.name] === bad ? prev : { ...prev, [el.name]: bad }));
  }

  /** 讓 aria-invalid 與錯誤訊息的連結，跟畫面上 :user-invalid 的狀態一致 */
  function field(name: string, hint?: boolean) {
    const bad = !!invalid[name];
    const ids = [hint ? `${uid}-${name}-hint` : null, bad ? `${uid}-${name}-error` : null].filter(Boolean);
    return {
      id: `${uid}-${name}`,
      name,
      "aria-invalid": bad,
      "aria-describedby": ids.length ? ids.join(" ") : undefined,
      onBlur: track,
      onInvalid: track,
      // 已經標成錯誤的欄位，一改對就立刻解除
      onInput: (e: React.SyntheticEvent<HTMLInputElement>) => {
        if (bad) track(e);
      },
    };
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!coords || !tzId) return;
    const profile = saveProfile({
      id: existing?.id,
      label: label.trim(),
      placeName: manual
        ? manualName.trim() || formatCoordinate(coords.latitude, coords.longitude)
        : placeLabel(place!),
      birth: {
        localDateTime: `${date}T${timeKnown ? time : "12:00"}`,
        timePrecision: precision,
        tzId,
        latitude: coords.latitude,
        longitude: coords.longitude,
        // 只有當時真的實施日光節約時間才存這個設定；之後改了日期也不會留下沒有作用的勾選
        ...(ignoreDst && info?.dstIgnored ? { ignoreDst: true } : {}),
      },
    });
    router.push(chartPathAfterSave(profile.id, returnTo));
  }

  const zoneOptions = tzId && !ZONES.includes(tzId) ? [tzId, ...ZONES] : ZONES;

  return (
    <form className="stack" onSubmit={onSubmit}>
      <h1>{existing ? "修改出生資料" : "新增命盤"}</h1>
      <p className="muted small">
        出生資料只會存在這台裝置的瀏覽器裡，計算也在這台裝置上完成，不會上傳到任何伺服器。
      </p>

      <div className="field">
        <label htmlFor={`${uid}-label`}>暱稱</label>
        <span className="hint" id={`${uid}-label-hint`}>
          用來在清單中辨認這張命盤，不必是本名。
        </span>
        <input
          type="text"
          required
          maxLength={40}
          autoComplete="off"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          {...field("label", true)}
        />
        <div className="error-msg" id={`${uid}-label-error`}>
          <span role="img" aria-label="錯誤">
            ⚠
          </span>{" "}
          請輸入暱稱。
        </div>
      </div>

      <div className="field">
        <label htmlFor={`${uid}-date`}>出生日期</label>
        <span className="hint" id={`${uid}-date-hint`}>
          請用國曆（西元）日期，並以出生地當時的日期為準。
        </span>
        <input
          type="date"
          required
          min="1800-01-01"
          max="2100-12-31"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          {...field("date", true)}
        />
        <div className="error-msg" id={`${uid}-date-error`}>
          <span role="img" aria-label="錯誤">
            ⚠
          </span>{" "}
          請輸入西元 1800 到 2100 年之間的完整日期。
        </div>
      </div>

      <fieldset className="field">
        <legend>出生時間有多確定？</legend>
        <div className="choices">
          {(
            [
              ["exact", "確定（出生證明或紀錄）"],
              ["approx", "大約（家人的印象）"],
              ["unknown", "不知道"],
            ] as const
          ).map(([value, text]) => (
            <label key={value}>
              <input
                type="radio"
                name="precision"
                value={value}
                checked={precision === value}
                onChange={() => setPrecision(value)}
              />
              {text}
            </label>
          ))}
        </div>
      </fieldset>

      {timeKnown ? (
        <div className="field">
          <label htmlFor={`${uid}-time`}>出生時間</label>
          <span className="hint" id={`${uid}-time-hint`}>
            出生地當時時鐘上的時間（24 小時制）。上升星座大約每兩小時換一個，時間越準越好。
          </span>
          <input
            type="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
            {...field("time", true)}
          />
          <div className="error-msg" id={`${uid}-time-error`}>
            <span role="img" aria-label="錯誤">
              ⚠
            </span>{" "}
            請輸入出生時間；如果不知道，請在上一題選「不知道」。
          </div>
        </div>
      ) : (
        <p className="notice">
          不知道出生時間時，會以當地正午起盤：行星所在的星座大致可用，但不顯示上升與宮位，月亮位置與 Dasha
          日期也只能當作參考。
        </p>
      )}

      {manual ? (
        <fieldset className="field">
          <legend>出生地（手動輸入經緯度）</legend>
          <span className="hint" id={`${uid}-latitude-hint`}>
            用十進位度數：北緯、東經為正，南緯、西經為負。例如臺北約為緯度 25.04、經度 121.56。
          </span>
          <div className="two-col">
            <div className="field">
              <label htmlFor={`${uid}-latitude`}>緯度</label>
              <input
                type="number"
                required
                min={-90}
                max={90}
                step="any"
                inputMode="decimal"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                {...field("latitude", true)}
              />
              <div className="error-msg" id={`${uid}-latitude-error`}>
                <span role="img" aria-label="錯誤">
                  ⚠
                </span>{" "}
                請輸入 −90 到 90 之間的數字。
              </div>
            </div>
            <div className="field">
              <label htmlFor={`${uid}-longitude`}>經度</label>
              <input
                type="number"
                required
                min={-180}
                max={180}
                step="any"
                inputMode="decimal"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                {...field("longitude")}
              />
              <div className="error-msg" id={`${uid}-longitude-error`}>
                <span role="img" aria-label="錯誤">
                  ⚠
                </span>{" "}
                請輸入 −180 到 180 之間的數字。
              </div>
            </div>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-manualName`}>地點名稱（選填）</label>
            <input
              type="text"
              id={`${uid}-manualName`}
              maxLength={80}
              autoComplete="off"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
            />
          </div>
          <button type="button" className="link-button" onClick={() => setManual(false)}>
            改用城市搜尋
          </button>
        </fieldset>
      ) : (
        <div className="field">
          <label htmlFor={`${uid}-place`}>出生地</label>
          <span className="hint" id={`${uid}-place-hint`}>
            輸入中文或英文城市名稱，再從清單選取。目前內建臺灣各縣市與常用的海外城市，找不到時請改用經緯度。
          </span>
          <input
            type="search"
            ref={searchRef}
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPlace(null);
            }}
            {...field("place", true)}
          />
          <div className="error-msg" id={`${uid}-place-error`}>
            <span role="img" aria-label="錯誤">
              ⚠
            </span>{" "}
            請從清單中選一個地點，或改用手動輸入經緯度。
          </div>
          {results.length > 0 ? (
            <ul className="place-results" aria-label="符合的地點">
              {results.map((p) => (
                <li key={`${p.zh}-${p.en}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setPlace(p);
                      setQuery(p.zh);
                      setZoneOverride("");
                      setInvalid((prev) => (prev.place ? { ...prev, place: false } : prev));
                    }}
                  >
                    {placeLabel(p)} <span className="muted small">{p.en}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : !place && query.trim() ? (
            <p className="muted small">沒有符合的地點。</p>
          ) : null}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setManual(true);
              setZoneOverride("");
            }}
          >
            找不到？改用手動輸入經緯度
          </button>
        </div>
      )}

      {coords && tzId ? (
        <div className="card stack" aria-live="polite">
          <h2>請確認地點與時區</h2>
          <dl className="facts">
            <dt>座標</dt>
            <dd>{formatCoordinate(coords.latitude, coords.longitude)}</dd>
            <dt>時區</dt>
            <dd>{tzId}</dd>
            {info ? (
              <>
                <dt>出生當時</dt>
                <dd>
                  {formatOffset(info.offsetMinutes)}
                  {info.dstIgnored
                    ? `（不套用日光節約時間；自動套用的話是 ${formatOffset(info.autoOffsetMinutes)}）`
                    : info.dst
                      ? "（當時實施日光節約時間）"
                      : ""}
                </dd>
              </>
            ) : null}
          </dl>
          {info?.dst || ignoreDst ? (
            <div className="field">
              <label
                htmlFor={`${uid}-ignore-dst`}
                style={{ fontWeight: 400, display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
              >
                <input
                  id={`${uid}-ignore-dst`}
                  type="checkbox"
                  checked={ignoreDst}
                  aria-describedby={`${uid}-ignore-dst-hint`}
                  onChange={(e) => setIgnoreDst(e.target.checked)}
                />
                不套用日光節約時間（夏令時間）
              </label>
              <span className="hint" id={`${uid}-ignore-dst-hint`}>
                {info?.dst
                  ? "時區資料顯示這一天實施日光節約時間，時鐘比標準時間快。輸入的出生時間如果已經是標準時間，或是要和沒有套用夏令時間的排盤結果對照，就勾這一項；勾了以後，同一個出生時間換算出來會晚一小時。"
                  : "時區資料顯示這個日期沒有實施日光節約時間，這個勾選目前沒有作用，儲存時不會保留。"}
              </span>
            </div>
          ) : null}
          {info?.status === "nonexistent" && timeKnown ? (
            <p className="notice">
              這個時間在當地並不存在：那天因為日光節約時間開始，時鐘被直接撥快跳過了這段時間。請再確認出生時間。
            </p>
          ) : null}
          {info?.status === "ambiguous" && timeKnown ? (
            <p className="notice">
              這個時間在當地出現了兩次（日光節約時間結束、時鐘撥回）。目前會以較早的那一次計算。
            </p>
          ) : null}
          <details>
            <summary>時區不對？手動指定</summary>
            <div className="field" style={{ marginBlockStart: "0.5rem" }}>
              <label htmlFor={`${uid}-zone`}>時區</label>
              <span className="hint" id={`${uid}-zone-hint`}>
                歷史上的日光節約時間（例如臺灣在 1979 年以前曾多次實施的夏令時間）會依這個時區自動套用。
              </span>
              <select
                id={`${uid}-zone`}
                aria-describedby={`${uid}-zone-hint`}
                value={tzId}
                onChange={(e) => setZoneOverride(e.target.value === autoZone ? "" : e.target.value)}
              >
                {zoneOptions.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          </details>
        </div>
      ) : manual && manualOk && !tzId ? (
        <p className="error-box">無法由這組座標判定時區，請確認經緯度是否正確。</p>
      ) : null}

      <div className="row">
        <button type="submit" className="button primary">
          {existing ? "儲存並重新排盤" : "排盤"}
        </button>
        <Link className="button" href={existing ? `/chart?id=${encodeURIComponent(existing.id)}` : "/"}>
          取消
        </Link>
      </div>
    </form>
  );
}
