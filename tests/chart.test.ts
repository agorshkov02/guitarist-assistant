import test from 'node:test'
import assert from 'node:assert/strict'
import {Chart,songCheck} from '../src/song/chart.ts'
import {arrange} from '../src/song/arrange.ts'
test('repeat and inversion',()=>{
 const chart=Chart.parse({style:'pop',key:'Am',meter:[4,4],bpm:120,sections:[{id:'A',repeat:2,bars:4,chords:['Am','F','C/E','G'].map((symbol,i)=>({symbol,bar:i+1,at:[0,1],len:[4,1]}))}]})
 assert.deepEqual(songCheck(chart).endQN,[32,1])
 assert.equal(arrange(chart).parts[0].events[2].pitch,40)
})
test('half bars and proposed words retain explicit duration and position',()=>{
 const chart=Chart.parse({style:'rock',key:'Am',meter:[4,4],bpm:92,sections:[{id:'a',bars:5,chords:['Am','F'].map((symbol,i)=>({bar:1,at:[2*i,1],len:[2,1],symbol})),lyrics:[{text:'дом',bar:5,at:[0,1],len:[2,1]}]}]})
 const s=songCheck(chart)
 assert.deepEqual(s.segments[1].endQN,[4,1])
 assert.deepEqual(s.lyrics[0].endQN,[18,1])
 assert.ok(s.issues.includes('UNCONFIRMED_LYRIC'))
})

test('reject invalid key, harmony and overlapping symbols',()=>{
 const result=songCheck(Chart.parse({key:'?',style:'rock',meter:[4,4],bpm:92,sections:[{id:'a',bars:1,chords:['Am','???'].map(symbol=>({bar:1,at:[0,1],len:[4,1],symbol}))}]}))
 assert.ok(result.issues.includes('INVALID_KEY'))
 assert.ok(result.issues.includes('UNSUPPORTED_CHORD'))
 assert.ok(result.issues.includes('CHORD_OVERLAP'))
})
