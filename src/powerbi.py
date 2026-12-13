"""Build a two-page Power BI project. Run from the repository root."""
from pathlib import Path
import json, csv, uuid, hashlib

root=Path('dashboard/PowerBI')
model=root/'RideQuality.SemanticModel'
report=root/'RideQuality.Report'
base=report/'definition'
url='https://developer.microsoft.com/json-schemas/fabric/item/'
def save(path,obj):
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf8')
def schema(name,version='2.0.0'):
    return {'$schema':url+f'report/definition/{name}/{version}/schema.json'}
save(root/'RideQuality.pbip',{'version':'1.0','artifacts':[{'report':{'path':report.name}}],'settings':{'enableAutoRecovery':True}})
save(model/'definition.pbism',{'version':'1.0','settings':{}})
save(report/'definition.pbir',{'version':'4.0','datasetReference':{'byPath':{'path':'../'+model.name}}})
save(base/'version.json',{'$schema':url+'report/definition/versionMetadata/1.0.0/schema.json','version':'2.0.0'})
save(base/'report.json',{**schema('report'),'themeCollection':{'baseTheme':{'name':'CY24SU10','reportVersionAtImport':'5.59','type':'SharedResources'}},'settings':{'useStylableVisualContainerHeader':True,'exportDataMode':'AllowSummarized'}})
tables=[]
names={}
def table(name,file,cols):
    columns=[]
    mappings=[]
    for spec in cols.split():
        key,cn,typ=spec.split(':')
        names[name,key]=cn
        dtype,mtype={'i':('int64','Int64.Type'),'n':('double','type number'),'s':('string','type text')}[typ]
        columns.append(dict(name=key,dataType=dtype,sourceColumn=key,summarizeBy='none',**({'formatString':'0.00'} if typ=='n' else {})))
        mappings.append('{"'+key+'", '+mtype+'}')
    path=Path(file).resolve()
    with path.open(encoding='utf-8-sig') as f:
        assert set(c['name'] for c in columns)<=set(next(csv.reader(f)))
    expr=['let',f'    Source = Csv.Document(File.Contents("{path}"), [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),',
        '    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),',
        '    Selected = Table.SelectColumns(Headers, {'+', '.join('"'+c['name']+'"' for c in columns)+'}),',
        '    Typed = Table.TransformColumnTypes(Selected, {'+', '.join(mappings)+'}, "en-US")',
        'in','    Typed']
    t=dict(name=name,columns=columns,partitions=[dict(name=name,mode='import',source=dict(type='m',expression=expr))],measures=[])
    tables.append(t)
    return t
rides=table('Rides','dashboard/Rides.csv','file_row_number:源行号:i service_date:请求日期:s day_type:日期类型:s request_hour:小时:i pickup_zone:上车区:s wait_s:等待秒数:n shared_request_flag:拼车请求:s')
inc=table('Incidents','reports/incidents.csv','file_row_number:行号:i rule:异常规则:s category:类别:s pickup_zone:上车区:s request_datetime:请求时间:s pickup_datetime:上车时间:s dropoff_datetime:下车时间:s wait_min:等待分钟:n trip_miles:英里:n base_passenger_fare:基础车费美元:n review_order:规则内序号:i')
labels=['有效行程','超时行程','超时率','平均等待（分）','P90（分）','时间隔离','命中行程','规则命中次数']
measures=Path('dashboard/measures.dax').read_text().strip().split('\n\n')
for i,raw in enumerate(measures):
    key,expression=raw.split(' = ',1)
    t=rides if i<6 else inc
    names[t['name'],key]=labels[i]
    t['measures'].append(dict(name=key,expression=expression,formatString='0.00%' if i==2 else '0.00' if i in (3,4) else '#,0'))
save(model/'model.bim',dict(compatibilityLevel=1567,model=dict(culture='en-US',defaultPowerBIDataSourceVersion='powerBI_V3',
    sourceQueryCulture='en-US',tables=tables,relationships=[dict(name=str(uuid.uuid5(uuid.NAMESPACE_URL,'urn:ride-quality:incident')),fromTable='Incidents',fromColumn='file_row_number',toTable='Rides',toColumn='file_row_number',crossFilteringBehavior='oneDirection')],annotations=[dict(name='PBI_QueryOrder',value='["Rides","Incidents"]')])))

