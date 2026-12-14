import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {projectList,reserve} from '../src/projects.ts'
test('project names are scoped to folders',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ga-test-'))
 t.after(()=>rm(root,{recursive:true,force:true}))
 for(const name of ['a','b']){
  await mkdir(join(root,name))
  await writeFile(join(root,name,'Имя.RPP'),'')
  await writeFile(join(root,name,'Имя.rpp-bak'),'')
 }
 const items=await projectList(root)
 assert.equal(new Set(items.map(x=>x.projectId)).size,2)
 await assert.rejects(reserve(root,'a'),/PROJECT_EXISTS/)
 await assert.rejects(reserve(root,'../escape'),/INVALID_NAME/)
})
import {symlink} from 'node:fs/promises'
test('reject redirected roots, skip junction cycles and external files',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-path-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const base=join(dir,'base')
 await mkdir(base)
 await writeFile(join(dir,'outside.rpp'),'')
 await symlink(dir,join(base,'loop'),'junction')
 assert.deepEqual(await projectList(base),[])
 await assert.rejects(projectList(join(base,'loop')),/ROOT_UNAVAILABLE/)
 await assert.rejects(projectList(join(dir,'missing')),/ROOT_UNAVAILABLE/)
})
