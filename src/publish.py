from pathlib import Path
import json
import pandas as pd

def build(db):
    db.execute(Path('sql/cases.sql').read_text(encoding='utf8'))
    for name in ['airport','diagnostics','examples']:
        db.execute(f"COPY {name} TO 'reports/{name}.csv' (HEADER)")
    # For each zone and day type retain exact integer-second observations.
    rows = db.execute("""SELECT pickup_zone,day_type,request_hour,list(wait_s::int ORDER BY wait_s)
        FROM trips WHERE wait_s IS NOT NULL GROUP BY 1,2,3 ORDER BY 1,2,3""").fetchall()
    assert db.execute('select countif(wait_s<>floor(wait_s)) from trips').fetchone()[0]==0
    template = Path('src/template.html')
    if template.exists():
        Path('dashboard/index.html').write_text(template.read_text(encoding='utf8').replace('DATA_HERE',json.dumps(rows,separators=(',',':'))),encoding='utf8')
    tables = {name:pd.read_csv(f'reports/{name}.csv').to_dict('records')
              for name in ['airport','examples','diagnostics','risk','quality_report']}
    tables['hourly'] = pd.read_csv('dashboard/hourly.csv')[['service_date','pickup_zone','request_hour','valid','late']].values.tolist()
    Path('reports/inputs.json').write_text(
        json.dumps(tables,default=str).replace('NaN','null'),encoding='utf8')

if __name__=='__main__':
    import duckdb
    db = duckdb.connect()
    db.execute("CREATE VIEW trips AS FROM 'data/processed/trips.parquet'")
    build(db)

