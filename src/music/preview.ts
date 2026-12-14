import {randomUUID} from 'node:crypto'
import {hash} from '../operations.ts'
export class Previews<T>{
 private data=new Map<string,{value:T,digest:string,expiresAt:number}>()
 has(id:string){return this.data.has(id)}
 create(value:T,context:unknown,now=Date.now()){
  for(const [id,p] of this.data)if(p.expiresAt<=now)this.data.delete(id)
  const previewId=randomUUID(),expiresAt=now+600000,digest=hash([value,context])
  this.data.set(previewId,{value:structuredClone(value),digest,expiresAt})
  return {previewId,expiresAt,digest}
 }
 consume(id:string,context:unknown,now=Date.now()){
  const p=this.data.get(id)
  this.data.delete(id)
  if(!p||p.expiresAt<=now||hash([p.value,context])!==p.digest)throw Error('STALE_PREVIEW')
  return p.value
 }
}