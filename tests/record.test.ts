import test from 'node:test'
import assert from 'node:assert/strict'
import {prepare} from '../src/transport.ts'
import type {Snapshot} from '../src/protocol.ts'
test('no armed tracks and MIDI inputs rejected',()=>{
 const s:Snapshot={sessionProjectId:'p',revision:1,generation:1,filename:'a.rpp',state:0,cursorSec:0,startSec:null,tracks:[]}
 assert.throws(()=>prepare(s),/NO_ARMED_TRACK/)
 s.tracks.push({name:'A',trackId:'t',armed:true,input:4096,mode:0,path:'Media',secondary:'',pan:0,volume:1})
 assert.throws(()=>prepare(s),/UNSAFE_INPUT/)
 s.tracks[0].input=0
 assert.equal(prepare(s).length,1)
})
import {lua} from './host.ts'
test('changed inputs, duplicate record and stop',()=>lua(String.raw`
 local state,starts,mode,input=0,0,0,1
 C.active=function()return 1,"C:\\Music\\A\\A.rpp","p" end
 C.settings={projectsRoot="C:\\Music"}
 R.GetProjectPathEx=function()return "C:\\Music\\A\\Media" end
 R.GetPlayStateEx=function()return state end
 R.CountTracks=function()return 1 end
 R.GetTrack=R.CountTracks
 R.GetMediaTrackInfo_Value=function(_,k)return ({I_RECARM=1,I_RECINPUT=input,I_RECMODE=mode})[k] or 0 end
 R.GetTrackGUID=function()return "t"end
 R.GetTrackName=function()return true,"T"end
 R.GetSetProjectInfo_String=function(_,k)return true,k=="RECORD_PATH" and "Media" or "" end
 R.GetCursorPositionEx=R.CountTracks;R.GetProjectStateChangeCount=R.CountTracks
 R.Main_OnCommand=function(cmd)assert(cmd==1013);starts=starts+1;state=5 end
 R.OnStopButtonEx=function()state=0 end
 dofile("transport.lua")(C)
 local a={action="record",generation=0,prepared=J.array({{trackId="t",mode=0,input=0,path="Media",secondary=""}})}
 fails("STALE_PREPARATION",H.transport,a)
 mode=8;fails("UNSAFE_INPUT",H.transport,a)
 mode=0;input=0
 R.GetProjectPathEx=function()return "D:\\Bad" end
 fails("UNSAFE_PATH",H.transport,a)
 R.GetProjectPathEx=function()return "C:\\Music\\A\\Media" end
 H.transport(a);H.transport(a)
 assert(starts==1)
 input=2;H.transport({action="stop",generation=0});assert(state==0)
`))
