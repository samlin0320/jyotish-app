// SPDX-License-Identifier: AGPL-3.0-only
// 「KP」分頁：Krishnamurti Paddhati。
// 概覽：上升、九曜、三王星與十二宮宮頭（Placidus）的星宿主、Sub、Prati、Sookshma、Prana、Deha。
// 主宰歸屬反查：選一顆主星，列出每一層有哪些星體與宮頭歸它管。
// 選項：歲差（預設沿用命盤的 Lahiri，可改選其他歲差，只影響這個分頁）、是否列出天王星、海王星、冥王星。
"use client";

import { useEffect, useState } from "react";
import { GRAHAS } from "@/core/constants";
import {
  KP_LEVELS,
  kpPointRows,
  kpRulerLookup,
  type KpCuspRow,
  type KpLevel,
  type KpLords,
  type KpOuterId,
  type KpPointId,
  type KpPointRow,
  type KpSubject,
} from "@/core/jyotish/kp";
import {
  computeKpTable,
  KP_AYANAMSAS,
  loadKpEphemeris,
  type KpAyanamsaId,
  type KpTable,
} from "@/core/jyotish/kpEphemeris";
import type { GrahaId } from "@/core/types";
import { formatDms } from "@/lib/format";
import { GRAHA_TABLE_ZH } from "@/lib/names";
import type { TermDisplay } from "@/lib/storage";
import { Glyph, signShort, useTerm, type ExtraPanelProps } from "./shared";

type Loaded = { key: string; table: KpTable } | { key: string; table: null };

/** 歲差選項的名稱（各歲差系統通行的名稱） */
const AYANAMSA_LABEL: Record<KpAyanamsaId, string> = {
  lahiri: "Traditional Lahiri",
  trueCitra: "True Lahiri／Chitrapaksha",
  galacticCenterGilBrand: "Galactic Center（Gil Brand）",
  galacticEquatorMidMula: "Galactic Equator mid-Mula",
  trueRevati: "True Revati",
  truePushya: "True Pushya／Pushyapaksha",
  faganBradley: "Fagan-Bradley",
  deLuce: "De Luce",
  raman: "Raman",
  ushashashi: "Ushashashi",
  krishnamurti: "Krishnamurti",
  djwhalKhul: "Djwhal Khul",
  yukteshwar: "Yukteshwar",
  jnBhasin: "J. N. Bhasin",
};

/** 命盤本身的歲差目前只有 Lahiri */
const CHART_AYANAMSA_LABEL = "Lahiri";

/**
 * 這個分頁的選項。切到別的分頁再回來時元件會重新建立，所以把上次的選擇記在模組變數裡；
 * 重新整理頁面後回到預設值。
 */
const remembered: { ayanamsa: KpAyanamsaId | null; showOuter: boolean } = { ayanamsa: null, showOuter: true };

const OUTER_MARK: Record<KpOuterId, Record<TermDisplay, string>> = {
  uranus: { abbr: "Ur", glyph: "♅", zh: "天" },
  neptune: { abbr: "Ne", glyph: "♆", zh: "海" },
  pluto: { abbr: "Pl", glyph: "♇", zh: "冥" },
};
const OUTER_ZH: Record<KpOuterId, string> = { uranus: "天王星", neptune: "海王星", pluto: "冥王星" };

const LEVEL_LABEL: Record<KpLevel, { zh: string; en: string }> = {
  starLord: { zh: "宿主", en: "Nak" },
  sub: { zh: "次主", en: "Sub" },
  prati: { zh: "第三級", en: "Prati" },
  sookshma: { zh: "第四級", en: "Sook" },
  prana: { zh: "第五級", en: "Praana" },
  deha: { zh: "第六級", en: "Deha" },
};

function isOuter(id: KpPointId): id is KpOuterId {
  return id === "uranus" || id === "neptune" || id === "pluto";
}

