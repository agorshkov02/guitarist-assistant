import {readFile,writeFile} from 'node:fs/promises'
import {z} from 'zod'
import {root,inside} from '../paths.ts'
import {hash} from '../operations.ts'
import {packet,replacementTarget,id,q} from '../protocol.ts'
import {Hit} from '../music/drums.ts'
import {Chart} from './chart.ts'
import {Score} from '../music/score.ts'

const schema=z.strictObject({hits:z.array(Hit).optional(),drumMapId:id.optional(),filename:z.string(),sessionProjectId:id,score:Score,chart:Chart.optional(),
 items:z.array(replacementTarget.extend({partKey:id,start:q,end:q,packet}).strip()).min(1)})
export type Song=z.infer<typeof schema>
async function path(base:string,file:string,key:string){
 const folder=await root(base)
 const project=await inside(folder,file)
 if(!/\.rpp$/i.test(project))throw Error('UNSAVED_PROJECT')
 return {folder,sidecar:project+'.'+z.uuid().parse(key)+'.song.json'}
}
export async function saveSong(base:string,file:string,key:string,value:Song){
 const {sidecar}=await path(base,file,key)
 const song=schema.parse(value)
 await writeFile(sidecar,JSON.stringify({song,digest:hash(song)}),{flag:'wx'})
}
export async function loadSong(base:string,file:string,key:string){
 const {folder,sidecar}=await path(base,file,key)
 const raw=await readFile(await inside(folder,sidecar),'utf8')
 const {song,digest}=JSON.parse(raw)
 if(song.filename!==file||hash(song)!==digest)throw Error('STALE_SONG')
 return schema.parse(song)
}
