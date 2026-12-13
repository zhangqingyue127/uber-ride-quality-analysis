"""Run after the pipeline, with the delivered Excel review in place."""
import pandas as pd
from openpyxl import load_workbook
from pathlib import Path

def read(name):
    return pd.read_csv(Path('reports',name+'.csv'))

t=pd.read_parquet('data/processed/trips.parquet')
assert len(t)==284426 and t.file_row_number.is_unique
assert t.wait_s.count()==283482 and (t.wait_s>900).sum()==11312
assert not t.loc[t.wait_s==900,'delayed'].any()
assert t.loc[t.wait_s==901,'delayed'].all()
assert (t.wait_s==900).any() and (t.wait_s==901).any()
assert t.loc[t.reversed_time,'wait_s'].isna().all()
assert t.loc[t.bad_distance,'mph'].isna().all()
assert len(pd.read_parquet('data/processed/quarantine.parquet'))==944
i=read('incidents')
assert not i.duplicated(['rule','file_row_number']).any() and i.file_row_number.nunique()==13035
assert set(read('examples').file_row_number)=={7686422,3409924,3093398}
assert read('airport').late.tolist()==[38,211]
assert read('diagnostics').early_round5.sum()==908
assert len(read('benchmark'))==8
w=load_workbook('reports/case_review.xlsx',data_only=True)
assert len(w['Pivot']._pivots)==1
assert w['Pivot']['I32'].value==283482 and w['Pivot']['J32'].value==11312
assert abs(w.worksheets[1]['E7'].value-211/493)<1e-10
assert all(c.data_type!='e' for s in w for row in s for c in row)
print('Audit, cases, threshold boundaries, benchmark layout and Excel totals passed')
