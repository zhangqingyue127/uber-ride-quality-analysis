/// <reference types="vite/client" />
import timings from "../output/benchmark_month.csv?raw";
const [detailMs,hourlyMs]=timings.trim().split("\n").slice(1).map(row=>Number(row.split(",")[4]))
import { zh, chooseLanguage, L, tr, dateLabel } from "./locale";
import React, { useState as state, useEffect as effect, useRef } from "react";
import { createRoot } from "react-dom/client";
import * as ec from "echarts";
import {
  MapPinned,
  Activity,
  Layers,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  RotateCcw,
  Download,
  ChevronRight,
  FolderCheck,
  ShieldCheck,
  Plane,
  SlidersHorizontal,
  MapPin,
  Clock3,
  Plus,
  Minus,
  LocateFixed,
  ChartNoAxesCombined,
} from "lucide-react";
import "./style.css";
import { snapshot } from "./snapshot";
const published=(import.meta as any).env.MODE==="pages";

const num = (v: any) => (v == null ? "—" : v.toLocaleString("en-US")),
  fix = (v: any) => (v == null ? "—" : v.toFixed(2)),
  pct = (v: any) => (v == null ? "—" : fix(v * 100) + "%"),
  pp = (v: any) =>
    v == null ? "—" : (v > 0 ? "+" : "") + fix(v * 100) + L(" pp"," 个百分点"),
  hr = (x: number) => String(x).padStart(2, "0") + ":00";
