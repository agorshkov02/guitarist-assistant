return function(C)
 local R,J=C.R,C.J
 C.handlers.project_map=function(a)
  local p=C.guard(a)
  local bars,markers=J.array(),J.array()
  -- QNToMeasures counts from 1, GetMeasureInfo indexes from 0.
  local first=R.TimeMap_QNToMeasures(p,a.startQN)-1
  for i=first,first+a.bars-1 do
   local _,startQN,endQN,num,den,bpm=R.TimeMap_GetMeasureInfo(p,i)
   bars[#bars+1]={index=i,startQN=startQN,endQN=endQN,numerator=num,denominator=den,bpm=bpm}
  end
  for i=0,R.CountTempoTimeSigMarkers(p)-1 do
   local _,time,_,_,bpm,num,den,linear=R.GetTempoTimeSigMarker(p,i)
   markers[#markers+1]={qn=R.TimeMap2_timeToQN(p,time),bpm=bpm,numerator=num,denominator=den,linear=linear}
  end
  return {bars=bars,markers=markers}
 end
 C.handlers.project_init=function(a)
  local p=C.guard(a)
  assert(R.CountTracks(p)==0 and R.CountMediaItems(p)==0 and R.CountTempoTimeSigMarkers(p)==0,"PROJECT_NOT_EMPTY")
  C.undo(p,"Initialize meter",function()
   assert(R.SetTempoTimeSigMarker(p,-1,0,-1,-1,a.bpm,a.numerator,a.denominator,false),"INIT_FAILED")
   local _,_,_,num,den,tempo=R.TimeMap_GetMeasureInfo(p,0)
   assert(num==a.numerator and den==a.denominator and math.abs(tempo-a.bpm)<1e-6,"VERIFY_FAILED")
  end)
  return C.handlers.project_read()
 end
 C.handlers.track_set=function(a)
  local p=C.guard(a)
  local tr=C.track(p,a.trackId)
  local function read() return {volume=R.GetMediaTrackInfo_Value(tr,"D_VOL"),pan=R.GetMediaTrackInfo_Value(tr,"D_PAN"),mute=R.GetMediaTrackInfo_Value(tr,"B_MUTE")~=0,solo=R.GetMediaTrackInfo_Value(tr,"I_SOLO")~=0} end
  local before=read()
  return C.undo(p,"Track level",function()
   local volume=a.db and 10^(a.db/20) or before.volume
   if a.db then R.SetMediaTrackInfo_Value(tr,"D_VOL",volume) end
   if a.pan then R.SetMediaTrackInfo_Value(tr,"D_PAN",a.pan) end
   if a.mute~=nil then R.SetMediaTrackInfo_Value(tr,"B_MUTE",a.mute and 1 or 0) end
   if a.solo~=nil then R.SetMediaTrackInfo_Value(tr,"I_SOLO",a.solo and 1 or 0) end
   local after=read()
   assert(math.abs(after.volume-volume)<1e-6 and math.abs(after.pan-(a.pan or before.pan))<1e-6 and (a.mute==nil or after.mute==a.mute) and (a.solo==nil or after.solo==a.solo),"VERIFY_FAILED")
   return {before=before,after=after}
  end)
 end
end