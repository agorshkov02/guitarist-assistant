import test from 'node:test'
import {lua} from './host.ts'
test('reopened chorus starts at tick 0 despite floating QN drift',()=>lua(String.raw`
 R.CountMediaItems=function()return 1 end
 R.GetMediaItem=function()return 1 end
 R.GetSetMediaItemInfo_String=function()return true,"id" end
 R.GetSetMediaItemTakeInfo_String=R.GetSetMediaItemInfo_String
 R.GetTrackGUID=function()return "tr" end
 R.GetMediaItemTrack=R.GetMediaItem
 R.GetActiveTake=R.GetMediaItem
 R.TakeIsMIDI=function()return true end
 R.MIDI_CountEvts=function()return true,0,0,1 end
 R.MIDI_GetTextSysexEvt=function()return true,false,false,0,5,"дом" end
 R.MIDI_GetProjQNFromPPQPos=function()return 15.999999999999998 end
 R.MIDI_GetPPQPosFromProjQN=function(_,q)return (q-16)*960+1e-11 end
 R.IsMediaItemSelected=function()return false end
 R.MIDI_GetHash=function()return true,"hash" end
 R.GetMediaItemInfo_Value=function()return 16 end
 R.MIDI_GetPPQPosFromProjTime=R.MIDI_GetPPQPosFromProjQN
 R.GetMediaItemTake_Source=R.GetMediaItem
 R.GetMediaSourceFileName=function()return "" end
 R.CountTakes=R.GetMediaItem
 R.GetProjectStateChangeCount=R.GetMediaItem
 dofile('music.lua')(C)
 local function read(a,b)return H.music_read_selection({rangeQN={a,b}}).items end
 assert(#read(0,16)==0,"chorus leaked into verse")
 local items=read(16,32)
 assert(#items==1 and items[1].startTick==0 and items[1].events[1].text=="дом")
 assert(#read(16.001,32)==0)
`))
