return function(C)
 local R=C.R
 local function norm(s) return s:gsub("/","\\"):lower() end
 local function check(a)
  local p=C.guard(a)
  assert(R.GetPlayStateEx(p)==0,"TRANSPORT_BUSY")
  local prefix=norm(C.settings.projectsRoot):gsub("\\+$","").."\\"
  local path=norm(a.path)
  assert(path:sub(1,#prefix)==prefix and not path:find("..",1,true) and path:match("%.rpp$") and not path:sub(#prefix+1):find(":"),"OUTSIDE_ROOT")
  return p
 end
 local function blank(old)
  C.changed=true
  R.Main_OnCommand(41929,0)
  local p,path=C.active()
  assert(p~=old and path=="" and R.CountTracks(p)==0 and R.CountMediaItems(p)==0 and R.TrackFX_GetCount(R.GetMasterTrack(p))==0,"PROJECT_NOT_EMPTY")
  return p
 end
 local function verify(a)
  local snap=C.handlers.project_read()
  assert(norm(snap.filename)==norm(a.path) and R.file_exists(a.path),"VERIFY_FAILED")
  return snap
 end
 C.handlers.project_open=function(a)
  local old=check(a)
  assert(R.file_exists(a.path),"PROJECT_NOT_FOUND")
  local i,match=0,nil
  while true do
   local p,path=R.EnumProjects(i,"")
   if not p then break end
   if norm(path)==norm(a.path) then
    assert(not match,"AMBIGUOUS_PROJECT"); match=p
   end
   i=i+1
  end
  if match then
   if old~=match then C.changed=true; R.SelectProjectInstance(match) end
   return verify(a)
  end
  blank(old); R.Main_openProject(a.path)
  return verify(a)
 end
 C.handlers.project_create=function(a)
  local old=check(a)
  assert((function() local major,minor=R.GetAppVersion():match("^(%d+)%.(%d+)");return major and (tonumber(major)>7 or tonumber(major)==7 and tonumber(minor)>=86) end)(),"UNSUPPORTED_VERSION")
  assert(not R.file_exists(a.path),"PROJECT_EXISTS")
  local p=blank(old)
  assert(R.GetSetProjectInfo_String(p,"RECORD_PATH","Media",true),"PATH_FAILED")
  assert(not R.file_exists(a.path),"PROJECT_EXISTS")
  R.Main_SaveProjectEx(p,a.path,8)
  local snap=verify(a)
  local media=R.GetProjectPathEx(p,"")
  assert(norm(media)==norm(a.path:match("^(.*[\\/])").."Media"),"PATH_FAILED")
  return snap
 end
end