def lit(v):
    s="'"+v.replace("'","''")+"'" if isinstance(v,str) else str(v).lower() if isinstance(v,bool) else str(v)+'D'
    return {'expr':{'Literal':{'Value':s}}}
def color(c):
    return {'solid':{'color':lit(c)}}
def obj(**props):return [{'properties':props}]
def field(ref):
    table,key=ref.split('.',1)
    kind='Measure' if ' ' in key else 'Column'
    return {kind:{'Expression':{'SourceRef':{'Entity':table}},'Property':key}}
def projection(ref):
    return dict(field=field(ref),queryRef=ref,displayName=names[tuple(ref.split('.',1))])
pages=['a01c230001e123450001','a01c230001e123450002']
save(base/'pages/pages.json',{**schema('pagesMetadata','1.0.0'),'pageOrder':pages,'activePageName':pages[0]})
def page(i,title):
    global folder,idx
    idx=0
    folder=base/'pages'/pages[i]
    save(folder/'page.json',{**schema('page'), 'name':pages[i],'displayName':title,'displayOption':'FitToPage','width':1440,'height':860,'objects':{'background':obj(color=color('#EEF3F5'),transparency=lit(0))}})
def visual(kind,title,x,y,w,h,roles=None,sort=None,objects=None,header=False):
    global idx
    idx+=1
    ident=hashlib.sha1((folder.name+str(idx)).encode()).hexdigest()[:20]
    style={'background':obj(show=lit(True),color=color('#103C46' if header else '#FFFFFF'),transparency=lit(0)),
           'border':obj(show=lit(True),color=color('#D8E3E6'),radius=lit(9))}
    if title:
        style['title']=obj(show=lit(True),text=lit(title),fontSize=lit(13),bold=lit(True),fontColor=color('#153F47'),alignment=lit('left'))
    v=dict(visualType=kind,visualContainerObjects=style,drillFilterOtherVisuals=True)
    if roles:
        q={'queryState':{r:{'projections':[projection(k) for k in fields]} for r,fields in roles.items()}}
        if sort:q['sortDefinition']={'sort':[{'field':field(sort[0]),'direction':sort[1]}]}
        v['query']=q
    if objects:v['objects']=objects
    save(folder/'visuals'/ident/'visual.json',{**schema('visualContainer','2.1.0'),'name':ident,'position':dict(x=x,y=y,width=w,height=h,z=idx*1000,tabOrder=idx*1000),'visual':v})
def textblock(x,y,w,h,lines,dark=False):
    ps=[dict(textRuns=[dict(value=t,textStyle=dict(fontSize=str(size)+'pt',fontWeight='bold' if size>=14 else 'normal',color=c,fontFamily='Segoe UI'))]) for t,size,c in lines]
    visual('textbox','',x,y,w,h,objects={'general':obj(paragraphs=ps)},header=dark)
def heading(title,subtitle):
    textblock(16,12,1408,78,[(title,20,'#FFFFFF'),(subtitle,12,'#B9E7E3')],True)
def card(title,ref,x,y,w):
    visual('card',title,x,y,w,104,{'Values':[ref]},objects={'labels':obj(labelDisplayUnits=lit(1),fontSize=lit(25),color=color('#007C74')),'categoryLabels':obj(show=lit(False))})
def slicer(title,ref,x,y,w):
    visual('slicer',title,x,y,w,90,{'Values':[ref]},objects={'data':obj(mode=lit('Dropdown')),'header':obj(show=lit(False))})
def chart(kind,title,x,y,w,h,category,metric,sort,accent='#008A80'):
    visual(kind,title,x,y,w,h,{'Category':[category],'Y':[metric]},sort,{'dataPoint':obj(defaultColor=color(accent)),'categoryAxis':obj(showAxisTitle=lit(False),axisType=lit('Categorical')),'valueAxis':obj(showAxisTitle=lit(False))})
