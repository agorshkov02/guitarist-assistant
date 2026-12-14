import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('preview binds map, plugin, section, persisted song and manual baseline',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ga-flow-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 process.env.LOCALAPPDATA=root
 const home=join(root,'GuitaristAssistant'),filename=join(root,'song.rpp')
 await mkdir(home)
 await writeFile(filename,'')
 await writeFile(join(home,'settings.json'),JSON.stringify({version:1,profile:'p',projectsRoot:root,importRoot:root,reaperExe:filename,resourcePath:root,readOnlyFxRoots:[]}))
 const {invoke}=await import('../src/server.ts')
 const s={sessionProjectId:'p',filename,state:0,revision:1,generation:0,cursorSec:0,startSec:null,tracks:[]}
 let bpm=92,writes=0,items:any[]=[]
 const bridge:any=async()=>({session:'bridge-a',call:async(op:string,a:any)=>{
  if(op==='project_read')return s
  if(op==='project_map')return {markers:[],bars:Array.from({length:8},(_,i)=>({startQN:i*4,endQN:i*4+4,numerator:4,denominator:4,bpm}))}
  if(op==='fx_catalog')return {items:[{pluginId:'synth'}]}
  if(op==='music_read')return {revision:1,items:items.filter(x=>a.itemIds.includes(x.itemId))}
  assert.equal(op,'music_apply')
  writes++
  if(writes===1){
   assert.equal(a.items.length,6)
   assert.equal(a.items.filter((x:any)=>x.pluginId==='synth').length,4)
  }else{
   assert.equal(a.items.length,1)
   assert.equal(a.items[0].replace.itemId,'i5')
  }
  const result=a.items.map((x:any,i:number)=>({partKey:x.partKey,trackId:x.partKey,takeId:'t'+i,itemId:x.replace?.itemId??'i'+i,hash:'h',ownedHash:'h',takes:1}))
  if(!items.length)items=result
  return {items:result}
 }})
 const run=(tool:any,a:any):Promise<any>=>invoke(tool,a,bridge)
 const req={sessionProjectId:'p',startQN:[0,1],instruments:{bass:'synth',keys:'synth'},chart:{style:'rock',key:'Am',meter:[4,4],bpm:92,sections:[{id:'a',bars:4,repeat:2,chords:[{bar:1,at:[0,1],len:[4,1],symbol:'Am'}]}]}}
 const stale=await run('song_preview',req)
 bpm=93
 await assert.rejects(run('song_apply',{previewId:stale.previewId}),/STALE_PREVIEW/)
 assert.equal(writes,0);bpm=92
 const {previewId}=await run('song_preview',req)
 const {songId}=await run('song_apply',{previewId,persist:true})
 await assert.rejects(run('song_apply',{previewId}),/STALE_PREVIEW/)
 s.sessionProjectId='next'
 const song=await run('song_read',{songId})
 assert.equal(song.items.length,6)
 const revision={...req,instruments:undefined,sessionProjectId:'next',target:{songId,partKey:'drums',startQN:[16,1]}}
 items[2].hash='manual'
 items[2].events=[{qn:15,endQN:17}]
 await assert.rejects(run('song_preview',revision),/SECTION_CONFLICT/)
 items[2].events=[{qn:5,endQN:6}]
 const next=await run('song_preview',revision)
 await run('song_apply',{previewId:next.previewId})
 assert.equal(writes,2)
 items[5].hash='manual'
 await assert.rejects(run('song_preview',revision),/MANUAL_EDIT/)
})
