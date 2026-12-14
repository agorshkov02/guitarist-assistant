import test from 'node:test'
import {lua} from './host.ts'
test('create validates blank project, save flags, media and residual path',()=>lua(String.raw`

 C.settings={projectsRoot="C:\\Music"}
 local a={path="C:\\Music\\A\\A.rpp"}
 local saved,exists,dirty=false,false,true
 R.Main_OnCommand=function(cmd)assert(cmd==41929)end
 C.active=function()return 2,"" end
 R.CountTracks=function()return 0 end
 R.CountMediaItems=R.CountTracks;R.GetMasterTrack=R.CountTracks
 R.TrackFX_GetCount=function()return dirty and 1 or 0 end
 R.file_exists=function()return exists end
 R.GetSetProjectInfo_String=function(_,key,v)return key=="RECORD_PATH" and v=="Media" end
 R.GetProjectPathEx=function()return "C:\\Music\\A\\Media" end
 R.Main_SaveProjectEx=function(p,path,flags)assert(p==2 and flags==8 and path==a.path);exists=saved end
 H.project_read=function()return {filename=exists and a.path or ""}end
 dofile("projects.lua")(C)
 fails("PROJECT_NOT_EMPTY",H.project_create,a)
 dirty=false
 fails("VERIFY_FAILED",H.project_create,a)
 saved=true
 assert(H.project_create(a).filename==a.path)
 fails("PROJECT_EXISTS",H.project_create,a)
`))

import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {reserve} from '../src/projects.ts'
test('concurrent reservations cannot replace files',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-reserve-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const results=await Promise.allSettled([reserve(dir,'A'),reserve(dir,'A')])
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
 await assert.rejects(reserve(dir,'../A'),/INVALID_NAME/)
})
