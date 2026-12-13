from pathlib import Path
import os, csv, io, json
from functools import lru_cache
from typing import Literal
from fastapi import FastAPI, Query, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
import duckdb

os.chdir(Path(__file__).resolve().parent)
app = FastAPI()
db = duckdb.connect(
    config={"threads": 4, "memory_limit": "2200MB", "temp_directory": "work/tmp"}
)
db.execute("create view rides as from 'work/rides.parquet'")
db.execute(Path("monitor.sql").read_text().split("COPY (")[0])
db.execute("""create view sample as select * replace(request_datetime::date as day_key,hour(request_datetime) as hr) from 'work/sample.parquet';
create view facts as from 'work/facts.parquet';
create table alerts as from 'output/alerts.csv'""")


def rows(sql):
    with db.cursor() as c:
        c.execute(sql)
        keys = [x[0] for x in c.description]
        return [dict(zip(keys, r)) for r in c.fetchall()]


rules = [
    "Wait > 15 min",
    "Reversed time",
    "Missing timestamp",
    "Distance ≤ 0",
    "Negative base fare",
    "Base fare > $30/mi · ≥1 mi",
    "Speed > 80 mph · valid time",
    "Duration ≤ 0",
    "Missing distance, duration or fare",
    "Missing / invalid zone ID",
]
kinds = dict(
    zip(
        "机场 商业区 住宅区 混合及其他 证据不足 市外或未知".split(),
        [
            "Airport",
            "Commercial",
            "Residential",
            "Mixed / other",
            "Limited data",
            "Outside / unknown",
        ],
    )
)
zones = rows("select zid,zone,borough,kind from zones order by zone,zid")
for z in zones:
    z["kind"] = kinds[z["kind"]]


@app.get("/api/meta")
def meta():
    return dict(
        zones=zones,
        paths=json.loads(Path("output/paths.json").read_text()),
        rules=rules,
        bench=rows("from '../reports/benchmark.csv'"),
    )


def condition(
    z: int = 0,
    h: int = -1,
    a: int = 1,
    b: int = 31,
    w: int = 0,
    r: int = 0,
    s: int = 0,
    k: int = 0,
    id: int = -1,
):
    if not (
        1 <= a <= b <= 31
        and -1 <= h <= 23
        and 0 <= k <= len(kinds)
        and w in (0, 1, 2)
        and r in [0, -1] + [2**i for i in range(len(rules))]
    ):
        raise HTTPException(422, "Invalid filters")
    q = ["true"]
    if z:
        q.append(f"zid={z}")
    if h >= 0:
        q.append(f"hr={h}")
    if w:
        q.append("isodow(day_key)" + ("<=5" if w == 1 else ">5"))
    if k:
        q.append(
            "zid in (select zid from zones where kind='" + list(kinds)[k - 1] + "')"
        )
    common = " and ".join(q)
    if r:
        q.append("flags>0" if r == -1 else f"(flags & {r})>0")
    if id >= 0:
        q.append(f"ride_id={id}")
    return ("sample" if s else "facts", " and ".join(q), common, a, b, r)


from fastapi import Depends

metrics = """count(*) n,count(wait_s) as valid,avg(wait_s)/60 as mean,
 countif(flags&1=1) as late,late/nullif(valid,0) as rate,countif(flags>0) as flagged"""
quant = ",quantile_cont(wait_s,[.5,.9,.95]) as pct"


