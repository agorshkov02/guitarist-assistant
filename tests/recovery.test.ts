import test from 'node:test'
import assert from 'node:assert/strict'
import {hash,Outcome} from '../src/operations.ts'
test('unknown status always includes reconciliation instructions',()=>{
 const unknown={operationId:'ab451a6d-26a1-48fc-b06d-423cb48f6374',effect:'unknown',code:'UNKNOWN_RESULT',changedIds:[]}
 assert.equal(Outcome.safeParse(unknown).success,false)
 Outcome.parse({...unknown,hint:'Read project state before retrying'})
 Outcome.parse({...unknown,effect:'full',code:'OK',result:{items:[]}})
})
test('same intent independent of field ordering',()=>{
 assert.equal(hash({a:1,b:2}),hash({b:2,a:1}))
 assert.notEqual(hash({a:1}),hash({a:2}))
})
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('two processes and a restart cannot repeat a creation',async t=>{
 const home=await mkdtemp(join(tmpdir(),'ga-recovery-'))
 t.after(()=>rm(home,{recursive:true,force:true}))
 const code=`import {claimCreation} from './src/operations.ts'
 import {appendFile} from 'node:fs/promises'
 try{await claimCreation(process.argv[1],'ab451a6d-26a1-48fc-b06d-423cb48f6374',process.argv[2])
 await appendFile(process.argv[1]+'/count','1');console.log('OK')}catch(e){console.log(e.message)}`
 const run=async(x='a')=>(await promisify(execFile)(process.execPath,['--input-type=module','-e',code,home,x])).stdout.trim()
 assert.deepEqual((await Promise.all([run(),run()])).sort(),['OK','UNKNOWN_RESULT'])
 assert.equal(await run(),'UNKNOWN_RESULT')
 assert.equal(await run('b'),'KEY_CONFLICT')
 assert.equal(await readFile(join(home,'count'),'utf8'),'1')
})
