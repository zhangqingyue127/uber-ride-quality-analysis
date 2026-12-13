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
    v == null ? "—" : (v > 0 ? "+" : "") + fix(v * 100) + " pp",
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
          Query failed · {v.error}{" "}
          <button onClick={() => location.reload()}>Retry</button>
        </span>
      ) : (
        <>
          <i className="spinner" />
          {published ? "Loading historical data…" : "Querying local trip records…"}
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
        aria-label={label}
        title={label}
        value={value}
        onChange={(e) => on(e.target.value)}
      >
        {opts.map((o: any, i: number) => (
          <option key={i} value={Array.isArray(o) ? o[0] : i}>
            {Array.isArray(o) ? o[1] : o}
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
        Reset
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
          <span>{title}</span>
          <strong>
            {v} <small>{typeof u == "string" ? u : ""}</small>
          </strong>
          {i === 3 ? (
            <button className="link" onClick={() => trip(1)}>
              {num(t.late)} over 15 min ↗
            </button>
          ) : i === 4 ? (
            <button className="link" onClick={() => trip(-1)}>
              Review records ↗
            </button>
          ) : (
            <small>
              {
                [
                  num(t.n) + " total records",
                  "Request to pickup",
                  "90th percentile",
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
        <h2>Service quality by zone</h2>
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
              {n}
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
          NEW YORK CITY
          <br />
          <small>
            {Object.keys(data).filter((i) => M.paths[i]).length} mapped zones
          </small>
        </div>
        <div className="zoom">
          {[Plus, Minus, LocateFixed].map((I, i) => (
            <button
              key={i}
              title={["Zoom in", "Zoom out", "Recenter"][i]}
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
                " timeouts / " +
                num(data[tip].valid) +
                " valid"
              : "No matching trips"}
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
            N/A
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
          Investigation queue <em>{q.length}</em>
        </h2>
        <small>{f.r ? "By hits · top 50" : "By excess timeouts"}</small>
      </div>
      {!first ? (
        <div className="empty">
          No qualifying events. Broaden the scope or check baseline coverage.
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
                  Jan {+x.day_key.slice(-2)} · {hr(x.hr)}{" "}
                  {f.s ? "request" : "pickup"} ·{" "}
                  {f.r
                    ? num(x.hits) + " hits"
                    : num(x.late) + " / " + num(x.valid) + " timed out"}
                </small>
                {i === 0 && !f.r && (
                  <p>
                    {pct(x.rate)} timed out vs {pct(x.baseline)} historically.
                    About <b>{Math.round(x.excess)} more trips</b> exceeded 15
                    min than expected.
                  </p>
                )}
              </div>
              <div className="delta">
                {f.r ? num(x.hits) : pp(x.delta)}
                <small>{f.r ? "Prior " + num(x.prior_n) : pct(x.rate)}</small>
              </div>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
      <footer>
        {f.r
          ? "Hit counts vs 7 days earlier. Missing matches shown as —."
          : f.s
            ? "Prior week · ≥100 valid trips per slot · rise ≥5 pp"
            : "Same zone, weekday & hour · prior 3 weeks · ≥2 comparable weeks"}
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
      "Mean wait",
      "Median",
      "P90",
      "P95",
      "Timeout rate",
      "Timeout trips",
      "Valid trips",
    ][metric] + (metric < 4 ? " (min)" : metric === 4 ? " (%)" : "");
  const peak = a
    .filter((x: any) => !daily || (x.d >= f.a && x.d <= f.b))
    .sort((x, y) => y.late - x.late)[0];
  return (
    <section className="pad">
      <div className="head">
        <h2>{daily ? "Daily trend" : "Hourly profile"}</h2>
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
            data: a.map((x: any) => (daily ? "Jan " + x.d : hr(x.d))),
            axisTick: { show: false },
          },
          yAxis: [
            { type: "value", splitLine: { lineStyle: { color: "#eef0f3" } } },
            { type: "value", splitLine: { show: false } },
          ],
          series: [
            {
              type: "bar",
              name: metric === 6 ? "Timeouts" : "Valid",
              color: "#c6daee",
              data: a.map((x: any) => (metric === 6 ? x.late : x.valid)),
              barMaxWidth: 30,
            },
            ...[a, prev].map((list, i) => ({
              type: "line",
              name: i ? "7 days earlier" : title,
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
          Most timeouts · {daily ? "Jan " + peak.d : hr(peak.d)} ·{" "}
          <button
            className="link"
            onClick={() =>
              trip(1, daily ? { a: peak.d, b: peak.d } : { h: peak.d })
            }
          >
            {num(peak.late)} trips ↗
          </button>{" "}
          of {num(peak.valid)} valid ({pct(peak.rate)}).
        </p>
      )}
      <small>
        Bars use left axis. Lines use right axis.{" "}
        {daily
          ? "Prior points align by weekday."
          : f.b - 7 < (f.s ? 6 : 1)
            ? "No earlier dates available."
            : "Prior line uses Jan " +
              Math.max(f.s ? 6 : 1, f.a - 7) +
              "–" +
              (f.b - 7) +
              " where available."}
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
            <h2>Timeout contribution</h2>
            <small>Share of {num(d.total.late)} trips</small>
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
              {limit === 6 ? "Show all zones" : "Collapse"}
            </button>
          )}
        </section>
      </div>
      <section className="pad scroll">
        <div className="head">
          <h2>Timeout rate by pickup zone & hour</h2>
          <small>
            Top zones by volume of timeouts · darker blue to amber · red ≥5%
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
                        : "No records"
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
          <h2>Area profiles</h2>
          <small>Land use proxy · PLUTO 26v3 · not trip purpose</small>
        </div>
        <div className="profiles">
          {d.segments.map((x: any) => (
            <button
              key={x.kind}
              onClick={() => go({ k: kinds.indexOf(x.kind), page: 1 })}
            >
              {x.kind}
              <strong>{pct(x.rate)}</strong>
              <small>
                {num(x.late)} / {num(x.valid)} valid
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
          <h2>Analysis scope</h2>
          <Filters side />
        </section>
        <div>
          {context.data ? (
            <Trend d={context.data} daily />
          ) : (
            <Loading v={context} />
          )}
          <p>
            Daily context spans the full dataset window for these dimensions.
            Select a day to narrow results below.
          </p>
        </div>
        <section className="pad summary">
          <h2>{Z[f.z]?.zone || "Selected zones"}</h2>
          <p>
            {Z[f.z]?.borough} {Z[f.z]?.kind}
          </p>
          <strong>{pct(t.rate)}</strong>
          <button className="link" onClick={() => trip(1)}>
            {num(t.late)} timeouts ↗
          </button>{" "}
          / {num(t.valid)} valid
          {x && !f.r ? (
            <>
              <h3>Highest excess · {x.zone}</h3>Jan {+x.day_key.slice(-2)} ·{" "}
              {hr(x.hr)}
              <p>
                {pct(x.rate)} vs {pct(x.baseline)} baseline ({num(x.base_late)}{" "}
                / {num(x.base_n)}). <b>{pp(x.delta)}</b>
              </p>
              {x.paired != null && (
                <p>
                  Median request to arrival {fix(x.approach_med)} min vs{" "}
                  {fix(x.boarding_med)} min from arrival to pickup (
                  {num(x.paired)} paired).
                </p>
              )}
              <small>
                7 days later · {pct(x.next_rate)} ({num(x.next_valid)} valid).
                Observational only. — = unavailable.
              </small>
              {x.slot ||
              (x.zid === 132 && x.hr === 0 && x.day_key.endsWith("13")) ? (
                <button
                  className="primary"
                  onClick={() =>
                    go({ page: 2, caseFilters: {}, case: x.slot || "C01" })
                  }
                >
                  Review event <ArrowRight size={15} />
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
                  Inspect event trips
                </button>
              )}
            </>
          ) : (
            <p>
              No baseline alert in scope. Check volume and history before
              escalating.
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
        <h2>{published?"Flagged records":"Trip records"} · {num(d?.total)}</h2>
        <div className="tools">
          <input
            aria-label="Source row"
            placeholder="Find source row"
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
          {published ? <button className="primary" disabled={!d?.total} onClick={()=>snapshot(url+"&export=1").catch(()=>alert("CSV export failed. Please retry."))}>
          <Download size={15}/> CSV · flagged only</button> : <a className="primary" href={url + "&export=1"}>
            <Download size={15} /> CSV · all matches
          </a>}
        </div>
      </div>
      {!d ? (
        <Loading v={v} />
      ) : !d.total ? (
        <div className="empty">{published?"No flagged records match. All trips remain included in the KPIs unless filtered.":"No matching trip records."}</div>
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
                        {x}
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
                          ? y + " · " + (lookup(y) || "Clear")
                          : typeof y === "string"
                            ? y
                                .replace("2025-01-", "Jan ")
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
            <small>NYC local · January 2025 · source rows start at 0</small>
            <button disabled={!page} onClick={() => to(page - 1)}>
              Previous
            </button>
            {page + 1} / {num(Math.ceil(d.total / 20))}
            <button
              disabled={page * 20 + 20 >= d.total}
              onClick={() => to(page + 1)}
            >
              Next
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
              {x}
              <strong>
                {
                  [
                    num(n),
                    num(hit) + " flagged",
                    num(sum("valid")) + " valid waits",
                    "Zone × hour",
                    "Monitor & review",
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
              Rule hits ·{" "}
              {num(counts.reduce((a: number, b: number) => a + b, 0))}
            </h2>
            <small>Click to inspect trips</small>
          </div>
          {counts.map((c: number, i: number) => (
            <button className="rule" key={i} onClick={() => trip(2 ** i)}>
              {M.rules[i]}
              <b>{num(c)} ↗</b>
            </button>
          ))}
        </section>
        <section className="pad">
          <h2>Validation impact</h2>
          <p>
            Mean request to pickup ·{" "}
            {sum("raw_n") ? fix(sum("raw_s") / sum("raw_n") / 60) : "—"} →{" "}
            {sum("valid") ? fix(sum("clean_s") / sum("valid") / 60) : "—"} min
            after excluding {num(n - sum("valid"))} missing or reversed
            timelines.
          </p>
          <p>
            Timeouts = valid waits strictly above 900 seconds / all valid waits.
            Fare, distance and service flags remain eligible. Flagged trips
            count each source row once.
          </p>
          <h3>
            Overlapping rules ·{" "}
            {num(over.reduce((n: number, x: any) => n + x.n, 0))} trips
          </h3>
          {over.map((x: any) => (
            <div key={x.flags} className="rule">
              {lookup(x.flags)}
              <b>{num(x.n)}</b>
            </div>
          ))}
          <h3>Storage benchmark · original 3-zone sample</h3>
          <small>
            4 threads · 1 warm-up · median of 5 runs (ms) · not monthly timings
          </small>
          {["pickup_zone", "request_hour"].map((q) => (
            <p key={q}>
              {q} ·{" "}
              {M.bench
                .filter((x: any) => x.query === q)
                .map((x: any) => x.storage + " " + fix(x.median_ms))
                .join(" / ")}
            </p>
          ))}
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
          "Midnight pickup delays",
          "Pickup before request",
          "Negative base fare",
        ][i],
        zone: Z[t.zid].zone,
        type: i ? "Data quality" : "Service",
        priority: i === 0 ? "P1" : i === 1 ? "P2" : "P3",
        sample: true,
        hits: i ? count : c.hits,
        scope: i ? "Jan 6–19 · three zones" : "Jan 13 · 00:00 · JFK",
        t,
        bit,
        periods: [p, c].map((x: any, j) => ({
          name: i ? ["Jan 6–12", "Jan 13–19"][j] : ["Jan 6", "Jan 13"][j],
          n: i ? x.n : x.valid,
          hits: x.hits,
        })),
        summary: [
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
          "Median request to arrival rose from " +
            fix(p.approach) +
            " to " +
            fix(c.approach) +
            " min. Arrival to pickup moved from " +
            fix(p.boarding) +
            " to " +
            fix(c.boarding) +
            " min.",
          "Compare request and pickup clocks. The row has no valid wait.",
          "The base fare is signed. The file contains no adjustment ledger.",
        ][i],
        hypothesis: [
          "The increase appears before driver arrival. Dispatch delays and terminal access are competing explanations.",
          "Scheduled pickups or rounded timestamps may explain the pattern. Booking type is unavailable.",
          "Billing adjustments could create negative fares. No refund or pricing error is confirmed.",
        ][i],
        action: [
          "Compare assignment latency, driver availability and access queues by terminal.",
          "Check booking flags, raw event clocks and timezone transformations before restoring waits.",
          "Reconcile invoice revisions, credits and fare components against the billing ledger.",
        ][i],
        follow: [
          "Compare matched Monday hours for timeout rate and approach P90, checking volume and boarding time.",
          "Recompute reversed-time share and valid coverage by booking type on the next extract.",
          "Track negative-fare share and unmatched adjustments by zone each week.",
        ][i],
        query: { ...init(1), ...(i ? {} : { a: 13, b: 13, h: 0, z: 132 }) },
      };
    })
    .concat(
      m.data.queue.map((x: any) => ({
        id: x.slot,
        title: "Timeout spike · Jan " + +x.day_key.slice(-2) + " " + hr(x.hr),
        zone: x.zone,
        type: "Service",
        priority: x.priority,
        hits: x.late,
        scope: x.day_key + " · " + hr(x.hr) + " · " + x.zone,
        bit: 1,
        summary:
          num(x.late) +
          " of " +
          num(x.valid) +
          " valid pickups timed out. " +
          pp(x.delta) +
          " above baseline, an estimated " +
          Math.round(x.excess) +
          " excess trips.",
        periods: [
          { name: "Prior weeks", n: x.base_n, hits: x.base_late },
          { name: "Event", n: x.valid, hits: x.late },
          ...(x.next_valid
            ? [{ name: "+7 days", n: x.next_valid, hits: x.next_late }]
            : []),
        ],
        evidence:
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
          "Supply imbalance or pickup access delays may contribute. Completed trips alone cannot separate the two.",
        action:
          "Check driver availability and assignment times against nearby zones. Inspect arrival timestamp completeness.",
        follow:
          "Compare the next matched hours against baseline and a comparable untreated zone. Check volume and P90. " +
          (x.next_valid
            ? "Next week observed " + pct(x.next_rate) + "."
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
            <h2>Cases · {filtered.length}</h2>
            <small>Original cases & alerts</small>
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
                    {y.zone} · {y.status}
                  </small>
                </div>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </section>
        {!x ? (
          <section className="empty">No matching cases.</section>
        ) : (
          <section className="pad detail">
            <div className="head">
              <small>
                {x.id} / {x.type} /{" "}
                {x.sample
                  ? "Original sample · request time"
                  : "Full month · pickup time"}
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
              Impact · {num(x.hits)} trips · {x.scope}
            </b>
            <div className="pair">
              <div>
                <h3>
                  Evidence · {x.bit === 1 ? "timeout rate" : "rule hit rate"}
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
                  Inspect affected trips <ArrowUpRight size={15} />
                </button>
                {x.t && (
                  <>
                    <h3>
                      Source row {x.t.ride_id} · {x.zone}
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
                        {k}
                        <span>{x.t[k] ?? "—"}</span>
                      </div>
                    ))}
                    <p>Flags · {lookup(x.t.flags)}</p>
                  </>
                )}
              </div>
              <div>
                <h3>Root cause hypotheses</h3>
                <p>{x.hypothesis}</p>
                <h3>Recommended actions</h3>
                <p>{x.action}</p>
                <h3>Follow-up metrics</h3>
                <p>{x.follow}</p>
                <h3>Local notes</h3>
                <textarea
                  value={notes[x.id]?.text || ""}
                  placeholder="Owner, evidence, next check…"
                  onChange={(e) => edit("text", e.target.value)}
                />
                <small>
                  Saved in this browser. Project review only, independent of
                  Uber operations.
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
        No trips match this scope.{" "}
        <button onClick={() => go(init(f.s))}>Reset filters</button>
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
              <b>Largest contributor</b>
              <button className="link" onClick={()=>go({page:1,z:d.geo[0].zid})}>
                {Z[d.geo[0].zid].zone} <ArrowUpRight size={14}/>
              </button>
              <span>{num(d.geo[0].late)} of {num(d.total.late)} timeouts ({pct(d.geo[0].late/d.total.late)}) in this {f.s?'three-zone sample':'selection'}.</span>
              <small>Queue ranks individual hours by excess volume.</small>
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
  const [route, update] = state<any>(history.state || { ...init(), page: 0 });
  effect(() => {
    history.replaceState(route, "");
    window.onpopstate = (e) => update(e.state || { ...init(), page: 0 });
  }, []);
  if (!meta.data) return <Loading v={meta} />;
  M = meta.data;
  Z = Object.fromEntries(M.zones.map((x: any) => [x.zid, x]));
  lookup = (v: number) =>
    M.rules.filter((x: any, i: number) => v & (2 ** i)).join(" + ");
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
              {["Overview", "Investigation", "Case review", "Data quality"][i]}
            </button>
          ))}
        </nav>
        <span className="source">{published?<a href="https://github.com/zhangqingyue127/uber-ride-quality-analysis" target="_blank" rel="noreferrer">NYC TLC · GitHub ↗</a>:"NYC TLC / Historical"}</span>
      </header>
      <main>
        {published&&<div className="publicnote">January 2025 · Historical NYC TLC data · Full-scope KPIs, flagged trips only in detail tables and CSV. <a className="link" href="https://github.com/zhangqingyue127/uber-ride-quality-analysis#readme">Method &amp; source ↗</a></div>}
        <div className="intro">
          <div>
            {depth > 0 && (
              <button onClick={() => history.back()}>
                <ArrowLeft size={16} />
                Back
              </button>
            )}
            <h1>{pages[page]}</h1>
            <small>
              {page === 2
                ? "Independent analysis · January 2025"
                : (f.s ? "3 zones · request" : "NYC · pickup") +
                  " time · EST · " +
                  (f.r ? "filtered cohort" : "completed trips")}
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
                  {v}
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
          Independent analysis of NYC TLC public trip records · Uber HV0003 ·
          January 2025 · Not affiliated with Uber. Timeout = wait &gt; 15 min /
          valid trips. No cancellation or dispatch funnel.
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
