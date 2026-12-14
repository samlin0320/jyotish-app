// SPDX-License-Identifier: AGPL-3.0-only
// 星宿關係頁的兩種畫面：單人（一張輪盤）與雙人（兩張輪盤互看）。只負責顯示，資料由外層算好傳進來。
import {
  DAY_MANSIONS,
  MANSION_METHODS,
  mansionPair,
  mansionWheel,
  type MansionFacts,
  type MansionMethod,
  type MansionOptions,
  type MansionRelation,
} from "@/core/jyotish/mansion";
import {
  CYCLE_LABEL,
  DISTANCE_LABEL,
  MANSION_METHOD_LABEL,
  SOLAR_TIME_LABEL,
  clockText,
  dayMansionName,
  lunarDateText,
  mansionName,
  weekdayPlanetName,
  type MansionFactsByMethod,
} from "@/lib/mansionView";
import { MansionWheel } from "./mansion-wheel";

/** 輪盤以哪一宿為起點：本命宿或出生那天的值日宿 */
export type MansionViewKind = "natal" | "day";

export const VIEW_LABEL: Record<MansionViewKind, string> = { natal: "本命宿", day: "值日宿" };

export interface PersonMansions {
  label: string;
  facts: MansionFactsByMethod;
  timeUnknown: boolean;
}

function centerOf(facts: MansionFacts, view: MansionViewKind): number {
  return view === "natal" ? facts.natal : facts.dayMansionIn27;
}

function relationText(r: MansionRelation): string {
  return r.distance === "none" ? r.name : `${r.name}（${DISTANCE_LABEL[r.distance]}）`;
}

function Legend({ withMark }: { withMark: boolean }) {
  return (
    <ul className="mw-legend" aria-label="圖例">
      <li>
        <span className="mw-swatch none" aria-hidden="true" />
        本命宿與命、業、胎
      </li>
      <li>
        <span className="mw-swatch near" aria-hidden="true" />
        近距離
      </li>
      <li>
        <span className="mw-swatch mid" aria-hidden="true" />
        中距離
      </li>
      <li>
        <span className="mw-swatch far" aria-hidden="true" />
        遠距離
      </li>
      {withMark ? (
        <li>
          <span className="mw-swatch mark" aria-hidden="true" />
          對方的宿
        </li>
      ) : null}
    </ul>
  );
}

/** 一個人的基本資料：農曆月日、時刻、值日宿、本命曜 */
function FactsLine({ facts, options }: { facts: MansionFacts; options: MansionOptions }) {
  const ox = DAY_MANSIONS[facts.dayMansion] === "牛";
  return (
    <ul className="mw-facts">
      <li>
        {lunarDateText(facts.lunar)}　{clockText(facts.minutesOfDay)}（{SOLAR_TIME_LABEL[options.solarTime]}）
      </li>
      <li>
        值日宿 <strong>{dayMansionName(facts.dayMansion)}</strong>
        {ox ? `（二十七宿裡當成${mansionName(facts.dayMansionIn27)}）` : ""}
      </li>
      <li>
        本命曜 <strong>{weekdayPlanetName(facts.weekday)}</strong>
        <span className="muted">（{options.weekdayFromSunrise ? "日出換曜" : "跟著日期換"}）</span>
      </li>
    </ul>
  );
}

