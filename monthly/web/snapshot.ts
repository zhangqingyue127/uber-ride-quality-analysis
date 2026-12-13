// Static GitHub Pages adapter. See publish_data.py for the binary layout.
const cache = new Map<string,Promise<any>>()
async function load(key:string,type='json'){
 if(!cache.has(key)) cache.set(key,(async()=>{
 const res=await fetch('./data/'+key+'.bin')
 if(!res.ok)throw Error('Snapshot unavailable: '+key)
 const data=await new Response(res.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 if(type==='index')return new Int32Array(data)
 if(type==='waits')return new Uint16Array(data)
 return JSON.parse(new TextDecoder().decode(data))
 })())
 return cache.get(key)
}
const fields='ride_id zone request_datetime on_scene_datetime pickup_datetime dropoff_datetime wait_s trip_miles base_passenger_fare flags dest_id trip_time zid'.split(' ')
const hit=(mask:number,r:number)=>!r||(r<0?mask!==0:(mask&r)!==0)
const bucket=(map:Map<any,any>,id:any,props:any,quant=false)=>{
 if(!map.has(id))map.set(id,{...props,n:0,valid:0,late:0,flagged:0,sum:0,hist:quant?new Uint32Array(10702):null})
 return map.get(id)
}
function finish(row:any){
 const {hist,sum,...x}=row
 x.mean=x.valid?sum/x.valid/60:null
 x.rate=x.valid?x.late/x.valid:null
 if(hist){
 x.pct=null
 if(x.valid){
 let i=0,n=hist[0]
 function nth(k:number){while(n<=k)n+=hist[++i];return i}
 x.pct=[.5,.9,.95].map(p=>{const pos=p*(x.valid-1),lo=Math.floor(pos),l=nth(lo);return l+(nth(Math.ceil(pos))-l)*(pos-lo)})
 }
 }
 return x
}
export async function snapshot(url:string){
 const [path,query]=url.split('?')
 const meta=await load('meta')
 if(path==='/api/meta')return meta
 if(path==='/api/evidence')return load('evidence')
 const f:any=Object.fromEntries(Array.from(new URLSearchParams(query),([k,v])=>[k,+v]))
 const {s,a,b,z,h,w,k,r}=f
 const first=s?6:1,last=s?19:31
 const zones=Object.fromEntries(meta.zones.map((x:any)=>[x.zid,x]))
 const dimension=(day:number,hour:number,id:number)=> (!z||z===id)&&(h<0||hour===h)&&(!k||zones[id].kind===meta.kinds[k-1])&&(!w||((day+1)%7>=5)===(w===2))
 if(path==='/api/trips'){
 const days=await Promise.all(Array.from({length:b-a+1},(_,i)=>load('rows'+s+'-'+(i+a))))
 const matches:any[]=[]
 days.forEach((day:any[],j)=>{for(const row of day){
 if((f.id<0||row[1]===f.id)&&dimension(a+j,row[0],row[13])&&hit(row[10],r)&&hit(row[10],f.extra))matches.push(row)
 }})
 const key=f.sort+1
 matches.sort((a,b)=>{const l=a[key],v=b[key];return (l===v?a[1]-b[1]:l==null?1:v==null?-1:(l<v?-1:1)*(f.desc?-1:1))})
 if(f.export){
 const encode=(v:any)=>v==null?'':'"'+String(v).replaceAll('"','""')+'"'
 const parts=[fields.join(',')+'\r\n']
 for(let i=0;i<matches.length;i+=5000)parts.push(matches.slice(i,i+5000).map(x=>x.slice(1).map(encode).join(',')+'\r\n').join(''))
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(parts,{type:'text/csv'}))
 link.download='flagged-trips.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 return
 }
 return {total:matches.length,items:matches.slice(f.page*20,f.page*20+20).map(x=>Object.fromEntries(fields.map((key,i)=>[key,x[i+1]])))}
 }
 const home=await load('home'+s)
 if(path==='/api/summary'&&a===first&&b===last&&!z&&h===-1&&!w&&!k&&!r)return home
 const [index,waits]=await Promise.all([load('index'+s,'index'),load('waits'+s,'waits')])
 const audit=new Map(),days=new Map(),hours=new Map(),prev=new Map(),geo=new Map(),segments=new Map(),slots=new Map()
 const total=bucket(new Map(),0,{},true)
 let offset=0
 for(let j=0;j<index.length;j+=6){
 const d=index[j],hr=index[j+1],zid=index[j+2],flags=index[j+3],n=index[j+4],raw=index[j+5],valid=flags&2?0:n
 const start=offset; offset+=valid
 if(d<a-7||d>b||!dimension(d,hr,zid)||!hit(flags,r))continue
 const current=d>=a
 if(path==='/api/audit'){
 if(current){
 if(!audit.has(flags))audit.set(flags,{flags,n:0,valid:0,raw_n:0,raw_s:0,clean_s:0})
 const x=audit.get(flags);x.n+=n;x.valid+=valid;x.raw_n+=n;x.raw_s+=raw;if(valid)x.clean_s+=raw
 }
 continue
 }
 const day=bucket(days,d,{d},true)
 const prior=d<=b-7?bucket(prev,hr,{d:hr},true):null
 const hour=current?bucket(hours,hr,{d:hr},true):null
 const add=(x:any)=>{x.n+=n;x.valid+=valid;if(flags&1)x.late+=n;if(flags)x.flagged+=n;if(valid)x.sum+=raw}
 add(day);if(prior)add(prior)
 if(current){
 add(total);add(hour)
 add(bucket(geo,zid*25+24,{zid,hr:null}))
 add(bucket(geo,zid*25+hr,{zid,hr}))
 const kind=zones[zid].kind;add(bucket(segments,kind,{kind}))
 }
 if(r){
 const key=(zid*24+hr)*32+d
 if(!slots.has(key))slots.set(key,{d,hr,zid,hits:0,key})
 slots.get(key).hits+=n
 }
 let t=0
 for(let i=start;i<offset;i++){
 t+=waits[i];day.hist[t]++
 if(current){hour.hist[t]++;total.hist[t]++}
 if(prior)prior.hist[t]++
 }
 }
 if(path==='/api/audit')return [...audit.values()].sort((x,y)=>y.n-x.n)
 const queue=r?[...slots.values()].filter(x=>x.d>=a).sort((x,y)=>y.hits-x.hits||x.d-y.d||x.zid-y.zid||x.hr-y.hr).slice(0,50).map(x=>({...x,day_key:'2025-01-'+String(x.d).padStart(2,'0'),zone:zones[x.zid].zone,prior_n:slots.get(x.key-7)?.hits??null})):home.queue.filter((x:any)=>{const d=+x.day_key.slice(-2);return d>=a&&d<=b&&dimension(d,x.hr,x.zid)})
 const time=(m:Map<any,any>)=>[...m.values()].sort((x,y)=>x.d-y.d).map(finish)
 return {total:finish(total),queue,days:time(days),hours:time(hours),prev:time(prev),segments:[...segments.values()].sort((x,y)=>y.valid-x.valid).map(finish),geo:[...geo.values()].sort((x,y)=>y.late-x.late||y.n-x.n||x.zid-y.zid||(x.hr??24)-(y.hr??24)).map(finish)}
}