/** 表格第一欄的對象標記：上升、九曜或三王星 */
function PointMark({ id, withName = false }: { id: KpPointId; withName?: boolean }) {
  const term = useTerm();
  if (id === "asc") {
    return (
      <>
        <span className="glyph asc" title="上升">
          {term === "abbr" ? "As" : "Asc"}
        </span>
        {withName && term !== "abbr" ? "上升" : null}
      </>
    );
  }
  if (isOuter(id)) {
    return (
      <>
        <span className={`glyph${term === "glyph" ? " symbol" : ""}`} title={OUTER_ZH[id]}>
          {OUTER_MARK[id][term]}
        </span>
        {withName && term !== "abbr" ? OUTER_ZH[id] : null}
      </>
    );
  }
  return <Glyph id={id} withName={withName} />;
}

/** 絕對黃經（0 到 360），到角分為止，不進位：118.9785 → 118°58′ */
function formatLongitude(longitude: number): string {
  const totalMinutes = Math.floor(longitude * 60 + 1e-9);
  return `${Math.floor(totalMinutes / 60)}°${String(totalMinutes % 60).padStart(2, "0")}′`;
}

function LordCells({ k, term }: { k: KpLords; term: TermDisplay }) {
  return (
    <>
      {KP_LEVELS.map((level) => (
        <td key={level}>
          <Glyph id={k[level]} />
        </td>
      ))}
      <td title={signShort(k.rashi, term)}>{k.rashi + 1}</td>
      <td>{formatLongitude(k.longitude)}</td>
    </>
  );
}