function MethodTable({ people, method }: { people: PersonMansions[]; method: MansionMethod }) {
  const pair = people.length === 2;
  return (
    <div className="table-wrap">
      <table>
        <caption className="muted small" style={{ textAlign: "start", captionSide: "top" }}>
          四種算法的本命宿{pair ? "與互看的關係" : ""}
        </caption>
        <thead>
          <tr>
            <th scope="col">算法</th>
            {people.map((p) => (
              <th scope="col" key={p.label}>
                {p.label}
              </th>
            ))}
            {pair ? (
              <>
                <th scope="col">
                  {people[0].label}看{people[1].label}
                </th>
                <th scope="col">
                  {people[1].label}看{people[0].label}
                </th>
              </>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {MANSION_METHODS.map((m) => {
            const relation = pair ? mansionPair(people[0].facts[m].natal, people[1].facts[m].natal) : null;
            return (
              <tr key={m} className={m === method ? "mw-current" : undefined}>
                <th scope="row">{MANSION_METHOD_LABEL[m]}</th>
                {people.map((p) => (
                  <td key={p.label}>{mansionName(p.facts[m].natal)}</td>
                ))}
                {relation ? (
                  <>
                    <td>{relationText(relation.aSeesB)}</td>
                    <td>{relationText(relation.bSeesA)}</td>
                  </>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function WheelTable({ center }: { center: number }) {
  return (
    <details>
      <summary>用表格看這張盤</summary>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">順位</th>
              <th scope="col">宿</th>
              <th scope="col">關係</th>
              <th scope="col">輪</th>
              <th scope="col">距離</th>
            </tr>
          </thead>
          <tbody>
            {mansionWheel(center).map(({ mansion, relation }) => (
              <tr key={mansion}>
                <td className="num">{relation.position + 1}</td>
                <td>{mansionName(mansion)}</td>
                <td>{relation.name}</td>
                <td>{CYCLE_LABEL[relation.cycle]}</td>
                <td>{relation.distance === "none" ? "—" : DISTANCE_LABEL[relation.distance]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function SingleView({
  person,
  method,
  view,
  options,
}: {
  person: PersonMansions;
  method: MansionMethod;
  view: MansionViewKind;
  options: MansionOptions;
}) {
  const facts = person.facts[method];
  const center = centerOf(facts, view);
  return (
    <section className="card stack" aria-label={`${person.label}的星宿盤`}>
      <div className="mw-hero">
        <span className="mw-hero-label">{view === "natal" ? `本命宿・${MANSION_METHOD_LABEL[method]}` : "出生那天的值日宿"}</span>
        <h2 className="mw-hero-name">{mansionName(center)}</h2>
      </div>
      <FactsLine facts={facts} options={options} />
      <MansionWheel center={center} caption={VIEW_LABEL[view]} />
      <Legend withMark={false} />
      <WheelTable center={center} />
      <MethodTable people={[person]} method={method} />
    </section>
  );
}

function PairSummary({ a, b, method }: { a: PersonMansions; b: PersonMansions; method: MansionMethod }) {
  const fa = a.facts[method];
  const fb = b.facts[method];
  const natal = mansionPair(fa.natal, fb.natal);
  const day = mansionPair(fa.dayMansionIn27, fb.dayMansionIn27);
  const rows: [string, string, string, MansionRelation, MansionRelation][] = [
    ["本命宿", mansionName(fa.natal), mansionName(fb.natal), natal.aSeesB, natal.bSeesA],
    ["值日宿", dayMansionName(fa.dayMansion), dayMansionName(fb.dayMansion), day.aSeesB, day.bSeesA],
  ];
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">項目</th>
            <th scope="col">{a.label}</th>
            <th scope="col">{b.label}</th>
            <th scope="col">
              {b.label}在{a.label}的盤上
            </th>
            <th scope="col">
              {a.label}在{b.label}的盤上
            </th>
            <th scope="col">距離</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([title, left, right, aSeesB, bSeesA]) => (
            <tr key={title}>
              <th scope="row">{title}</th>
              <td>{left}</td>
              <td>{right}</td>
              <td>{aSeesB.name}</td>
              <td>{bSeesA.name}</td>
              <td>{aSeesB.distance === "none" ? "—" : DISTANCE_LABEL[aSeesB.distance]}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">本命曜</th>
            <td>{weekdayPlanetName(fa.weekday)}</td>
            <td>{weekdayPlanetName(fb.weekday)}</td>
            <td colSpan={3} className="muted">
              只列出兩人的本命曜
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function PairView({
  a,
  b,
  method,
  view,
  options,
}: {
  a: PersonMansions;
  b: PersonMansions;
  method: MansionMethod;
  view: MansionViewKind;
  options: MansionOptions;
}) {
  const centerA = centerOf(a.facts[method], view);
  const centerB = centerOf(b.facts[method], view);
  return (
    <section className="card stack" aria-label={`${a.label}與${b.label}的星宿關係`}>
      <PairSummary a={a} b={b} method={method} />
      <div className="mw-pair">
        {(
          [
            [a, centerA, b, centerB],
            [b, centerB, a, centerA],
          ] as const
        ).map(([self, center, other, otherCenter]) => (
          <div className="stack" key={self.label}>
            <h3 style={{ margin: 0 }}>
              {self.label}的盤 <span className="tag">{VIEW_LABEL[view]}</span>
            </h3>
            <FactsLine facts={self.facts[method]} options={options} />
            <MansionWheel center={center} caption={`${self.label}・${VIEW_LABEL[view]}`} mark={{ mansion: otherCenter, label: other.label }} />
          </div>
        ))}
      </div>
      <Legend withMark />
      <MethodTable people={[a, b]} method={method} />
    </section>
  );
}
