-- Simulate the file queue and two unnamed tabs without loading REAPER.
local J=dofile("reaper/json.lua")
local sha256=dofile("reaper/sha256.lua")
local root="test\\GuitaristAssistant\\"
local session="bridge-1234"
local folder=root..session.."\\"
local files={[root.."settings.json"]=J.encode({version=1,resourcePath="test",profile="profile"})}
local tabs={{},{}}
local active=tabs[1]
local nextTick,serial=nil,0
local R={
 GetAppVersion=function() return "7.86" end,
 GetResourcePath=function() return "test" end,
 RecursiveCreateDirectory=function() end,
 genGuid=function() serial=serial+1;return serial==1 and "{1234}" or "{"..serial.."}" end,
 time_precise=function() return 0 end,
 EnumProjects=function(i) return i==-1 and active or tabs[i+1],"" end,
 GetPlayStateEx=function() return 0 end,
 GetSetProjectInfo_String=function() return true,"" end,
 CountTracks=function() return 0 end,
 GetProjectStateChangeCount=function() return 0 end,
 GetCursorPositionEx=function() return 0 end,
 EnumerateFiles=function(_,i)
  if i==0 then
   for path in pairs(files) do if path:match("%.req$") then return path:sub(#folder+1) end end
  end
 end,
 defer=function(fn) nextTick=fn end,atexit=function() end
}
local env=setmetatable({reaper=R,io={},os={time=function() return 1 end,getenv=function() return "test" end}},{__index=_G})
function env.dofile(path) return assert(loadfile(path,"t",env))() end
function env.io.open(path,mode)
 if mode=="rb" and not files[path] then return nil end
 return {read=function() return files[path] end,write=function(_,data) files[path]=data;return true end,close=function() return true end}
end
function env.os.remove(path) files[path]=nil end
function env.os.rename(src,dst)
 if files[dst] then return false end
 files[dst],files[src]=files[src],nil
 return true
end
env.dofile("reaper/bridge.lua")
local sequence=0
local function send(op,args,digest)
 sequence=sequence+1
 local id=string.format("ab451a6d-26a1-48fc-b06d-%012d",sequence)
 local path=folder..id
 files[path..".req"]=J.encode({id=id,session=session,version=3,expiresAt=2000,op=op,args=args,fingerprint=digest})
 nextTick()
 local reply=J.decode(assert(files[path..".reply"]))
 assert(reply.id==id)
 return reply
end
local first=send("project_read",{}).result
active=tabs[2]
local second=send("project_read",{}).result
assert(first.sessionProjectId~=second.sessionProjectId)
local args={operationId="ab451a6d-26a1-48fc-b06d-423cb48f6374",sessionProjectId=first.sessionProjectId,
 settingsVersion=1,revision=0,generation=0,action="stop"}
assert(send("transport",args,string.rep("a",64)).error=="BAD_REQUEST")
local digest=sha256(J.encode(J.array({"transport",args})))
assert(send("transport",args,digest).error=="STALE_PROJECT")
active=tabs[1]
assert(send("project_read",{}).result.sessionProjectId==first.sessionProjectId)
assert(send("transport",args,digest).error=="STALE_PROJECT")
assert(send("project_read",{}).result.generation==0)
