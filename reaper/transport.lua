return function(C)
 local R,J=C.R,C.J
 local states={}
 local function observe()
  local p,_,id=C.active()
  local state=R.GetPlayStateEx(p)
  local s=states[id] or {generation=0,start=J.null}
  if state==0 and s.state and s.state~=0 then s.generation=s.generation+1 end
  if state~=0 and s.state==0 then s.start=J.null end
  s.state=state; states[id]=s
  return s
 end
 C.observe=observe
 local function snapshot()
  local p,path,id=C.active()
  local s=observe()
  local tracks=J.array()
  local primaryOK,primary=R.GetSetProjectInfo_String(p,"RECORD_PATH","",false)
  local secondaryOK,secondary=R.GetSetProjectInfo_String(p,"RECORD_PATH_SECONDARY","",false)
  -- A failed property read cannot establish that recording is safe.
  if not primaryOK then primary="<unavailable>" end
  if not secondaryOK then secondary="<unavailable>" end
  for i=0,R.CountTracks(p)-1 do
   local tr=R.GetTrack(p,i)
   local function get(k) return R.GetMediaTrackInfo_Value(tr,k) end
   tracks[#tracks+1]={trackId=R.GetTrackGUID(tr),name=select(2,R.GetTrackName(tr)),armed=get("I_RECARM")==1,
    input=get("I_RECINPUT"),mode=get("I_RECMODE"),path=primary,secondary=secondary,pan=get("D_PAN"),volume=get("D_VOL")}
  end
  return {sessionProjectId=id,filename=path,tracks=tracks,state=s.state,startSec=s.start,generation=s.generation,
   revision=R.GetProjectStateChangeCount(p),cursorSec=R.GetCursorPositionEx(p)}
 end
 C.handlers.project_read=snapshot
 C.handlers.transport=function(a)
  local p=C.guard(a,a.action=="stop")
  local s=observe()
  local before=s.state
  assert(a.action=="stop" or a.generation==s.generation,"STALE_GENERATION")
  local function confirm()
   if C.nextFrame then C.nextFrame();assert(C.active()==p,"STALE_PROJECT") end
  end
  if a.action=="stop" then
   s.generation=s.generation+1
   if before~=0 then C.changed=true; R.OnStopButtonEx(p);confirm() end
  else
   if a.action=="return_to_start" then
    assert(s.start~=J.null,"NO_START_POSITION")
    assert(before&4==0,"RECORDING_ACTIVE")
    C.changed=true
    if before~=0 then R.OnStopButtonEx(p);confirm(); s.generation=s.generation+1 end
    assert(R.GetPlayStateEx(p)==0,"TRANSPORT_BUSY")
    R.SetEditCurPos2(p,s.start,true,false)
    assert(math.abs(R.GetCursorPositionEx(p)-s.start)<0.000001,"VERIFY_FAILED")
   elseif a.action=="play" or a.action=="record" then
    if before==0 then
     if a.action=="record" then
      local snap=snapshot()
      assert(snap.filename~="","UNSAVED_PROJECT")
      local function norm(x)return x:gsub("/","\\"):lower():gsub("\\+$","") end
      local root=norm(C.settings.projectsRoot).."\\"
      local name=norm(snap.filename)
      local dir=name:match("^(.*\\)")
      assert(dir and name:sub(1,#root)==root and not name:find("..",1,true) and norm(R.GetProjectPathEx(p,""))==dir.."media","UNSAFE_PATH")
      local armed=J.array()
      for _,t in ipairs(snap.tracks) do
       if t.armed then
        assert(t.mode==0 and t.input>=0 and t.input<4096,"UNSAFE_INPUT")
        assert(t.path=="Media" and t.secondary=="","UNSAFE_PATH")
        armed[#armed+1]={trackId=t.trackId,input=t.input,mode=t.mode,path=t.path,secondary=t.secondary}
       end
      end
      assert(#armed>0,"NO_ARMED_TRACK")
      assert(J.encode(armed)==J.encode(a.prepared),"STALE_PREPARATION")
     end
     local start=R.GetCursorPositionEx(p); C.changed=true
     if a.action=="record" then R.Main_OnCommand(1013,0) else R.OnPlayButtonEx(p) end
     confirm()
     assert(R.GetPlayStateEx(p)&(a.action=="record" and 4 or 1)~=0,"VERIFY_FAILED")
     s.start=start
    elseif a.action=="record" then assert(before&4~=0,"TRANSPORT_BUSY") end
   else error("BAD_REQUEST") end
  end
  s.state=R.GetPlayStateEx(p)
  assert(a.action~="record" or s.state&4~=0,"VERIFY_FAILED")
  assert(a.action~="stop" or s.state==0,"VERIFY_FAILED")
  return {before=before,after=s.state,changed=C.changed,startSec=s.start,cursorSec=R.GetCursorPositionEx(p)}
 end
end