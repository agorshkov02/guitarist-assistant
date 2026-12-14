// Run from guitarist-assistant with Node 24. Uses only temporary files and simulated hosts.
// These tests describe desired behavior. Failures on the audited build are intentional.
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
const dir=await mkdtemp(join(tmpdir(),'ga-review-'))
after(()=>rm(dir,{recursive:true,force:true}))
process.env.LOCALAPPDATA=dir
const home=join(dir,'GuitaristAssistant')
await mkdir(home)
const config={profile:'test',version:1,projectsRoot:dir,importRoot:dir,resourcePath:dir,reaperExe:join(dir,'reaper.exe'),readOnlyFxRoots:[dir]}
await writeFile(join(home,'settings.json'),JSON.stringify(config))
const load=p=>import(pathToFileURL(resolve(p)).href)
const {invoke}=await load('src/server.ts')
const {lua}=await load('tests/host.ts')
const {controller}=await load('voice/src/client.ts')
const {connect}=await load('src/bridge.ts')
const {doctor}=await load('src/doctor.ts')
const {planTiming}=await load('src/music/check.ts')
const {compareSnapshots,rememberScore,rememberRead}=await load('src/notation/snapshots.ts')
const {readMusicXml}=await load('src/notation/musicxml.ts')
const snapshot={sessionProjectId:'p',filename:join(dir,'demo.rpp'),state:0,tracks:[],revision:1,generation:0,cursorSec:0,startSec:null}
const bar={startQN:0,endQN:4,numerator:4,denominator:4,bpm:100}
const bridge=(overrides={})=>async()=>({session:'bridge-a',call:async(op,args)=>{
 if(op in overrides)return overrides[op](args)
 if(op==='project_read')return structuredClone(snapshot)
 if(op==='doctor')return {version:3,host:'7.11/x64'}
 if(op==='project_map')return {bars:[bar],markers:[]}
 throw Error('unexpected call '+op)
}})
const note={bar:1,at:[0,1],len:[1,1],pitch:60,velocity:80,channel:1,voice:'v'}
const part={key:'lead',name:'lead',events:[note]}
const score={bpm:100,bars:1,meter:[4,4],parts:[part]}
const preview={sessionProjectId:'p',startQN:[0,1],score}
test('C0 control: version 7.11 refuses creation',async()=>{
 await assert.rejects(invoke('project_create',{name:'new',operationId:randomUUID()},bridge()),/UNSUPPORTED_VERSION/)
})
test('A1 record must fail closed when secondary path lookup fails',async()=>{
 const fixture=await readFile('tests/record.test.ts','utf8')
 const body=fixture.split('String.raw`')[1].split(' fails("STALE_PREPARATION"')[0]
 assert.ok(body.includes('local a='))
 await lua(body+' input=0; R.GetSetProjectInfo_String=function(_,key) if key=="RECORD_PATH" then return true,"Media" end return false,"" end; pcall(H.transport,a); assert(starts==0,"record started despite failed path read")')
})
test('A2 late voice record cannot cross an external stop',async()=>{
 let state=structuredClone(snapshot)
 state.tracks=[{armed:true,trackId:'t',mode:0,input:0,path:'Media',secondary:''}]
 const actions=[]
 const c=controller(async(name,a)=>{if(name==='project_read')return structuredClone(state); actions.push(a.action)})
 const generation=await c.activate()
 const u={generation,id:'a',endedAt:Date.now()-400,text:'запись',final:true,intact:true}
 state.generation++ // another client completed stop before recognition
 await c.handle(u)
 assert.deepEqual(actions,[])
})
test('A3 incompatible or stale bridge should not hide a healthy profile',async()=>{
 const base=join(dir,'sessions')
 for(const id of ['bridge-a','bridge-b']){
  const folder=join(base,id)
  await mkdir(folder,{recursive:true})
  await writeFile(join(folder,'heartbeat.json'),id==='bridge-b'?'{':JSON.stringify({profile:config.profile,session:id,time:Date.now(),resourcePath:dir,version:3}))
 }
 assert.equal((await connect(config,base)).session,'bridge-a')
})
test('A4 stop is reachable beyond 1024 unclaimed replies',async()=>{
 const fixture=(await readFile('tests/bridge.test.lua','utf8')).replaceAll('reaper/','./')
 await lua(fixture+`
 local id="ab451a6d-26a1-48fc-b06d-000000030000"
 local filename=id..".stop"
 args.operationId=id
 files[folder..filename]=J.encode({id=id,session=session,version=3,expiresAt=2000,op="transport",args=args,fingerprint=sha256(J.encode(J.array({"transport",args})))})
 R.EnumerateFiles=function(_,i)
  if i>=0 and i<1024 then return tostring(i)..".reply" end
  if i==1024 and files[folder..filename] then return filename end
 end
 for i=1,10 do nextTick() end
 assert(files[folder..id..".reply"],"no reply to stop after ten cycles")
 `)
})
test('B1 diagnostics should disclose that creation is unsupported',async()=>{
 const result=await doctor(bridge())
 assert.ok(result.error||result.hint||result.capabilities?.create===false,JSON.stringify(result))
})
test('B2 map change inside the requested bar must block preview',async()=>{
 const map={bars:[bar],markers:[{qn:2,bpm:120,numerator:4,denominator:4,linear:false}]}
 const r=await invoke('music_preview',preview,bridge({project_map:()=>map}))
 assert.ok(!r.previewId,'preview issued with a tempo change at QN 2')
})
test('B3 pickup must include the last bar in map checks',async()=>{
 let query
 const r=await invoke('music_preview',{...preview,score:{...score,pickup:[1,1]}},bridge({project_map:a=>{query=a;return {bars:[bar],markers:[]}}}))
 assert.ok(!r.previewId||query.bars>=2,'QN 0–5 authorized after checking QN 0–4')
})
test('B4 reject a rest colliding with a note in the same voice',()=>{
 const p=planTiming({...score,parts:[{...part,rests:[{voice:'v',bar:1,at:[0,1],len:[1,1]}]}]})
 assert.ok(p.issues.length,'silent acceptance of a conflicting rest')
})
test('B5 score comparison should detect truncated item',()=>{
 const {expectedId}=rememberScore(score)
 const {readId}=rememberRead({items:[{itemId:'i',startTick:0,endTick:960,ppq:960,events:[{kind:'note',tick:0,endTick:960,pitch:60,velocity:80,channel:1}]}]})
 const diff=compareSnapshots(expectedId,readId,{lead:'i'})
 assert.ok(Object.values(diff).some(x=>x.length),JSON.stringify(diff))
})
test('B6 invalid attempt must not become unknown outcome on retry',async()=>{
 const request={operationId:randomUUID(),name:'bad/name'}
 const host=bridge({doctor:()=>({host:'7.86'})})
 for(let i=0;i<2;i++)await assert.rejects(invoke('project_create',request,host),/INVALID_NAME/)
})
test('B7 reject unknown instrument role before preview',async()=>{
 const r=await invoke('music_preview',{...preview,instruments:{laed:'piano'}},bridge({fx_catalog:()=>({items:[{pluginId:'piano'}]})}))
 assert.ok(!r.previewId,JSON.stringify(r.instruments))
})
test('B8 control: two-bar second ending keeps pass number',async()=>{
 const {expandRepeats}=await load('src/notation/repeats.ts')
 const order=expandRepeats([1,2,3,4].map(index=>({index,forward:index===1,backward:index===2,ending:index===2?1:index>=3?2:0})))
 assert.deepEqual(order.map(x=>x.pass),[1,1,2,2,2])
})
test('B9 MusicXML must reject a chord with no preceding note',()=>{
 assert.throws(()=>readMusicXml('<score-partwise><part id="p"><measure><note><chord/><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>'))
})
test('B10 original selection must not change by mutating returned events',async()=>{
 const {select,patchPlan}=await load('src/music/selection.ts')
 const selected=select('p',{revision:1,items:[{itemId:'i',takeId:'t',takes:1,hash:'h',startTick:0,endTick:100,events:[{kind:'note',selected:false,tick:10,endTick:20,index:0}]}]})
 selected.items[0].events[0].selected=true
 assert.throws(()=>patchPlan(selected.selectionId,[{kind:'remove',index:0}],'p',1))
})

