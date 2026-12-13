"""Reconcile the report inputs and verify the structural integrity of a saved PBIX."""
from pathlib import Path
import json, zipfile,sys
import pandas as pd
root=Path('dashboard/PowerBI')
m=json.loads((root/'RideQuality.SemanticModel/model.bim').read_text(encoding='utf8'))['model']
fields={t['name']+'.'+f['name'] for t in m['tables'] for f in t['columns']+t['measures']}
pages=root/'RideQuality.Report/definition/pages'
results={}
for directory in sorted(pages.iterdir()):
    if not directory.is_dir():continue
    page=json.loads((directory/'page.json').read_text(encoding='utf8'))
    rects=[]
    for file in directory.glob('visuals/*/visual.json'):
        v=json.loads(file.read_text(encoding='utf8'))
        for role in v['visual'].get('query',{}).get('queryState',{}).values():
            for p in role['projections']:
                assert p['queryRef'] in fields,p
        r=v['position']
        x,y=r['x'],r['y']
        a,b=x+r['width'],y+r['height']
        assert x>=0 and y>=0 and a<=page['width'] and b<=page['height']
        for l,t,u,h in rects:assert a<=l or b<=t or x>=u or y>=h
        rects.append((x,y,a,b))
    results[page['displayName']]=len(rects)
assert list(results.values())==[14,13],results
rides=pd.read_csv('dashboard/Rides.csv')
inc=pd.read_csv('reports/incidents.csv')
assert rides.file_row_number.is_unique and inc.file_row_number.isin(rides.file_row_number).all()
def kpi(t):
    s=t.wait_s.dropna()
    return [len(s),int((s>900).sum()),round(100*(s>900).mean(),2),round(s.mean()/60,2),round(s.quantile(.9)/60,2)]
sample=rides[(rides.service_date=='2025-01-13')&(rides.pickup_zone=='JFK Airport')&(rides.request_hour==0)]
assert kpi(rides)==[283482,11312,3.99,6.02,11.38]
assert kpi(sample)[:3]==[493,211,42.8]
assert inc.file_row_number.nunique()==13035 and len(inc)==13095
assert len(inc[inc.rule=='negative_fare'])==19
results.update(all_rides=kpi(rides),JFK_Jan13_midnight=kpi(sample),unique_flagged=inc.file_row_number.nunique(),rule_hits=len(inc))
if len(sys.argv)>1:
    pbix=Path(sys.argv[1])
    with zipfile.ZipFile(pbix) as z:
        assert not z.testzip()
        assert z.getinfo('DataModel').file_size>100000
        results['data_model_bytes']=z.getinfo('DataModel').file_size
        if 'Report/Layout' in z.namelist():
            sections=json.loads(z.read('Report/Layout').decode('utf-16-le'))['sections']
            saved={s['displayName']:len(s['visualContainers']) for s in sections}
        else:
            files=[p for p in z.namelist() if p.endswith('/page.json')]
            saved={json.loads(z.read(f).decode('utf-8-sig'))['displayName']:sum(p.startswith(f[:-9]) and p.endswith('/visual.json') for p in z.namelist()) for f in files}
        assert len(saved)==2 and all(results[k]==v for k,v in saved.items()),saved
        results['saved_pages']=saved
print(json.dumps(results,ensure_ascii=False,indent=2))
