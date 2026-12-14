import test from 'node:test'
import {lua} from './host.ts'
test('virtual keyboard requires confirmed receivers and releases once',()=>lua(String.raw`

 local time,cb,msg=0,nil,{}
 R.time_precise=function()return time end
 R.CountTracks=function()return 1 end
 R.GetTrack=function()return 1 end
 R.GetTrackGUID=function()return "t" end
 R.GetMediaTrackInfo_Value=function(_,k)return k=="I_RECINPUT" and (4096+62*32) or 1 end
 R.GetPlayState=R.GetPlayStateEx
 R.StuffMIDIMessage=function(_,status,pitch)assert(pitch==60);table.insert(msg,status)end
 R.defer=function(fn)cb=fn end
 dofile("music.lua")(C)
 local a={pitch=60,channel=1,velocity=90,durationMs=400,route="virtual",receivers=J.array({"other"})}
 fails("UNSAFE_ROUTE",H.midi_audition,a)
 a.receivers[1]="t"
 H.midi_audition(a);time=0.4;cb()
 assert(#msg==2 and msg[1]==144 and msg[2]==128 and not C.off)
 a.durationMs=2001;fails("TRANSPORT_BUSY",H.midi_audition,a)
 R.GetPlayStateEx=function()return 5 end
 a.durationMs=400;fails("TRANSPORT_BUSY",H.midi_audition,a)
`))
