# 給參考系統的「匯出計算結果」功能規格

這份文件是要整段貼給負責修改參考系統的 AI（例如 Google AI Studio）看的。
目的：讓參考系統把每張盤「實際用來計算的輸入」與「算出來的數值」匯出成一個 JSON 檔，
另一套程式會用同樣的輸入重算一次，逐項比對兩邊的結果。

完整的範例檔在同一個資料夾的 `reference-export.example.json`，可以一併貼給 AI。

---

## 請 AI 做的事（可直接貼上）

請在這個占星系統加上一個「匯出計算結果」的功能：

1. 在通訊錄（聯絡人資料庫）的匯出選單旁邊，加一個按鈕「匯出計算結果 (JSON)」。
2. 按下後，對通訊錄裡的**每一位聯絡人**，用系統**現有的計算函式**算出本命盤（D1），
   把結果組成下方「檔案格式」定義的 JSON，下載成 `reference_export_YYYY-MM-DD.json`。
3. **不要修改任何計算邏輯。** 這個功能只是把已經算出來的數值原樣輸出。
4. 聯絡人很多時請分批計算（例如每 20 筆讓出一次執行緒），並顯示進度，避免畫面卡住。
5. 某一位聯絡人算不出來時，不要中斷整個匯出：那一筆只輸出 `id`、`name`、`input` 與 `error`（錯誤訊息），其餘照常。

### 最重要的五條規則

1. **數值不可以四捨五入或進位。** 畫面上顯示的是整數度（例如「太陽 6°」），匯出檔要的是計算函式回傳的原始數值，
   寫成十進位度數的 **number**（例如 `335.933056`），至少保留小數六位。不要輸出 `"6°"`、`"5°55'59\""` 這類文字。
2. **黃經一律是恆星黃道的絕對黃經**：已經扣除歲差（ayanamsa），從牡羊座 0 度起算，範圍 0 以上、未滿 360。
   不是「星座內的度數」。例如雙魚座 5.933056 度要寫成 `335.933056`（330 + 5.933056）。
3. **`input.utcOffsetMinutes` 要填計算時實際採用的 UTC 時差**（分鐘，東邊為正），包含日光節約時間的調整。
   例如臺灣一般是 `480`；如果系統對 1950 年 7 月的臺灣套用了夏令時間，就要填 `540`。
   如果系統一律把出生時間當成 UTC+8，就老實填 `480`。
4. **`settings` 要照實填寫**：用的是真實交點還是平均交點、歲差的名稱、用來算行星位置的程式庫名稱與版本、
   Vimshottari Dasha 一年以幾天計。不確定的請去程式碼裡查，不要猜。
5. **座標、日期、時間要填計算時實際用的值**，也就是聯絡人資料裡的 `lat`、`lng`、`date`、`time`（緯度經度轉成 number）。

---

## 檔案格式（TypeScript 型別）

```ts
type GrahaId = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" | "rahu" | "ketu";

interface ReferenceExport {
  format: "jyotish-reference-export"; // 固定字串
  version: 1;                         // 固定數字
  system: string;                     // 這套系統的名稱
  systemVersion?: string;
  exportedAt: string;                 // 匯出時間，ISO 8601，例如 new Date().toISOString()
  settings: {
    zodiac: "sidereal";
    ayanamsa: string;                 // 例如 "Lahiri"
    node: "true" | "mean";            // 羅睺、計都用真實交點還是平均交點
    houseSystem?: string;             // 例如 "whole-sign"
    ephemeris: string;                // 計算行星位置的程式庫與版本，例如 "astronomy-engine 2.1.19"、"swisseph 2.10.03"
    dashaYearDays?: number;           // Vimshottari 一年以幾天計，例如 365.25、365.2422、360
  };
  charts: ExportChart[];
}

interface ExportChart {
  id: string;                         // 聯絡人的 id（穩定、不重複）
  name?: string;                      // 聯絡人姓名（選填，只用來讓比對報告好讀）
  remarks?: string;                   // 聯絡人備註（選填，同上）
  input: {
    date: string;                     // "YYYY-MM-DD"，當地民用日期
    time: string;                     // "HH:mm" 或 "HH:mm:ss"，當地民用時間
    latitude: number;                 // 北緯為正
    longitude: number;                // 東經為正
    utcOffsetMinutes: number;         // 計算時實際採用的 UTC 時差（分鐘），已含日光節約時間
  };
  utc?: string;                       // 計算時實際採用的 UTC 時刻，ISO 8601
  julianDayUt?: number;               // 計算時實際採用的儒略日（UT）
  ayanamsaDegrees?: number;           // 這張盤採用的歲差值（度）
  ascendant: number;                  // 上升點的恆星黃經，0 到 360
  planets: Record<GrahaId, {
    longitude: number;                // 恆星黃經，0 到 360，不要四捨五入
    retrograde?: boolean;
    speed?: number;                   // 每日黃經速度（度），有才填
  }>;
  moon?: {
    nakshatra: number;                // 月亮所在的月宿，1 到 27（1 = Ashwini）
    pada: number;                     // 1 到 4
  };
  vimshottari?: {                     // 各段 Mahadasha，從出生時所在的那一段開始，依時間順序，建議九段
    lord: GrahaId;
    start: string;                    // ISO 8601（UTC）。第一段的 start 會早於出生時刻
    end: string;
  }[];
  error?: string;                     // 這張盤算不出來時填原因
}
```

