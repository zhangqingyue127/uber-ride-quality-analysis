// Exercise the inline dashboard logic in Node without a browser dependency.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const js=fs.readFileSync('dashboard/index.html','utf8').split('<script>')[1].split('</script>')[0];
const ids={}, bars=Array.from({length:24},()=>({})), buttons=[0,1].map(()=>({classList:{toggle(){}}}));
const getElementById=id=>ids[id]??={value:id==='metric'?'rate':'',add(){}};
const ctx=vm.createContext({document:{getElementById,querySelectorAll:q=>q==='.bar'?bars:q==='button'?buttons:['zone','day','metric'].map(getElementById)},Option:class{}});
vm.runInContext(js,ctx);
for(const v of ['283,482','6.02','11.38','11,312','3.99%'])assert(ids.stats.innerHTML.includes(v));
for(const z of vm.runInContext("['',...zones]",ctx))for(const d of ['','Weekend','Weekday'])for(const m of ['avg','n','rate']){
 ids.zone.value=z;ids.day.value=d;ids.metric.value=m;ids.metric.onchange();
 assert(!/NaN|undefined|Infinity/.test(ids.stats.innerHTML+ids.bars.innerHTML+ids.heat.innerHTML));
 bars[23].onclick();assert(ids.detail.textContent.startsWith('23 '));
}
vm.runInContext('page(1)',ctx);assert(ids.overview.hidden&&!ids.cases.hidden);
vm.runInContext('page(0)',ctx);assert(!ids.overview.hidden&&ids.cases.hidden);
console.log('36 filter combinations, KPI defaults and tab switching passed');

