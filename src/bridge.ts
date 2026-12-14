import {readdir,readFile,writeFile,rename,unlink,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import {settings,home} from './settings.ts'
import {decodeRequest,Reply,TransportResult,version,type Op,type BridgeRequest} from './protocol.ts'
import {canonical,hash} from './operations.ts'
export function choose<T extends {version:number}>(matches:T[]){
 if(matches.length!==1)throw Error(matches.length?'AMBIGUOUS_BRIDGE':'BRIDGE_OFFLINE')
 if(matches[0].version!==version)throw Error('VERSION_MISMATCH')
 return matches[0]
}
async function heartbeat(dir:string){
 const file=join(dir,'heartbeat.json')
 for(let attempt=0;attempt<2;attempt++){
  try{
   const h=JSON.parse(await readFile(file,'utf8'))
   if(!Number.isSafeInteger(h?.time)||typeof h.profile!=='string'||typeof h.resourcePath!=='string'||typeof h.session!=='string')throw Error('INVALID_HEARTBEAT')
   return h
  }catch(e){
   if((e as NodeJS.ErrnoException).code!=='ENOENT')throw Error('INVALID_HEARTBEAT',{cause:e})
   // Lua replaces heartbeat.json via remove + rename. Retry missing files together.
   if(!attempt)await delay(20)
  }
 }
}
export async function connect(s=settings(),directory=home,signal?:AbortSignal){
 const matches=[]
 const sessions=await readdir(directory).catch(e=>{if(e.code!=='ENOENT')throw e;return [] as string[]})
 const candidates=sessions.filter(session=>/^bridge-[0-9a-f-]+$/i.test(session))
 let uncertain=false
 const records=await Promise.all(candidates.map(async session=>{
  const folder=join(directory,session)
  try{return await heartbeat(folder)}catch{
   const file=await stat(join(folder,'heartbeat.json')).catch(()=>undefined)
   if(!file||Date.now()-file.mtimeMs<5000)uncertain=true
   return undefined
  }
 }))
 for(const [index,session] of candidates.entries()){
  const h=records[index]
  const dir=join(directory,session)
  if(Number.isSafeInteger(h?.time)&&h.session===session&&h.profile===s.profile&&h.resourcePath===s.resourcePath&&Date.now()-h.time<3500&&h.time<=Date.now()+1000)matches.push({dir,session,version:h.version})
 }
 if(uncertain&&!matches.length)throw Error('INVALID_HEARTBEAT')
 const {dir,session}=choose(matches)
 async function send(req:BridgeRequest){
  signal?.throwIfAborted()
  const r=decodeRequest(req)
  if(uncertain&&'operationId' in r.args&&r.op!=='operation_status'&&!(r.op==='transport'&&r.args.action==='stop'))throw Error('INVALID_HEARTBEAT')
  if(r.session!==session||r.expiresAt<=Date.now())throw Error('EXPIRED')
  const base=join(dir,r.id)
  const data=canonical({...r,fingerprint:hash([r.op,r.args])})
  if(Buffer.byteLength(data)>4194304)throw Error('PACKET_TOO_LARGE')
  await writeFile(base+'.tmp',data,{flag:'wx'})
  try{
   signal?.throwIfAborted()
   await rename(base+'.tmp',base+(r.op==='transport'&&r.args.action==='stop'?'.stop':'.req'))
  }catch(error){
   await unlink(base+'.tmp').catch(()=>{})
   throw error
  }
  const operationId='operationId' in r.args&&r.op!=='operation_status'?r.args.operationId:undefined
  try{
  while(Date.now()<r.expiresAt){
   const raw=await readFile(base+'.reply','utf8').catch(e=>{if(e.code!=='ENOENT')throw e})
   if(raw){
    const reply=Reply.parse(JSON.parse(raw))
    if(reply.id!==r.id)throw Error('INVALID_REPLY')
    if(reply.ok&&r.op==='transport')TransportResult.parse(reply.result)
    await unlink(base+'.reply').catch(()=>{})
    return reply
   }
   await delay(20)
  }
  throw Error('TIMEOUT')
  }catch(error){
   if(operationId)throw Error('UNKNOWN_RESULT: check operation_status with operationId '+operationId,{cause:error})
   throw error
  }
 }
 return {session,uncertain,send,async call(op:Op,args:unknown,ttl=4000){
  const reply=await send(decodeRequest({id:randomUUID(),session,version,op,args,expiresAt:Date.now()+ttl}))
  if(!reply.ok){
   const hint=reply.effect==='unknown'||reply.effect==='partial'?' Check operation_status before retrying.':''
   throw Error(reply.error+'/'+reply.effect+hint)
  }
  return reply.result
 }}
}
