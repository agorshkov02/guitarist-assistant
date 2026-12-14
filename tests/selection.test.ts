import test from 'node:test'
import assert from 'node:assert/strict'
import {select,patchPlan} from '../src/music/selection.ts'
test('middle of chord, exclusive end, two takes and external read-only',()=>{
 const item={itemId:'i',takeId:'t',trackId:'tr',hash:'h',takes:1,startTick:0,endTick:10,events:[0,1,2,3].map(index=>({kind:'note',index,selected:index===1||index===3,tick:index===3?10:0,endTick:index===3?11:9}))}
 const pick=(extra={})=>select('p',{revision:1,items:[{...item,...extra}]}).selectionId!
 const remove=(id:string,index:number)=>patchPlan(id,[{kind:'remove',index}],'p',1)
 assert.equal(remove(pick(),1).itemId,'i')
 for(const i of [0,2,3])assert.throws(()=>remove(pick(),i))
 assert.throws(()=>remove(pick({takes:2}),1),/MULTIPLE_TAKES/)
 assert.throws(()=>remove(pick({external:true}),1),/UNSAFE_SOURCE/)
})
