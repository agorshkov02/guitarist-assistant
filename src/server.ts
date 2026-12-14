import {Chunks} from './chunks.ts'
const chunks=new Chunks()
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {inside,root,safeName} from './paths.ts'
import {dirname} from 'node:path'
import {z} from 'zod'
import {McpServer,type Transport,type ServerContext,type CallToolResult,type ContentBlock} from '@modelcontextprotocol/server'
import {serveStdio as serve} from '@modelcontextprotocol/server/stdio'
import {pathToFileURL} from 'node:url'
import {replacementTarget,commands,empty,id,int,q,Snapshot,type Op} from './protocol.ts'
import {connect} from './bridge.ts'
import {doctor,supportsCreate} from './doctor.ts'
import {ensure} from './reaper/launch.ts'
import {settings,home} from './settings.ts'
import {prepare} from './transport.ts'
import {projectList,projectPath,reserve} from './projects.ts'
import {chains,resolveChain,newChain} from './fx/chains.ts'
import {checkSources,references} from './notation/recheck.ts'
import {replacement} from './music/provenance.ts'
import {loadSong,saveSong,type Song} from './song/store.ts'
import {cmp} from './music/grid.ts'
import {Score,source as sourceRef} from './music/score.ts'
import {planTiming} from './music/check.ts'
import {Previews} from './music/preview.ts'
import {loadMaps,drumMap,mapHits,Hit} from './music/drums.ts'
import {Chart,songCheck} from './song/chart.ts'
import {melodyContext} from './song/melody.ts'
import {arrange,splitSections} from './song/arrange.ts'
import {sources,source,pages,crop} from './notation/pages.ts'
import {readMusicXml} from './notation/musicxml.ts'
import {expandRepeats} from './notation/repeats.ts'
import {rememberScore,rememberRead,compareSnapshots} from './notation/snapshots.ts'
import {compare} from './notation/compare.ts'
import {bindOpen,hash,claimCreation,Outcome} from './operations.ts'

import {changes,select,patchPlan} from './music/selection.ts'

