import test from 'node:test'
import assert from 'node:assert/strict'
import {add,ticks,normalize} from '../src/music/grid.ts'
import {quarterBpm} from '../src/music/settings.ts'
test('exact QN',()=>{
 assert.deepEqual(add(add([1,3],[1,3]),[1,3]),[1,1])
 assert.equal(ticks([1,8],960),120)
 assert.throws(()=>ticks([640000001,1920000000],960),/UNREPRESENTABLE/)
 assert.throws(()=>ticks([1,7],960))
 assert.throws(()=>normalize([1,0]))
 assert.equal(quarterBpm(90,[3,2]),135)
})
import {planTiming} from '../src/music/check.ts'
test('ties follow musical time across unordered mixed events',()=>{
 const note={bar:1,voice:'v',channel:1,pitch:60,velocity:90,len:[1,1] as [number,number]}
 const result=planTiming({meter:[4,4],bars:1,bpm:100,parts:[{key:'a',name:'A',
  events:[{...note,at:[1,1],tie:'stop'},{...note,at:[0,1],tie:'start'}],
  rests:[{bar:1,at:[2,1],voice:'v',len:[1,1]}],
  cc:[{bar:1,at:[1,2],controller:1,value:32,channel:1}],
  lyrics:[{bar:1,at:[1,1],len:[1,1],text:'La'}]
 }]})
 assert.deepEqual(result.issues,[])
 assert.deepEqual(result.positions[0].events.map(e=>e.kind),['note','cc','lyric'])
 assert.deepEqual(result.positions[0].events.find(e=>e.kind==='note')?.end,[2,1])
})
import {Score} from '../src/music/score.ts'
test('velocity zero is not a note',()=>{
 const score={meter:[4,4],bars:1,bpm:90,parts:[{key:'x',name:'x',events:[{bar:1,at:[0,1],len:[1,1],voice:'1',channel:1,pitch:60,velocity:90}]}]}
 Score.parse(score)
 score.parts[0].events[0].velocity=0
 assert.throws(()=>Score.parse(score))
})
