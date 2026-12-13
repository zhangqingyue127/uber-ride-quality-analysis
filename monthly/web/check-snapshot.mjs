import {snapshot} from './snapshot.ts'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
globalThis.fetch=async path=>new Response(await readFile('../../docs/'+path))
for(const [query,expected] of [
 [{z:138,h:21,a:20,b:20},[849,848,334,335,1342]],
 [{k:1},[565555,564829,31639,32443,749]],
 [{s:1,z:132,a:13,b:13,h:0},[493,493,211,212]],
 [{s:1,r:16,a:6,b:19},[19]],
 [{z:103},[0]]
]){
 const params=new URLSearchParams({z:0,h:-1,a:1,b:31,k:0,s:0,w:0,r:0,...query})
 const {total:t}=await snapshot('/api/summary?'+params)
 assert.deepEqual([t.n,t.valid,t.late,t.flagged,t.pct?.[1]].slice(0,expected.length),expected)
 console.log(params.toString(),t)
}
const audit=await snapshot('/api/audit?s=0&z=0&h=-1&a=1&b=31&k=0&w=0&r=0')
assert.equal(audit.reduce((n,x)=>n+(x.flags?x.n:0),0),334492)
console.log('Snapshot checks passed')
