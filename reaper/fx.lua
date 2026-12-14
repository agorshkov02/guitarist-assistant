return function(C)
 local R,J=C.R,C.J
 local matches=C.loadModule("identity")
 local capabilities={load="unavailable",save="unavailable",hostVersion=R.GetAppVersion()}
 local function catalog()
  local items=J.array()
  for i=0,65535 do
   local ok,name,ident=R.EnumInstalledFX(i)
   if not ok then break end
   items[#items+1]={name=name,pluginId=ident}
  end
  return {items=items,capabilities=capabilities}
 end
 C.handlers.fx_catalog=catalog
 local function list(tr)
  local items=J.array()
  for i=0,R.TrackFX_GetCount(tr)-1 do
   local _,name=R.TrackFX_GetFXName(tr,i,"")
   items[#items+1]={fxId=R.TrackFX_GetFXGUID(tr,i),name=name,enabled=R.TrackFX_GetEnabled(tr,i)}
  end
  return {items=items,capabilities=capabilities}
 end
 local function find(tr,id)
  assert(id or R.TrackFX_GetCount(tr)<2,"AMBIGUOUS_FX")
  for i=0,R.TrackFX_GetCount(tr)-1 do if R.TrackFX_GetFXGUID(tr,i)==id then return i end end
  error("FX_NOT_FOUND")
 end
 C.handlers.fx_list=function(a) return list(C.track(C.guard(a),a.trackId)) end
 C.handlers.fx_params=function(a)
  local tr=C.track(C.guard(a),a.trackId)
  local fx=find(tr,a.fxId)
  local items=J.array()
  for i=0,R.TrackFX_GetNumParams(tr,fx)-1 do
   local _,name=R.TrackFX_GetParamName(tr,fx,i,"")
   local _,formatted=R.TrackFX_GetFormattedParamValue(tr,fx,i,"")
   items[#items+1]={name=name,index=i,automated=not not R.GetFXEnvelope(tr,fx,i,false),value=R.TrackFX_GetParamNormalized(tr,fx,i),formatted=formatted}
  end
  return {items=items,capabilities=capabilities}
 end
 C.handlers.fx_presets=function(a)
  local tr=C.track(C.guard(a),a.trackId)
  local ok,name=R.TrackFX_GetPreset(tr,find(tr,a.fxId),"")
  return {items=J.array(ok and {name} or {}),currentOnly=true,capabilities=capabilities}
 end
 C.handlers.chain_apply=function(a)
  local p=C.guard(a)
  assert(R.GetPlayStateEx(p)==0,"TRANSPORT_BUSY")
  local src,tr=C.track(p,a.sourceTrackId),C.track(p,a.trackId)
  assert(src~=tr and #a.sourceIds>0,"INVALID_SOURCE")
  local function check(t,ids)
   assert(R.TrackFX_GetCount(t)==#ids,"STALE_CHAIN")
   for i,id in ipairs(ids) do assert(R.TrackFX_GetFXGUID(t,i-1)==id,"STALE_CHAIN") end
  end
  check(src,a.sourceIds);check(tr,a.expected)
  local before,source=list(tr),list(src)
  return C.undo(p,"Guitarist FX copy",function()
   local copied={}
   local success,err=pcall(function()
   for i,entry in ipairs(source.items) do
    local dest=#a.expected+i-1
    R.TrackFX_CopyToTrack(src,i-1,tr,dest,false)
    assert(R.TrackFX_GetCount(tr)==dest+1,"VERIFY_FAILED")
    local newId=R.TrackFX_GetFXGUID(tr,dest)
    assert(newId and newId~=entry.fxId,"VERIFY_FAILED")
    for _,old in ipairs(a.expected) do assert(newId~=old,"VERIFY_FAILED") end
    copied[i]=newId
    local result=list(tr).items[dest+1]
    assert(result.fxId~=entry.fxId and result.name==entry.name and result.enabled==entry.enabled,"VERIFY_FAILED")
    local ok,id=R.TrackFX_GetNamedConfigParm(src,i-1,"fx_ident")
    local ok2,actual=R.TrackFX_GetNamedConfigParm(tr,dest,"fx_ident")
    assert(ok and ok2 and id~="" and id==actual,"VERIFY_FAILED")
    local n=R.TrackFX_GetNumParams(src,i-1)
    assert(R.TrackFX_GetNumParams(tr,dest)==n,"VERIFY_FAILED")
    for k=0,n-1 do
     assert(math.abs(R.TrackFX_GetParamNormalized(src,i-1,k)-R.TrackFX_GetParamNormalized(tr,dest,k))<1e-6,"VERIFY_FAILED")
    end
   end
   check(src,a.sourceIds)
   end)
   if not success then
    for i=#copied,1,-1 do
     local index=#a.expected+i-1
     assert(R.TrackFX_GetFXGUID(tr,index)==copied[i] and R.TrackFX_Delete(tr,index),"CLEANUP_FAILED")
    end
    check(tr,a.expected)
    error(err)
   end
   if a.mode=="replace" then
    for i=#a.expected,1,-1 do
     assert(R.TrackFX_GetFXGUID(tr,i-1)==a.expected[i] and R.TrackFX_Delete(tr,i-1),"VERIFY_FAILED")
    end
    check(tr,copied)
   end
   return {before=before,after=list(tr),undoLabel="Guitarist FX copy"}
  end)
 end
 C.handlers.fx_edit=function(a)
  local p=C.guard(a)
  assert(R.GetPlayStateEx(p)==0,"TRANSPORT_BUSY")
  local tr=C.track(p,a.trackId)
  local before=list(tr)
  for _,op in ipairs(a.ops) do
   if op.kind=="add" then
    for _,plugin in ipairs(catalog().items) do
     if plugin.pluginId==op.pluginId then assert(not op.name,"AMBIGUOUS_FX"); op.name=plugin.name end
    end
    assert(op.name,"FX_NOT_FOUND")
   else
    local fx=find(tr,op.fxId)
    assert(not op.unit or op.unit=="normalized","UNIT_UNSUPPORTED")
    if op.kind=="move" then assert(op.to<#before.items,"BAD_INDEX")
    elseif op.kind=="remove" or op.kind=="preset" then assert(#a.ops==1,"SEPARATE_EDIT_REQUIRED")
    elseif op.kind=="param" or op.kind=="envelope" then
     assert(op.index<R.TrackFX_GetNumParams(tr,fx),"BAD_PARAM")
     assert(not R.GetFXEnvelope(tr,fx,op.index,false),"AUTOMATION_PRESENT")
    else assert(op.kind=="enable","BAD_REQUEST") end
   end
  end
  return C.undo(p,"Guitarist FX",function()
   for _,op in ipairs(a.ops) do
    if op.kind=="add" then
     local idx=R.TrackFX_AddByName(tr,op.name,false,-1)
     assert(idx>=0,"ADD_FAILED")
     local _,ident=R.TrackFX_GetNamedConfigParm(tr,idx,"fx_ident")
     assert(matches(op.pluginId,ident),"VERIFY_FAILED")
    else
     local fx=find(tr,op.fxId)
     if op.kind=="remove" then
      assert(R.TrackFX_Delete(tr,fx) and R.TrackFX_GetCount(tr)==#before.items-1,"VERIFY_FAILED")
      for _,v in ipairs(list(tr).items) do assert(v.fxId~=op.fxId,"VERIFY_FAILED") end
     elseif op.kind=="move" then
      R.TrackFX_CopyToTrack(tr,fx,tr,op.to,true)
      assert(find(tr,op.fxId)==op.to,"VERIFY_FAILED")
     elseif op.kind=="preset" then
      assert(R.TrackFX_SetPreset(tr,fx,op.name),"PRESET_UNAVAILABLE")
      local ok,name=R.TrackFX_GetPreset(tr,fx,"")
      assert(ok and name==op.name,"VERIFY_FAILED")
     elseif op.kind=="envelope" then
      assert(not R.GetFXEnvelope(tr,fx,op.index,false),"AUTOMATION_PRESENT")
      local env=assert(R.GetFXEnvelope(tr,fx,op.index,true),"ENVELOPE_UNAVAILABLE")
      assert(R.CountEnvelopePoints(env)==0,"AUTOMATION_PRESENT")
      assert(R.InsertEnvelopePoint(env,op.time,op.value,0,0,false,false),"SET_FAILED")
      local ok,time,value=R.GetEnvelopePoint(env,0)
      assert(ok and math.abs(time-op.time)<1e-6 and math.abs(value-op.value)<1e-6,"VERIFY_FAILED")
     elseif op.kind=="param" then
      assert(R.TrackFX_SetParamNormalized(tr,fx,op.index,op.value),"SET_FAILED")
      assert(math.abs(R.TrackFX_GetParamNormalized(tr,fx,op.index)-op.value)<1e-6,"VERIFY_FAILED")
     else
      R.TrackFX_SetEnabled(tr,fx,op.enabled)
      assert(R.TrackFX_GetEnabled(tr,fx)==op.enabled,"VERIFY_FAILED")
     end
    end
   end
   return {before=before,after=list(tr),undoLabel="Guitarist FX"}
  end)
 end
end