const query=z.strictObject({query:z.string().optional()})
const preview={instruments:z.record(id,z.string().min(1)).optional(),sessionProjectId:id,startQN:q,tracks:z.record(id,id).optional()}
const apply=z.strictObject({previewId:z.uuid()})
const patchPreviews=new Previews<{plan:ReturnType<typeof patchPlan>,refs:z.infer<typeof sourceRef>[]}>()
const verifySources=(refs:z.infer<typeof sourceRef>[])=>checkSources(refs,id=>source(settings().importRoot,id))
const {music_patch:internalPatch,...publicCommands}=commands
const schemas={
 result_part:z.strictObject({resultId:z.uuid(),index:int}),
 ...publicCommands,music_patch_preview:z.strictObject({selectionId:z.uuid(),changes,refs:z.array(sourceRef).default([])}),reaper_ensure:empty,record_prepare:empty,project_list:query,chain_list:query.extend({rootId:id.optional()}),
 chain_save:z.strictObject({sessionProjectId:id,trackId:id,rootId:id,name:z.string()}),
 chain_apply:z.union([commands.chain_apply,z.strictObject({chainId:id,hash:z.string().length(64),sessionProjectId:id,trackId:id,mode:z.enum(['append','replace'])})]),
 project_create:z.strictObject({name:z.string(),operationId:z.uuid()}),
 project_open:z.strictObject({projectId:id,operationId:z.uuid()}),
 drum_maps:empty,drum_preview:z.strictObject({hits:z.array(Hit),drumMapId:id}),
 score_sources:empty,score_pages:z.strictObject({sourceId:id,pages:z.array(int.min(1)).min(1).max(4)}),
 score_crop:z.strictObject({imageId:z.uuid(),rect:z.tuple([int,int,int,int])}),
 score_import_xml:z.strictObject({sourceId:id}),score_check:z.strictObject({score:Score}),
 score_compare:z.union([z.strictObject({expected:z.array(z.json()),actual:z.array(z.json())}),z.strictObject({expectedId:z.uuid(),readId:z.uuid(),parts:z.record(id,id)})]),
 score_reread:z.strictObject({refs:z.array(sourceRef).min(1).max(4),selection:commands.music_read_selection}),
 song_melody:z.strictObject({sessionProjectId:id,trackId:id.optional(),startQN:z.number().nonnegative(),bars:int.min(1).max(512)}),
 song_check:z.strictObject({chart:Chart}),
 music_preview:z.strictObject({...preview,replace:replacementTarget.optional(),score:Score}),song_preview:z.strictObject({...preview,target:z.strictObject({songId:z.uuid(),partKey:id,startQN:q}).optional(),chart:Chart,hits:z.array(Hit).default([]),drumMapId:id.default('gm'),score:Score.optional()}),
 music_apply:apply.extend({persist:z.boolean().default(false)}),song_apply:apply.extend({persist:z.boolean().default(false)}),song_read:z.strictObject({songId:z.uuid()})
}
type Tool=keyof typeof schemas
const previews=new Previews<{items:ReturnType<typeof planTiming>['positions'],score:Score,mapHash:string,mapArgs:{sessionProjectId:string,startQN:number,bars:number},chart?:z.infer<typeof Chart>,hits?:z.infer<typeof Hit>[],drumMapId?:string,previous?:Song}>()
const songs=new Map<string,Song>()
const context=(session:string,s:Snapshot,kind:string)=>({session,kind,project:s.sessionProjectId,revision:s.revision,settings:hash(settings()),drums:kind==='song'?hash(loadMaps()):undefined})
export async function invoke(name:Tool,input:unknown,bridge=connect,signal?:AbortSignal):Promise<unknown>{
 signal?.throwIfAborted()
 if(!Object.hasOwn(schemas,name))throw Error('UNKNOWN_TOOL')
 const a=schemas[name].parse(input) as any
 switch(name){
  case 'result_part':return chunks.read(a.resultId,a.index)
  case 'doctor':return doctor()
  case 'reaper_ensure':return ensure(signal)
  case 'project_list':return {items:await projectList(settings().projectsRoot,a.query)}
  case 'chain_list':{
   const unavailable:string[]=[]
   const items=await chains(settings().readOnlyFxRoots,a.query,unavailable)
   return {items:items.filter(i=>!a.rootId||i.rootId===a.rootId),unavailable}
  }
  case 'drum_maps':{const library=loadMaps();return {items:Object.keys(library).map(id=>drumMap(id,library))}}
  case 'drum_preview':return {map:drumMap(a.drumMapId),events:mapHits(a.hits,drumMap(a.drumMapId).pitches)}
  case 'score_check':{
   await verifySources(references(a.score))
   return rememberScore(a.score)
  }
  case 'score_sources':return {items:await sources(settings().importRoot)}
  case 'score_pages':return {images:await pages(settings().importRoot,a.sourceId,a.pages)}
  case 'score_crop':return {images:[{png:await crop(settings().importRoot,a.imageId,a.rect)}]}
  case 'score_import_xml':{
   const file=await source(settings().importRoot,a.sourceId)
   const parts=readMusicXml(file.data.toString('utf8'))
   const order=expandRepeats(parts[0].bars)
   for(const part of parts)if(hash(expandRepeats(part.bars))!==hash(order))throw Error('REPEAT_CONFLICT')
   const sounding=parts.map(part=>({key:part.key,bars:order.map(pass=>({...pass,events:part.bars[pass.bar-1].events.map((e:any)=>({...e,bar:pass.soundingBar,source:[{...pass,sourceId:a.sourceId,sha256:file.sha256,voice:e.voice}]}))}))}))
   return {parts,sounding,sha256:file.sha256,order}
  }
  case 'score_compare':return a.expectedId?compareSnapshots(a.expectedId,a.readId,a.parts):compare(a.expected,a.actual)
  case 'song_check':return songCheck(a.chart)
 }
 const b=await bridge(undefined,home,signal)
 const snapshot=async()=>Snapshot.parse(await b.call('project_read',{}))
 if(name==='chain_apply'&&a.chainId){
  const file=await resolveChain(settings().readOnlyFxRoots,a.chainId,a.hash)
  await b.call('fx_list',{sessionProjectId:a.sessionProjectId,trackId:a.trackId})
  return {status:'MANUAL_REQUIRED',file,mode:a.mode,changed:false}
 }
 if(name==='chain_save'){
  const target=await newChain(settings().readOnlyFxRoots,a.rootId,a.name)
  const before=await b.call('fx_list',{sessionProjectId:a.sessionProjectId,trackId:a.trackId})
  return {status:'MANUAL_REQUIRED',target,before,changed:false}
 }
 if(name==='project_read')return snapshot()
 if(name==='operation_status'){
  const status=Outcome.parse(await b.call(name,a))
  if(status.operationId!==a.operationId)throw Error('INVALID_REPLY')
  return status
 }
 if(name==='song_melody'){
  const {sessionProjectId,trackId,startQN,bars}=a
  const s=await snapshot()
  const map=await b.call('project_map',{sessionProjectId,startQN,bars}) as any
  const selection=await b.call('music_read_selection',{sessionProjectId,trackId,rangeQN:[startQN,map.bars.at(-1).endQN]}) as any
  if(selection.revision!==s.revision||s.sessionProjectId!==sessionProjectId)throw Error('STALE_SELECTION')
  if(selection.items.length!==1)throw Error('SELECT_ONE_ITEM')
  const item=selection.items[0]
  const notes=item.events.filter((e:any)=>e.kind==='note'&&!e.muted)
  const selected=notes.filter((n:any)=>n.selected)
  return melodyContext(selected.length?selected:notes,map.bars,item.hash)
 }
 if(name==='music_read')return rememberRead(await b.call(name,a))
 if(name==='score_reread'){
  await verifySources(a.refs)
  const images=[]
  for(const ref of a.refs){
   if(!ref.page)throw Error('SOURCE_REQUIRED page for bar '+ref.bar)
   const [page]=await pages(settings().importRoot,ref.sourceId,[ref.page])
   if(page.sha256!==ref.sha256)throw Error('STALE_SOURCE')
   const png=ref.rect?await crop(settings().importRoot,page.imageId,ref.rect):page.png
   images.push({ref,png})
  }
  const selection=select(a.selection.sessionProjectId,await b.call('music_read_selection',a.selection))
  return {images:images.map((img,i)=>i?img:{...img,selection})}
 }
 if(name==='music_read_selection')return select(a.sessionProjectId,await b.call(name,a))
 if(name==='music_patch_preview'){
  const s=await snapshot()
  const plan=patchPlan(a.selectionId,a.changes,s.sessionProjectId,s.revision)
  await verifySources(a.refs)
  return {...patchPreviews.create({plan,refs:a.refs},context(b.session,s,'patch')),plan}
 }
 if(name==='record_prepare'||name==='transport'&&a.action==='record'){
  const s=await snapshot()
  const base=await root(settings().projectsRoot)
  const file=await inside(base,s.filename)
  await inside(base,join(dirname(file),'Media'))
  if(name==='transport'){
   if(s.sessionProjectId!==a.sessionProjectId)throw Error('STALE_PROJECT')
   if(!(s.state&4)&&hash(prepare(s))!==hash(a.prepared))throw Error('STALE_PREPARATION')
   return b.call(name,a)
  }
  return {sessionProjectId:s.sessionProjectId,revision:s.revision,generation:s.generation,prepared:prepare(s)}
 }
 if(name==='project_open'||name==='project_create'){
  const s=await snapshot()
  signal?.throwIfAborted()
  const root=settings().projectsRoot
  if(s.state!==0)throw Error('TRANSPORT_BUSY')
  if(name==='project_create'){
   const info=await b.call('doctor',{}) as {host:string}
   if(!supportsCreate(info.host)||('create' in info&&info.create===false))throw Error('UNSUPPORTED_VERSION')
   safeName(a.name)
   await claimCreation(home,a.operationId,[root,a.name])
  }
  const path=name==='project_open'?await projectPath(root,a.projectId):await reserve(root,a.name,signal)
  const address={sessionProjectId:s.sessionProjectId,revision:s.revision}
  const bound=name==='project_open'?await bindOpen(home,a.operationId,a.projectId,address):address
  try{
   return await b.call(name,{path,...bound,settingsVersion:1,operationId:a.operationId},15000)
  }catch(error){
   if(name==='project_create')throw Error(String(error)+' Inspect reserved folder '+a.name+' and operation_status '+a.operationId)
   throw error
  }
 }
 const getSong=async(id:string,s:Snapshot)=>{
  const cached=songs.get(id)
  if(cached?.sessionProjectId===s.sessionProjectId&&cached.filename===s.filename)return cached
  return loadSong(settings().projectsRoot,s.filename,id)
 }
 if(name==='song_read'){
  const s=await snapshot(),song=await getSong(a.songId,s)
  const current=await b.call('music_read',{sessionProjectId:s.sessionProjectId,itemIds:song.items.map(i=>i.itemId)}) as any
  return {...song,sessionProjectId:s.sessionProjectId,current,modified:song.items.filter(i=>!current.items.some((x:any)=>x.itemId===i.itemId&&x.hash===i.hash)).map(i=>i.itemId)}
 }
 if(name==='music_preview'||name==='song_preview'){
  const s=await snapshot()
  if(s.sessionProjectId!==a.sessionProjectId)throw Error('STALE_PROJECT')
  const score:Score=name==='song_preview'?arrange(a.chart,a.drumMapId,a.hits):a.score
  if(name==='song_preview'&&a.score){
   if(hash([score.meter,score.bpm,score.bars])!==hash([a.score.meter,a.score.bpm,a.score.bars])||a.score.pickup)throw Error('MAP_CONFLICT')
   score.parts.push(...a.score.parts)
  }
  const timing=planTiming(score,a.startQN)
  const {issues}=timing
  let positions=name==='song_preview'?splitSections(a.chart,timing.positions,a.startQN):timing.positions
  if(a.startQN[0]<0)issues.push({code:'OUT_OF_RANGE'})
  let previous:Song|undefined
  let target=a.replace
  if(a.target){
   previous=await getSong(a.target.songId,s)
   const match=(x:{partKey:string,start:[number,number]})=>x.partKey===a.target.partKey&&cmp(x.start,a.target.startQN)===0
   const old=previous.items.find(match)
   positions=positions.filter(match)
   if(!old||positions.length!==1||cmp(old.end,positions[0].end)!==0)throw Error('SECTION_CONFLICT')
   const neighbors=previous.items.filter(i=>i.partKey===old.partKey&&i.itemId!==old.itemId)
   if(neighbors.length){
    const read=await b.call('music_read',{sessionProjectId:s.sessionProjectId,itemIds:neighbors.map(i=>i.itemId)}) as any
    if(read.revision!==s.revision||read.items.length!==neighbors.length)throw Error('STALE_SELECTION')
    const left=old.start[0]/old.start[1],right=old.end[0]/old.end[1]
    for(const other of read.items){
     const baseline=neighbors.find(i=>i.itemId===other.itemId)
     if(!baseline||baseline.trackId!==other.trackId||baseline.takeId!==other.takeId)throw Error('SECTION_CONFLICT')
     if(baseline.hash!==other.hash&&other.events.some((e:any)=>e.qn<right&&(e.endQN??e.qn+1e-9)>left))throw Error('SECTION_CONFLICT')
    }
   }
   target=replacementTarget.parse({itemId:old.itemId,trackId:old.trackId,takeId:old.takeId,hash:old.hash})
  }
  if(target){
   if(positions.length!==1||a.tracks||a.instruments)throw Error('INVALID_REPLACEMENT')
   const read=await b.call('music_read',{sessionProjectId:s.sessionProjectId,itemIds:[target.itemId]}) as any
   if(read.revision!==s.revision||read.items.length!==1)throw Error('STALE_SELECTION')
   positions[0].replace=replacement(target,read.items[0])
   positions[0].trackId=target.trackId
  }
  for(const part of new Set([...Object.keys(a.tracks??{}),...Object.keys(a.instruments??{})])){
   if(!positions.some(p=>p.partKey===part))issues.push({part,code:'UNKNOWN_PART'})
  }
  const plugins=a.instruments?(await b.call('fx_catalog',{}) as any).items:[]
  for(const item of positions){
   if(a.instruments&&Object.hasOwn(a.instruments,item.partKey)){
    const pluginId=a.instruments[item.partKey]
    if(plugins.filter((p:any)=>p.pluginId===pluginId).length!==1)issues.push({code:'FX_NOT_FOUND',part:item.partKey})
    if(a.tracks?.[item.partKey])issues.push({code:'EXISTING_TRACK_FX',part:item.partKey})
    item.pluginId=pluginId
   }
   const trackId=a.tracks&&Object.hasOwn(a.tracks,item.partKey)?a.tracks[item.partKey]:undefined
   if(trackId&&!s.tracks.some(t=>t.trackId===trackId))issues.push({code:'TRACK_NOT_FOUND'})
   if(trackId)item.trackId=trackId
  }
  if(issues.length)return {issues}
  await verifySources(references(score))
  if(!positions.length)return {issues:[{code:'EMPTY_PACKET'}]}
  const startQN=a.startQN[0]/a.startQN[1]
  const endQN=Math.max(...positions.map(p=>p.end[0]/p.end[1]))
  const mapArgs={sessionProjectId:s.sessionProjectId,startQN,bars:Math.min(512,score.bars+Number(!!score.pickup))}
  let map=await b.call('project_map',mapArgs) as any
  if(map.bars.at(-1)?.endQN<endQN-1e-8&&mapArgs.bars<512){
   mapArgs.bars++
   map=await b.call('project_map',mapArgs)
  }
  const conflicts=(bar:any)=>bar.numerator!==score.meter[0]||bar.denominator!==score.meter[1]||Math.abs(bar.bpm-score.bpm)>1e-6
  const tempoChange=map.markers?.some((m:any,i:number,all:any[])=>m.qn<endQN&&(
   m.qn>=startQN&&(Math.abs(m.bpm-score.bpm)>1e-6||m.numerator>0&&conflicts(m))||
   m.linear&&all[i+1]?.qn>startQN&&m.bpm!==all[i+1].bpm))
  if(!map.bars.length||map.bars[0].startQN>startQN||map.bars.at(-1).endQN<endQN-1e-8||
     map.bars.some((bar:any)=>bar.startQN<endQN&&conflicts(bar))||tempoChange)issues.push({code:'MAP_CONFLICT'})
  if(!commands.music_apply.shape.items.safeParse(positions).success)issues.push({code:'BAD_PACKET'})
  if(Buffer.byteLength(JSON.stringify(positions))>4190208)issues.push({code:'PACKET_TOO_LARGE'})
  if(issues.length)return {issues}
  return {...previews.create({items:positions,score,mapArgs,mapHash:hash(map),chart:a.chart,hits:a.hits,drumMapId:a.drumMapId,previous},context(b.session,s,name.split('_')[0])),positions,map,instruments:positions.map(i=>({partKey:i.partKey,sound:i.pluginId??(i.trackId?'existing':'silent')}))}
 }
 if(name==='music_apply'||name==='song_apply'){
  const s=await snapshot()
  if(name==='music_apply'&&patchPreviews.has(a.previewId)){
   const {plan,refs}=patchPreviews.consume(a.previewId,context(b.session,s,'patch'))
   await verifySources(refs)
   const project=a.persist?await inside(await root(settings().projectsRoot),s.filename):undefined
   if(project&&(!refs.length||!/\.rpp$/i.test(project)))throw Error('SOURCE_REQUIRED')
   const result=await b.call('music_patch',{...plan,sessionProjectId:s.sessionProjectId,revision:s.revision,settingsVersion:1,operationId:a.previewId}) as any
   if(project){
    const link={version:1,refs,itemId:result.itemId,takeId:result.takeId,hash:result.hash,startTick:plan.startTick,endTick:plan.endTick}
    try{await writeFile(project+'.'+a.previewId+'.source.json',JSON.stringify(link),{flag:'wx'})}
    catch{return {...result,warning:'PATCH_APPLIED_SOURCE_NOT_SAVED'}}
   }
   return result
  }
  if(name==='music_apply'&&a.persist)throw Error('PERSIST_REQUIRES_PATCH')
  const {items,score,mapArgs,mapHash,chart,hits,drumMapId,previous}=previews.consume(a.previewId,context(b.session,s,name.split('_')[0]))
  await verifySources(references(score))
  if(hash(await b.call('project_map',mapArgs))!==mapHash)throw Error('STALE_PREVIEW')
  if(a.persist)await inside(await root(settings().projectsRoot),s.filename)
  const result=await b.call('music_apply',{sessionProjectId:s.sessionProjectId,revision:s.revision,settingsVersion:1,operationId:a.previewId,items},15000) as any
  if(name==='song_apply'){
   const updated=result.items.map((entry:any,i:number)=>({...entry,start:items[i].start,end:items[i].end,packet:items[i]}))
   const song={hits:previous?.hits??hits,drumMapId:previous?.drumMapId??drumMapId,score:previous?.score??score,chart:previous?.chart??chart,filename:s.filename,sessionProjectId:s.sessionProjectId,items:previous?previous.items.map(i=>updated.find((x:any)=>x.itemId===i.itemId)??i):updated}
   songs.set(a.previewId,song)
   if(a.persist){
    try{await saveSong(settings().projectsRoot,s.filename,a.previewId,song)}
    catch{return {...result,songId:a.previewId,warning:'MIDI_APPLIED_SONG_NOT_SAVED'}}
   }
   return {...result,songId:a.previewId}
  }
  return result
 }
 return b.call(name as Op,a)
}

