-- Run from the project root with Lua 5.4. No REAPER or real file access.
local J=dofile("reaper/json.lua")
local validate=dofile("reaper/validate.lua")
local envelope={id="ab451a6d-26a1-48fc-b06d-423cb48f6374",expiresAt=100,op="project_read",args={}}
validate(envelope,true,J)
for _,bad in ipairs({J.null,J.array(),{extra=true}}) do
 envelope.args=bad
 assert(not pcall(validate,envelope,true,J))
end
local function check(op,args,read)
 local r={id=envelope.id,expiresAt=100,op=op,args=args,fingerprint=string.rep("a",64)}
 return pcall(validate,r,read,J)
end
assert(not check("music_read",{sessionProjectId="p",itemIds={}},true))
assert(check("music_read",{sessionProjectId="p",itemIds=J.array({"i"})},true))
assert(not check("project_map",{bars=1,startQN=0},true))
assert(not check("music_read_selection",{sessionProjectId="p",rangeQN=J.array({3,2})},true))
local item={partKey="lead",start=J.array({0,1}),["end"]=J.array({4,1}),events={}}
local packet={items=J.array({item}),operationId=envelope.id,sessionProjectId="p",settingsVersion=1,revision=0}
assert(not check("music_apply",packet,false))
item.events=J.array()
assert(check("music_apply",packet,false))
for _,s in ipairs({"1.","1.e2","01","1e999","-00.2","1e+"}) do assert(not pcall(J.decode,s)) end
assert(J.decode("-1.2e+2")==-120)
assert(J.encode(J.decode('[null,{},[],"Гитара"]'))=='[null,{},[],"Гитара"]')
local raw={}
local requestText='{"args":{"n":0.1,"text":"a\\"b","nested":{"args":[]}},"op":"track_set"}'
J.decode(requestText,raw)
assert(raw.args=='{"n":0.1,"text":"a\\"b","nested":{"args":[]}}')
local sha256=dofile("reaper/sha256.lua")
assert(sha256("")=="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
assert(sha256("abc")=="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
assert(sha256(string.rep("a",1000))=="41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3")
local files={}
local env=setmetatable({io={},os={}},{__index=_G})
function env.io.open(path,mode)
 if mode=="rb" and not files[path] then return nil end
 return {
  read=function() return files[path] end,
  write=function(_,data) files[path]=data;return true end,
  close=function() return true end
 }
end
function env.os.rename(src,dest)
 if files[dest] then return false end
 files[dest],files[src]=files[src],nil
 return true
end
function env.os.remove(path) files[path]=nil end
local factory=assert(loadfile("reaper/operations.lua","t",env))()
local ctx={home="",J=J,loadModule=function(name) assert(name=="sha256");return sha256 end,now=function() return 100 end,
 R={RecursiveCreateDirectory=function() end,genGuid=function() return "temp" end}}
local execute=factory(ctx)
local calls=0
local function apply()
 calls=calls+1
 ctx.changed=true
 return {items=J.array({{itemId="item"}}),undoLabel="MIDI"}
end
local args={operationId="ab451a6d-26a1-48fc-b06d-423cb48f6374"}
local request={op="music_apply",args=args,fingerprint=string.rep("a",64),expiresAt=101}
local status={op="operation_status",args=args,expiresAt=101}
assert(execute(status).result.hint)
assert(execute(request,apply).ok and execute(request,apply).ok)
local result=execute(status).result
assert(result.code=="OK" and result.effect=="full" and result.changedIds[1]=="item")
assert(result.undoLabel=="MIDI" and result.result.items[1].itemId=="item")
local restarted=factory(ctx)
assert(restarted(request,apply).ok)
assert(restarted(status).result.changedIds[1]=="item")
args.trackId="changed"
assert(execute(request,apply).error=="KEY_CONFLICT")
assert(restarted(request,apply).error=="KEY_CONFLICT")
args.trackId=nil
local path="operations\\"..args.operationId..".result"
assert(files[path])
files[path]="{"
assert(factory(ctx)(request,apply).error=="UNKNOWN_RESULT")
assert(factory(ctx)(status).result.hint)
files[path]=nil
assert(factory(ctx)(request,apply).error=="UNKNOWN_RESULT")
request.fingerprint=string.rep("b",64)
assert(execute(request,apply).error=="KEY_CONFLICT")
request.expiresAt=100
assert(execute(request,apply).error=="EXPIRED")
assert(calls==1)

-- The second client sees a pending claim even before the first handler returns.
local key="be05d333-7a95-47d6-b2e2-35421776c084"
local open={op="project_open",args={operationId=key},fingerprint=string.rep("c",64),expiresAt=101}
local function project()
 assert(factory(ctx)(open,apply).error=="UNKNOWN_RESULT")
 ctx.changed=true
 return {sessionProjectId="p",revision=2,filename="private.rpp",tracks=J.array({{name="private"}})}
end
assert(execute(open,project).result.filename=="private.rpp")
assert(not files["operations\\"..key..".result"]:find("private",1,true))
assert(restarted(open,apply).error=="UNKNOWN_RESULT")
local saved=restarted({op="operation_status",args=open.args,expiresAt=101}).result
assert(saved.code=="OK" and saved.result.sessionProjectId=="p" and not saved.result.filename)
assert(calls==1)

local partial={op="music_apply",args={operationId="da64fb44-a508-4fe4-a605-a5eff7ab31bb"},fingerprint=string.rep("d",64),expiresAt=101}
local failed=execute(partial,function() ctx.changed=true;ctx.mark("item");ctx.undoLabel="MIDI";error("VERIFY_FAILED") end)
assert(failed.effect=="partial")
assert(restarted(partial,apply).error=="VERIFY_FAILED" and calls==1)
local outcome=restarted({op="operation_status",args=partial.args,expiresAt=101}).result
assert(outcome.effect=="partial" and outcome.hint and outcome.changedIds[1]=="item" and outcome.undoLabel=="MIDI")
