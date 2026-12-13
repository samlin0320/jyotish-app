// SPDX-License-Identifier: AGPL-3.0-only
// 命盤頁下方各個分頁的內容。
"use client";

import { useState } from "react";
import { RASHI_LORDS } from "@/core/constants";
import type { ChartFacts, GrahaId } from "@/core/types";
import { BHAVA_SYSTEM_LABEL } from "@/lib/settingsOptions";
import { bhavaView } from "@/lib/chartOptions";
import { OUTER_ABBR, OUTER_ZH, charaKarakas, chartDegree, vargaOf, vargaPositionOf, vargaRows, type ChartKind } from "@/lib/chartItems";
import { navamsaRashiOf } from "@/core/zodiac";
import { formatTime } from "@/lib/format";
import {
  DIGNITY_ZH,
  GRAHA_SANSKRIT,
  GRAHA_SYMBOL,
  GRAHA_ZH,
  KARANA_SANSKRIT,
  NAKSHATRA_SANSKRIT,
  NAKSHATRA_ZH,
  NITYA_YOGA_SANSKRIT,
  RASHI_SANSKRIT,
  RASHI_ZH,
  VARA_SANSKRIT,
  VARA_ZH,
  tithiLabel,
} from "@/lib/names";
import { DEFAULT_PREFS, usePrefs } from "@/lib/storage";
import { YOGA_TEXT, reasonText } from "@/lib/yogaText";
import { YOGA_RULE_COUNT } from "@/core/yoga";
import { Glyph, nakshatraName as termNakshatra, signDegree, signShort, useTerm } from "./extra/shared";


function nakshatraName(index: number): string {
  return `${NAKSHATRA_SANSKRIT[index]}（${NAKSHATRA_ZH[index]}）`;
}

/* ---------- 行星 ---------- */

type PlanetsMode = "overview" | "dignity" | "precise";

/** 小數八位的度數；沒有資料時顯示「—」 */
function preciseDegree(value: number | undefined): string {
  return value === undefined || !Number.isFinite(value) ? "—" : value.toFixed(8);
}

/** 本命精確坐標：本命盤（D1）的黃經、黃緯與每日速度，度數到小數八位 */
function PreciseTable({ chart, showOuter }: { chart: ChartFacts; showOuter: boolean }) {
  const term = useTerm();
  return (
    <div className="stack">
      <div className="table-wrap data-table">
        <table>
          <caption className="sr-only">本命精確坐標</caption>
          <thead>
            <tr>
              <th scope="col">行星</th>
              <th scope="col">黃經（度）</th>
              <th scope="col">黃緯（度）</th>
              <th scope="col">速度（度／日）</th>
            </tr>
          </thead>
          <tbody>
            {chart.lagna ? (
              <tr>
                <th scope="row">
                  <span className="glyph asc">{term === "abbr" ? "As" : "Asc"}</span>
                  {term === "abbr" ? null : "上升(As)"}
                </th>
                <td className="num">{preciseDegree(chart.lagna.longitude)}</td>
                <td className="num">—</td>
                <td className="num">—</td>
              </tr>
            ) : null}
            {chart.grahas.map((g) => (
              <tr key={g.id}>
                <th scope="row">
                  <Glyph id={g.id} withName />
                </th>
                <td className="num">{preciseDegree(g.longitude)}</td>
                <td className="num">{preciseDegree(g.latitude)}</td>
                <td className="num">{preciseDegree(g.speed)}</td>
              </tr>
            ))}
            {showOuter
              ? chart.outer.map((o) => (
                  <tr key={o.id}>
                    <th scope="row">{term === "abbr" ? OUTER_ABBR[o.id] : `${OUTER_ZH[o.id]}(${OUTER_ABBR[o.id]})`}</th>
                    <td className="num">{preciseDegree(o.longitude)}</td>
                    <td className="num">{preciseDegree(o.latitude)}</td>
                    <td className="num">{preciseDegree(o.speed)}</td>
                  </tr>
                ))
              : null}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        黃經是 0 到 360 度、已依設定扣除歲差的本命位置（不隨上方主盤切換分盤而變）；速度是每日黃經的變化，負值代表逆行。上升沒有黃緯與速度。
      </p>
    </div>
  );
}

