import test from 'node:test'
import assert from 'node:assert/strict'
import {ensureSession} from '../src/reaper/launch.ts'

function fixture(){
 let starts=0,locked=false,online=false
 return {
  get starts(){return starts},get locked(){return locked},
  find:async()=>online?{session:'bridge-a'}:undefined,
  acquire:async()=>{
   if(locked)return
   locked=true
   return async()=>{locked=false}
  },
  running:async()=>false,
  start:async()=>{starts++;online=true},
  wait:async()=>{}
 }
}
test('concurrent explicit launch requests start once',async()=>{
 const host=fixture()
 const results=await Promise.all([ensureSession(host),ensureSession(host)])
 assert.equal(host.starts,1)
 assert.equal(results.filter(r=>r.launched).length,1)
 assert.ok(results.every(r=>r.session==='bridge-a'))
 assert.equal(host.locked,false)
})
test('check again after obtaining lock',async()=>{
 const host=fixture()
 let checks=0
 const result=await ensureSession({...host,find:async()=>++checks===1?undefined:{session:'other'}})
 assert.equal(result.session,'other')
 assert.equal(host.starts,0)
 assert.equal(host.locked,false)
})
test('running DAW without bridge stays untouched and failures release lock',async()=>{
 const host=fixture()
 assert.equal((await ensureSession({...host,running:async()=>true})).status,'BRIDGE_OFFLINE')
 assert.equal(host.starts,0)
 await assert.rejects(ensureSession({...host,start:async()=>{throw Error('UNVERIFIED_EXE')}}),/UNVERIFIED_EXE/)
 assert.equal(host.locked,false)
})
import {readFileSync} from 'node:fs'
test('installer provides versioned Scripts and local TOML without editing Codex settings',()=>{
 const script=readFileSync('scripts/setup.ps1','utf8')
 assert.match(script,/Scripts.*GuitaristAssistant/)
 assert.match(script,/mcp_servers.guitarist/)
 assert.match(script,/CreateNew/)
})
test('slow polling respects the launch deadline',async()=>{
 let time=0
 const result=await ensureSession({...fixture(),now:()=>time,find:async()=>undefined,wait:async()=>{time+=1000}})
 assert.equal(result.status,'BRIDGE_OFFLINE')
 assert.ok(time<=30000)
})