const info={name:'guitarist-assistant',version:'0.1.1'}
type Dispatch=(name:Tool,input:unknown,signal:AbortSignal)=>Promise<unknown>
const dispatch:Dispatch=(name,input,signal)=>invoke(name,input,connect,signal)
export function createServer(call:Dispatch=dispatch){
 const server=new McpServer(info,{capabilities:{tools:{}}})
 for(const name of Object.keys(schemas) as Tool[]){
  server.registerTool(name,{description:name.replaceAll('_',' '),inputSchema:schemas[name]},async (args:unknown,{mcpReq:{signal}}:ServerContext):Promise<CallToolResult>=>{
   try{
    const value=await call(name,args,signal)
    if(value&&typeof value==='object'&&'images' in value&&Array.isArray(value.images)){
     const content:ContentBlock[]=[]
     for(const {png,...meta} of value.images){
      content.push({type:'text',text:JSON.stringify(meta)},{type:'image',mimeType:'image/png',data:png})
     }
     return {content}
    }
    const text=JSON.stringify(value)
    return {content:[{type:'text',text:name!=='result_part'&&Buffer.byteLength(text)>262144?JSON.stringify(chunks.put(text)):text}]}
   }catch(e){
    return {isError:true,content:[{type:'text',text:e instanceof Error?e.message:'INTERNAL_ERROR'}]}
   }
  })
 }
 return server
}
export function serveStdio(transport?:Transport,call:Dispatch=dispatch){
 return serve(()=>createServer(call),{transport,onerror:e=>console.error(e.message)})
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)serveStdio()
