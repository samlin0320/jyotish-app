# Jyotish 排盤

繁體中文的印度占星（Jyotish）排盤工具。計算全部在瀏覽器裡完成，出生資料不會離開使用者的裝置。

目前的範圍是「P0 第一關」：不需要帳號的排盤工具。帳號、雲端同步與 AI 解讀不在這一版裡。

## 功能

- 出生資料表單：日期、時間（確定／大約／不知道）、城市搜尋或手動輸入經緯度、時區判定與歷史日光節約時間（當時實施日光節約時間的日期，可以勾選不套用，改用標準時間換算）
- 命盤只存在本機（localStorage），可匯出／匯入 JSON 備份、一鍵清除
- 本命盤（Rasi）、月亮盤、Bhava 盤（預設等宮制、上升點為第一宮中點，另有 10 種分宮制可選）與 D2 到 D150 共 23 張分盤；北印、南印、東印三種盤式；主盤旁可並排兩張輔助盤
- 時間類的盤：Transit（指定時刻的盤）、Gochara（本命盤外圈放行運）、日返、月返；時間可逐步前後移動
- 兩個人的盤：對比（外圈是對方的本命盤）、組合（各星取中點）、時空（出生時間與地點取中點）；對象從本機已存的命盤裡選
- 雙盤：同一張命盤的任兩張分盤，內外圈對照
- 九曜與上升：星座、度數、宮位、逆行、燃燒、尊貴狀態、Jaimini 變動指標星；點選後顯示 Drishti
- 資料分頁：行星、虛星（Upagraha）、特殊點、映射（Arudha）、八分點（Ashtakavarga）、星力（Shadbala）、大運、敵友、瑜伽、宮、KP
- 西洋占星（回歸黃道，在 `/western`）：本命盤、行運與推運、返照盤、合盤與組合盤、古典技法（尊貴、阿拉伯點、恆星、中點、映點、法達、小限）
- 行運的重要日期與危險日期：兩個分頁都可以自己指定起訖日期（最長 10 年）。危險日期可依行運星、行運宮位、相位、本命星、本命宮位篩選，篩選組合可以取名存起來；以第八宮為中心判定凶星，並標出命主星、凶宮（第 3、6、8、12 宮，帶別名與順序：6 宮疾病宮、8 宮危險宮、12 宮因果宮）與凶宮主星；除了相位，也列出行運星進入本命各宮（跨過宮頭）的時刻；點日期看那一刻的星盤；可匯出成行事曆檔（.ics）在手機上提醒
- 月宿（Nakshatra、Pada、宿主星）與命宿
- 大運：Vimshottari 等 12 種以月宿起算的體系，起點可選月亮、上升或其他星；二層表或可展開到七層的樹狀，自動定位到今天
- 24 條 Yoga 規則，每條列出成立依據
- 出生當下的 Panchang
- 三語術語表、分享圖（PNG）與中英文字摘要
- 設定：14 種歲差（Ayanamsa）、真實／平均交點、表面／真實位置、恆星／回歸黃道、指標星 7 或 8 顆、大運類型與起點、大運一年的天數、Bhava 宮位演算法、各分盤的替代排法、日月升落與特殊點演算法、盤面要不要顯示度數、指標星、特殊點與天海冥、四元素底色

## 開發

需要 Node.js 22 以上。

```bash
npm install        # 會自動把星曆的 WASM 檔複製到 public/
npm run dev        # 開發伺服器
npm test           # 計算核心的單元測試
npm run typecheck
npm run lint
npm run build
npm run validate:export    # 產生 200 張驗算用的盤與本程式的結果
npm run validate:import    # 從參考軟體的文字輸出匯入數值（選用）
npm run validate:compare   # 與參考軟體的數值比對
```

## 部署

用能執行 Node.js 22 以上的主機，以 Next.js 伺服器的方式執行：

```bash
npm ci
NEXT_PUBLIC_SOURCE_URL=<這個版本的原始碼網址> npm run build
npm start -- --port <埠號>
```

