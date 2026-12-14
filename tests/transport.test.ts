import test from 'node:test'
import {lua} from './host.ts'
test('play stop return and stale generation',()=>lua(String.raw`

 local state,cursor,starts=0,12.5,0
 C.active=function()return 1,"","p"end
 R.GetPlayStateEx=function()return state end
 R.GetCursorPositionEx=function()return cursor end
 R.SetEditCurPos2=function(_,t)cursor=t end
 R.OnPlayButtonEx=function()state=1;starts=starts+1 end
 R.OnStopButtonEx=function()state=0 end
 dofile("transport.lua")(C)
 local function run(action,g)C.changed=false;return H.transport({action=action,generation=g})end
 fails("NO_START_POSITION",run,"return_to_start",0)
 run("play",0);cursor=15;run("play",0);cursor=19;run("stop",0)
 cursor=25;run("return_to_start",1)
 assert(cursor==12.5 and state==0 and starts==1)
 fails("STALE_GENERATION",run,"play",0)
 R.OnPlayButtonEx=function()end
 cursor=99
 fails("VERIFY_FAILED",run,"play",1)
 assert(C.observe().start==12.5)
 state=5;run("stop",0);assert(state==0)
 C.nextFrame=function()coroutine.yield()end
 R.OnPlayButtonEx=function()end
 local co=coroutine.create(function()return run("play",C.observe().generation)end)
 assert(coroutine.resume(co))
 assert(coroutine.status(co)=="suspended")
 state=1
 local ok,res=coroutine.resume(co)
 assert(ok and res.after==1)
`))
