import test from 'node:test'
import assert from 'node:assert/strict'
import {melodyContext} from '../src/song/melody.ts'
test('preserve unquantized notes and uncertainty',()=>{
 const input=[{qn:0.013,endQN:2.018,pitch:60}]
 const result=melodyContext(input,[{index:0,startQN:0,endQN:4}],'hash')
 assert.equal(result.ambiguous,true)
 assert.deepEqual(result.notes,input)
 assert.ok(result.chords[0].options.some(x=>x.symbol==='C'))
})
test('strong C major and sustained notes explain first chord',()=>{
 const r=melodyContext([60,64,67].map(pitch=>({pitch,qn:0,endQN:4})),[{index:0,startQN:0,endQN:4}],'test')
 assert.equal(r.chords[0].options[0].symbol,'C')
 assert.equal(r.chords[0].options[0].matched.length,3)
})
