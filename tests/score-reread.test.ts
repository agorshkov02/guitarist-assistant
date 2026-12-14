import test from 'node:test'
import assert from 'node:assert/strict'
import {checkSources} from '../src/notation/recheck.ts'
test('second pass source is fetched fresh and stale is blocked',async()=>{
 const ref={sourceId:'s',sha256:'a'.repeat(64),pass:2,soundingBar:6,voice:'v',bar:2,page:1}
 let calls=0
 const load=async()=>{calls++;return {sha256:ref.sha256}}
 await checkSources([ref,ref],load)
 assert.equal(calls,1)
 await assert.rejects(checkSources([ref],async()=>({sha256:'b'})),/STALE_SOURCE/)
 await assert.rejects(checkSources([ref],async()=>{throw Error()}),/SOURCE_REQUIRED/)
})

import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createCanvas} from '@napi-rs/canvas'
test('fresh image and selected second pass override previous incorrect transcription',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-reread-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 process.env.LOCALAPPDATA=dir
 const filename=join(dir,'a.rpp')
 await writeFile(filename,'')
 const home=join(dir,'GuitaristAssistant')
 await (await import('node:fs/promises')).mkdir(home)
 await writeFile(join(home,'settings.json'),JSON.stringify({version:1,profile:'p',projectsRoot:dir,resourcePath:dir,reaperExe:filename,importRoot:dir,readOnlyFxRoots:[]}))
 const {invoke}=await import('../src/server.ts')
 const {sources,source}=await import('../src/notation/pages.ts')
 const file=join(dir,'page.png')
 const canvas=createCanvas(30,40)
 canvas.getContext('2d').fillRect(2,3,4,5)
 await writeFile(file,canvas.toBuffer('image/png'))
 const [{sourceId}]=await sources(dir)
 const {sha256}=await source(dir,sourceId)
 const refs=[{sourceId,sha256,pass:2,bar:2,soundingBar:6,page:1,voice:'v'}]
 const note={pitch:61,tick:20,endTick:24,velocity:90,channel:1}
 const selection={sessionProjectId:'p',rangeQN:[20,24]}
 let writes=0
 const bridge:any=async()=>({session:'b',call:async(op:string,a:any)=>{
  if(op==='project_read')return {sessionProjectId:'p',filename,state:0,revision:1,generation:0,cursorSec:0,startSec:null,tracks:[]}
  if(op==='music_read_selection'){
   assert.deepEqual(a.rangeQN,selection.rangeQN)
   return {revision:1,items:[{itemId:'i',takeId:'t',hash:'h',startTick:20,endTick:24,takes:1,events:[{...note,kind:'note',selected:true,index:2}]}]}
  }
  assert.equal(op,'music_patch')
  assert.equal(a.changes[0].index,2)
  assert.equal(a.changes[0].note.pitch,60)
  writes++
  return {itemId:'i',takeId:'t',hash:'new'}
 }})
 const run=(name:any,a:any):Promise<any>=>invoke(name,a,bridge)
 const {images}=await run('score_reread',{refs,selection})
 assert.equal(images[0].png,canvas.toBuffer('image/png').toString('base64'))
 const selectionId=images[0].selection.selectionId
 const changes=[{kind:'update',index:2,note:{...note,pitch:60}}]
 const {previewId}=await run('music_patch_preview',{refs,selectionId,changes})
 const result=await run('music_apply',{previewId,persist:true})
 assert.equal(result.hash,'new')
 assert.equal(JSON.parse(await readFile(filename+'.'+previewId+'.source.json','utf8')).refs[0].pass,2)
 await rm(file)
 await assert.rejects(run('score_reread',{refs,selection}),/SOURCE_REQUIRED/)
 assert.equal(writes,1)
})