- `NEXT_PUBLIC_SOURCE_URL` 要在 **build 的時候**設定，指向這個執行版本的原始碼；這是 AGPL 的要求（見下方）。沒設定時「關於」頁會顯示尚未設定。
- 不支援靜態輸出：`next.config.ts` 開了 `cacheComponents` 與 `partialPrefetching`，Next.js 16.5 不允許它們和 `output: "export"` 並存。
- 伺服器端不做任何計算，也不存任何資料；命盤的計算與儲存都在使用者的瀏覽器裡。主機只需要送出頁面與 `public/swisseph.wasm`。
- 印度占星在 `/`、`/chart`，西洋占星在 `/western`；兩個網域可以指向同一個執行個體。

## 與參考軟體比對

`validation/` 資料夾是用來與參考軟體逐盤比對的工具：先以 `npm run validate:export` 產生 200 張案例盤與本程式的結果，
把參考軟體算出的數值填進 `validation/reference.csv`（可手動填，也可用 `npm run validate:import` 從文字輸出匯入），再以 `npm run validate:compare` 產生報告。
容許範圍依規格訂為黃經 1 角分、Dasha 日期 1 天。填寫方式與報告的讀法見 [validation/README.md](validation/README.md)。

## 架構

- `src/core/`：計算核心。純 TypeScript，不依賴 React 或瀏覽器 API，可以在瀏覽器與 Node 執行。
  - `ephemeris.ts` 定義星曆介面；`swissEphemeris.ts` 是目前唯一的實作。要換星曆來源，只需要實作同一個介面。
  - `chart.ts` 是入口：`computeChart()`。
  - `moment.ts` 算任意時刻的上升與九曜，以及太陽、月亮回到本命位置的時刻（日返、月返）。
  - `relationship.ts` 算兩個人的組合盤與時空盤；`varga.ts` 是分盤；`bhava.ts` 是等宮制宮位。
- `src/lib/`：介面用的名稱對照、說明文字、本機儲存、地點清單、格式化。
- `src/components/`：盤面 SVG、分頁、對話框等共用元件。
- `src/app/`：頁面。

預設的計算設定：恆星黃道、Lahiri ayanamsa、整宮制、真實交點、Vimshottari Dasha 一年以恆星年 365.256364 天計。歲差、交點與大運年天數可以在設定頁更改。（計算核心 `computeChart()` 沒有指定年天數時用 365.25。）

## 已知限制

- **尚未與參考軟體做大量命盤比對。** 比對工具已經做好（見上方），但參考軟體的數值還沒有填入。 目前的測試以可獨立查證的天文數值為基準（J2000 的太陽位置、已知的朔望時刻、日出時間、歷史時區等），外加不變量檢查。上線前需要另外以參考軟體逐盤比對。
- 星曆使用 `@swisseph/browser` 內建的 Moshier 模式，WASM 檔來自該套件的預先編譯版本。上線前建議改為自行由 Swiss Ephemeris 原始碼編譯。
- 內建地點只有臺灣各縣市與數十個海外城市，其他地點需手動輸入經緯度。
- 演算法選項還沒有的：自訂歲差數值、Surya Siddhanta 歲差、以星座為運主的大運體系（Narayana、Sudasa、Lagna Kendradi、Drig、Chara）、D2 的四種 Raman／Niranjan 排法、D150 的名稱體系、Varnada 計算基準。
- 分盤的替代排法只影響該分盤的盤面、行星表、雙盤與 Bhava 的分盤基準；Vargottama 與 Shadbala 仍用預設的 Navamsa。
- 回歸黃道的印度盤、夜晚出生時的日月升落選項，還沒有和其他軟體核對。
- 14 種歲差與大運年天數只用一張盤與參考軟體核對過。
- 組合盤與時空盤的算法只用一組資料與參考軟體核對過。
- Transit、Gochara、日返、月返的地點固定用出生地，還不能改成別的地點。

## 授權

本專案以 [GNU Affero General Public License v3.0](LICENSE)（`AGPL-3.0-only`）授權。

因為使用了以 AGPL 授權的 Swiss Ephemeris，凡是把這個程式（或修改後的版本）提供給他人透過網路使用，都必須讓使用者能取得該版本的完整原始碼。第三方元件的聲明見 [NOTICE](NOTICE)。

本專案的說明文字、術語對照與介面皆為原創撰寫。

## 免責聲明

本程式的內容依傳統印度占星規則產生，僅供文化學習與自我探索參考，不是專業建議。