function Overview({ points, cusps, term }: { points: KpPointRow[]; cusps: KpCuspRow[] | null; term: TermDisplay }) {
  return (
    <div className="table-wrap data-table">
      <table>
        <caption className="sr-only">KP 概覽：各星體與宮頭的六層主星、星座與恆星黃經</caption>
        <thead>
          <tr>
            <th scope="col">對象</th>
            <th scope="col">Nak.</th>
            <th scope="col">Sub</th>
            <th scope="col">Prati</th>
            <th scope="col">Sook</th>
            <th scope="col">Praana</th>
            <th scope="col">Deha</th>
            <th scope="col">星座</th>
            <th scope="col">經度</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.id}>
              <th scope="row">
                <PointMark id={p.id} />
              </th>
              <LordCells k={p} term={term} />
            </tr>
          ))}
          {cusps?.map((c) => (
            <tr key={`h${c.house}`}>
              <th scope="row">{c.house}宮</th>
              <LordCells k={c} term={term} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Subjects({ items }: { items: KpSubject[] }) {
  if (items.length === 0) return <span className="muted">無匹配</span>;
  return (
    <span className="row" style={{ gap: "0.25rem 0.75rem", flexWrap: "wrap" }}>
      {items.map((s) =>
        s.kind === "point" ? (
          <span key={s.id}>
            <PointMark id={s.id} withName />
          </span>
        ) : (
          <span key={`h${s.house}`}>{s.house}宮</span>
        ),
      )}
    </span>
  );
}

function RulerLookup({ points, cusps }: { points: KpPointRow[]; cusps: KpCuspRow[] | null }) {
  const [ruler, setRuler] = useState<GrahaId>("sun");
  const found = kpRulerLookup(ruler, points, cusps ?? []);
  return (
    <>
      <div className="row">
        <label className="pill">
          主宰：
          <select value={ruler} onChange={(e) => setRuler(e.target.value as GrahaId)}>
            {GRAHAS.map((id) => (
              <option key={id} value={id}>
                {GRAHA_TABLE_ZH[id]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="table-wrap data-table">
        <table>
          <caption className="sr-only">主宰歸屬反查：這顆主星在各層管哪些星體與宮頭</caption>
          <thead>
            <tr>
              <th scope="col">歸屬層級</th>
              <th scope="col">對應對象</th>
            </tr>
          </thead>
          <tbody>
            {KP_LEVELS.map((level) => (
              <tr key={level}>
                <th scope="row">
                  {LEVEL_LABEL[level].zh} <span className="muted small">{LEVEL_LABEL[level].en}</span>
                </th>
                <td>
                  <Subjects items={found[level]} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function KpPanel({ chart, profile }: ExtraPanelProps) {
  const term = useTerm();
  const [mode, setMode] = useState<"overview" | "lookup">("overview");
  const [ayanamsa, setAyanamsa] = useState<KpAyanamsaId | null>(remembered.ayanamsa);
  const [showOuter, setShowOuter] = useState(remembered.showOuter);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const { latitude, longitude } = profile.birth;
  const key = [chart.meta.julianDay, chart.meta.node, latitude, longitude, chart.lagna ? "t" : "n", ayanamsa ?? "chart"].join("|");

  useEffect(() => {
    let cancelled = false;
    loadKpEphemeris()
      .then((eph) => {
        if (!cancelled) setLoaded({ key, table: computeKpTable(chart, latitude, longitude, eph, ayanamsa) });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, table: null });
      });
    return () => {
      cancelled = true;
    };
    // key 已經涵蓋 chart 與歲差選項裡會影響結果的欄位
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, latitude, longitude]);

  const current = loaded && loaded.key === key ? loaded : null;
  const table = current?.table ?? null;
  // 星曆還沒載入（或載入失敗）時，沿用命盤歲差的情況下可以先列出上升與九曜
  const allPoints = table ? table.points : ayanamsa === null ? kpPointRows(chart) : [];
  const points = showOuter ? allPoints : allPoints.filter((p) => !isOuter(p.id));
  const cusps = table ? table.cusps : null;

  return (
    <div className="stack">
      <div className="row" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
        <label className="pill">
          查看：
          <select value={mode} onChange={(e) => setMode(e.target.value as "overview" | "lookup")}>
            <option value="overview">概覽</option>
            <option value="lookup">主宰歸屬反查</option>
          </select>
        </label>
        <label className="pill">
          歲差：
          <select
            value={ayanamsa ?? "chart"}
            onChange={(e) => {
              const next = e.target.value === "chart" ? null : (e.target.value as KpAyanamsaId);
              remembered.ayanamsa = next;
              setAyanamsa(next);
            }}
          >
            <option value="chart">與命盤相同（{CHART_AYANAMSA_LABEL}）</option>
            {KP_AYANAMSAS.map((id) => (
              <option key={id} value={id}>
                {AYANAMSA_LABEL[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="pill">
          <input
            type="checkbox"
            checked={showOuter}
            onChange={(e) => {
              remembered.showOuter = e.target.checked;
              setShowOuter(e.target.checked);
            }}
          />
          顯示天海冥
        </label>
        <span className="spacer" />
        <span className="muted small">本命 D1</span>
      </div>

      <p className="muted small">
        宮頭使用 Placidus 宮位制。
        {table ? (
          <>
            {" "}
            歲差 {table.ayanamsa ? AYANAMSA_LABEL[table.ayanamsa] : CHART_AYANAMSA_LABEL}{" "}
            {formatDms(table.ayanamsaApplied)}。
          </>
        ) : null}
      </p>

      {!current ? (
        <p className="muted small">正在計算…</p>
      ) : !table ? (
        <p className="notice" role="note">
          星曆載入失敗，三王星、宮頭與其他歲差暫時算不出來。請重新整理頁面再試一次。
        </p>
      ) : table.cuspStatus === "no-time" ? (
        <p className="notice" role="note">
          出生時間不明，沒有上升，無法計算宮頭，這裡只列出星體。
        </p>
      ) : table.cuspStatus === "polar" ? (
        <p className="notice" role="note">
          出生地的緯度在極圈以內，Placidus 宮位制在這裡沒有定義，所以不列出宮頭，只列出星體。
        </p>
      ) : null}

      {mode === "overview" ? (
        <Overview points={points} cusps={cusps} term={term} />
      ) : (
        <RulerLookup points={points} cusps={cusps} />
      )}

      <p className="muted small">
        KP 傳統上用 Krishnamurti 歲差，本頁預設與全站一致用 Lahiri，可以用上面的「歲差」改選；改選只影響這個分頁。每個月宿依
        Vimshottari 年數比例分成九段得到 Sub，往下各層用同樣的方法再分，每一層從上一層的主星起算。天王星、海王星、冥王星只是被查的對象，不當任何一層的主星。
      </p>
    </div>
  );
}
