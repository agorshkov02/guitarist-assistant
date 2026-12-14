import test from 'node:test'
import assert from 'node:assert/strict'
import {compare} from '../src/notation/compare.ts'
test('missing extra and one tick difference are three issues',()=>{
 const note={kind:'note',pitch:60,tick:30,endTick:40,bar:2,pass:2}
 const diff=compare([note,{...note,pitch:61}],[{...note,tick:31},{...note,pitch:62}])
 assert.deepEqual(diff.missing,[{...note,pitch:61}])
 assert.equal(diff.extra.length,1)
 assert.equal(diff.shifted[0].expected.pass,2)
})

import {invoke} from '../src/server.ts'
test('snapshots compare exact item-relative ticks and preserve pickup',async()=>{
 const score={meter:[3,4],pickup:[1,1],bars:1,bpm:100,parts:[{key:'bass',name:'bass',events:[{bar:0,at:[0,1],len:[1,1],pitch:40,channel:1,voice:'v',velocity:90}]}]}
 const checked:any=await invoke('score_check',{score})
 assert.equal(checked.barReport.length,2)
 assert.equal(checked.barReport[1].events,0)
 const bridge:any=async()=>({call:async()=>({revision:1,items:[{itemId:'i',ppq:960,startTick:0,events:[{kind:'note',tick:1,endTick:960,pitch:40,channel:1,velocity:90}]}]})})
 const read:any=await invoke('music_read',{sessionProjectId:'p',itemIds:['i']},bridge)
 const result:any=await invoke('score_compare',{expectedId:checked.expectedId,readId:read.readId,parts:{bass:'i'}})
 assert.equal(result.shifted.length,1)
 assert.equal(result.shifted[0].expected.partKey,'bass')
})
