// SPDX-License-Identifier: AGPL-3.0-only
import type { Metadata } from "next";

export const metadata: Metadata = { title: "術語表" };

interface Term {
  sanskrit: string;
  zh: string;
  en: string;
  note: string;
}

// 說明文字皆為本專案原創撰寫。
const GROUPS: { title: string; terms: Term[] }[] = [
  {
    title: "基本概念",
    terms: [
      { sanskrit: "Jyotish", zh: "印度占星", en: "Vedic astrology", note: "源自印度的占星體系，使用恆星黃道。" },
      { sanskrit: "Graha", zh: "星（九曜）", en: "Planet", note: "太陽、月亮、火星、水星、木星、金星、土星，加上羅睺與計都。" },
      { sanskrit: "Rashi", zh: "星座", en: "Sign", note: "黃道平分成 12 段，每段 30°。也指出生盤本身（D1）。" },
      { sanskrit: "Bhava", zh: "宮", en: "House", note: "本程式採整宮制：上升所在的整個星座是第一宮，依序往下數。" },
      { sanskrit: "Lagna", zh: "上升", en: "Ascendant", note: "出生當下東方地平線升起的那一點，大約每兩小時換一個星座。" },
      { sanskrit: "Ayanamsa", zh: "歲差值", en: "Ayanamsa", note: "回歸黃道與恆星黃道之間的角度差。本程式使用 Lahiri。" },
      { sanskrit: "Rahu / Ketu", zh: "羅睺／計都", en: "Lunar nodes", note: "月亮軌道與黃道的兩個交點，永遠相隔 180°，不是實體天體。" },
    ],
  },
  {
    title: "盤與分盤",
    terms: [
      { sanskrit: "Kundali", zh: "命盤", en: "Birth chart", note: "依出生時刻與地點畫出的星圖。" },
      { sanskrit: "Varga", zh: "分盤", en: "Divisional chart", note: "把每個星座再細分後重新排成的盤，用來看特定主題。" },
      { sanskrit: "Navamsa", zh: "九分盤（D9）", en: "Navamsa", note: "每個星座分成 9 等分，每分 3°20′。最常與 D1 並看的分盤。" },
      { sanskrit: "Vargottama", zh: "同座", en: "Vargottama", note: "一顆星在 D1 與 D9 落在同一個星座。" },
      { sanskrit: "Chandra Lagna", zh: "月亮盤", en: "Moon chart", note: "把月亮所在的星座當成第一宮來看的盤。" },
    ],
  },
  {
    title: "星的狀態",
    terms: [
      { sanskrit: "Uccha", zh: "入旺", en: "Exaltation", note: "星落在它力量最強的星座。" },
      { sanskrit: "Neecha", zh: "落陷", en: "Debilitation", note: "星落在入旺星座的正對面，力量最弱。" },
      { sanskrit: "Moolatrikona", zh: "三方旺宮", en: "Moolatrikona", note: "某個星座中特定的一段度數，強度介於入旺與入廟之間。" },
      { sanskrit: "Swakshetra", zh: "入廟", en: "Own sign", note: "星落在自己主管的星座。" },
      { sanskrit: "Vakri", zh: "逆行", en: "Retrograde", note: "從地球看，星在黃道上往回走。盤面上以 R 標示。" },
      { sanskrit: "Asta", zh: "燃燒", en: "Combustion", note: "星離太陽太近，被太陽的光蓋過。" },
      { sanskrit: "Drishti", zh: "Drishti", en: "Aspect", note: "星對其他宮位的「注視」。每顆星都看第 7 宮；火星另看 4、8，木星另看 5、9，土星另看 3、10。" },
    ],
  },
  {
    title: "月宿與 Dasha",
    terms: [
      { sanskrit: "Nakshatra", zh: "月宿", en: "Lunar mansion", note: "黃道平分成 27 段，每段 13°20′。" },
      { sanskrit: "Pada", zh: "足", en: "Quarter", note: "每個月宿再分成 4 等分，每分 3°20′，剛好對應一個 Navamsa。" },
      { sanskrit: "Janma Nakshatra", zh: "命宿", en: "Birth star", note: "出生時月亮所在的月宿。" },
      { sanskrit: "Dasha", zh: "Dasha", en: "Planetary period", note: "把人生分成由不同的星主事的時段。" },
      { sanskrit: "Vimshottari Dasha", zh: "Vimshottari Dasha", en: "Vimshottari", note: "最常用的 Dasha 系統，一輪 120 年，由命宿決定起點。" },
      { sanskrit: "Mahadasha", zh: "Mahadasha", en: "Major period", note: "Dasha 的第一層，長度 6 到 20 年不等。" },
      { sanskrit: "Antardasha", zh: "Antardasha", en: "Sub-period", note: "Mahadasha 之下的第二層，也稱 Bhukti。" },
      { sanskrit: "Pratyantardasha", zh: "Pratyantardasha", en: "Sub-sub-period", note: "Antardasha 之下的第三層。" },
    ],
  },
  {
    title: "Yoga 與宮位分類",
    terms: [
      { sanskrit: "Yoga", zh: "Yoga", en: "Planetary combination", note: "星與宮位形成的特定組合。成立只代表盤面符合條件。" },
      { sanskrit: "Kendra", zh: "角宮", en: "Angular houses", note: "第 1、4、7、10 宮。" },
      { sanskrit: "Trikona", zh: "三方宮", en: "Trinal houses", note: "第 1、5、9 宮。" },
      { sanskrit: "Dusthana", zh: "困難宮", en: "Difficult houses", note: "第 6、8、12 宮。" },
      { sanskrit: "Yogakaraka", zh: "Yogakaraka", en: "Yogakaraka", note: "同時主管角宮與三方宮的星。" },
      { sanskrit: "Parivartana", zh: "互容", en: "Mutual exchange", note: "兩顆星各自落在對方主管的星座。" },
    ],
  },
  {
    title: "過運與 Panchang",
    terms: [
      { sanskrit: "Gochara", zh: "過運", en: "Transit", note: "現在天上的星相對於本命盤的位置。" },
      { sanskrit: "Panchang", zh: "Panchang（五支曆）", en: "Panchanga", note: "由 Vara、Tithi、Nakshatra、Yoga、Karana 五項組成的曆法。" },
      { sanskrit: "Vara", zh: "曜日", en: "Weekday", note: "以日出為一天的開始。" },
      { sanskrit: "Tithi", zh: "太陰日", en: "Lunar day", note: "月亮每領先太陽 12° 為一個 Tithi，一個朔望月共 30 個。" },
      { sanskrit: "Karana", zh: "半太陰日", en: "Half lunar day", note: "半個 Tithi，即月亮每領先太陽 6°。" },
      { sanskrit: "Nitya Yoga", zh: "Nitya Yoga", en: "Daily yoga", note: "日月恆星黃經相加後每 13°20′ 為一個，共 27 個；和命盤格局的 Yoga 不同。" },
    ],
  },
];

export default function GlossaryPage() {
  return (
    <div className="stack">
      <h1>術語表</h1>
      <p className="muted">
        梵文拼音、繁體中文與英文對照。Drishti、Yoga、Dasha 以及它們衍生的名稱，在本程式中一律保留梵文拼音。
      </p>
      {GROUPS.map((group) => (
        <section key={group.title} className="stack" aria-labelledby={`g-${group.title}`}>
          <h2 id={`g-${group.title}`}>{group.title}</h2>
          <div className="table-wrap">
            <table className="glossary">
              <thead>
                <tr>
                  <th scope="col">梵文拼音</th>
                  <th scope="col">中文</th>
                  <th scope="col">English</th>
                  <th scope="col">說明</th>
                </tr>
              </thead>
              <tbody>
                {group.terms.map((t) => (
                  <tr key={t.sanskrit}>
                    <th scope="row" lang="sa-Latn">
                      {t.sanskrit}
                    </th>
                    <td>{t.zh}</td>
                    <td lang="en">{t.en}</td>
                    <td className="wrap">{t.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
