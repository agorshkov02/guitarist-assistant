import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {parseCommand,type Utterance} from './commands.ts'
export function client(){
 const child=spawn(process.execPath,[fileURLToPath(new URL('../../dist/server.js',import.meta.url))],{stdio:['pipe','pipe','inherit'],windowsHide:true})
 const pending=new Map<string,(reply:any)=>void>()
 createInterface({input:child.stdout}).on('line',line=>{
  const r=JSON.parse(line);pending.get(r.id)?.(r)
 })
 function send(method:string,params:unknown){
  const id=randomUUID()
  return new Promise<any>((resolve,reject)=>{
   const timeout=setTimeout(()=>{pending.delete(id);reject(Error('MCP_TIMEOUT'))},5000)
   pending.set(id,r=>{pending.delete(id);clearTimeout(timeout);if(r.error||r.result?.isError)reject(Error('MCP_ERROR'));else resolve(r.result)})
   child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')
  })
 }
 const ready=send('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'voice',version:'1'}}).then(()=>{
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n')
 })
 async function call(name:'project_read'|'transport',args:unknown){
  await ready
  const r=await send('tools/call',{name,arguments:args})
  return JSON.parse(r.content[0].text)
 }
 return {...controller(call),close:()=>child.stdin.end()}
}
export function controller(call:(name:'project_read'|'transport',args:unknown)=>Promise<any>){
 let bound:any,generation=0,stopped=0,busy=false
 const seen=new Set<string>()
 function observeTransport(s:any){
  if(bound.generation!==s.generation){
   stopped=Math.max(stopped,Date.now())
   bound.generation=s.generation
  }
 }
 function disable(){generation++;bound=null;seen.clear()}
 async function activate(){
  disable()
  const g=generation,s=await call('project_read',{})
  if(g!==generation)throw Error('CANCELLED')
  bound=s
  return g
 }
 async function handle(u:Utterance){
  const action=parseCommand(u),age=Date.now()-u.endedAt
  if(!bound||!action||seen.has(u.id)||u.generation!==generation||age<0||age>2500)return 'ignored'
  seen.add(u.id)
  const stop=action==='stop'
  if(stop)stopped=Date.now()
  else if(busy||u.endedAt<=stopped)return 'ignored'
  if(!stop)busy=true
  try{
   const s=stop?bound:await call('project_read',{})
   if(generation!==u.generation||!bound)return 'cancelled'
   if(bound.sessionProjectId!==s.sessionProjectId){disable();return 'rearm'}
   if(!stop)observeTransport(s)
   if(!stop&&(u.endedAt<=stopped||Date.now()-u.endedAt>2500||s.state&4))return 'ignored'
   const args:any={action,sessionProjectId:s.sessionProjectId,revision:s.revision,generation:s.generation,settingsVersion:1,operationId:randomUUID()}
   if(action==='record'){
    if(s.state!==0)return 'ignored'
    args.prepared=bound.tracks.filter((t:any)=>t.armed).map(({trackId,input,mode,path,secondary}:any)=>({trackId,input,mode,path,secondary}))
   }
   await call('transport',args)
   if(stop&&bound&&u.generation===generation)bound.generation++
   return {action,status:'ok',latency:Date.now()-u.endedAt}
  }catch{if(u.generation!==generation)return 'cancelled';disable();return 'rearm'}finally{if(!stop)busy=false}
 }
 async function checkBinding(){
  if(!bound)return true
  const g=generation
  try{
   const s=await call('project_read',{})
   if(g!==generation)return true
   if(s.sessionProjectId===bound.sessionProjectId){
    if(!busy)observeTransport(s)
    return true
   }
  }catch{if(g!==generation)return true}
  disable()
  return false
 }
 return {activate,disable,handle,checkBinding}
}