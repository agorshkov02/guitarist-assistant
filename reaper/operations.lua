return function(ctx)
 local J=ctx.J
 local sha256=ctx.loadModule("sha256")
 local directory=ctx.home.."operations\\"
 ctx.R.RecursiveCreateDirectory(directory,0)
 local limit=4194304
 local function read(path)
  local f=io.open(path,"rb")
  if not f then return end
  local data=f:read(limit+1)
  f:close()
  if data and #data<=limit then return data end
 end
 -- On Windows rename fails if another bridge already published this key.
 local function publish(path,data)
  if #data>limit then return false end
  local temp=path..ctx.R.genGuid()
  local f=io.open(temp,"wb")
  if not f then return false end
  local written=f:write(data)
  local closed=f:close()
  if written and closed and os.rename(temp,path) then return true end
  os.remove(temp)
  return false
 end
 local function unknown()
  return {ok=false,error="UNKNOWN_RESULT",effect="unknown"}
 end
 local function recover(key,intent)
  if not intent or #intent~=128 then return end
  local data=read(directory..key..".result")
  if not data or #data<=64 then return end
  local body=data:sub(65)
  if sha256(intent..body)~=data:sub(1,64) then return end
  local ok,entry=pcall(J.decode,body)
  if ok and type(entry)=="table" and entry.key==key and type(entry.reply)=="table"
     and type(entry.reply.ok)=="boolean" then return entry end
 end
 local function claim(key,intent)
  local path=directory..key..".intent"
  local saved=read(path)
  if not saved then
   if read(directory..key..".result") then return unknown() end
   if publish(path,intent) then return end
   saved=read(path)
  end
  if not saved then return unknown() end
  -- Legacy journals contained only the client fingerprint.
  if (#saved==64 and saved~=intent:sub(1,64)) or (#saved==128 and saved~=intent) then
   return {ok=false,error="KEY_CONFLICT",effect="none"}
  end
  local entry=recover(key,saved)
  -- A compact status is not a valid replacement for a full tool response.
  return entry and not entry.compact and entry.reply or unknown()
 end
 local function status(key)
  local entry=recover(key,read(directory..key..".intent"))
  local reply=entry and entry.reply
  local result=reply and reply.result
  local outcome={operationId=key,changedIds=ctx.J.array(),effect=reply and reply.effect or "unknown",
   code=reply and (reply.ok and "OK" or reply.error) or "UNKNOWN_RESULT"}
  if outcome.effect=="unknown" or outcome.effect=="partial" then
   outcome.hint="Read project_read and inspect affected items before retrying. Do not automatically repeat or undo."
  end
  if entry and outcome.effect=="partial" then
   outcome.changedIds=entry.changedIds or J.array()
   outcome.undoLabel=entry.undoLabel
  end
  if result then
   outcome.result=result
   outcome.undoLabel=result.undoLabel
   local seen={}
   local function add(id)
    if id and not seen[id] then
     seen[id]=true
     table.insert(outcome.changedIds,id)
    end
   end
   if outcome.effect=="full" then
    add(result.itemId)
    add(entry.trackId)
    for _,item in ipairs(result.items or {}) do add(item.itemId);add(item.trackId) end
    add(result.sessionProjectId)
   end
  end
  return {ok=true,result=outcome,effect="none"}
 end
 return function(r,handler)
  if r.expiresAt<=ctx.now() then return {ok=false,error="EXPIRED",effect="none"} end
  local a=r.args
  if r.op=="operation_status" then
   return status(a.operationId)
  end
  local key=a.operationId
  local intent
  if key then
   -- Delivery ID, session and expiry are deliberately outside the intent.
   intent=r.fingerprint..sha256(J.encode(J.array({r.op,a})))
   local prior=claim(key,intent)
   if prior then return prior end
  end
  ctx.changed=false
  ctx.undoLabel=nil
  ctx.changedIds=J.array()
  ctx.mark=function(id) if id then table.insert(ctx.changedIds,id) end end
  local ok,result=pcall(function() assert(r.expiresAt>ctx.now(),"EXPIRED");return handler(a) end)
  local reply=ok and {ok=true,result=result,effect=ctx.changed and "full" or "none"}
    or {ok=false,error=tostring(result):match("([A-Z][A-Z_0-9]+)$") or "HOST_ERROR",effect=ctx.changed and "partial" or "none"}
  if key then
   -- From here on a failure must never be reported as "no effect".
   local ok,saved=pcall(function()
    local entry={key=key,trackId=a.trackId,reply=reply}
    if reply.effect=="partial" then
     ctx.mark(a.trackId)
     entry.changedIds=ctx.changedIds
     entry.undoLabel=ctx.undoLabel
    end
    if reply.ok and (r.op=="project_open" or r.op=="project_create" or r.op=="project_init" or r.op=="chain_apply" or r.op=="fx_edit") then
     entry.compact=true
     entry.reply={ok=true,effect=reply.effect,result={
      sessionProjectId=result.sessionProjectId,revision=result.revision,undoLabel=result.undoLabel
     }}
    end
    local body=J.encode(entry)
    return publish(directory..key..".result",sha256(intent..body)..body)
   end)
   if not ok or not saved then return unknown() end
  end
  return reply
 end
end