export function PlanetsPanel({
  chart,
  kind,
  selected,
  onSelect,
}: {
  chart: ChartFacts;
  /** 主盤目前顯示的盤種：表格列出這張盤的星座與宮位 */
  kind: ChartKind;
  selected: GrahaId | null;
  onSelect: (id: GrahaId) => void;
}) {
  const [mode, setMode] = useState<PlanetsMode>("overview");
  const term = useTerm();
  const n = vargaOf(kind);
  const prefs = usePrefs();
  const rows = vargaRows(chart, n, prefs?.vargaMethods);
  const karakas = charaKarakas(chart.grahas, { scheme: prefs?.karakaScheme, rahu: prefs?.rahuKaraka });
  const moonRashi = rows.find((r) => r.id === "moon")!.position.rashi;
  const lagnaRow = rows.find((r) => r.id === "lagna");
  const refRashi = kind === "moon" ? moonRashi : (lagnaRow?.position.rashi ?? null);
  // Bhava 盤的宮位看黃經落在哪一段（上升點前後各 15° 是第一宮），其他盤種看星座
  const bhava = kind === "bhava" ? bhavaView(chart, prefs) : null;
  const houseOf = (position: { rashi: number }, natalLongitude: number) => {
    if (kind === "bhava") return bhava ? `${bhava.houseOf(natalLongitude)}宮` : "—";
    return refRashi === null ? "—" : `${((position.rashi - refRashi + 12) % 12) + 1}宮`;
  };
  const outerRows = prefs?.showOuterPlanets ? chart.outer.map((o) => ({ o, position: vargaPositionOf(o.longitude, n, prefs.vargaMethods) })) : [];
  return (
    <div className="stack">
      <div className="row">
        <label className="pill">
          查看：
          <select value={mode} onChange={(e) => setMode(e.target.value as PlanetsMode)}>
            <option value="overview">概覽</option>
            <option value="dignity">狀態與 Navamsa</option>
            <option value="precise">本命精確坐標</option>
          </select>
        </label>
        <span className="spacer" />
        <span className="muted small">本命 {kind === "moon" ? "Mo" : kind === "bhava" ? "Bhava" : `D${n}`}</span>
      </div>
      {mode === "precise" ? (
        <PreciseTable chart={chart} showOuter={!!prefs?.showOuterPlanets} />
      ) : (
      <div className="table-wrap data-table">
        <table>
          <caption className="sr-only">各星的位置</caption>
          <thead>
            {mode === "overview" ? (
              <tr>
                <th scope="col">行星</th>
                <th scope="col">黃道經度</th>
                <th scope="col">速度</th>
                <th scope="col">宮位</th>
                <th scope="col">星宿</th>
                <th scope="col">宿主</th>
                <th scope="col">pada</th>
                <th scope="col">指標</th>
              </tr>
            ) : (
              <tr>
                <th scope="col">行星</th>
                <th scope="col">黃道經度</th>
                <th scope="col">狀態</th>
                <th scope="col">Navamsa</th>
              </tr>
            )}
          </thead>
          <tbody>
            {rows.map((row) => {
              const g = row.id === "lagna" ? null : chart.grahas.find((x) => x.id === row.id)!;
              const base = g ?? chart.lagna!;
              return (
                <tr key={row.id}>
                  <th scope="row">
                    {g ? (
                      <button
                        type="button"
                        className="link-button plain"
                        aria-pressed={selected === g.id}
                        onClick={() => onSelect(g.id)}
                      >
                        <Glyph id={g.id} withName />
                      </button>
                    ) : (
                      <>
                        <span className="glyph asc">{term === "abbr" ? "As" : "Asc"}</span>
                        {term === "abbr" ? null : "上升(As)"}
                      </>
                    )}
                  </th>
                  <td className="num">{signDegree(row.position.rashi, row.position.degree, term)}</td>
                  {mode === "overview" ? (
                    <>
                      <td>{g?.retrograde ? "逆" : "順"}</td>
                      <td className="num">{houseOf(row.position, base.longitude)}</td>
                      <td>{termNakshatra(base.nakshatra.index, term)}</td>
                      <td>
                        <Glyph id={base.nakshatra.lord} />
                      </td>
                      <td className="num">{base.nakshatra.pada}</td>
                      <td>{g ? (karakas[g.id] ?? "") : ""}</td>
                    </>
                  ) : (
                    <>
                      <td>
                        {g && g.dignity !== "none" && g.dignity !== "neutral" ? DIGNITY_ZH[g.dignity] : ""}
                        {g?.retrograde ? <span className="tag">逆行</span> : null}
                        {g?.combust ? <span className="tag">燃燒</span> : null}
                        {base.vargottama ? <span className="tag">Vargottama</span> : null}
                      </td>
                      <td>{signShort(base.navamsaRashi, term)}</td>
                    </>
                  )}
                </tr>
              );
            })}
            {outerRows.map(({ o, position }) => (
              <tr key={o.id}>
                <th scope="row">
                  {term === "abbr" ? OUTER_ABBR[o.id] : `${OUTER_ZH[o.id]}(${OUTER_ABBR[o.id]})`}
                </th>
                <td className="num">{signDegree(position.rashi, position.degree, term)}</td>
                {mode === "overview" ? (
                  <>
                    <td>{o.retrograde ? "逆" : "順"}</td>
                    <td className="num">{houseOf(position, o.longitude)}</td>
                    <td>{termNakshatra(o.nakshatra.index, term)}</td>
                    <td>
                      <Glyph id={o.nakshatra.lord} />
                    </td>
                    <td className="num">{o.nakshatra.pada}</td>
                    <td />
                  </>
                ) : (
                  <>
                    <td>{o.retrograde ? <span className="tag">逆行</span> : null}</td>
                    <td>{signShort(navamsaRashiOf(o.longitude), term)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      <p className="muted small">
        點行星的名稱可以在盤面上看到它的 Drishti。黃道經度與宮位是上方主盤那一張盤（{kind === "moon" ? "Mo" : `D${n}`}
        ）的位置；星宿、宿主、pada 一律是本命黃經的。指標是 Jaimini 的變動指標星（依星座內度數由大到小排列；是否納入羅睺、羅睺的度數怎麼算，可以在設定裡改）。
      </p>
    </div>
  );
}

/* ---------- 宮 ---------- */

export function HousesPanel({ chart, kind = "d1" }: { chart: ChartFacts; kind?: ChartKind }) {
  const prefs = usePrefs();
  if (!chart.lagna) return <p className="muted">出生時間不明，沒有上升，無法列出宮位。</p>;
  const lagna = chart.lagna;
  if (kind === "bhava") {
    const view = bhavaView(chart, prefs)!;
    const houses = view.houses;
    const p = prefs ?? DEFAULT_PREFS;
    return (
      <div className="stack">
        <div className="row">
          <span className="spacer" />
          <span className="muted small">
            本命 Bhava・{BHAVA_SYSTEM_LABEL[p.bhavaSystem]}
            {p.bhavaVarga === 1 ? "" : `・D${p.bhavaVarga}`}
          </span>
        </div>
        <div className="table-wrap data-table">
          <table>
            <caption className="sr-only">Bhava 盤十二宮的宮頭、起點、中點、終點與宮內的星</caption>
            <thead>
              <tr>
                <th scope="col">宮</th>
                <th scope="col">星座</th>
                <th scope="col">Cusp</th>
                <th scope="col">Start</th>
                <th scope="col">Middle</th>
                <th scope="col">End</th>
                <th scope="col">星體</th>
              </tr>
            </thead>
            <tbody>
              {houses.map((h) => {
                const inside = chart.grahas.filter((g) => view.houseOf(g.longitude) === h.house);
                const hasLagna = view.houseOf(lagna.longitude) === h.house;
                return (
                  <tr key={h.house}>
                    <th scope="row">{h.house}</th>
                    <td>{RASHI_ZH[h.rashi]}</td>
                    <td className="num">{chartDegree(h.cusp)}</td>
                    <td className="num">{chartDegree(h.start)}</td>
                    <td className="num">{chartDegree(h.middle)}</td>
                    <td className="num">{chartDegree(h.end)}</td>
                    <td>
                      <span className="mark-list">
                        {hasLagna ? <span className="glyph asc">As</span> : null}
                        {inside.map((g) => (
                          <Glyph key={g.id} id={g.id} />
                        ))}
                        {!hasLagna && inside.length === 0 ? "-" : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          分宮制、參考點、第一宮以參考點為中點或起點，都可以在設定頁的「Bhava 宮位」更改；預設是等宮制，
          上升點的度數是第一宮的中點，每一宮 30°。Cusp、Start、Middle、End 是從牡羊 0° 起算的黃經（0° 到
          360°）。靠近宮界的星，宮位可能和整宮制差一宮。
        </p>
      </div>
    );
  }
  return (
    <div className="table-wrap data-table">
      <table>
        <caption className="sr-only">十二宮的星座、宮主星與宮內的星</caption>
        <thead>
          <tr>
            <th scope="col">宮位</th>
            <th scope="col">星座</th>
            <th scope="col">宮主星</th>
            <th scope="col">宮內星體</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 12 }, (_, i) => {
            const rashi = (lagna.rashi + i) % 12;
            const inside = chart.grahas.filter((g) => g.rashi === rashi);
            return (
              <tr key={i}>
                <th scope="row">{i + 1}宮</th>
                <td>{RASHI_ZH[rashi]}</td>
                <td>
                  <Glyph id={RASHI_LORDS[rashi]} withName />
                </td>
                <td>
                  {i === 0 ? (
                    <span className="glyph asc" title="上升">
                      Asc
                    </span>
                  ) : null}
                  {inside.map((g) => (
                    <span key={g.id} className={`glyph g-${g.id}`} title={GRAHA_ZH[g.id]}>
                      {GRAHA_SYMBOL[g.id]}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 月宿 ---------- */

export function NakshatraPanel({ chart }: { chart: ChartFacts }) {
  const moon = chart.grahas.find((g) => g.id === "moon")!;
  const n = moon.nakshatra;
  const rows = [
    ...(chart.lagna ? [{ key: "lagna", name: "上升", nak: chart.lagna.nakshatra }] : []),
    ...chart.grahas.map((g) => ({ key: g.id, name: GRAHA_ZH[g.id], nak: g.nakshatra })),
  ];
  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="janma-title">
        <h2 id="janma-title">命宿（月亮所在的月宿）</h2>
        <dl className="facts">
          <dt>月宿</dt>
          <dd>
            {nakshatraName(n.index)}，27 宿中的第 {n.index + 1} 宿
          </dd>
          <dt>Pada</dt>
          <dd>第 {n.pada} 足（每宿分四足，每足 3°20′）</dd>
          <dt>宿主星</dt>
          <dd>
            {GRAHA_ZH[n.lord]}（{GRAHA_SANSKRIT[n.lord]}）
          </dd>
          <dt>已走過</dt>
          <dd>{(n.fraction * 100).toFixed(1)}%</dd>
        </dl>
        <p className="muted small">
          命宿的宿主星決定 Vimshottari Dasha 從哪一顆星開始；月亮在宿內走了多少，決定第一段 Dasha 還剩多久。
        </p>
      </section>
      <div className="table-wrap">
        <table>
          <caption className="sr-only">各星所在的月宿</caption>
          <thead>
            <tr>
              <th scope="col">星</th>
              <th scope="col">月宿</th>
              <th scope="col">Pada</th>
              <th scope="col">宿主星</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.name}</th>
                <td>{nakshatraName(r.nak.index)}</td>
                <td className="num">{r.nak.pada}</td>
                <td>{GRAHA_ZH[r.nak.lord]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}


export function YogaPanel({ chart }: { chart: ChartFacts }) {
  const matched = chart.yogas.filter((y) => y.matched);
  const unmatched = chart.yogas.filter((y) => !y.matched);
  const skipped = YOGA_RULE_COUNT - chart.yogas.length;
  return (
    <div className="stack">
      <p className="muted small">
        這裡依固定規則檢查了 {chart.yogas.length} 條 Yoga，成立 {matched.length} 條。
        {skipped > 0 ? `另有 ${skipped} 條需要上升星座才能判斷，因為出生時間不明而略過。` : ""}
        Yoga 是否成立只代表盤面符合條件；實際表現還要看星的強弱與 Dasha，各派的判定條件也不盡相同。
      </p>
      {matched.length === 0 ? <p>這張盤沒有符合目前規則的 Yoga。</p> : null}
      <div>
        {matched.map((y) => {
          const text = YOGA_TEXT[y.rule];
          return (
            <details key={y.rule} className="yoga-item" open={matched.length <= 4}>
              <summary>
                {text.name} <span className="tag">{text.group}</span>
              </summary>
              <p className="small" style={{ marginBlockStart: "0.4rem" }}>
                <strong>成立條件：</strong>
                {text.condition}
              </p>
              <p className="small" style={{ marginBlockEnd: 0 }}>
                <strong>這張盤的依據：</strong>
              </p>
              <ul className="small">
                {y.because.map((r, i) => (
                  <li key={i}>{reasonText(r)}</li>
                ))}
              </ul>
              {y.notes.length > 0 ? (
                <>
                  <p className="small" style={{ marginBlockEnd: 0 }}>
                    <strong>需要留意：</strong>
                  </p>
                  <ul className="small">
                    {y.notes.map((r, i) => (
                      <li key={i}>{reasonText(r)}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              <p className="small muted">{text.meaning}</p>
            </details>
          );
        })}
      </div>
      {unmatched.length > 0 ? (
        <details>
          <summary>沒有成立的規則（{unmatched.length} 條）</summary>
          <ul className="small">
            {unmatched.map((y) => (
              <li key={y.rule}>
                <strong>{YOGA_TEXT[y.rule].name}</strong>：{YOGA_TEXT[y.rule].condition}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/* ---------- Panchang ---------- */

export function PanchangPanel({ chart, tzId }: { chart: ChartFacts; tzId: string }) {
  const p = chart.panchang;
  const tithi = tithiLabel(p.tithi);
  return (
    <div className="stack">
      <dl className="facts">
        <dt>Vara（曜日）</dt>
        <dd>
          {VARA_SANSKRIT[p.vara]}（{VARA_ZH[p.vara]}）
        </dd>
        <dt>Tithi（太陰日）</dt>
        <dd>
          {tithi.sanskrit}（{tithi.zh}）
        </dd>
        <dt>Nakshatra（月宿）</dt>
        <dd>{nakshatraName(p.nakshatra)}</dd>
        <dt>Nitya Yoga</dt>
        <dd>{NITYA_YOGA_SANSKRIT[p.yoga]}</dd>
        <dt>Karana（半太陰日）</dt>
        <dd>{KARANA_SANSKRIT[p.karana]}</dd>
        <dt>日出</dt>
        <dd>{p.sunrise === null ? "當天沒有日出" : formatTime(p.sunrise, tzId)}</dd>
        <dt>日落</dt>
        <dd>{p.sunset === null ? "—" : formatTime(p.sunset, tzId)}</dd>
      </dl>
      <p className="muted small">
        Panchang 是出生當下的五項曆法要素。Vara 以日出為一天的開始，所以日出前出生的人，曜日會算前一天。
        {p.varaBySunrise ? "" : "這個地點當天沒有日出，曜日改以民用日期判定。"}
        Nitya Yoga 是曆法上的 27 種日月組合，和「Yoga」分頁中的命盤格局是兩回事。
      </p>
      <p className="muted small">
        月亮星座：{RASHI_ZH[chart.grahas.find((g) => g.id === "moon")!.rashi]}（
        {RASHI_SANSKRIT[chart.grahas.find((g) => g.id === "moon")!.rashi]}）
      </p>
    </div>
  );
}
