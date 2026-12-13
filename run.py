from pathlib import Path
import sys
sys.path.insert(0,str(Path('.deps').resolve()))
import pandas as pd
import duckdb
from src import benchmark, publish

def main():
    for folder in ['data/processed','reports','dashboard']:
        Path(folder).mkdir(parents=True,exist_ok=True)
    db = duckdb.connect(config={'threads':4})
    def script(name):
        db.execute(Path('sql',name+'.sql').read_text(encoding='utf8'))
    def export(query,name):
        db.execute(f"COPY ({query}) TO '{name}.csv' (HEADER)")
    script('extract')
    frame = db.execute('from sampled').df()
    n = len(frame)
    print('Sample',n,flush=True)
    assert 100000<=n<=300000
    duplicates = frame.drop(columns='file_row_number').duplicated(keep=False)
    db.register('checks',pd.DataFrame({'file_row_number':frame.file_row_number,'duplicate_row':duplicates}))
    db.execute('ALTER TABLE sampled ADD COLUMN duplicate_row BOOLEAN')
    db.execute('UPDATE sampled SET duplicate_row=c.duplicate_row FROM checks c WHERE sampled.file_row_number=c.file_row_number')
    script('anomaly_detection')
    assert db.execute('SELECT count(*)=count(distinct LocationID) FROM zones').fetchone()[0]
    assert db.execute('SELECT count(*),count(distinct file_row_number) FROM trips').fetchone()==(n,n)
    db.execute("COPY trips TO 'data/processed/trips.parquet' (FORMAT PARQUET)")
    db.execute("COPY (FROM trips WHERE wait_s IS NULL) TO 'data/processed/quarantine.parquet' (FORMAT PARQUET)")
    script('metrics')
    script('business_analysis')
    total = db.execute('SELECT * FROM kpis WHERE grain=15').df().iloc[0]
    dates = frame[['request_datetime','pickup_datetime','dropoff_datetime']]
    valid = dates.notna().all(axis=1) & (dates.pickup_datetime>=dates.request_datetime) & (dates.dropoff_datetime>=dates.pickup_datetime)
    seconds = (dates.pickup_datetime-dates.request_datetime).dt.total_seconds()[valid]
    assert (len(seconds),int((seconds>900).sum()),seconds.sum())==(total.valid,total.late,total.total_seconds)
    assert abs(seconds.quantile(.9)/60-total.p90_min)<1e-8
    assert db.execute('SELECT sum(records),sum(valid),sum(late),count(distinct service_date) FROM hourly').fetchone()==(n,total.valid,total.late,14)
    assert db.execute('SELECT min(n_days) FROM (SELECT count(distinct service_date) n_days FROM hourly GROUP BY pickup_zone)').fetchone()[0]==14
    rules = 'missing_time reversed_time missing_pu missing_do bad_distance bad_duration missing_motion missing_fare negative_fare high_fare high_speed delayed duplicate_row'.split()
    audit = {'sample':n,'valid_wait':int(total.valid),'quarantine':n-int(total.valid),
             'unique_flagged':db.execute('SELECT count(distinct file_row_number) FROM incidents').fetchone()[0]}
    for rule in rules:
        audit[rule] = db.execute(f'SELECT countif({rule}) FROM trips').fetchone()[0]
    assert sum(audit[k] for k in rules)==db.execute('SELECT count(*) FROM incidents').fetchone()[0]
    pd.DataFrame([(k,v,v/n) for k,v in audit.items()],columns=['check','rows','share']).to_csv('reports/quality_report.csv',index=False)
    print(audit)
    for name in ['risk','weekly','spikes','incidents']:
        export('FROM '+name,'reports/'+name)
    export('FROM hourly ORDER BY 1,2,3','dashboard/hourly')
    export('FROM kpis ORDER BY grain,1,2,3,4','reports/kpis')
    export('SELECT file_row_number,service_date,day_type,request_hour,pickup_zone,dropoff_zone,wait_s,wait_min,delayed,shared_request_flag FROM trips','dashboard/Rides')
    print(db.execute('FROM risk').df().to_string(index=False))
    publish.build(db)
    benchmark.run(db)

if __name__=='__main__':
    main()




