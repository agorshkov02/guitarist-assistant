import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {id,int,changes} from '../protocol.ts'
export {changes}
const Item=z.object({trackId:id.optional(),external:z.boolean().optional(),ownedHash:z.string().optional(),itemId:id,takeId:id,hash:z.string(),takes:int,startTick:z.number(),endTick:z.number(),events:z.array(z.object({kind:z.string(),selected:z.boolean(),index:int,tick:z.number(),endTick:z.number().optional()}).passthrough())})
const selections=new Map<string,{item:z.infer<typeof Item>,project:string,revision:number,expires:number}>()
export function select(project:string,raw:unknown){
 const s=z.object({revision:int,items:z.array(Item)}).parse(raw)
 if(s.items.length!==1)return {...s,ambiguous:true}
 const selectionId=randomUUID()
 for(const [key,v] of selections)if(v.expires<=Date.now())selections.delete(key)
 selections.set(selectionId,{item:structuredClone(s.items[0]),revision:s.revision,project,expires:Date.now()+600000})
 return {...s,selectionId}
}
export function patchPlan(selectionId:string,ops:z.infer<typeof changes>,project:string,revision:number){
 const s=selections.get(selectionId)
 if(!s||s.project!==project||s.revision!==revision||s.expires<=Date.now())throw Error('STALE_SELECTION')
 const {itemId,takeId,hash,takes,startTick,endTick,events}=s.item
 if(s.item.external)throw Error('UNSAFE_SOURCE')
 if(takes!==1)throw Error('MULTIPLE_TAKES')
 const touched=new Set<number>()
 for(const op of ops){
  if('index' in op){
   const n=events.find(e=>e.kind==='note'&&e.index===op.index)
   if(!n?.selected||touched.has(op.index)||n.tick<startTick||!n.endTick||n.endTick>endTick)throw Error('OUT_OF_SELECTION')
   touched.add(op.index)
  }
  if('note' in op&&(op.note.tick<startTick||op.note.endTick>endTick||op.note.endTick<=op.note.tick))throw Error('OUT_OF_SELECTION')
 }
 return {itemId,takeId,hash,startTick,endTick,changes:ops}
}