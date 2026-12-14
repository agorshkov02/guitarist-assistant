import {randomUUID} from 'node:crypto'
import {planTiming} from '../music/check.ts'
import {ticks} from '../music/grid.ts'
import type {Score} from '../music/score.ts'
import {compare} from './compare.ts'
type ReadItem={itemId:string,ppq:number,startTick:number,endTick:number,events:Record<string,any>[]}
function snapshots<T>(){
 const data=new Map<string,{expires:number,value:T}>()
 return {
  put(value:T){
   if(data.size>=16)data.delete(data.keys().next().value!)
   const key=randomUUID()
   data.set(key,{value:structuredClone(value),expires:Date.now()+600000})
   return key
  },
  get(key:string){
   const entry=data.get(key)
   if(!entry||entry.expires<=Date.now())throw Error('STALE_SNAPSHOT')
   return entry.value
  }
 }
}
const expected=snapshots<ReturnType<typeof planTiming>['positions']>(),reads=snapshots<ReadItem[]>()
export function rememberScore(score:Score){
 const plan=planTiming(score)
 const barReport=score.parts.flatMap(p=>{
  const events=[...p.events,...p.cc??[],...p.lyrics??[],...p.rests??[]]
  return Array.from({length:score.bars+Number(!!score.pickup)},(_,i)=>{
   const bar=i+Number(!score.pickup)
   return {partKey:p.key,bar,events:events.filter(e=>e.bar===bar).length}
  })
 })
 return {...plan,score,barReport,expectedId:plan.issues.length?undefined:expected.put(plan.positions)}
}
export function rememberRead(raw:unknown){
 const read=raw as {items:ReadItem[]}
 if(!Array.isArray(read.items))throw Error('INVALID_REPLY')
 return {...read,readId:reads.put(read.items)}
}
export function compareSnapshots(expectedId:string,readId:string,parts:Record<string,string>){
 const items=reads.get(readId),wanted=[],actual=[],boundaries=[]
 const seen=new Set<string>()
 for(const p of expected.get(expectedId)){
  const item=items.find(i=>i.itemId===parts[p.partKey])
  if(!item||seen.has(item.itemId)||!Number.isSafeInteger(item.ppq)||item.ppq<=0)throw Error('INVALID_MAPPING')
  seen.add(item.itemId)
  const expectedTicks=ticks(p.end,item.ppq)-ticks(p.start,item.ppq)
  const actualTicks=item.endTick-item.startTick
  if(!Number.isFinite(actualTicks)||Math.abs(actualTicks-expectedTicks)>1e-6){
   boundaries.push({partKey:p.partKey,itemId:item.itemId,expectedTicks,actualTicks})
  }
  const event=(e:Record<string,any>,tick:number,endTick?:number)=>({
   partKey:p.partKey,kind:e.kind,tick,endTick:e.kind==='note'?endTick:undefined,channel:e.channel,
   pitch:e.pitch,value:e.value,velocity:e.velocity,text:e.text,muted:!!e.muted
  })
  for(const e of p.events)wanted.push(event(e,ticks(e.start,item.ppq),'end' in e?ticks(e.end,item.ppq):undefined))
  for(const e of item.events)actual.push(event(e,e.tick-item.startTick,e.endTick===undefined?undefined:e.endTick-item.startTick))
 }
 return {...compare(wanted,actual),boundaries}
}
