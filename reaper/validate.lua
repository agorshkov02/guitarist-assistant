local fields={
 doctor="",project_read="",operation_status="operationId",project_open="path",project_create="path",
 transport="action generation prepared",project_map="sessionProjectId startQN bars",
 project_init="bpm numerator denominator",track_set="trackId db pan mute solo",
 music_read="sessionProjectId itemIds",music_read_selection="sessionProjectId trackId rangeQN",
 music_patch="itemId takeId hash startTick endTick changes",music_apply="items",midi_audition="receivers route pitch velocity channel durationMs",
 fx_catalog="",fx_list="sessionProjectId trackId",fx_params="sessionProjectId trackId fxId",
 fx_presets="sessionProjectId trackId fxId",chain_apply="trackId sourceTrackId mode expected sourceIds",fx_edit="trackId ops"
}
local function closed(t,keys)
 local allowed={}
 for k in keys:gmatch("%w+") do allowed[k]=true end
 for k in pairs(t) do assert(allowed[k],"BAD_REQUEST") end
end
local function range(x,lo,hi)
 assert(type(x)=="number" and x>=lo and x<=hi,"BAD_REQUEST")
end
local function int(x,lo,hi)
 range(x,lo,hi); assert(x%1==0,"BAD_REQUEST")
end
local function identifier(x)
 assert(type(x)=="string" and #x<=120 and x:match("^[A-Za-z0-9_{}%.%-]+$"),"BAD_REQUEST")
end
local function list(J,x,min,max)
 assert(J.isArray(x),"BAD_REQUEST")
 int(#x,min,max)
end
local function q(J,x)
 list(J,x,2,2)
 int(x[1],0,9007199254740991); int(x[2],1,9007199254740991)
 return x[1]/x[2]
end
local function uuid(s)
 assert(type(s)=="string" and #s==36 and s:match("^%x%x%x%x%x%x%x%x%-%x%x%x%x%-%x%x%x%x%-%x%x%x%x%-%x+$"),"BAD_REQUEST")
end
return function(r,read,J)
 uuid(r.id)
 int(r.expiresAt,0,9007199254740991)
 assert(type(r.args)=="table" and r.args~=J.null and not getmetatable(r.args),"BAD_REQUEST")
 closed(r,"id version session expiresAt op args fingerprint")
 local op,a=r.op,r.args
 closed(a,assert(fields[op])..(read and "" or " operationId revision settingsVersion sessionProjectId"))
 if not read or op=="operation_status" then uuid(a.operationId) end
 if not read then
  assert(type(a.sessionProjectId)=="string" and a.settingsVersion==1,"BAD_REQUEST")
  assert(type(r.fingerprint)=="string" and #r.fingerprint==64 and r.fingerprint:match("^%x+$"),"BAD_REQUEST")
  int(a.revision,0,9007199254740991)
 end
 if not read or fields[op]:find("sessionProjectId",1,true) then identifier(a.sessionProjectId) end
 if op=="track_set" or op=="fx_list" or op=="fx_params" or op=="fx_presets" or op=="fx_edit" or a.trackId~=nil then
  identifier(a.trackId)
 end
 if op=="fx_params" or op=="fx_presets" then identifier(a.fxId) end
 if op=="project_create" or op=="project_open" then
  assert(type(a.path)=="string" and #a.path>0 and not a.path:find("%z"),"BAD_REQUEST")
 elseif op=="music_read" then
  list(J,a.itemIds,1,1000000)
  for _,id in ipairs(a.itemIds) do identifier(id) end
 elseif op=="music_read_selection" and a.rangeQN~=nil then
  list(J,a.rangeQN,2,2)
  for _,x in ipairs(a.rangeQN) do assert(type(x)=="number" and math.abs(x)<math.huge,"BAD_REQUEST") end
  assert(a.rangeQN[1]<a.rangeQN[2],"BAD_REQUEST")
 elseif op=="transport" then
  int(a.generation,0,9007199254740991)
  if a.action=="record" then
   list(J,a.prepared,1,1000000)
   for _,t in ipairs(a.prepared) do
    identifier(t.trackId)
    closed(t,"trackId input mode path secondary")
    assert(type(t.trackId)=="string" and t.path=="Media" and t.secondary=="","BAD_REQUEST")
    int(t.input,0,4095);int(t.mode,0,0)
   end
  else
   assert(a.prepared==nil and (a.action=="play" or a.action=="stop" or a.action=="return_to_start"),"BAD_REQUEST")
  end
 elseif op=="midi_audition" then
  list(J,a.receivers,1,65536)
  for _,id in ipairs(a.receivers) do identifier(id) end
  assert(a.route=="virtual","BAD_REQUEST")
  int(a.pitch,0,127);int(a.velocity,1,127);int(a.channel,1,16);int(a.durationMs,1,2000)
 elseif op=="project_map" then int(a.bars,1,512);range(a.startQN,0,1e9)
 elseif op=="project_init" then
  range(a.bpm,0.01,960);int(a.numerator,1,64)
  assert(({[2]=true,[4]=true,[8]=true,[16]=true})[a.denominator],"BAD_REQUEST")
 elseif op=="track_set" then
  assert(a.db or a.pan or a.mute~=nil or a.solo~=nil,"BAD_REQUEST")
  if a.db~=nil then range(a.db,-100,12) end
  if a.pan~=nil then range(a.pan,-1,1) end
  if a.mute~=nil then assert(type(a.mute)=="boolean") end
  if a.solo~=nil then assert(type(a.solo)=="boolean") end
 elseif op=="chain_apply" then
  identifier(a.trackId);identifier(a.sourceTrackId)
  assert(a.trackId~=a.sourceTrackId and (a.mode=="append" or a.mode=="replace"),"BAD_REQUEST")
  list(J,a.expected,0,4096);list(J,a.sourceIds,1,4096)
  for _,ids in ipairs({a.expected,a.sourceIds}) do for _,v in ipairs(ids) do identifier(v) end end
 elseif op=="fx_edit" then
  list(J,a.ops,1,64)
  for _,o in ipairs(a.ops) do
   if o.kind~="add" then identifier(o.fxId) end
   if o.kind=="param" then closed(o,"kind fxId index value");int(o.index,0,65535);range(o.value,0,1)
   elseif o.kind=="remove" then closed(o,"kind fxId")
   elseif o.kind=="move" then closed(o,"kind fxId to");int(o.to,0,4095)
   elseif o.kind=="preset" then closed(o,"kind fxId name");assert(type(o.name)=="string" and #o.name>0)
   elseif o.kind=="envelope" then closed(o,"kind fxId index time value");int(o.index,0,65535);range(o.value,0,1);range(o.time,0,1e9)
   elseif o.kind=="enable" then closed(o,"kind fxId enabled");assert(type(o.enabled)=="boolean")
   elseif o.kind=="add" then closed(o,"kind pluginId");assert(type(o.pluginId)=="string" and #o.pluginId>0)
   else error("BAD_REQUEST") end
  end
 elseif op=="music_patch" then
  identifier(a.itemId);identifier(a.takeId)
  assert(type(a.hash)=="string" and #a.hash>0,"BAD_REQUEST")
  assert(type(a.startTick)=="number" and type(a.endTick)=="number" and a.startTick<a.endTick,"BAD_REQUEST")
  list(J,a.changes,1,256)
  for _,edit in ipairs(a.changes) do
   if edit.kind=="remove" then closed(edit,"kind index")
   elseif edit.kind=="add" then closed(edit,"kind note")
   elseif edit.kind=="update" then closed(edit,"kind index note")
   else error("BAD_REQUEST") end
   if edit.kind~="add" then int(edit.index,0,10000000) end
   if edit.kind~="remove" then
    local n=edit.note
    closed(n,"tick endTick channel pitch velocity")
    int(n.tick,0,2147483647);int(n.endTick,1,2147483647);assert(n.tick<n.endTick,"BAD_REQUEST")
    int(n.channel,1,16);int(n.pitch,0,127);int(n.velocity,1,127)
   end
  end
 elseif op=="music_apply" then
  list(J,a.items,1,128)
  for _,item in ipairs(a.items) do
   closed(item,"partKey trackId start end events replace pluginId")
   if item.replace then
    local t=item.replace
    closed(t,"itemId takeId trackId hash")
    identifier(t.itemId);identifier(t.takeId);identifier(t.trackId)
    assert(type(t.hash)=="string" and #t.hash>0 and t.trackId==item.trackId,"BAD_REQUEST")
   end
   if item.pluginId then assert(not item.trackId and type(item.pluginId)=="string" and #item.pluginId>0,"BAD_REQUEST") end
   identifier(item.partKey)
   if item.trackId~=nil then identifier(item.trackId) end
   local first,last=q(J,item.start),q(J,item["end"])
   assert(first<last,"INVALID_RANGE")
   list(J,item.events,0,10000)
   for _,e in ipairs(item.events) do
    local pos=q(J,e.start)
    assert(pos>=first and pos<last,"INVALID_RANGE")
    if e.kind=="note" then
     closed(e,"kind start end pitch channel velocity");int(e.pitch,0,127);int(e.channel,1,16);int(e.velocity,1,127)
    elseif e.kind=="cc" then
     closed(e,"kind start pitch channel value");int(e.pitch,0,127);int(e.channel,1,16);int(e.value,0,127)
    elseif e.kind=="lyric" then closed(e,"kind start end text");assert(type(e.text)=="string" and #e.text>0,"BAD_REQUEST")
    else error("BAD_REQUEST") end
    if e.kind~="cc" then local finish=q(J,e["end"]);assert(finish>pos and finish<=last,"INVALID_RANGE") end
   end
  end
 end
end
