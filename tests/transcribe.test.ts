import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveDrum,soundingPitch} from '../src/notation/transcribe.ts'
import {mapHits,maps} from '../src/music/drums.ts'
test('legend maps simultaneous voices without changing time',()=>{
 assert.equal(soundingPitch(40,-12),soundingPitch(28,0))
 const hits=Array.from({length:12},(_,i)=>({partKey:'d',pass:1,bar:1,velocity:90,at:[i<8?i:2*(i-8),2] as [number,number],len:[1,4] as [number,number],articulation:resolveDrum(i<8?'x':'o',{x:'hatClosed',o:'kick'})}))
 const events=mapHits(hits,maps.gm)
 assert.equal(events.length,12)
 assert.equal(new Set(events.map(e=>e.at[0])).size,8)
 assert.throws(()=>resolveDrum('?',{}),/UNKNOWN_DRUM_SYMBOL/)
})
