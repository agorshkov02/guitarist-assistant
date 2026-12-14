import test from 'node:test'
import {lua} from './host.ts'
test('six MIDI items share three new independent tracks',()=>lua(String.raw`

 local tracks,items,plugins={},0,0
 R.CountTracks=function()return #tracks end
 R.InsertTrackAtIndex=function()table.insert(tracks,{})end
 R.GetTrack=function(_,i)return tracks[i+1]end
 R.GetTrackGUID=function(t)return tostring(t)end
 R.GetSetMediaTrackInfo_String=function()return true end
 R.CreateNewMIDIItemInProj=function(t,a,b)items=items+1;return {pos=a,len=b-a}end
 R.SetMediaItemInfo_Value=function()return true end
 R.GetActiveTake=function(item)return item end
 R.GetMediaItemInfo_Value=function(i,k)return k=="D_POSITION" and i.pos or i.len end
 R.TimeMap2_timeToQN=function(_,x)return x end
 R.MIDI_GetPPQPosFromProjQN=function(t,x)return (x-t.pos)*960 end
 R.MIDI_Sort=function()end
 R.MIDI_CountEvts=function()return true,0,0,0 end
 R.MIDI_GetAllEvts=function()return true,"" end
 R.MIDI_GetHash=function()return true,"hash" end
 R.GetSetMediaItemInfo_String=function(i,k,v,set)if set then i[k]=v end;return true,i[k] or "guid"end
 R.GetSetMediaItemTakeInfo_String=R.GetSetMediaItemInfo_String
 R.EnumInstalledFX=function(i)return i==0,"Synth","synth"end
 R.TrackFX_AddByName=function(t)assert(not t.fx);t.fx=true;plugins=plugins+1;return 0 end
 R.TrackFX_GetNamedConfigParm=function()return true,"synth"end
 R.TrackFX_GetFXGUID=function(t)return tostring(t)end
 dofile('music.lua')(C)
 local packet={items={}}
 for i=0,1 do for _,part in ipairs({"keys","bass","drums"})do
  table.insert(packet.items,{partKey=part,start={16*i,1},["end"]={16*(i+1),1},events={},pluginId=part~="drums" and "synth" or nil})
 end end
 local r=H.music_apply(packet)
 assert(#r.items==6 and #tracks==3 and plugins==2)
`))
