import test from 'node:test'
import assert from 'node:assert/strict'
import {version, decodeRequest, TransportResult, Reply} from '../src/protocol.ts'
const id='ab451a6d-26a1-48fc-b06d-423cb48f6374'
const request={version,id,session:'bridge-test',expiresAt:2000000000000,op:'project_read',args:{}}
const write={operationId:id,sessionProjectId:'project',settingsVersion:1,revision:0}
test('closed commands',()=>{
 assert.deepEqual(decodeRequest(request),request)
 for(const input of [{op:'unknownOp'},{args:{extra:true}},{version:1},{code:'run'},
  {op:'transport',args:{...write,action:'record',generation:1}},
  {op:'music_read_selection',args:{sessionProjectId:'p',rangeQN:[3,2]}},
  {op:'project_open',args:{...write,path:'a\0b'}},
  {op:'music_patch',args:{...write,itemId:'i',takeId:'t',hash:'h',startTick:1,endTick:1,changes:[{kind:'remove',index:0}]}},
  {op:'track_set',args:{...write,trackId:'track'}},
  {op:'music_patch',args:{...write,itemId:'i',takeId:'t',hash:'h',startTick:0,endTick:20,changes:[{kind:'unknown'}]}},
  {op:'music_apply',args:{...write,items:[{partKey:'p',start:[0,1],end:[4,1],events:[{kind:'note',start:[0,1]}]}]}}])
   assert.throws(()=>decodeRequest({...request,...input}),/BAD_REQUEST/)
})
test('replies separate failures from success',()=>{
 Reply.parse({id,ok:true,result:{},effect:'none'})
 Reply.parse({id,ok:false,error:'EXPIRED',effect:'none'})
 for(const reply of [{ok:true},{ok:true,result:{},error:'INVALID'},{ok:false,result:{}},{ok:false,error:'INVALID',result:{}}])
  assert.equal(Reply.safeParse({id,effect:'none',...reply}).success,false)
})
test('start position must be explicit',()=>{
 const result={before:0,after:0,changed:false,cursorSec:0}
 assert.equal(TransportResult.safeParse(result).success,false)
 TransportResult.parse({...result,startSec:null})
})

test('rejects notes with inverted duration before delivery',()=>{
 const note={tick:12,endTick:12,channel:1,pitch:60,velocity:100}
 const args={...write,itemId:'item',takeId:'take',hash:'h',startTick:0,endTick:20,changes:[{kind:'add',note}]}
 assert.throws(()=>decodeRequest({...request,op:'music_patch',args}),/BAD_REQUEST/)
 note.endTick=11
 assert.throws(()=>decodeRequest({...request,op:'music_patch',args}),/BAD_REQUEST/)
 note.endTick=13
 assert.deepEqual(decodeRequest({...request,op:'music_patch',args}).args,args)
})
