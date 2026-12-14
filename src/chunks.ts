import {randomUUID,createHash} from 'node:crypto'
export class Chunks{
 private store=new Map<string,{data:string[],expires:number}>()
 put(json:string,now=Date.now()){
  for(const [key,item] of this.store)if(item.expires<=now)this.store.delete(key)
  if(this.store.size>=8)this.store.delete(this.store.keys().next().value!)
  const resultId=randomUUID(),data:string[]=[]
  for(let start=0;start<json.length;){
   let end=Math.min(start+48000,json.length)
   if(end<json.length&&/[\uD800-\uDBFF]/.test(json[end-1]))end--
   data.push(json.slice(start,end));start=end
  }
  const expires=now+600000
  this.store.set(resultId,{data,expires})
  return {resultId,parts:data.length,range:[0,data.length-1],bytes:Buffer.byteLength(json),sha256:createHash('sha256').update(json).digest('hex'),expires,tool:'result_part'}
 }
 read(resultId:string,index:number,now=Date.now()){
  const entry=this.store.get(resultId)
  if(!entry||now>=entry.expires||typeof entry.data[index]!=='string')throw Error('RESULT_UNAVAILABLE')
  return {resultId,index,data:entry.data[index]}
 }
}
