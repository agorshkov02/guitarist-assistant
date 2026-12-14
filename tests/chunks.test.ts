import test from 'node:test'
import assert from 'node:assert/strict'
import {Chunks} from '../src/chunks.ts'
test('large Unicode results have immutable ordered parts and a deadline',()=>{
 const chunks=new Chunks()
 const input={text:'гитара 🎵'.repeat(100000)}
 const meta=chunks.put(JSON.stringify(input),0)
 assert.ok(meta.parts>1)
 let json=''
 for(let i=0;i<meta.parts;i++)json+=chunks.read(meta.resultId,i,1).data
 assert.deepEqual(JSON.parse(json),input)
 assert.throws(()=>chunks.read(meta.resultId,meta.parts,1))
 assert.throws(()=>chunks.read(meta.resultId,0,600000))
})
