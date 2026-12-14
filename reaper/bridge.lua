local R=reaper
local coreOnly=false
local protocolVersion=3
local base=debug.getinfo(1,"S").source:sub(2):match("^(.*[\\/])")
local function loadModule(name) return dofile(base..name..".lua") end
local J=loadModule("json")
local home=os.getenv("LOCALAPPDATA").."\\GuitaristAssistant\\"
local function read(path,raw)
 local f=assert(io.open(path,"rb"))
 local data=f:read(4194305); f:close()
 assert(data and #data<=4194304)
 return J.decode(data:gsub("^\239\187\191",""),raw)
end
local settings=read(home.."settings.json")
assert(settings.resourcePath==R.GetResourcePath() and settings.version==1,"PROFILE_MISMATCH")
local session="bridge-"..R.genGuid():sub(2,-2)
local dir=home..session.."\\"
R.RecursiveCreateDirectory(dir,0)
local function publish(name,x)
 local data=J.encode(x)
 local f=assert(io.open(dir..name..".tmp","wb"))
 assert(f:write(data)); assert(f:close())
 os.remove(dir..name)
 assert(os.rename(dir..name..".tmp",dir..name))
end
local t0=R.time_precise()
local epoch=os.time()
local C={loadModule=loadModule,R=R,J=J,handlers={},settings=settings}
function C.now() return math.floor((epoch+R.time_precise()-t0)*1000) end
local ids={}
local function forgetClosedTabs()
 local open={}
 local index=0
 while true do
  local project,path=R.EnumProjects(index,"")
  if not project then break end
  open[project]=path
  index=index+1
 end
 for project,entry in pairs(ids) do
  if open[project]~=entry.path then ids[project]=nil end
 end
end
function C.active()
 local p,path=R.EnumProjects(-1,"")
 if not ids[p] or ids[p].path~=path then ids[p]={path=path,id=R.genGuid()} end
 return p,path,ids[p].id
end
function C.guard(a,stop)
 local p,_,id=C.active()
 assert(id==a.sessionProjectId,"STALE_PROJECT")
 if not stop and a.revision then assert(a.revision==R.GetProjectStateChangeCount(p),"STALE_PROJECT") end
 return p
end
function C.track(p,id)
 for i=0,R.CountTracks(p)-1 do
  local tr=R.GetTrack(p,i)
  if R.GetTrackGUID(tr)==id then return tr end
 end
 error("TRACK_NOT_FOUND")
end
function C.undo(p,label,fn)
 C.undoLabel=label
 R.Undo_BeginBlock2(p)
 C.changed=true
 local ok,result=pcall(fn)
 R.Undo_EndBlock2(p,label,-1)
 R.UpdateArrange()
 if not ok then error(result) end
 return result
end
for _,name in ipairs(coreOnly and {"transport"} or {"transport","projects","settings","music","fx"}) do loadModule(name)(C) end
C.handlers.doctor=function() return {version=protocolVersion,host=R.GetAppVersion(),create=not coreOnly and type(R.Main_SaveProjectEx)=="function",profile=settings.profile} end
C.handlers.operation_status=function() end
C.home=home
local execute=loadModule("operations")(C)
local validate=loadModule("validate")
local reads={doctor=true,project_read=true,operation_status=true,project_map=true,music_read=true,music_read_selection=true,fx_catalog=true,fx_list=true,fx_params=true,fx_presets=true}
local sha256=loadModule("sha256")
local function dispatch(r,id,raw)
 assert(r.version==protocolVersion and r.session==session and r.id==id and C.handlers[r.op],"BAD_REQUEST")
 if coreOnly then assert(reads[r.op],"UNAVAILABLE") end
 validate(r,reads[r.op],J)
 if not reads[r.op] then
  local p=C.active()
  if R.GetPlayStateEx(p)&4~=0 then
   assert(r.op=="transport" and (r.args.action=="stop" or r.args.action=="record"),"RECORDING_ACTIVE")
  end
  -- Hash the exact canonical argument bytes emitted by TypeScript. Re-encoding
  -- floats or escaped strings with Lua would produce a different byte stream.
  assert(sha256('["'..r.op..'",'..raw.args..']')==r.fingerprint,"BAD_REQUEST")
  assert(type(r.args.operationId)=="string" and r.args.settingsVersion==1 and type(r.args.revision)=="number","BAD_REQUEST")
 end
 return execute(r,C.handlers[r.op])
end
-- Only one coroutine may own the journal and mutable C context.
local pending
function C.nextFrame() coroutine.yield() end
local function resumeRequest()
 local job=pending
 local ok,res=coroutine.resume(job.thread)
 if ok and coroutine.status(job.thread)=="suspended" then return end
 pending=nil
 local reply=ok and res or {ok=false,error=C.changed and "UNKNOWN_RESULT" or tostring(res):match("([A-Z][A-Z_0-9]+)$") or "BAD_REQUEST",effect=C.changed and "unknown" or "none"}
 reply.id=job.id
 pcall(publish,job.id..".reply",reply)
end
local last=-1
local function tick()
 forgetClosedTabs()
 if pending then resumeRequest() end
 if not pending then C.observe() end
 local now=C.now()
 if now-last>750 then
  local published=pcall(publish,"heartbeat.json",{profile=settings.profile,resourcePath=settings.resourcePath,version=protocolVersion,time=now,session=session})
  if published then last=now end
 end
 if pending then R.defer(tick);return end
 R.EnumerateFiles(dir,-1)
 local queue={}
 local i=0
 while true do
  local file=R.EnumerateFiles(dir,i)
  if not file then break end
  i=i+1
  local id,ext=file:match("^([%x%-]+)%.(%a+)$")
  if id and (ext=="req" or ext=="stop") then table.insert(queue,ext=="stop" and 1 or #queue+1,{file,id}) end
 end
 for i=1,math.min(4,#queue) do
  local file,id=table.unpack(queue[i])
  local raw={}
  C.changed=false
  pending={id=id,thread=coroutine.create(function()return dispatch(read(dir..file,raw),id,raw)end)}
  resumeRequest()
  os.remove(dir..file)
  if pending then break end
 end
 R.defer(tick)
end
R.atexit(function() os.remove(dir.."heartbeat.json"); if C.off then C.off() end end)
tick()