`utc`、`julianDayUt`、`ayanamsaDegrees`、`moon`、`vimshottari`、`speed`、`retrograde` 是選填，但請盡量提供：
有了它們，兩邊出現差異時才查得出原因。外行星（天王星、海王星、冥王星）不需要輸出。

---

## 參考實作

下面的程式碼可以直接放進專案。`calculateChartForExport` 是唯一需要接到系統現有計算函式的地方，
請依這套系統實際的函式與資料結構改寫它的內容，其餘不必更動。

```ts
// referenceExport.ts — 匯出計算結果，供外部程式逐盤比對。不改動任何計算邏輯。

type GrahaId = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" | "rahu" | "ketu";
const GRAHA_IDS: GrahaId[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"];

/** 通訊錄裡一位聯絡人（依系統現有的資料結構） */
interface Contact {
  id: string;
  name: string;
  remarks?: string;
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:mm"
  lat: string | number;
  lng: string | number;
}

/** 系統現有計算函式的結果，整理成匯出需要的樣子 */
interface CalculatedChart {
  utcOffsetMinutes: number;          // 計算時實際採用的 UTC 時差
  utcMs?: number;                    // 計算時實際採用的 UTC 時刻（毫秒）
  julianDayUt?: number;
  ayanamsaDegrees?: number;
  ascendant: number;                 // 恆星黃經 0–360，原始數值
  planets: Record<GrahaId, { longitude: number; retrograde?: boolean; speed?: number }>;
  moonNakshatra?: number;            // 1–27
  moonPada?: number;                 // 1–4
  vimshottari?: { lord: GrahaId; startMs: number; endMs: number }[];
}

/**
 * ★ 唯一需要改寫的地方 ★
 * 呼叫系統現有的排盤計算，把結果對應到 CalculatedChart。
 * - 黃經要用計算函式回傳的原始數值（恆星黃道、0–360），不要用畫面上顯示的整數度。
 * - 如果系統內部存的是「星座序號 + 座內度數」，請換算成 星座序號 × 30 + 座內度數（牡羊 = 0）。
 * - 如果系統內部存的是回歸黃道的黃經，請減去歲差值後再取 0–360 的餘數。
 */
async function calculateChartForExport(contact: Contact): Promise<CalculatedChart> {
  throw new Error("請接到系統現有的計算函式");
}

/** 這套系統的設定：請照程式碼的實際情況填寫，不要猜 */
const EXPORT_SETTINGS = {
  zodiac: "sidereal" as const,
  ayanamsa: "Lahiri",
  node: "true" as "true" | "mean",       // ← 請確認
  houseSystem: "whole-sign",
  ephemeris: "請填程式庫名稱與版本",        // ← 請確認
  dashaYearDays: 365.25,                 // ← 請確認
};

const norm360 = (x: number) => ((x % 360) + 360) % 360;
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

function checkLongitude(label: string, value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${label} 不是數字`);
  return round6(norm360(value));
}

