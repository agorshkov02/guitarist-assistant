import {hash} from '../operations.ts'
export function compare<T>(expected:T[],actual:T[]){
 const groups=new Map<string,T[]>()
 for(const event of actual){
  const k=hash(event),items=groups.get(k)??[]
  items.push(event);groups.set(k,items)
 }
 const unmatched=expected.filter(event=>!groups.get(hash(event))?.splice(0,1).length)
 const extra=[...groups.values()].flat(),missing:T[]=[],shifted:{expected:T,actual:T}[]=[]
 const key=(v:any)=>v&&typeof v.tick==='number'?hash({...v,tick:undefined,endTick:undefined}):undefined
 for(const event of unmatched){
  const k=key(event)
  const idx=k?extra.findIndex(x=>key(x)===k):-1
  if(idx<0)missing.push(event)
  else shifted.push({expected:event,actual:extra.splice(idx,1)[0]})
 }
 return {missing,extra,shifted}
}
