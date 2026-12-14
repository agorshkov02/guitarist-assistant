import test from 'node:test'
import assert from 'node:assert/strict'
import {controller} from '../voice/src/client.ts'
test('one record, immediate stop, late command ignored and tab rearm',async()=>{
 const actions:string[]=[]
 const s={sessionProjectId:'p',revision:0,generation:0,state:0,tracks:[{armed:true,input:0,mode:0,path:'Media',secondary:'',trackId:'t'}]}
 const c=controller(async(name,args:any)=>{
  if(name==='project_read')return structuredClone(s)
  actions.push(args.action)
  if(args.action==='record')s.state=5
  else{s.state=0;s.generation++}
 })
 const generation=await c.activate()
 const send=(text:string,id=text,endedAt=Date.now())=>c.handle({text,id,endedAt,generation,intact:true,final:true})
 await send('запись');await send('запись','again');await send('старт');await send('стоп')
 await send('запись','late',Date.now()-3000)
 assert.deepEqual(actions,['record','stop'])
 s.sessionProjectId='other'
 assert.equal(await c.checkBinding(),false)
 await send('запись','new')
 assert.equal(actions.length,2)
})