export async function buildReferenceExport(
  contacts: Contact[],
  onProgress?: (done: number, total: number) => void,
) {
  const charts: unknown[] = [];
  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    const input = {
      date: c.date,
      time: c.time,
      latitude: Number(c.lat),
      longitude: Number(c.lng),
      utcOffsetMinutes: 0,
    };
    try {
      const r = await calculateChartForExport(c);
      input.utcOffsetMinutes = r.utcOffsetMinutes;
      const planets = Object.fromEntries(
        GRAHA_IDS.map((id) => [
          id,
          {
            longitude: checkLongitude(`${id} 的黃經`, r.planets[id]?.longitude),
            retrograde: r.planets[id]?.retrograde,
            speed: r.planets[id]?.speed,
          },
        ]),
      );
      charts.push({
        id: c.id,
        name: c.name,
        remarks: c.remarks,
        input,
        utc: r.utcMs === undefined ? undefined : new Date(r.utcMs).toISOString(),
        julianDayUt: r.julianDayUt,
        ayanamsaDegrees: r.ayanamsaDegrees,
        ascendant: checkLongitude("上升", r.ascendant),
        planets,
        moon:
          r.moonNakshatra && r.moonPada ? { nakshatra: r.moonNakshatra, pada: r.moonPada } : undefined,
        vimshottari: r.vimshottari?.map((p) => ({
          lord: p.lord,
          start: new Date(p.startMs).toISOString(),
          end: new Date(p.endMs).toISOString(),
        })),
      });
    } catch (error) {
      charts.push({ id: c.id, name: c.name, input, error: error instanceof Error ? error.message : String(error) });
    }
    onProgress?.(i + 1, contacts.length);
    if (i % 20 === 19) await new Promise((resolve) => setTimeout(resolve, 0)); // 讓出執行緒，避免畫面卡住
  }
  return {
    format: "jyotish-reference-export" as const,
    version: 1 as const,
    system: "Sidereal Zodiac Astrology System (AI Studio)",
    exportedAt: new Date().toISOString(),
    settings: EXPORT_SETTINGS,
    charts,
  };
}

export function downloadReferenceExport(data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `reference_export_${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
```

按鈕的處理函式大致是：

```ts
const data = await buildReferenceExport(allContacts, (done, total) => setProgress(`${done} / ${total}`));
downloadReferenceExport(data);
```

---

## 一張盤的範例

```json
{
  "id": "C001",
  "name": "範例盤 C001",
  "remarks": "上升接近星座交界",
  "input": { "date": "1990-06-01", "time": "06:10", "latitude": 24.15, "longitude": 120.666667, "utcOffsetMinutes": 480 },
  "utc": "1990-05-31T22:10:00.000Z",
  "julianDayUt": 2448043.423611,
  "ayanamsaDegrees": 23.723178,
  "ascendant": 60.257535,
  "planets": {
    "sun": { "longitude": 46.460975, "retrograde": false },
    "moon": { "longitude": 143.232248, "retrograde": false },
    "mars": { "longitude": 336.730902, "retrograde": false },
    "mercury": { "longitude": 22.035723, "retrograde": false },
    "jupiter": { "longitude": 79.073762, "retrograde": false },
    "venus": { "longitude": 8.01191, "retrograde": false },
    "saturn": { "longitude": 271.039436, "retrograde": true },
    "rahu": { "longitude": 285.534317, "retrograde": false },
    "ketu": { "longitude": 105.534317, "retrograde": false }
  },
  "moon": { "nakshatra": 11, "pada": 3 },
  "vimshottari": [
    { "lord": "venus", "start": "1975-07-26T13:19:53.136Z", "end": "1995-07-26T13:19:53.136Z" },
    { "lord": "sun", "start": "1995-07-26T13:19:53.136Z", "end": "2001-07-26T01:19:53.136Z" }
  ]
}
```

（這是 `reference-export.example.json` 的第一張盤，為了簡短只列出前兩段 Mahadasha，並省略 `speed`。）

---

## 匯出後請自我檢查

- 檔案最上層有 `"format": "jyotish-reference-export"` 與 `"version": 1`。
- `charts` 的筆數等於通訊錄的聯絡人數。
- 每個黃經都是 number，介於 0 與 360 之間，而且**有小數**（如果全部都是整數，表示拿到的是畫面用的進位值）。
- 每張盤的計都（ketu）與羅睺（rahu）相差 180 度。
- 上升所在的星座（`Math.floor(ascendant / 30)`，0 = 牡羊）與畫面上的 1 宮星座相同。
- `input.utcOffsetMinutes` 不是全部都是 0。

---

## 匯出之後怎麼用（給使用者）

1. 把下載的 `reference_export_YYYY-MM-DD.json` 放進 `validation/private/` 資料夾。
   這個資料夾不會進版本庫；匯出檔含真人的姓名與出生資料，請不要放在專案的其他位置。
2. 執行：

   ```bash
   npm run validate:reference -- validation/private/reference_export_2026-12-10.json
   ```

3. 終端機會印出摘要，完整報告寫在 `validation/private/report-reference.md`。
