import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chains,resolveChain,newChain} from '../src/fx/chains.ts'
test('fresh chain enumeration, hashes and duplicates',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-fx-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 await mkdir(join(dir,'sub'))
 const path=join(dir,'Clean.RfxChain')
 await writeFile(path,'1')
 const [first]=await chains([dir])
 await writeFile(join(dir,'sub','Clean.RfxChain'),'2')
 assert.equal(new Set((await chains([dir])).map(x=>x.chainId)).size,2)
 await assert.rejects(newChain([dir],first.rootId,'Clean'),/FILE_EXISTS/)
 await writeFile(path,'3')
 await assert.rejects(resolveChain([dir],first.chainId,first.hash),/STALE_CHAIN/)
 await rm(path)
 await assert.rejects(resolveChain([dir],first.chainId,first.hash),/CHAIN_NOT_FOUND/)
})
