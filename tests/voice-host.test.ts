import test from 'node:test'
import assert from 'node:assert/strict'
import {access} from '../voice/src/auth.ts'
test('one claim, exact origin, no revival after disconnect',()=>{
 const a=access('invite','http://localhost')
 assert.throws(()=>a.claim('https://other','invite'))
 const key=a.claim('http://localhost','invite')
 assert.throws(()=>a.claim('http://localhost','invite'))
 assert.ok(a.valid('http://localhost',key))
 assert.ok(!a.valid('http://evil',key))
 a.close()
 assert.ok(!a.valid('http://localhost',key))
})

import {createServer} from 'node:http'
import {once} from 'node:events'
test('exclusive loopback listener rejects a second owner',async t=>{
 const first=createServer(),second=createServer()
 t.after(()=>{first.close();second.close()})
 first.listen(0,'127.0.0.1')
 await once(first,'listening')
 const address=first.address()
 assert.ok(address&&typeof address==='object')
 second.listen(address.port,'127.0.0.1')
 const [error]=await once(second,'error')
 assert.equal(error.code,'EADDRINUSE')
})
