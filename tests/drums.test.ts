import test from 'node:test'
import assert from 'node:assert/strict'
import {mapHits,maps,Hit} from '../src/music/drums.ts'
test('mapping preserves location and source',()=>{
 const hit=Hit.parse({partKey:'drums',bar:1,at:[1,3],len:[1,8],articulation:'hatOpen',pass:1,velocity:90})
 assert.equal(mapHits([hit],maps.gm)[0].pitch,46)
 const other=mapHits([hit],{hatOpen:55})[0]
 assert.deepEqual(other.at,[1,3])
 assert.equal(other.pitch,55)
 assert.throws(()=>mapHits([hit],{}),/UNMAPPED_DRUM/)
})
import {drumMap} from '../src/music/drums.ts'
test('versioned mappings reject missing and inherited keys',()=>{
 assert.equal(drumMap('gm').version.length,64)
 assert.throws(()=>drumMap('constructor'),/UNKNOWN_DRUM_MAP/)
 assert.throws(()=>drumMap('ezdrummer'),/UNKNOWN_DRUM_MAP/)
})

import {loadMaps} from '../src/music/drums.ts'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('user kits are refreshed, validated and cannot replace GM',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-map-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const file=join(dir,'drum-maps.json')
 await writeFile(file,JSON.stringify({kit:{hatOpen:51}}))
 const first=drumMap('kit',loadMaps(dir))
 assert.equal(first.pitches.hatOpen,51)
 await writeFile(file,JSON.stringify({kit:{hatOpen:52}}))
 assert.notEqual(drumMap('kit',loadMaps(dir)).version,first.version)
 await writeFile(file,JSON.stringify({gm:{hatOpen:999}}))
 assert.throws(()=>loadMaps(dir))
})