@lru_cache(40)
def summary(src, q, common, a, b, r):
    period = f"day(day_key) between {a} and {b}"
    base = f"from {src} where {q}"
    cur = base + " and " + period
    out = rows(f"select {metrics}{quant} {cur}")[0]
    start = max(a - 7, 6 if src == "sample" else 1)
    days = rows(
        f"select day(day_key) d,{metrics}{quant} {base} and day(day_key) between {start} and {b} group by 1 order by 1"
    )
    hours = rows(f"select hr d,{metrics}{quant} {cur} group by 1 order by 1")
    prev = rows(
        f"select hr d,{metrics}{quant} {base} and day(day_key) between {start} and {b - 7} group by 1 order by 1"
    )
    geo = rows(
        f"select zid,hr,{metrics} {cur} group by grouping sets ((zid),(zid,hr)) order by late desc,n desc,zid,hr"
    )
    segments = rows(
        f"select kind,{metrics} from {src} join zones using(zid) where {q} and {period} group by kind order by valid desc"
    )
    for x in segments:
        x["kind"] = kinds[x["kind"]]
    if r:
        queue = rows(f"""with t as (select day_key,zid,hr,count(*) hits {base} group by all)
        select t.*,z.zone,p.hits prior_n from t left join t p on p.zid=t.zid and p.hr=t.hr and p.day_key=t.day_key-7
        join zones z on t.zid=z.zid where day(t.day_key) between {a} and {b} order by hits desc,t.day_key,t.zid,t.hr limit 50""")
    elif src == "facts":
        queue = rows(
            f"from alerts where {common} and {period} order by excess desc,slot"
        )
    else:
        queue = rows(f"""with t as (select day_key,zid,hr,{metrics} from sample group by 1,2,3),
        e as (select t.*,p.valid base_n,p.late base_late,p.rate baseline,t.rate-p.rate delta,t.late-t.valid*p.rate excess
        from t join t p on p.zid=t.zid and p.hr=t.hr and p.day_key=t.day_key-7 where t.valid>=100 and p.valid>=100)
        select e.*,zone from e join zones using(zid) where {common} and {period} and delta>=.05 order by excess desc""")
    return dict(
        total=out,
        days=days,
        hours=hours,
        prev=prev,
        geo=geo,
        segments=segments,
        queue=queue,
    )


@app.get("/api/summary")
def overview(f=Depends(condition)):
    return summary(*f)


@app.get("/api/audit")
def audit(f=Depends(condition)):
    src, q, _, a, b, _ = f
    return rows(f"""select flags,count(*) n,sum(epoch(pickup_datetime-request_datetime)) raw_s,
    count(pickup_datetime-request_datetime) raw_n,sum(wait_s) clean_s,count(wait_s) as valid
    from {"sample" if src == "sample" else "validated"} where {q} and day(day_key) between {a} and {b} group by flags order by n desc""")


fields = "ride_id zone request_datetime on_scene_datetime pickup_datetime dropoff_datetime wait_s trip_miles base_passenger_fare flags dest_id trip_time zid".split()


@app.get("/api/trips")
def trips(
    f=Depends(condition),
    sort: int = 0,
    desc: int = 0,
    page: int = Query(0, ge=0),
    export: int = 0,
    extra: int = 0,
):
    src, q, _, a, b, _ = f
    if extra in [-1] + [2**i for i in range(10)]:
        q += " and " + ("flags>0" if extra == -1 else f"flags&{extra}>0")
    source = "sample" if src == "sample" else "validated"
    cond = f"where {q} and day(day_key) between {a} and {b}"
    if not 0 <= sort < len(fields):
        raise HTTPException(422)
    sql = f"select {','.join(fields)} from {source} left join zones using(zid) {cond}"
    order = f" order by {fields[sort]} {'desc' if desc else 'asc'},ride_id"
    if not export:
        total = rows(f"select count(*) n from {src} {cond}")[0]["n"]
        return dict(
            total=total, items=rows(sql + order + f" limit 20 offset {page * 20}")
        )

    def stream():
        with db.cursor() as c:
            c.execute(sql)
            buf = io.StringIO()
            writer = csv.writer(buf)
            writer.writerow(fields)
            while True:
                block = c.fetchmany(5000)
                writer.writerows(block)
                yield buf.getvalue()
                if not block:
                    break
                buf.seek(0)
                buf.truncate()

    return StreamingResponse(
        stream(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=rides.csv"},
    )


@app.get("/api/evidence")
@lru_cache()
def evidence():
    return [
        dict(
            trip=rows(f"from sample where ride_id={i}")[0],
            periods=rows(f"""select day(day_key)>=13 current_week,count(*) n,countif(flags&{bit}>0) hits,
        count(wait_s) as valid,median(approach_s)/60 approach,median(boarding_s)/60 boarding,
        countif(flags&{bit}>0 and minute(request_datetime)%5=0 and second(request_datetime)=0) rounded,
        countif(flags&{bit}>0 and zid={z}) local_hits from sample where {where} group by 1 order by 1"""),
        )
        for i, bit, z, where in [
            (7686422, 1, 132, "zid=132 and hr=0 and day(day_key) in (6,13)"),
            (3093398, 2, 161, "true"),
            (3409924, 16, 255, "true"),
        ]
    ]


app.mount("/", StaticFiles(directory="web/dist", html=True, check_dir=False))
