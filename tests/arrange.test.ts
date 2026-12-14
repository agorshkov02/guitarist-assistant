import test from 'node:test'
import assert from 'node:assert/strict'
import {Chart} from '../src/song/chart.ts'
import {arrange,splitSections} from '../src/song/arrange.ts'
import {planTiming} from '../src/music/check.ts'
test('keys only in chorus, inversion and different styles',()=>{
 const chart=Chart.parse({style:'rock',key:'Am',meter:[4,4],bpm:92,sections:['a','b'].map((id,i)=>({id,bars:4,roles:i?['bass','keys','drums']:['bass','drums'],chords:['Am','F','C/E','G'].map((symbol,j)=>({symbol,bar:j+1,at:[0,1],len:[4,1]}))}))})
 const score=arrange(chart)
 assert.equal(score.parts[0].events[2].pitch,40)
 const items=splitSections(chart,planTiming(score).positions,[0,1])
 assert.equal(items.length,5)
 assert.deepEqual(items.find(i=>i.partKey==='keys')?.start,[16,1])
 assert.notDeepEqual(arrange({...chart,style:'ballad'}),score)
})

test('custom drum hits and confirmed words retain locations and durations',()=>{
 const chart=Chart.parse({style:'rock',key:'Am',meter:[4,4],bpm:92,sections:[{id:'a',bars:1,chords:[{bar:1,at:[0,1],len:[4,1],symbol:'Am'}],lyrics:[{text:'дом',origin:'confirmed',bar:1,at:[1,1],len:[2,1]}]}]})
 const score=arrange(chart,'gm',[{partKey:'drums',pass:1,bar:1,at:[1,2],len:[1,4],articulation:'hatOpen',velocity:92}])
 assert.equal(score.parts[2].events.length,1)
 assert.equal(score.parts[2].events[0].pitch,46)
 assert.deepEqual(score.parts[1].lyrics?.[0].len,[2,1])
})
