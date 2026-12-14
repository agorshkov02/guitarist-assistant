import {z} from 'zod'
import {effect,id} from './protocol.ts'
import {open,readFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
export function canonical(x:unknown):string{
 if(Array.isArray(x))return '['+x.map(canonical).join(',')+']'
 if(x&&typeof x==='object')return '{'+Object.entries(x).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}'
 return JSON.stringify(x)
}
export const hash=(x:unknown)=>createHash('sha256').update(canonical(x)).digest('hex')
export async function claimCreation(home:string,id:string,intent:unknown){
 const dir=join(home,'operations')
 await mkdir(dir,{recursive:true})
 const path=join(dir,id+'.create'),digest=hash(intent)
 const file=await open(path,'wx').catch(async e=>{
  if(e.code!=='EEXIST')throw e
  const previous=await readFile(path,'utf8')
  throw Error(previous&&previous!==digest?'KEY_CONFLICT':'UNKNOWN_RESULT')
 })
 try{await file.writeFile(digest);await file.sync()}finally{await file.close()}
}
export const Outcome=z.strictObject({
 operationId:z.uuid(),effect,code:z.string().min(1),changedIds:z.array(id),
 undoLabel:z.string().optional(),result:z.json().optional(),hint:z.string().min(1).optional()
}).refine(o=>o.code!=='UNKNOWN_RESULT'||(o.effect==='unknown'&&!!o.hint))
export type Outcome=z.infer<typeof Outcome>
export async function bindOpen(home:string,key:string,projectId:string,address:{sessionProjectId:string,revision:number}){
 const dir=join(home,'operations')
 await mkdir(dir,{recursive:true})
 const file=join(dir,key+'.open')
 const record={projectId,...address}
 try{
  const fd=await open(file,'wx')
  try{await fd.writeFile(JSON.stringify({...record,digest:hash(record)}));await fd.sync()}finally{await fd.close()}
  return address
 }catch(e){
  if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e
  const saved=await readFile(file,'utf8').then(text=>JSON.parse(text)).catch(()=>null)
  if(!saved||typeof saved.sessionProjectId!=='string'||!Number.isSafeInteger(saved.revision))throw Error('UNKNOWN_RESULT')
  const {digest,...body}=saved
  if(hash(body)!==digest)throw Error('UNKNOWN_RESULT')
  if(saved.projectId!==projectId)throw Error('KEY_CONFLICT')
  return {sessionProjectId:saved.sessionProjectId as string,revision:saved.revision as number}
 }
}