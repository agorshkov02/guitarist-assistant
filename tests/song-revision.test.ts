import test from 'node:test'
import assert from 'node:assert/strict'
import {splitSections} from '../src/song/arrange.ts'
import {replacement} from '../src/music/provenance.ts'
test('spanning note attacks once and replacement rejects manual edits',()=>{
 const note={kind:'note' as const,start:[15,1] as [number,number],end:[17,1] as [number,number],pitch:60,velocity:90,channel:1}
 const chart={meter:[4,4],sections:[{bars:4,repeat:2}]} as any
 const items=splitSections(chart,[{partKey:'keys',start:[0,1],end:[32,1],events:[note]}],[0,1])
 assert.equal(items.length,1)
 assert.deepEqual(items[0].end,[17,1])
 const target={itemId:'i',takeId:'t',trackId:'tr',hash:'base'}
 const current={...target,ownedHash:'base',takes:1}
 assert.equal(replacement(target,current).trackId,'tr')
 assert.throws(()=>replacement(target,{...current,hash:'manual'}),/MANUAL_EDIT/)
 assert.throws(()=>replacement({...target,hash:'manual'},{...current,hash:'manual'}),/MANUAL_EDIT/)
})