def grid(title,x,y,w,h,fields,sort):
    visual('tableEx',title,x,y,w,h,{'Values':fields},sort,{'grid':obj(rowPadding=lit(4)),'columnHeaders':obj(fontColor=color('#14414B'),backColor=color('#E5F3F2'),fontSize=lit(11)),'values':obj(fontSize=lit(11))})

page(0,'业务监控')
heading('01    纽约 Uber    /    等待时间与服务质量','2025.01.06 – 01.19      纽约当地请求时间      |      超时指等待超过 15 分钟      |      仅含三个上车区的已发生行程')
for j,(title,ref) in enumerate([('上车区域','pickup_zone'),('请求日期','service_date'),('日期类型','day_type'),('拼车请求','shared_request_flag')]):
    slicer(title,'Rides.'+ref,16+j*355,101,343)
for j,(title,ref) in enumerate([('有效行程','Valid trips'),('平均等待 / 分钟','Mean wait min'),('P90 等待 / 分钟','P90 wait min'),('超过 15 分钟','Delayed trips'),('超时率','Delay rate')]):
    card(title,'Rides.'+ref,16+j*284,202,272)
chart('clusteredColumnChart','每小时有效行程量',16,318,697,256,'Rides.request_hour','Rides.Valid trips',('Rides.request_hour','Ascending'))
chart('lineChart','每小时等待超时率',725,318,699,256,'Rides.request_hour','Rides.Delay rate',('Rides.request_hour','Ascending'),'#CF672D')
grid('上车区域风险排名   /   按超时量降序',16,586,827,257,['Rides.'+s for s in ['pickup_zone','Valid trips','Mean wait min','P90 wait min','Delayed trips','Delay rate']],('Rides.Delayed trips','Descending'))
chart('lineChart','每日平均等待时间   /   分钟',855,586,569,257,'Rides.service_date','Rides.Mean wait min',('Rides.service_date','Ascending'))
page(1,'Case 复盘')
heading('02    异常行程    /    Case 复盘','每条行程可命中多项规则      |      源行号从 0 开始      |      下方案例为固定样本，筛选仅改变统计图表和明细')
for j,(title,ref) in enumerate([('上车区域','Rides.pickup_zone'),('异常类别','Incidents.category'),('命中规则','Incidents.rule'),('请求日期','Rides.service_date')]):
    slicer(title,ref,16+j*355,101,343)
card('命中行程（去重）','Incidents.Flagged trips',16,203,306)
card('规则命中次数','Incidents.Rule hits',16,319,306)
chart('clusteredBarChart','规则分布   /   命中次数',334,203,539,220,'Incidents.rule','Incidents.Rule hits',('Incidents.Rule hits','Descending'))
chart('clusteredColumnChart','分区命中行程数',885,203,539,220,'Incidents.pickup_zone','Incidents.Flagged trips',('Incidents.Flagged trips','Descending'),'#CB7135')
grid('核查清单   /   同一行号可对应多条规则',16,435,1408,244,['Incidents.'+k for k in ['file_row_number','rule','pickup_zone','request_datetime','pickup_datetime','wait_min','trip_miles','base_passenger_fare']],('Incidents.wait_min','Descending'))
for j,(title,a,b) in enumerate([
('机场接驾   /   7686422','JFK 周一零点超时率从 5.63% 升至 42.80%。','到达前耗时增加，优先核查派单和入口排队。'),
('时间倒序   /   3093398','944 条提前上车，908 条请求落在五分钟刻度。','先隔离，再核对预约标识与事件时间。'),
('负车费   /   3409924','1.97 英里，基础车费为 −1.86 美元。','保留有效等待，另查账单调整与退款流水。')]):
    textblock(16+j*474,691,460,152,[(title,15,'#007C74'),(a,12,'#193E48'),(b,12,'#375663')])
print('Created',len(list(base.rglob('visual.json'))),'visuals')