const arr = (n: number) => Array.from({ length: n }, (_, i) => i);
const init = (s = 0) => ({
  s,
  a: s ? 6 : 1,
  b: s ? 19 : 31,
  z: 0,
  h: -1,
  w: 0,
  r: 0,
  k: 0,
});
const pages = [
  "Operations overview",
  "Regional investigation",
  "Case review",
  "Data quality",
  "Trip explorer",
];
const kinds = [
  "All area types",
  "Airport",
  "Commercial",
  "Residential",
  "Mixed / other",
  "Limited data",
  "Outside / unknown",
];
let M: any, Z: any, go: any, f: any, back: any, lookup: any;
function useData(url: string) {
  const [v, set] = state<any>({});
  effect(() => {
    const c = new AbortController();
    (published ? snapshot(url) : fetch(url, { signal: c.signal })
      .then((x) => {
        if (!x.ok) throw Error(x.statusText);
        return x.json();
      }))
      .then((data) => { if(!c.signal.aborted)set({ url, data }) })
      .catch((e) => {
        if (!c.signal.aborted) set({ url, error: e.message });
      });
    return () => c.abort();
  }, [url]);
  return v.url === url ? v : {};
}
function Loading({ v }: { v: any }) {
  return (
    <div className="empty">
      {v.error ? (
        <span>
          {L("Query failed ·","查询失败 ·")} {v.error}{" "}
          <button onClick={() => location.reload()}>{L("Retry","重试")}</button>
        </span>
      ) : (
        <>
          <i className="spinner" />
          {published ? L("Loading historical data…","正在加载历史数据…") : L("Querying local trip records…","正在查询本地行程…")}
        </>
      )}
    </div>
  );
}
const params = (x: any) => new URLSearchParams(x).toString();
function Sel({ value, on, opts, label, icon: Icon }: any) {
  return (
    <label className="sel">
      {Icon && <Icon size={15} />}
      <select
        aria-label={tr(label)}
        title={tr(label)}
        value={value}
        onChange={(e) => on(e.target.value)}
      >
        {opts.map((o: any, i: number) => (
          <option key={i} value={Array.isArray(o) ? o[0] : i}>
            {tr(Array.isArray(o) ? o[1] : o)}
          </option>
        ))}
      </select>
    </label>
  );
}
function Filters({ side = false }: any) {
  const sel = (key: string, label: string, opts: any[], icon?: any) => (
    <Sel
      {...{ label, opts, icon }}
      value={f[key]}
      on={(v: string) => go({ [key]: +v })}
    />
  );
  const days = arr(f.s ? 14 : 31).map((i) => i + (f.s ? 6 : 1));
  return (
    <div className={"filters " + (side ? "vertical" : "")}>
      <div className="dates">
        <CalendarDays size={15} />
        {sel(
          "a",
          "From",
          days.filter((i) => i <= f.b).map((i) => [i, "Jan " + i]),
        )}
        –
        {sel(
          "b",
          "To",
          days.filter((i) => i >= f.a).map((i) => [i, "Jan " + i + ", 2025"]),
        )}
      </div>
      {sel(
        "z",
        "Pickup zone",
        [
          [0, "All pickup zones"],
          ...M.zones
            .filter((x: any) => !f.s || [132, 161, 255].includes(x.zid))
            .map((x: any) => [x.zid, x.zone + " · " + x.zid]),
        ],
        MapPin,
      )}
      {sel(
        "h",
        "Hour",
        [
          [-1, "All hours"],
          ...arr(24).map((i) => [i, hr(i) + " – " + hr(i).slice(0, 2) + ":59"]),
        ],
        Clock3,
      )}
      {sel("w", "Day type", ["All days", "Weekdays", "Weekends"])}
      {sel(
        "r",
        "Exception",
        [
          [0, "All trip types"],
          [-1, "Any flagged trip"],
          ...M.rules.map((x: string, i: number) => [2 ** i, x]),
        ],
        SlidersHorizontal,
      )}
      {!f.s && sel("k", "Area type", kinds)}
      <button className="quiet" onClick={() => go(init(f.s))}>
        <RotateCcw size={14} />
        {L("Reset","重置")}
      </button>
    </div>
  );
}
const trip = (extra = 0, x = {}) => go({ ...x, page: 4, extra });
function Strip({ t }: any) {
  return (
    <div className="strip">
      {[
        ["Valid trips", num(t.valid), 0],
        ["Mean wait", fix(t.mean), "min"],
        ["P90 wait", fix(t.pct?.[1] / 60 || (t.valid ? 0 : null)), "min"],
        ["Timeout rate", pct(t.rate), 1],
        ["Flagged trips", num(t.flagged), -1],
      ].map(([title, v, u]: any, i) => (
        <div key={title}>
          <span>{tr(title)}</span>
          <strong>
            {v} <small>{typeof u == "string" ? L("min","分钟") : ""}</small>
          </strong>
          {i === 3 ? (
            <button className="link" onClick={() => trip(1)}>
              {num(t.late)} {L("over 15 min ↗","条等待超过 15 分钟 ↗")}
            </button>
          ) : i === 4 ? (
            <button className="link" onClick={() => trip(-1)}>
              {L("Review records ↗","查看核查明细 ↗")}
            </button>
          ) : (
            <small>
              {
                [
                  num(t.n) + L(" total records"," 条原始记录"),
                  tr("Request to pickup"),
                  tr("90th percentile"),
                ][i]
              }
            </small>
          )}
        </div>
      ))}
    </div>
  );
}
const palette = [
  "#d8e6f2",
  "#a6c6e3",
  "#689bcb",
  "#34699f",
  "#e5a137",
  "#bf483b",
];
function City({ d }: any) {
  const [metric, set] = state(0),
    [zoom, scale] = state(1),
    [tip, hover] = state<any>(null),
    [pos, move] = state([0, 0]),
    drag = useRef<any>(null),
    moved = useRef(false);
  const levels = metric
    ? [100, 500, 1000, 3000, 10000]
    : [0.005, 0.01, 0.015, 0.025, 0.05];
  const data = Object.fromEntries(
    d.geo.filter((x: any) => x.hr == null).map((x: any) => [x.zid, x]),
  );
  function fill(i: string) {
    const x = data[i],
      v = metric ? x?.late : x?.rate;
    return v == null ? "#e3e5e5" : palette[levels.filter((l) => v >= l).length];
  }
  const pick = (z: number) => !moved.current && go({ z, page: 1 });
  return (
    <section>
      <div className="head">
        <h2>{L("Service quality by zone","区域服务质量")}</h2>
        <Sel
          label="Map metric"
          opts={["Timeout rate", "Timeout trips"]}
          value={metric}
          on={(i: any) => set(+i)}
        />
      </div>
      <div
        className="city"
        onPointerLeave={() => {
          hover(null);
          drag.current = null;
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerDown={(e) => {
          moved.current = false;
          drag.current = [e.clientX - pos[0], e.clientY - pos[1]];
        }}
        onPointerMove={(e) => {
          if (
            drag.current &&
            zoom > 1 &&
            Math.hypot(
              e.clientX - pos[0] - drag.current[0],
              e.clientY - pos[1] - drag.current[1],
            ) > 3
          ) {
            moved.current = true;
            move([e.clientX - drag.current[0], e.clientY - drag.current[1]]);
          }
        }}
      >
        <svg
          className="map"
          viewBox="0 0 1000 990"
          style={{
            transform:
              "translate(" +
              pos[0] +
              "px," +
              pos[1] +
              "px) scale(" +
              zoom +
              ")",
          }}
        >
          {Object.entries(M.paths).map(([i, p]: any) => (
            <path
              key={i}
              d={p}
              data-zone={i}
              fillRule="evenodd"
              stroke="white"
              strokeWidth="1.35"
              fill={fill(i)}
              onPointerEnter={() => hover(+i)}
              onClick={(e) => {
                if (data[i] && e.detail < 2) pick(+i);
              }}
            />
          ))}
          {[
            [732, 154, "BRONX"],
            [739, 472, "QUEENS"],
            [539, 626, "BROOKLYN"],
            [207, 774, "STATEN ISLAND"],
            [390, 315, "MANHATTAN"],
          ].map(([x, y, n]) => (
            <text key={n} x={x} y={y}>
              {tr(String(n))}
            </text>
          ))}
          {[
            [138, 681, 332],
            [132, 828, 628],
          ].map(
            ([i, x, y]) =>
              data[i] && (
                <g
                  key={i}
                  onClick={() => pick(i)}
                  onPointerEnter={() => hover(i)}
                >
                  <circle
                    cx={x}
                    cy={y}
                    fill={fill(String(i))}
                    stroke="white"
                    strokeWidth="5"
                    r="15"
                  />
                  <path
                    d={"M" + x + " " + y + "l42 -52h52"}
                    stroke="#485260"
                    fill="none"
                    strokeWidth="2"
                  />
                  <rect
                    x={x + 35}
                    y={y - 84}
                    width="224"
                    height="57"
                    fill="white"
                    rx="9"
                    stroke="#c3cbd0"
                  />
                  <text x={x + 146} y={y - 46} className="airport">
                    {i === 138 ? "LGA" : "JFK"} ·{" "}
                    {metric ? num(data[i].late) : pct(data[i].rate)}
                  </text>
                </g>
              ),
          )}
        </svg>
        <div className="maptitle">
          {L("NEW YORK CITY","纽约市")}
          <br />
          <small>
            {Object.keys(data).filter((i) => M.paths[i]).length} {L("mapped zones","个区域有行程")}
          </small>
        </div>
        <div className="zoom">
          {[Plus, Minus, LocateFixed].map((I, i) => (
            <button
              key={i}
              title={tr(["Zoom in", "Zoom out", "Recenter"][i])}
              onClick={() => {
                scale(
                  i === 2 ? 1 : Math.min(6, Math.max(1, zoom + (i ? -1 : 1))),
                );
                move([0, 0]);
              }}
            >
              <I size={16} />
            </button>
          ))}
        </div>
        {tip && (
          <div className="tip">
            {Z[tip]?.zone} · {tip}
            <br />
            {data[tip]
              ? pct(data[tip].rate) +
                " · " +
                num(data[tip].late) +
                L(" timeouts / "," 条超时 / ") +
                num(data[tip].valid) +
                L(" valid"," 条有效")
              : L("No matching trips","无匹配行程")}
          </div>
        )}
        <div className="legend">
          {palette.map((c, i) => (
            <span key={c}>
              <b style={{ background: c }} />
              {i
                ? metric
                  ? num(levels[i - 1]) + "+"
                  : +(levels[i - 1] * 100).toFixed(2) + "%+"
                : "0"}
            </span>
          ))}
          <span>
            <b style={{ background: "#e3e5e5" }} />
            {L("N/A","无数据")}
          </span>
        </div>
      </div>
    </section>
  );
}
function Queue({ d }: any) {
  const q = d.queue,
    first = q[0];
  return (
    <section className="queue">
      <div className="head">
        <h2>
          {L("Investigation queue","异常调查队列")} <em>{q.length}</em>
        </h2>
        <small>{f.r ? L("By hits · top 50","按命中量 · 前 50") : L("By excess timeouts","按超出基线的行程量排序")}</small>
      </div>
      {!first ? (
        <div className="empty">
          {L("No qualifying events. Broaden the scope or check baseline coverage.","当前范围没有符合条件的异动，请扩大范围或检查历史样本量。")}
        </div>
      ) : (
        <div className="events">
          {q.map((x: any, i: number) => (
            <button
              className="event"
              key={i}
              onClick={() =>
                go({
                  page: 1,
                  z: x.zid,
                  h: x.hr,
                  a: +x.day_key.slice(-2),
                  b: +x.day_key.slice(-2),
                })
              }
            >
              <span className={"priority " + (x.priority || "")}>
                {x.priority || String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <strong>{x.zone}</strong>
                <small>
                  {dateLabel(+x.day_key.slice(-2))} · {hr(x.hr)}{" "}
                  {f.s ? L("request","请求") : L("pickup","上车")} ·{" "}
                  {f.r
                    ? num(x.hits) + L(" hits"," 条命中")
                    : num(x.late) + " / " + num(x.valid) + L(" timed out"," 条超时")}
                </small>
                {i === 0 && !f.r && (
                  <p>
                    {zh ? <>超时率 {pct(x.rate)}，历史同期为 {pct(x.baseline)}。估算比基线<b>多 {Math.round(x.excess)} 条超时行程</b>。</> : <>{pct(x.rate)} timed out vs {pct(x.baseline)} historically.
                    About <b>{Math.round(x.excess)} more trips</b> exceeded 15
                    min than expected.</>}
                  </p>
                )}
              </div>
              <div className="delta">
                {f.r ? num(x.hits) : pp(x.delta)}
                <small>{f.r ? L("Prior ","上周 ") + num(x.prior_n) : pct(x.rate)}</small>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
      <footer>
        {f.r
          ? L("Hit counts vs 7 days earlier. Missing matches shown as —.","命中量与上周同期对比，缺失值显示为 —。")
          : f.s
            ? L("Prior week · ≥100 valid trips per slot · rise ≥5 pp","与上周同期相比 · 两期各至少 100 条有效行程 · 上升至少 5 个百分点")
            : L("Same zone, weekday & hour · prior 3 weeks · ≥2 comparable weeks","同区域、同星期、同小时 · 回看前 3 周 · 至少 2 周可比")}
      </footer>
    </section>
  );
}
function Chart({ option, click, height = 238 }: any) {
  const ref = useRef(null);
  effect(() => {
    let c = ec.init(ref.current);
    c.setOption({
      ...option,
      animation: false,
      textStyle: { fontFamily: "Segoe UI, sans-serif" },
    });
    c.on("click", click);
    let o = new ResizeObserver(() => c.resize());
    o.observe(ref.current!);
    return () => {
      o.disconnect();
      c.dispose();
    };
  }, [option]);
  return <div ref={ref} style={{ height }} />;
}
function Trend({ d, daily = false }: any) {
  const [metric, set] = state(0);
  const a = daily ? d.days : d.hours;
  const prev = a.map((x: any) =>
    (daily ? d.days : d.prev).find((y: any) => y.d === x.d - (daily ? 7 : 0)),
  );
  const val = (x: any) =>
    x == null || !x.valid
      ? null
      : +fix(
          [
            x.mean,
            ...x.pct.map((n: number) => n / 60),
            x.rate * 100,
            x.late,
            x.valid,
          ][metric],
        );
  const title =
    [
      tr("Mean wait"),
      tr("Median"),
      "P90",
      "P95",
      tr("Timeout rate"),
      tr("Timeout trips"),
      tr("Valid trips"),
    ][metric] + (metric < 4 ? L(" (min)","（分钟）") : metric === 4 ? " (%)" : "");
  const peak = a
    .filter((x: any) => !daily || (x.d >= f.a && x.d <= f.b))
    .sort((x, y) => y.late - x.late)[0];
  return (
    <section className="pad">
      <div className="head">
        <h2>{daily ? L("Daily trend","每日趋势") : L("Hourly profile","分时趋势")}</h2>
        <Sel
          label="Trend metric"
          value={metric}
          opts={[
            "Mean wait",
            "Median",
            "P90",
            "P95",
            "Timeout rate",
            "Timeout trips",
            "Valid trips",
          ]}
          on={(x: any) => set(+x)}
        />
      </div>
      <Chart
        click={(p: any) => {
          const x = a[p.dataIndex].d;
          go({ page: 1, ...(daily ? { a: x, b: x } : { h: x }) });
        }}
        option={{
          tooltip: { trigger: "axis" },
          legend: {
            top: 0,
            left: 0,
            itemWidth: 14,
            itemHeight: 8,
            textStyle: { color: "#536274" },
          },
          grid: { left: 5, right: 6, bottom: 10, top: 51, containLabel: true },
          xAxis: {
            type: "category",
            data: a.map((x: any) => (daily ? dateLabel(x.d) : hr(x.d))),
            axisTick: { show: false },
          },
          yAxis: [
            { type: "value", splitLine: { lineStyle: { color: "#eef0f3" } } },
            { type: "value", splitLine: { show: false } },
          ],
          series: [
            {
              type: "bar",
              name: tr(metric === 6 ? "Timeouts" : "Valid"),
              color: "#c6daee",
              data: a.map((x: any) => (metric === 6 ? x.late : x.valid)),
              barMaxWidth: 30,
            },
            ...[a, prev].map((list, i) => ({
              type: "line",
              name: i ? tr("7 days earlier") : title,
              yAxisIndex: 1,
              color: i ? "#a97837" : "#2062a1",
              lineStyle: { type: i ? "dashed" : "solid" },
              data: list.map(val),
              symbolSize: 6,
            })),
          ],
        }}
      />
      {peak && (
        <p>
          {L("Most timeouts","超时最多")} · {daily ? dateLabel(peak.d) : hr(peak.d)} ·{" "}
          <button
            className="link"
            onClick={() =>
              trip(1, daily ? { a: peak.d, b: peak.d } : { h: peak.d })
            }
          >
            {num(peak.late)} {L("trips ↗","条超时 ↗")}
          </button>{" "}
          {L("of ","/ ")}{num(peak.valid)} {L("valid","条有效")} ({pct(peak.rate)}).
        </p>
      )}
      <small>
        {L("Bars use left axis. Lines use right axis.","柱形看左轴，折线看右轴。")}{" "}
        {daily
          ? L("Prior points align by weekday.","对照线按相同星期对齐。")
          : f.b - 7 < (f.s ? 6 : 1)
            ? L("No earlier dates available.","没有可比的历史日期。")
            : L("Prior line uses Jan ","对照线使用 1 月 ") +
              Math.max(f.s ? 6 : 1, f.a - 7) +
              "–" +
              (f.b - 7) +
              L(" where available."," 日内可用的数据。")}
      </small>
    </section>
  );
}

function Lower({ d }: any) {
  const [limit, more] = state(6),
    top = d.geo.filter((x: any) => x.hr == null),
    heat = top.slice(0, 7),
    max = top[0]?.late;
  const cells = Object.fromEntries(
    d.geo.map((x: any) => [x.zid + "-" + x.hr, x]),
  );
  return (
    <>
      <div className="split">
        <Trend d={d} />
        <section className="pad">
          <div className="head">
            <h2>{L("Timeout contribution","超时行程贡献排名")}</h2>
            <small>{L("Share of ","共 ")}{num(d.total.late)} {L("trips","条超时行程")}</small>
          </div>
          {top.slice(0, limit).map((x: any) => (
            <div className="rank" key={x.zid}>
              <button onClick={() => go({ page: 1, z: x.zid })}>
                {Z[x.zid].zone}
              </button>
              <div>
                <i style={{ width: (100 * x.late) / (max || 1) + "%" }} />
              </div>
              <button className="link" onClick={() => trip(1, { z: x.zid })}>
                {num(x.late)}
              </button>
              <small>{d.total.late ? pct(x.late / d.total.late) : "—"}</small>
            </div>
          ))}
          {top.length > 6 && (
            <button
              className="link"
              onClick={() => more(limit === 6 ? 300 : 6)}
            >
              {limit === 6 ? L("Show all zones","查看全部区域") : L("Collapse","收起")}
            </button>
          )}
        </section>
      </div>
      <section className="pad scroll">
        <div className="head">
          <h2>{L("Timeout rate by pickup zone & hour","上车区域 × 小时超时率")}</h2>
          <small>
            {L("Top zones by volume of timeouts · darker blue to amber · red ≥5%","按超时量选取重点区域 · 蓝至橙表示超时率升高 · 红色 ≥5%")}
          </small>
        </div>
        <div className="heat">
          <span />
          {arr(24).map((h) => (
            <small key={h}>{h}</small>
          ))}
          {heat.map((x: any) => (
            <React.Fragment key={x.zid}>
              <small>{Z[x.zid].zone}</small>
              {arr(24).map((h) => {
                const c = cells[x.zid + "-" + h];
                return (
                  <button
                    key={h}
                    disabled={!c}
                    title={
                      c
                        ? hr(h) +
                          " · " +
                          pct(c.rate) +
                          " · " +
                          c.late +
                          " / " +
                          c.valid
                        : L("No records","无记录")
                    }
                    style={{
                      background:
                        c?.rate == null
                          ? "#eee"
                          : palette[
                              [0.005, 0.01, 0.015, 0.025, 0.05].filter(
                                (t) => c.rate >= t,
                              ).length
                            ],
                    }}
                    onClick={() => go({ z: x.zid, h, page: 1 })}
                  />
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </section>
      <section className="pad">
        <div className="head">
          <h2>{L("Area profiles","不同区域类型的超时率")}</h2>
          <small>{L("Land use proxy · PLUTO 26v3 · not trip purpose","按 PLUTO 26v3 土地用途推断，与出行目的无关")}</small>
        </div>
        <div className="profiles">
          {d.segments.map((x: any) => (
            <button
              key={x.kind}
              onClick={() => go({ k: kinds.indexOf(x.kind), page: 1 })}
            >
              {tr(x.kind)}
              <strong>{pct(x.rate)}</strong>
              <small>
                {num(x.late)} / {num(x.valid)}{L(" valid"," 条有效行程")}
              </small>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
function Region({ d }: any) {
  const x = d.queue[0],
    t = d.total;
  const context = useData(
    "/api/summary?" + params({ ...f, a: f.s ? 6 : 1, b: f.s ? 19 : 31 }),
  );
  return (
    <>
      <div className="region">
        <section className="pad">
          <h2>{L("Analysis scope","分析范围")}</h2>
          <Filters side />
        </section>
        <div>
          {context.data ? (
            <Trend d={context.data} daily />
          ) : (
            <Loading v={context} />
          )}
          <p>
            {L("Daily context spans the full dataset window for these dimensions. Select a day to narrow results below.","日趋势覆盖当前维度的完整日期范围，点击日期可筛选下方指标和明细。")}

          </p>
        </div>
        <section className="pad summary">
          <h2>{Z[f.z]?.zone || L("Selected zones","所选区域")}</h2>
          <p>
            {tr(Z[f.z]?.borough)} {tr(Z[f.z]?.kind)}
          </p>
          <strong>{pct(t.rate)}</strong>
          <button className="link" onClick={() => trip(1)}>
            {num(t.late)} {L("timeouts ↗","条超时 ↗")}
          </button>{" "}
          / {num(t.valid)}{L(" valid"," 条有效")}
          {x && !f.r ? (
            <>
              <h3>{L("Highest excess","超额行程最多")} · {x.zone}</h3>{dateLabel(+x.day_key.slice(-2))} ·{" "}
              {hr(x.hr)}
              <p>
                {pct(x.rate)} {L("vs","对比历史同期")} {pct(x.baseline)} {L("baseline","")} ({num(x.base_late)}{" "}
                / {num(x.base_n)}). <b>{pp(x.delta)}</b>
              </p>
              {x.paired != null && (
                <p>
                  {zh ? <>在 {num(x.paired)} 条时间完整且有序的记录中，请求至司机到达的中位数为 {fix(x.approach_med)} 分钟，到达至上车为 {fix(x.boarding_med)} 分钟。</> : <>Median request to arrival {fix(x.approach_med)} min vs{" "}
                  {fix(x.boarding_med)} min from arrival to pickup (
                  {num(x.paired)} paired).</>}
                </p>
              )}
              <small>
                {L("7 days later","次周同期")} · {pct(x.next_rate)} ({num(x.next_valid)} {L("valid","条有效")})
                {L(" Observational only. — = unavailable.","。仅作跟踪观察，— 表示暂无数据。")}
              </small>
              {x.slot ||
              (x.zid === 132 && x.hr === 0 && x.day_key.endsWith("13")) ? (
                <button
                  className="primary"
                  onClick={() =>
                    go({ page: 2, caseFilters: {}, case: x.slot || "C01" })
                  }
                >
                  {L("Review event","复盘该事件")} <ArrowRight size={15} />
                </button>
              ) : (
                <button
                  className="primary"
                  onClick={() =>
                    trip(1, {
                      a: +x.day_key.slice(-2),
                      b: +x.day_key.slice(-2),
                      z: x.zid,
                      h: x.hr,
                    })
                  }
                >
                  {L("Inspect event trips","查看该时段行程")}
                </button>
              )}
            </>
          ) : (
            <p>
              {L("No baseline alert in scope. Check volume and history before escalating.","当前范围无基线告警。请先核查行程量及可用历史数据。")}

            </p>
          )}
        </section>
      </div>
      <Strip t={t} />
      {f.h < 0 || !f.z ? <Lower d={d} /> : null}
      <Trips />
    </>
  );
}
function Trips({ extra = 0 }: any) {
  const [sort, order] = state(0),
    [desc, reverse] = state(0),
    [page, to] = state(0),
    [id, find] = state(""),
    [rule, filter] = state(extra);
  const url =
    "/api/trips?" +
    params({ ...f, sort, desc, page, id: id || -1, extra: rule });
  const v = useData(url),
    d = v.data;
  return (
    <section className="pad trips">
      <div className="head">
        <h2>{published?L("Flagged records","待核查明细"):L("Trip records","行程明细")} · {num(d?.total)}</h2>
        <div className="tools">
          <input
            aria-label={tr("Source row")}
            placeholder={L("Find source row","输入源行号查询")}
            value={id}
            onChange={(e) => {
              find(e.target.value.replace(/\D/g, "").slice(0, 10));
              to(0);
            }}
          />
          <Sel
            label="Additional rule"
            opts={[
              [0, published?"All flagged in scope":"All in scope"],
              ...(published ? (rule===-1?[[-1,"Flagged"]]:[]) : [[-1, "Flagged"]]),
              ...M.rules.map((r: any, i: number) => [2 ** i, r]),
            ]}
            value={rule}
            on={(a: any) => {
              filter(+a);
              to(0);
            }}
          />
          {published ? <button className="primary" disabled={!d?.total} onClick={()=>snapshot(url+"&export=1").catch(()=>alert(L("CSV export failed. Please retry.","导出失败，请重试。")))}>
          <Download size={15}/> {L("CSV · flagged only","导出待核查 CSV")}</button> : <a className="primary" href={url + "&export=1"}>
            <Download size={15} /> {L("CSV · all matches","导出全部匹配 CSV")}
          </a>}
        </div>
      </div>
      {!d ? (
        <Loading v={v} />
      ) : !d.total ? (
        <div className="empty">{published?L("No flagged records match. All trips remain included in the KPIs unless filtered.","无匹配的待核查行程。上方指标仍按筛选范围内的全部行程计算。"):L("No matching trip records.","无匹配行程。")}</div>
      ) : (
        <>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Source row",
                    "Pickup zone",
                    "Requested",
                    "On scene",
                    "Picked up",
                    "Dropped off",
                    "Wait (s)",
                    "Miles",
                    "Base ($)",
                    "Flags · mask",
                    "Drop ID",
                    "Ride (s)",
                    "Zone ID",
                  ].map((x, i) => (
                    <th key={x}>
                      <button
                        onClick={() => {
                          order(i);
                          reverse(sort === i ? 1 - desc : 0);
                          to(0);
                        }}
                      >
                      {tr(x)}
                        {sort === i ? (desc ? " ↓" : " ↑") : ""}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.items.map((x: any) => (
                  <tr key={x.ride_id}>
                    {Object.values(x).map((y: any, i) => (
                      <td key={i}>
                        {i === 9
                          ? y + " · " + (lookup(y) || L("Clear","未命中"))
                          : typeof y === "string"
                            ? y
                                .replace("2025-01-", L("Jan ","01-"))
                                .replace(/(\d)T(\d)/, "$1 $2")
                            : (y ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="tools pager">
            <small>{L("NYC local · January 2025 · source rows start at 0","纽约当地时间 · 2025 年 1 月 · 源行号从 0 开始")}</small>
            <button disabled={!page} onClick={() => to(page - 1)}>
              {L("Previous","上一页")}
            </button>
            {page + 1} / {num(Math.ceil(d.total / 20))}
            <button
              disabled={page * 20 + 20 >= d.total}
              onClick={() => to(page + 1)}
            >
              {L("Next","下一页")}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
function Quality() {
  const v = useData("/api/audit?" + params(f)),
    a = v.data;
  if (!a) return <Loading v={v} />;
  const sum = (key: string, mask = 0) =>
      a.reduce(
        (n: number, x: any) => n + (!mask || x.flags & mask ? x[key] : 0),
        0,
      ),
    n = sum("n"),
    hit = n - (a.find((x: any) => !x.flags)?.n || 0),
    over = a.filter((x: any) => x.flags & (x.flags - 1));
  const counts = M.rules.map((_: any, i: number) => sum("n", 2 ** i));
  return (
    <>
      <section className="flow">
        {[
          "Raw trips",
          "Validation & cleaning",
          "Clean trips",
          "KPI tables",
          "Business reports",
        ].map((x, i) => (
          <React.Fragment key={x}>
            {i > 0 && <ArrowRight size={16} />}
            <div>
                {tr(x)}
              <strong>
                {
                  [
                    num(n),
                    num(hit) + L(" flagged"," 条待核查"),
                    num(sum("valid")) + L(" valid waits"," 条有效等待"),
                    L("Zone × hour","区域 × 小时"),
                    L("Monitor & review","监控与复盘"),
                  ][i]
                }
              </strong>
            </div>
          </React.Fragment>
        ))}
      </section>
      <div className="split">
        <section className="pad">
          <div className="head">
            <h2>
              {L("Rule hits","规则命中次数")} ·{" "}
              {num(counts.reduce((a: number, b: number) => a + b, 0))}
            </h2>
            <small>{L("Click to inspect trips","点击规则查看明细")}</small>
          </div>
          {counts.map((c: number, i: number) => (
            <button className="rule" key={i} onClick={() => trip(2 ** i)}>
                {tr(M.rules[i])}
              <b>{num(c)} ↗</b>
            </button>
          ))}
        </section>
        <section className="pad">
          <h2>{L("Validation impact","校验前后对比")}</h2>
          <p>
            {L("Mean request to pickup","平均等待时间")} ·{" "}
            {sum("raw_n") ? fix(sum("raw_s") / sum("raw_n") / 60) : "—"} →{" "}
            {sum("valid") ? fix(sum("clean_s") / sum("valid") / 60) : "—"} {L("min","分钟")}
            {L(" after excluding","。已剔除 ")} {num(n - sum("valid"))} {L("missing or reversed timelines."," 条时间缺失或倒序记录。")}

          </p>
          <p>
            {zh ? "超时率 = 等待超过 900 秒的行程量 ÷ 有效等待行程量。费用、里程或等待超时标记不影响时间有效性。待核查行程按源行号去重。" : <>Timeouts = valid waits strictly above 900 seconds / all valid waits.
            Fare, distance and service flags remain eligible. Flagged trips
            count each source row once.</>}
          </p>
          <h3>
            {L("Overlapping rules","同时命中多项规则")} ·{" "}
            {num(over.reduce((n: number, x: any) => n + x.n, 0))}{L(" trips"," 条行程")}
          </h3>
          {over.map((x: any) => (
            <div key={x.flags} className="rule">
              {lookup(x.flags)}
              <b>{num(x.n)}</b>
            </div>
          ))}
          {!f.s ? <>
            <h3>{L("Monthly benchmark · zone ranking","整月查询实测 · 区域超时排名")}</h3>
            <p>{L("Detail","逐行统计")} {fix(detailMs)} ms → {L("Zone-hour aggregate","区域小时预聚合")} {fix(hourlyMs)} ms</p>
            <b>{L("Median query time reduced by ","查询耗时中位数降低 ")}{pct(1-hourlyMs/detailMs)}</b>
            <p>{L("All 261 observed zone IDs returned identical counts and wait totals.","两种查询返回的 261 个区域编码的有效量、超时量和等待总秒数完全一致。")}</p>
            <small>{L("Fixed full-month test · DuckDB, 4 threads, 1 warm-up, 10 measured runs. Excludes preparation and rendering.","固定整月测试，不随筛选变化 · DuckDB 4 线程，预热 1 次，计时 10 次。不含预处理及页面渲染。")}</small>
          </> : <>
          <h3>{L("Storage benchmark · original 3-zone sample","查询性能实测 · 原三区样本")}</h3>
          <small>
            {L("4 threads · 1 warm-up · median of 5 runs (ms) · not monthly timings","4 线程 · 预热 1 次 · 5 次中位数（毫秒）· 仅适用于三区样本")}
          </small>
          {["pickup_zone", "request_hour"].map((q) => (
            <p key={q}>
              {tr(q)} ·{" "}
              {M.bench
                .filter((x: any) => x.query === q)
                .map((x: any) => tr(x.storage) + " " + fix(x.median_ms))
                .join(" / ")}
            </p>
          ))}
          </>}
        </section>
      </div>
      <Trips />
    </>
  );
}

function Cases({ chosen }: any) {
  const e = useData("/api/evidence"),
    m = useData("/api/summary?" + params(init()));
  const [filters, set] = state<any>(history.state?.caseFilters || {}),
    [notes, save] = state<any>(() =>
      JSON.parse(localStorage.getItem("ride-cases") || "{}"),
    );
  if (!e.data || !m.data) return <Loading v={!e.data ? e : m} />;
  const cases = e.data
    .map(({ trip: t, periods: [p, c] }: any, i: number) => {
      const count = p.hits + c.hits,
        bit = [1, 2, 16][i];
      return {
        id: "C0" + (i + 1),
        title: [
          L("Midnight pickup delays","JFK 零点接驾延迟"),
          L("Pickup before request","上车时间早于请求时间"),
          L("Negative base fare","基础车费为负"),
        ][i],
        zone: Z[t.zid].zone,
        type: i ? "Data quality" : "Service",
        priority: i === 0 ? "P1" : i === 1 ? "P2" : "P3",
        sample: true,
        hits: i ? count : c.hits,
        scope: i ? L("Jan 6–19 · three zones","1 月 6–19 日 · 三区样本") : L("Jan 13 · 00:00 · JFK","1 月 13 日 · 00:00 · JFK"),
        t,
        bit,
        periods: [p, c].map((x: any, j) => ({
          name: i ? [L("Jan 6–12","1 月 6–12 日"),L("Jan 13–19","1 月 13–19 日")][j] : dateLabel(j?13:6),
          n: i ? x.n : x.valid,
          hits: x.hits,
        })),
        summary: zh ? [
          "较上周一同期变化 "+pp(c.hits/c.valid-p.hits/p.valid)+"。"+c.valid+" 条有效行程中，"+c.hits+" 条等待超过 15 分钟。",
          "已从等待指标中隔离 "+count+" 条时间倒序记录，其中 "+(p.rounded+c.rounded)+" 条请求恰好落在 5 分钟刻度，占 "+pct((p.rounded+c.rounded)/count)+"。",
          "共 "+count+" 条负车费记录，威廉斯堡北部有 "+(p.local_hits+c.local_hits)+" 条。示例行程 "+t.trip_miles+" 英里，基础车费 "+t.base_passenger_fare+" 美元。时间有效的行程仍计入等待指标。"
        ][i] : [
          pp(c.hits / c.valid - p.hits / p.valid) +
            " vs the previous Monday. Of " +
            c.valid +
            " valid requests, " +
            c.hits +
            " waited over 15 minutes.",
          count +
            " reversed timelines excluded from wait KPIs. " +
            (p.rounded + c.rounded) +
            " requests landed exactly on five-minute marks.",
          count +
            " negative base fares, including " +
            (p.local_hits + c.local_hits) +
            " in Williamsburg North. The example has a $" +
            t.base_passenger_fare +
            " fare for " +
            t.trip_miles +
            " miles. Valid waits are retained.",
        ][i],
        evidence: [
          zh ? "请求至司机到达的中位数从 "+fix(p.approach)+" 分钟升至 "+fix(c.approach)+" 分钟；司机到达至上车从 "+fix(p.boarding)+" 分钟变为 "+fix(c.boarding)+" 分钟。" : "Median request to arrival rose from " +
            fix(p.approach) +
            " to " +
            fix(c.approach) +
            " min. Arrival to pickup moved from " +
            fix(p.boarding) +
            " to " +
            fix(c.boarding) +
            " min.",
          L("Compare request and pickup clocks. The row has no valid wait.","对照请求与上车时间，该行等待时长无效。保留原行并将等待时长置空，不按零分钟计入指标。"),
          L("The base fare is signed. The file contains no adjustment ledger.","基础车费为负，公开数据缺少账单调整流水。"),
        ][i],
        hypothesis: [
          L("The increase appears before driver arrival. Dispatch delays and terminal access are competing explanations.","等待增幅集中在司机到达前。派单延迟、航站楼通行受阻均有可能。"),
          L("Scheduled pickups or rounded timestamps may explain the pattern. Booking type is unavailable.","可能与预约单时间口径或时间取整有关，公开数据缺少预约标记。"),
          L("Billing adjustments could create negative fares. No refund or pricing error is confirmed.","账单调整可能产生负车费，目前无法确认退款或计价错误。"),
        ][i],
        action: [
          L("Compare assignment latency, driver availability and access queues by terminal.","按航站楼对比派单耗时、可用司机数量及入口排队情况。"),
          L("Check booking flags, raw event clocks and timezone transformations before restoring waits.","核对预约标记、原始事件时间与时区转换逻辑，再决定是否恢复等待指标。"),
          L("Reconcile invoice revisions, credits and fare components against the billing ledger.","调取账单流水，逐项核对改价、抵扣及费用明细。"),
        ][i],
        follow: [
          L("Compare matched Monday hours for timeout rate and approach P90, checking volume and boarding time.","对比后续周一同一小时的超时率及接驾 P90，同时检查行程量和到达后等待时间。"),
          L("Recompute reversed-time share and valid coverage by booking type on the next extract.","下批数据按预约类型复算时间倒序率和有效等待覆盖率，检查是否仍有负等待计入指标。"),
          L("Track negative-fare share and unmatched adjustments by zone each week.","每周按区域跟踪负车费占比和未匹配的调整流水。"),
        ][i],
        query: { ...init(1), ...(i ? {} : { a: 13, b: 13, h: 0, z: 132 }) },
      };
    })
    .concat(
      m.data.queue.map((x: any) => ({
        id: x.slot,
        title: L("Timeout spike · ","超时异动 · ") + dateLabel(+x.day_key.slice(-2)) + " " + hr(x.hr),
        zone: x.zone,
        type: "Service",
        priority: x.priority,
        hits: x.late,
        scope: x.day_key + " · " + hr(x.hr) + " · " + x.zone,
        bit: 1,
        summary: zh ? num(x.valid)+" 条有效行程中有 "+num(x.late)+" 条超时，超时率较基线变化 "+pp(x.delta)+"，估算多出 "+Math.round(x.excess)+" 条超时行程。" :
          num(x.late) +
          " of " +
          num(x.valid) +
          " valid pickups timed out. " +
          pp(x.delta) +
          " above baseline, an estimated " +
          Math.round(x.excess) +
          " excess trips.",
        periods: [
          { name: L("Prior weeks","历史同期"), n: x.base_n, hits: x.base_late },
          { name: L("Event","异常时段"), n: x.valid, hits: x.late },
          ...(x.next_valid
            ? [{ name: L("+7 days","次周同期"), n: x.next_valid, hits: x.next_late }]
            : []),
        ],
        evidence: zh ? "等待时间 P90 为 "+fix(x.p90_min)+" 分钟。在 "+num(x.paired)+" 条时间完整且有序的记录中，接驾耗时中位数为 "+fix(x.approach_med)+" 分钟，到达至上车为 "+fix(x.boarding_med)+" 分钟。" :
          "P90 wait " +
          fix(x.p90_min) +
          " min. Among " +
          num(x.paired) +
          " paired arrivals, median approach was " +
          fix(x.approach_med) +
          " min and boarding " +
          fix(x.boarding_med) +
          " min.",
        hypothesis:
          L("Supply imbalance or pickup access delays may contribute. Completed trips alone cannot separate the two.","可能存在运力不足或接驾通行受阻，单凭完单数据无法区分两者。"),
        action:
          L("Check driver availability and assignment times against nearby zones. Inspect arrival timestamp completeness.","对照周边区域的可用司机数及派单耗时，检查司机到达时间的完整性。"),
        follow: zh ? "比较后续同一时段与历史基线和未干预对照区域，同时观察行程量及 P90。"+(x.next_valid?"次周超时率 "+pct(x.next_rate)+"，较当期变化 "+pp(x.next_rate-x.rate)+"。":"暂无次周数据。")+"没有干预记录，不能归因于运营措施。" :
          "Compare the next matched hours against baseline and a comparable untreated zone. Check volume and P90. " +
          (x.next_valid
            ? "Next week observed " + pct(x.next_rate) + " (" + pp(x.next_rate-x.rate) + ")."
            : "No next week in scope.") +
          " No intervention is documented.",
        query: {
          ...init(),
          a: +x.day_key.slice(-2),
          b: +x.day_key.slice(-2),
          h: x.hr,
          z: x.zid,
        },
      })),
    );
  cases.forEach((x: any) => {
    x.status = notes[x.id]?.status || "Open";
    x.impact = x.hits >= 100 ? "100+ trips" : "Under 100";
  });
  const filtered = cases.filter((x: any) =>
      Object.entries(filters).every(([k, v]) => !v || x[k] === v),
    ),
    x = filtered.find((x: any) => x.id === chosen) || filtered[0];
  function edit(key: string, v: string) {
    let n = { ...notes, [x.id]: { ...notes[x.id], [key]: v } };
    localStorage.setItem("ride-cases", JSON.stringify(n));
    save(n);
  }
  return (
    <>
      <div className="filters">
        {["type", "impact", "priority", "zone", "status"].map((k) => (
          <Sel
            key={k}
            label={k}
            opts={[
              ["", "Any " + k],
              ...(k === "status"
                ? ["Open", "Investigating", "Reviewed"]
                : Array.from(new Set(cases.map((x: any) => x[k]))).sort()
              ).map((v: any) => [v, v]),
            ]}
            value={filters[k] || ""}
            on={(v: any) => {
              const next = { ...filters, [k]: v };
              history.replaceState({ ...history.state, caseFilters: next }, "");
              set(next);
            }}
          />
        ))}
      </div>
      <div className="cases">
        <section>
          <div className="head">
            <h2>{L("Cases","复盘列表")} · {filtered.length}</h2>
            <small>{L("Original cases & alerts","典型案例与告警")}</small>
          </div>
          <div className="list">
            {filtered.map((y: any) => (
              <button
                key={y.id}
                className={x === y ? "chosen" : ""}
                onClick={() => go({ case: y.id })}
              >
                <span className={"priority " + y.priority}>{y.priority}</span>
                <div>
                  <b>{y.title}</b>
                  <small>
                    {y.zone} · {tr(y.status)}
                  </small>
                </div>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </section>
        {!x ? (
          <section className="empty">{L("No matching cases.","无匹配案例。")}</section>
        ) : (
          <section className="pad detail">
            <div className="head">
              <small>
                {x.id} / {tr(x.type)} /{" "}
                {x.sample
                  ? L("Original sample · request time","三区样本 · 按请求时间")
                  : L("Full month · pickup time","全月数据 · 按上车时间")}
              </small>
              <Sel
                label="Review status"
                opts={["Open", "Investigating", "Reviewed"].map((v) => [v, v])}
                value={x.status}
                on={(v: any) => edit("status", v)}
              />
            </div>
            <h1>{x.title}</h1>
            <p>{x.summary}</p>
            <b>
              {L("Impact","影响范围")} · {num(x.hits)} {L("trips","条行程")} · {x.scope}
            </b>
            <div className="pair">
              <div>
                <h3>
                  {L("Evidence","数据证据")} · {x.bit === 1 ? L("timeout rate","超时率") : L("rule hit rate","规则命中率")}
                </h3>
                {x.periods.map((p: any) => (
                  <div className="comparison" key={p.name}>
                    <small>
                      {p.name} · {num(p.hits)} / {num(p.n)}
                    </small>
                    <b>{pct(p.hits / p.n)}</b>
                    <i
                      style={{
                        width:
                          (100 * p.hits) /
                            p.n /
                            Math.max(
                              ...x.periods.map((y: any) => y.hits / y.n),
                            ) +
                          "%",
                      }}
                    />
                  </div>
                ))}
                <p>{x.evidence}</p>
                <button className="link" onClick={() => trip(x.bit, x.query)}>
                  {L("Inspect affected trips","查看受影响行程")} <ArrowUpRight size={15} />
                </button>
                {x.t && (
                  <>
                    <h3>
                      {L("Source row","源行号")} {x.t.ride_id} · {x.zone}
                    </h3>
                    {[
                      "request_datetime",
                      "on_scene_datetime",
                      "pickup_datetime",
                      "dropoff_datetime",
                      "wait_s",
                      "trip_miles",
                      "base_passenger_fare",
                    ].map((k) => (
                      <div className="record" key={k}>
                        {tr(k)}
                        <span>{x.t[k] ?? "—"}</span>
                      </div>
                    ))}
                    <p>{L("Flags","命中规则")} · {lookup(x.t.flags)}</p>
                  </>
                )}
              </div>
              <div>
                <h3>{L("Root cause hypotheses","待验证的原因")}</h3>
                <p>{x.hypothesis}</p>
                <h3>{L("Recommended actions","建议排查步骤")}</h3>
                <p>{x.action}</p>
                <h3>{L("Follow-up metrics","跟踪与效果验证")}</h3>
                <p>{x.follow}</p>
                <h3>{L("Local notes","本地备注")}</h3>
                <textarea
                  value={notes[x.id]?.text || ""}
                  placeholder={L("Owner, evidence, next check…","记录负责人、证据和下次核查时间…")}
                  onChange={(e) => edit("text", e.target.value)}
                />
                <small>
                  {L("Saved in this browser. Project review only, independent of Uber operations.","仅保存在此浏览器。状态和备注仅用于项目复盘，不代表 Uber 实际处理进度。")}

                </small>
              </div>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
function Screen({ page, extra }: any) {
  const v = useData("/api/summary?" + params(f)),
    d = v.data;
  if (!d) return <Loading v={v} />;
  if (!d.total.n)
    return (
      <section className="empty">
        {L("No trips match this scope.","当前范围内没有行程。")}{" "}
        <button onClick={() => go(init(f.s))}>{L("Reset filters","重置筛选")}</button>
      </section>
    );
  if (page === 1) return <Region d={d} />;
  return (
    <>
      <Strip t={d.total} />
      {page === 4 ? (
        <Trips extra={extra} />
      ) : (
        <>
          {d.total.late>0 && !f.z && !f.r && d.geo[0]?.late>0 && (
            <div className="focus">
              <b>{L("Largest contributor","超时量最高")}</b>
              <button className="link" onClick={()=>go({page:1,z:d.geo[0].zid})}>
                {Z[d.geo[0].zid].zone} <ArrowUpRight size={14}/>
              </button>
              <span>{zh ? <>当前{f.s?"三区样本":"范围"}共 {num(d.total.late)} 条超时行程，该区域有 {num(d.geo[0].late)} 条，占 {pct(d.geo[0].late/d.total.late)}。</> : <>{num(d.geo[0].late)} of {num(d.total.late)} timeouts ({pct(d.geo[0].late/d.total.late)}) in this {f.s?'three-zone sample':'selection'}.</>}</span>
              <small>{L("Queue ranks individual hours by excess volume.","调查队列按单小时超出基线的行程量排序。")}</small>
            </div>
          )}
          <div className="split main">
            <City d={d} />
            <Queue d={d} />
          </div>
          <Lower d={d} />
        </>
      )}
    </>
  );
}
function App() {
  const meta = useData("/api/meta");
  const [,renderLanguage]=state(zh)
  effect(()=>{
    document.documentElement.lang=zh?'zh-CN':'en'
    document.title=L('Ride Operations · NYC','纽约出行运营分析 · Ride Operations')
  },[zh])
  const [route, update] = state<any>(() => {
    if(history.state)return history.state
    const demo=new URLSearchParams(location.search).get("demo")
    if(demo==="airport")return {...init(),page:1,z:138,a:20,b:20,h:21}
    if(demo==="clock")return {...init(1),page:2,case:"C02"}
    return {...init(),page:0}
  });
  effect(() => {
    history.replaceState(route, "");
    window.onpopstate = (e) => update(e.state || { ...init(), page: 0 });
  }, []);
  if (!meta.data) return <Loading v={meta} />;
  M = meta.data;
  Z = Object.fromEntries(M.zones.map((x: any) => [x.zid, x]));
  lookup = (v: number) =>
    M.rules.filter((x: any, i: number) => v & (2 ** i)).map(tr).join(" + ");
  const { page, case: chosen, extra, depth, caseFilters, ...filters } = route;
  f = filters;
  go = (change: any) => {
    let next = { ...history.state, ...change, depth: (depth || 0) + 1 };
    history.pushState(next, "");
    update(next);
    if (!change.case || page !== 2) window.scrollTo(0, 0);
  };
  return (
    <>
      <header>
        <div className="brand">
          <div className="logo">
            <ChartNoAxesCombined size={20} />
          </div>
          Ride Operations
        </div>
        <nav>
          {[Activity, MapPinned, FolderCheck, ShieldCheck].map((Icon, i) => (
            <button
              key={i}
              className={i === page ? "active" : ""}
              onClick={() => go({ page: i })}
            >
              <Icon size={16} />
              {tr(["Overview", "Investigation", "Case review", "Data quality"][i])}
            </button>
          ))}
        </nav>
        <span className="source">{published?<a href="https://github.com/zhangqingyue127/uber-ride-quality-analysis" target="_blank" rel="noreferrer">NYC TLC · GitHub ↗</a>:L("NYC TLC / Historical","NYC TLC / 历史数据")}</span> 
        <button className="lang" onClick={()=>{chooseLanguage(!zh);renderLanguage(zh)}} lang={zh?"en":"zh-CN"}>{zh?"English":"中文"}</button>
      </header>
      <main>
        {published&&<div className="publicnote">{L("January 2025 · Historical NYC TLC data · Full-scope KPIs, flagged trips only in detail tables and CSV.","2025 年 1 月 · NYC TLC 历史数据 · 指标覆盖筛选范围内的全部行程，明细与 CSV 仅提供待核查行程。")} <a className="link" href="https://github.com/zhangqingyue127/uber-ride-quality-analysis#readme">{L("Method & source ↗","方法与数据来源 ↗")}</a></div>}
        <div className="intro">
          <div>
            {depth > 0 && (
              <button onClick={() => history.back()}>
                <ArrowLeft size={16} />
                {L("Back","返回")}
              </button>
            )}
            <h1>{tr(pages[page])}</h1>
            <small>
              {page === 2
                ? L("Independent analysis · January 2025","独立分析项目 · 2025 年 1 月")
                : (f.s ? L("3 zones · request","三区样本 · 请求") : L("NYC · pickup","纽约 · 上车")) +
                  L(" time · EST · ","时间 · 纽约当地时间 · ") +
                  (f.r ? L("filtered cohort","已筛选") : L("completed trips","已完成行程"))}
            </small>
          </div>
          {page !== 2 && (
            <div className="switch">
              {["Full month", "3-zone sample"].map((v, i) => (
                <button
                  key={i}
                  className={f.s === i ? "on" : ""}
                  onClick={() => go({ ...init(i), extra: 0 })}
                >
                  {tr(v)}
                </button>
              ))}
            </div>
          )}
        </div>
        {page === 2 ? (
          <Cases chosen={chosen} />
        ) : (
          <>
            {page !== 1 && <Filters />}
            {page === 3 ? (
              <Quality key={params(f)} />
            ) : (
              <Screen
                key={params(f) + page + extra}
                page={page}
                extra={extra}
              />
            )}
          </>
        )}
        <footer>
          {zh ? "基于 NYC TLC 公开行程数据的独立分析项目 · Uber HV0003 · 2025 年 1 月 · 与 Uber 无隶属关系。超时率为等待超过 15 分钟的行程占有效等待行程的比例，不含取消及派单漏斗数据。" : <>Independent analysis of NYC TLC public trip records · Uber HV0003 ·
          January 2025 · Not affiliated with Uber. Timeout = wait &gt; 15 min /
          valid trips. No cancellation or dispatch funnel.</>}
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
