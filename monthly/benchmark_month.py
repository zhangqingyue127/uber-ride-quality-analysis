"""Reproduce the January zone ranking from two equivalent Parquet inputs."""
import csv
from pathlib import Path
from statistics import median
from time import perf_counter_ns
import os
import duckdb

os.chdir(Path(__file__).resolve().parent)
con = duckdb.connect(config={"threads": 4})
con.execute("""COPY (SELECT zid,day_key,hr,valid,late,seconds::BIGINT AS wait_total
    FROM 'output/hourly.csv') TO 'work/zone_hour.parquet' (FORMAT PARQUET, COMPRESSION ZSTD)""")
queries = {
    "facts": """SELECT zid, count(wait_s), countif(wait_s>900), sum(wait_s)
        FROM 'work/facts.parquet' GROUP BY zid ORDER BY 3 DESC,zid""",
    "zone_hour": """SELECT zid, sum(valid), sum(late), sum(wait_total)
        FROM 'work/zone_hour.parquet' GROUP BY zid ORDER BY 3 DESC,zid""",
}
timings = {key: [] for key in queries}
result = None
for i in range(11):
    for key in list(queries)[::1 if i % 2 == 0 else -1]:
        start = perf_counter_ns()
        actual = con.execute(queries[key]).fetchall()
        elapsed = (perf_counter_ns()-start)/1e6
        if result is None:
            result = actual
        assert result == actual and len(actual)==261 and actual[0][0]==132
        if i:
            timings[key].append(round(elapsed,4))
with open('output/benchmark_month.csv','w',newline='') as f:
    writer = csv.writer(f)
    writer.writerow(['source','rows','threads','warmup','median_ms']+[f'ms{i+1}' for i in range(10)])
    for key, values in timings.items():
        n=con.execute(f"select count(*) from 'work/{key}.parquet'").fetchone()[0]
        writer.writerow([key,n,4,1,median(values),*values])
        print(key,n,values,median(values))
print('Reduction (%)',100*(1-median(timings['zone_hour'])/median(timings['facts'])))
