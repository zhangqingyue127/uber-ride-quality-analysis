from pathlib import Path
import sys
sys.path.insert(0,str(Path('.deps').resolve()))
import duckdb
for query in ['coverage','sensitivity']:
    df=duckdb.sql(Path('sql',query+'.sql').read_text()).df()
    df.to_csv('reports/'+query+'.csv',index=False)
    print(df.to_string(index=False))
