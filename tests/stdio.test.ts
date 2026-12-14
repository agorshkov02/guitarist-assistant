import test from 'node:test'
import assert from 'node:assert/strict'
import {PassThrough} from 'node:stream'
import {createInterface} from 'node:readline'
import {StdioServerTransport} from '@modelcontextprotocol/server/stdio'
import {PROTOCOL_VERSION_META_KEY,CLIENT_INFO_META_KEY,CLIENT_CAPABILITIES_META_KEY} from '@modelcontextprotocol/server'
import {serveStdio} from '../src/server.ts'
import {doctor} from '../src/doctor.ts'
for(const modern of [false,true])test(modern?'server/discover':'legacy initialize',{timeout:5000},async t=>{
 const input=new PassThrough(),output=new PassThrough()
 const lines=createInterface({input:output})[Symbol.asyncIterator]()
 let calls=0
 const handle=serveStdio(new StdioServerTransport(input,output),async (name,args,signal)=>{
  assert.ok(signal instanceof AbortSignal)
  if(name==='doctor')return doctor(async()=>{throw Error('BRIDGE_OFFLINE')},async()=>false)
  calls++
  assert.equal(name,'project_read')
  return {state:0}
 })
 t.after(async()=>{await handle.close();input.end();output.end()})
 const clientInfo={name:'test',version:'1'}
 const meta=modern?{_meta:{[PROTOCOL_VERSION_META_KEY]:'2026-07-28',[CLIENT_INFO_META_KEY]:clientInfo,[CLIENT_CAPABILITIES_META_KEY]:{}}}:{}
 let id=0
 async function request(method:string,params={}){
  input.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params:{...meta,...params}})+'\n')
  const reply=JSON.parse((await lines.next()).value!)
  assert.equal(reply.id,id)
  return reply
 }
 const hello=modern?await request('server/discover'):await request('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo})
 assert.ok(hello.result,JSON.stringify(hello))
 if(!modern)input.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n')
 const list=await request('tools/list')
 assert.ok(list.result?.tools.some((tool:any)=>tool.name==='project_read'),JSON.stringify(list.error))
 assert.equal(calls,0)
 const bad=await request('tools/call',{name:'project_read',arguments:{extra:true}})
 assert.ok(bad.error||bad.result.isError)
 assert.equal(calls,0)
 const ok=await request('tools/call',{name:'project_read',arguments:{}})
 assert.equal(ok.result.content[0].text,'{"state":0}')
 assert.equal(calls,1)
 const health=await request('tools/call',{name:'doctor',arguments:{}})
 assert.equal(JSON.parse(health.result.content[0].text).error,'REAPER_NOT_RUNNING')
})

test('passive diagnostics distinguish a missing process from a missing bridge',async()=>{
 const offline=async()=>{throw Error('BRIDGE_OFFLINE')}
 assert.equal((await doctor(offline,async()=>false)).error,'REAPER_NOT_RUNNING')
 assert.equal((await doctor(offline,async()=>true)).error,'BRIDGE_OFFLINE')
 const ambiguous=async()=>{throw Error('AMBIGUOUS_BRIDGE')}
 assert.equal((await doctor(ambiguous,async()=>false)).error,'AMBIGUOUS_BRIDGE')
})
