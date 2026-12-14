-- Standalone inspection only. Never loaded by bridge.lua.
local function classify(mode,available,verified)
 if not available then return "unavailable" end
 if not verified then return "dialog" end
 return mode
end
if reaper then
 local R=reaper
 local p,path=R.EnumProjects(-1,"")
 assert(path:lower():match("[\\/]ga%-fx%-probe%.rpp$") and R.GetPlayStateEx(p)==0,"TEST_PROJECT_REQUIRED")
 assert(R.CountTracks(p)==1,"ONE_TEST_TRACK_REQUIRED")
 local t=R.GetTrack(p,0)
 local rows={"REAPER "..R.GetAppVersion(),"SWS "..classify("sws",R.APIExists("CF_GetSWSVersion"),false),"native dialog"}
 for i=0,R.TrackFX_GetCount(t)-1 do
  local _,name=R.TrackFX_GetFXName(t,i,"")
  rows[#rows+1]=name.." enabled="..tostring(R.TrackFX_GetEnabled(t,i))
 end
 R.ShowConsoleMsg(table.concat(rows,"\n").."\n")
end
return classify
