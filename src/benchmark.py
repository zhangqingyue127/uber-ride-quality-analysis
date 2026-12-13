from pathlib import Path
from statistics import median
from time import perf_counter_ns
import pandas as pd

def run(db):
    folder = Path('data/benchmark')
    folder.mkdir(exist_ok=True)
    db.execute("""CREATE TEMP VIEW base AS SELECT service_date,pickup_zone,request_hour,
        wait_s,delayed FROM trips""")
    db.execute("COPY base TO 'data/benchmark/base.csv' (HEADER)")
    db.execute("COPY base TO 'data/benchmark/base.parquet' (FORMAT PARQUET)")
    db.execute("COPY base TO 'data/benchmark/daily' (FORMAT PARQUET, PARTITION_BY(service_date), OVERWRITE_OR_IGNORE)")
    db.execute("COPY hourly TO 'data/benchmark/hourly.parquet' (FORMAT PARQUET)")
    sources = {'CSV':"read_csv_auto('data/benchmark/base.csv')",
               'Parquet':"'data/benchmark/base.parquet'",
               'Daily':"read_parquet('data/benchmark/daily/*/*.parquet', hive_partitioning=true)",
               'Hourly':"'data/benchmark/hourly.parquet'"}
    sizes = [sum(p.stat().st_size for p in f.rglob('*.parquet')) if f.is_dir() else f.stat().st_size
             for f in (folder/'base.csv',folder/'base.parquet',folder/'daily',folder/'hourly.parquet')]
    output = []
    statements = []
    for group,where in [('pickup_zone','true'),('request_hour',"service_date=DATE '2025-01-15'")]:
        expected = None
        times = {k:[] for k in sources}
        for i in range(6):
            keys = list(sources)
            for k in keys[i%4:]+keys[:i%4]:
                agg = ('sum(valid),sum(late),sum(total_seconds)' if k=='Hourly'
                       else 'count(wait_s),countif(delayed),sum(wait_s)')
                sql = f'SELECT {group},{agg} FROM {sources[k]} WHERE {where} GROUP BY 1 ORDER BY 1'
                start = perf_counter_ns()
                result = db.execute(sql).fetchall()
                elapsed = (perf_counter_ns()-start)/1e6
                if expected is None: expected = result
                assert result == expected, (group,k)
                if i: times[k].append(elapsed)
                else: statements.append(sql+';')
        for (k,t),size in zip(times.items(),sizes):
            output.append([group,k,size,median(t),*t])
    Path('sql/benchmark.sql').write_text('\n'.join(statements)+'\n')
    frame = pd.DataFrame(output,columns=['query','storage','bytes','median_ms','ms1','ms2','ms3','ms4','ms5'])
    frame.to_csv('reports/benchmark.csv',index=False)
    print(frame.iloc[:,:4].to_string(index=False))
