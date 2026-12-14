import test from 'node:test'
import assert from 'node:assert/strict'
import {version} from '../src/protocol.ts'
import {choose} from '../src/bridge.ts'
test('one compatible bridge',()=>{
 assert.equal(choose([{version,session:'active'}]).session,'active')
 assert.throws(()=>choose([]),/OFFLINE/)
 assert.throws(()=>choose([{version:1}]),/VERSION_MISMATCH/)
 assert.throws(()=>choose([{version},{version}]),/AMBIGUOUS/)
})

import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {connect} from '../src/bridge.ts'
test('heartbeat is scoped to the session, profile, resource path and time',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-bridge-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const settings={version:1 as const,profile:'test',resourcePath:'test',projectsRoot:'test',importRoot:'test',reaperExe:'test',readOnlyFxRoots:[]}
 const session='bridge-abc'
 await mkdir(join(dir,session))
 async function heartbeat(fields:object){
  await writeFile(join(dir,session,'heartbeat.json'),JSON.stringify({version,session,profile:'test',resourcePath:'test',time:Date.now(),...fields}))
 }
 await heartbeat({})
 const cancelled=AbortSignal.abort()
 const bridge=await connect(settings,dir,cancelled)
 await assert.rejects(bridge.call('doctor',{},100),{name:'AbortError'})
 assert.equal((await connect(settings,dir)).session,session)
 for(const fields of [{profile:'other'},{resourcePath:'other'},{session:'bridge-def'},{time:0},{time:Date.now()+60000}]){
  await heartbeat(fields)
  await assert.rejects(connect(settings,dir),/BRIDGE_OFFLINE/)
 }
 await heartbeat({})
 const other=join(dir,'bridge-def')
 await mkdir(other)
 await writeFile(join(other,'heartbeat.json'),'{')
 const restricted=await connect(settings,dir)
 assert.equal(restricted.uncertain,true)
 await assert.rejects(restricted.call('transport',{action:'play',generation:0,sessionProjectId:'p',revision:0,settingsVersion:1,operationId:'ab451a6d-26a1-48fc-b06d-423cb48f6374'}),/INVALID_HEARTBEAT/)
 await heartbeat({time:0})
 await assert.rejects(connect(settings,dir),/INVALID_HEARTBEAT/)
})
