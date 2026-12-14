import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {runInNewContext} from 'node:vm'
import {EventEmitter} from 'node:events'
import {access} from '../voice/src/auth.ts'

test('lost voice page releases server, recognizer and MCP exactly once',async()=>{
 const source=stripTypeScriptTypes(readFileSync('voice/src/main.ts','utf8')).replace(/^import .*$/gm,'').replaceAll('import.meta.url',JSON.stringify(import.meta.url))
 let now=10000,handler,key,closed=0,workers=0,clients=0
 const timers=new Map()
 const server={on(){},listen(){},close(){closed++},closeAllConnections(){}}
 runInNewContext(source,{
  URL,Date:{now:()=>now},access,randomBytes:()=> 'invite',
  Worker:class extends EventEmitter{terminate(){workers++}},
  client:()=>({disable(){},close(){clients++},checkBinding:async()=>true}),
  createServer:fn=>{handler=fn;return server},
  setInterval(fn,ms){timers.set(ms,fn);return ms},clearInterval:ms=>timers.delete(ms)
 })
 await handler({method:'POST',url:'/claim',headers:{host:'127.0.0.1:47863',origin:'http://127.0.0.1:47863',authorization:'invite'}},{setHeader(){},end(value){key=value}})
 assert.ok(key)
 const poll=timers.get(500)
 now+=2000;poll();assert.equal(closed,0)
 now+=1500;poll();poll()
 assert.deepEqual([closed,workers,clients,timers.size],[1,1,1,0])
})
