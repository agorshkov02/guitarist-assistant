import {z} from 'zod'
import {id,q,midi,int} from '../protocol.ts'
export const Hit=z.strictObject({partKey:id,bar:int,at:q,len:q,articulation:id,velocity:midi.min(1),pass:int.min(1)})
export const maps:Record<string,Record<string,number>>={gm:{kick:36,snare:38,rim:37,hatClosed:42,hatPedal:44,hatOpen:46,crash:49,ride:51,tomLow:45,tomHigh:50}}
export function mapHits(hits:z.infer<typeof Hit>[],map:Record<string,number>){
 return hits.map(hit=>{
  const pitch=map?.[hit.articulation]
  if(!Number.isInteger(pitch))throw Error('UNMAPPED_DRUM')
  return {...hit,pitch:midi.parse(pitch),channel:10}
 })
}
import {hash} from '../operations.ts'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {home} from '../settings.ts'
export function loadMaps(dir=home){
 let raw:string
 try{raw=readFileSync(join(dir,'drum-maps.json'),'utf8')}
 catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return maps;throw e}
 const kits=z.record(id,z.record(id,midi)).parse(JSON.parse(raw.replace(/^\uFEFF/,'')))
 if(Object.hasOwn(kits,'gm'))throw Error('RESERVED_MAP')
 return {...maps,...kits}
}
export function drumMap(id:string,library=loadMaps()){
 if(!Object.hasOwn(library,id))throw Error('UNKNOWN_DRUM_MAP')
 const pitches={...library[id]}
 return {id,pitches,version:hash([id,pitches])}
}
