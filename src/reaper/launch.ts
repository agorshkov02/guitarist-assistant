import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {open,readFile,unlink} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {basename,join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {home,settings} from '../settings.ts'
import {connect} from '../bridge.ts'
export async function reaperRunning(){
 const {stdout}=await promisify(execFile)(join(process.env.SystemRoot!,'System32','tasklist.exe'),['/FI','IMAGENAME eq reaper.exe','/NH'],{windowsHide:true,timeout:3000})
 return /reaper\.exe/i.test(stdout)
}
type Session={session:string}
type LaunchDependencies={
 now?:()=>number
 find:()=>Promise<Session|undefined>
 acquire:()=>Promise<undefined|(()=>Promise<void>)>
 running:()=>Promise<boolean>
 start:()=>Promise<void>
 wait:()=>Promise<void>
}
export async function ensureSession({find,acquire,running,start,wait,now=Date.now}:LaunchDependencies){
 const deadline=now()+30000
 const existing=await find()
 if(existing)return {status:'online',launched:false,session:existing.session}
 const release=await acquire()
 let launched=false
 try{
  if(release){
   const connected=await find()
   if(connected)return {status:'online',launched,session:connected.session}
   if(await running())return {status:'BRIDGE_OFFLINE',launched,hint:'Load the matching bridge.lua in Actions'}
   await start()
   launched=true
  }
  for(let attempt=0;attempt<100&&now()<deadline;attempt++){
   const b=await find()
   if(b)return {status:'online',session:b.session,launched}
   await wait()
  }
  return {status:'BRIDGE_OFFLINE',launched,hint:'Load bridge.lua in the selected profile'}
 }finally{await release?.()}
}
export async function ensure(signal?:AbortSignal){
 signal=AbortSignal.any([AbortSignal.timeout(30000),...signal?[signal]:[]])
 const s=settings(),lock=join(home,'launch.lock')
 const live=async()=>connect(s).catch(e=>{if(e.message!=='BRIDGE_OFFLINE')throw e;return undefined})
 return ensureSession({
  find:live,running:reaperRunning,wait:()=>delay(250,undefined,{signal}),
  async acquire(){
   const fd=await open(lock,'wx').catch(e=>{if(e.code!=='EEXIST')throw e;return undefined})
   if(!fd)return
   return async()=>{await fd.close();await unlink(lock)}
  },
  async start(){
   const exe=s.reaperExe
   if(basename(exe).toLowerCase()!=='reaper.exe'||createHash('sha256').update(await readFile(exe)).digest('hex')!==(await readFile(join(home,'reaper.sha256'),'utf8')).trim().toLowerCase())throw Error('UNVERIFIED_EXE')
   signal?.throwIfAborted()
   const child=spawn(exe,[],{detached:true,stdio:'ignore',windowsHide:true})
   await new Promise<void>((resolve,reject)=>{child.once('error',reject);child.once('spawn',()=>resolve())})
   child.unref()
  }
 })
}