test('C1 control: doctor sees active bridge v3',async()=>{
 const info=await doctor(bridge())
 assert.ok(info.heartbeat && info.bridge.version===3)
})
test('B11 equivalent starting fractions must behave identically on Lua',async()=>{
 const fixture=await readFile('tests/song-apply.test.ts','utf8')
 const body=fixture.split('String.raw`')[1].split(' local packet=')[0]
 await lua(body+`
 for _,start in ipairs({{1,1},{7,7}}) do
  H.music_apply({items={{partKey="part",start=start,["end"]={5,1},events={}}}})
 end`)
})
test('B12 project initialization must verify the actual resulting meter',async()=>lua(`
 R.CountTracks=function()return 0 end
 R.CountMediaItems=R.CountTracks;R.CountTempoTimeSigMarkers=R.CountTracks
 R.SetTempoTimeSigMarker=function()return true end
 H.project_read=function()return {} end
 R.TimeMap_GetMeasureInfo=function()return 0,0,4,4,4,120 end
 R.TimeMap_QNToMeasures=function()return 0 end
 dofile("settings.lua")(C)
 local ok=pcall(H.project_init,{bpm=135,numerator=6,denominator=8})
 assert(not ok,"reported success with unchanged 4/4 at 120")
`))
test('B13 failed FX copy must not leave partial copies playing',async()=>{
 const fixture=await readFile('tests/chain-apply.test.ts','utf8')
 const body=fixture.split('String.raw`')[1].split(' assert(tracks.a[1]')[0]
 await lua(body+' assert(#tracks.a==2,"remaining FX: "..table.concat(tracks.a,","))')
})
test('B14 missing FX file root must not block healthy roots',async()=>{
 const {chains}=await load('src/fx/chains.ts')
 const ok=join(dir,'fx')
 await mkdir(ok)
 await writeFile(join(ok,'test.RfxChain'),'foo')
 const items=await chains([ok,join(dir,'unmounted')])
 assert.equal(items.length,1)
})
test('B15 control: broken ties rejected',async()=>{
 const failed=planTiming({...score,parts:[{...part,events:[{...note,tie:'start'}]}]})
 assert.ok(failed.issues.some(i=>i.code==='BROKEN_TIE'))
})
test('B16 repeated opens with same id should not be reported as another intent',async()=>{
 const {hash}=await load('src/operations.ts')
 const {projectList}=await load('src/projects.ts')
 await writeFile(snapshot.filename,'')
 const [{projectId}]=await projectList(dir)
 const input={projectId,operationId:randomUUID()}
 let state=structuredClone(snapshot)
 const fingerprints=[]
 const host=bridge({project_read:()=>structuredClone(state),project_open:a=>{
  fingerprints.push(hash(['project_open',a]))
  state.sessionProjectId='other'
  return state
 }})
 await invoke('project_open',input,host)
 await invoke('project_open',input,host)
 assert.equal(fingerprints[0],fingerprints[1])
})
