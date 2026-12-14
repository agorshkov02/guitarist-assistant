import test from 'node:test'
import {lua} from './host.ts'
test('open protects dirty tabs and rejects ambiguity',()=>lua(String.raw`

 C.settings={projectsRoot="C:\\Music"}
 local path="C:\\Music\\song.rpp"
 local tabs={""}
 local active=1
 C.guard=function(a)assert(a.current==active,"STALE_PROJECT");return active end
 C.active=function()return active,tabs[active]end
 R.EnumProjects=function(i)if tabs[i+1] then return i+1,tabs[i+1] end end
 R.file_exists=function()return true end
 R.Main_OnCommand=function()active=#tabs+1;tabs[active]="" end
 R.CountTracks=function()return 0 end
 R.CountMediaItems=R.CountTracks;R.TrackFX_GetCount=R.CountTracks;R.GetMasterTrack=R.CountTracks
 R.Main_openProject=function()end
 R.SelectProjectInstance=function(p)active=p end
 H.project_read=function()return {filename=tabs[active]} end
 dofile("projects.lua")(C)
 local a={current=1,path=path}
 fails("VERIFY_FAILED",H.project_open,a)
 assert(tabs[1]=="" and active==2)
 fails("STALE_PROJECT",H.project_open,a)
 tabs[2]=path;active=1
 assert(H.project_open(a).filename==path and active==2 and #tabs==2)
 tabs[3]=path;a.current=2
 fails("AMBIGUOUS_PROJECT",H.project_open,a)
`))
