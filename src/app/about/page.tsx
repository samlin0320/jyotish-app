// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "關於" };

const SOURCE_URL = process.env.NEXT_PUBLIC_SOURCE_URL;

export default function AboutPage() {
  return (
    <div className="stack">
      <h1>關於這個程式</h1>
      <p>
        這是一個繁體中文的印度占星（Jyotish）排盤工具。它做的事情是計算：把出生時刻與地點換算成星的位置、宮位、月宿、Dasha
        與 Yoga，並說明每一項結果是怎麼來的。
      </p>

      <section className="card stack" id="method" aria-labelledby="method-title">
        <h2 id="method-title">計算方式</h2>
        <ul>
          <li>恆星黃道，預設 Lahiri ayanamsa（可在設定頁改用其他歲差）；宮位採整宮制。</li>
          <li>羅睺與計都預設使用真實交點，可以在<Link href="/settings">設定</Link>中改為平均交點。</li>
          <li>Vimshottari Dasha 展開三層，一年預設以恆星年 365.256364 天計（可在設定頁更改）。</li>
          <li>Yoga 依固定規則判定，每一條都會列出成立的依據；各派條件不盡相同，這裡採用的是較常見的定義。</li>
          <li>
            星曆使用 Swiss Ephemeris 內建的 Moshier 模式，不需要另外下載星曆檔。它的精度略低於完整星曆檔；依所用套件的說明文件，誤差在一角秒以內。
          </li>
        </ul>
        <p className="notice">
          目前的計算結果已通過本專案自己的測試（以可獨立查證的天文數值為基準），但還沒有與其他占星軟體做大量命盤的逐一比對。星座交界附近的位置，請以多個來源互相確認。
        </p>
      </section>

      <section className="card stack" id="disclaimer" aria-labelledby="disclaimer-title">
        <h2 id="disclaimer-title">免責聲明</h2>
        <p>
          本程式的內容依傳統印度占星的規則產生，目的是文化學習與自我探索，不是科學上經過驗證的預測。
        </p>
        <p>
          它不能取代醫療、心理、法律、財務或其他專業意見。請不要只根據命盤做健康、感情、投資或人生的重大決定。
        </p>
      </section>

      <section className="card stack" id="privacy" aria-labelledby="privacy-title">
        <h2 id="privacy-title">隱私</h2>
        <ul>
          <li>出生資料與命盤只存在你這台裝置的瀏覽器裡（localStorage），沒有帳號，也沒有上傳到任何伺服器。</li>
          <li>所有計算都在你的裝置上完成。程式本身沒有加入任何追蹤或分析工具。</li>
          <li>分享圖片與文字摘要是在裝置上產生的，只有你自己傳出去時才會離開這台裝置。</li>
          <li>
            清除瀏覽資料會連同命盤一起刪掉。需要保留時，請用<Link href="/">命盤清單</Link>或
            <Link href="/settings">設定</Link>中的「匯出備份」。備份檔含有出生資料，請自行妥善保管。
          </li>
        </ul>
      </section>

      <section className="card stack" id="source" aria-labelledby="source-title">
        <h2 id="source-title">原始碼與授權</h2>
        <p>
          本程式是自由軟體，以 GNU Affero General Public License 第 3 版（AGPL-3.0）授權。你有權取得目前這個版本的完整原始碼，並在相同授權條款下修改與再散布。
        </p>
        <p>
          原始碼：
          {SOURCE_URL ? (
            <a href={SOURCE_URL} rel="noopener noreferrer">
              {SOURCE_URL}
            </a>
          ) : (
            <strong>尚未設定（公開上線前必須在環境變數 NEXT_PUBLIC_SOURCE_URL 填入原始碼網址）</strong>
          )}
        </p>
        <h3>使用的元件</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">元件</th>
                <th scope="col">用途</th>
                <th scope="col">授權</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Swiss Ephemeris</th>
                <td>天文計算（Astrodienst AG）</td>
                <td>AGPL-3.0</td>
              </tr>
              <tr>
                <th scope="row">@swisseph/browser</th>
                <td>Swiss Ephemeris 的 WebAssembly 版本</td>
                <td>AGPL-3.0</td>
              </tr>
              <tr>
                <th scope="row">tz-lookup</th>
                <td>由經緯度查時區</td>
                <td>CC0-1.0</td>
              </tr>
              <tr>
                <th scope="row">Next.js、React</th>
                <td>網頁框架</td>
                <td>MIT</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Swiss Ephemeris 的著作權屬於 Astrodienst AG。本程式的說明文字與介面皆為原創撰寫。
        </p>
      </section>
    </div>
  );
}
