return function(C)
 local R,J=C.R,C.J
 local verifyRaw=C.loadModule("raw")
 local matches=C.loadModule("identity")
 local ownership="P_EXT:GuitaristAssistantBaseline"
 local function guid(obj,take)
  local get=take and R.GetSetMediaItemTakeInfo_String or R.GetSetMediaItemInfo_String
  return select(2,get(obj,"GUID","",false))
 end
 local function boundary(tick)
  local nearest=math.floor(tick+0.5)
  return math.abs(tick-nearest)<1e-7 and nearest or tick
 end
 local function events(take,range)
  local left,right
  if range then
   left=boundary(R.MIDI_GetPPQPosFromProjQN(take,range[1]))
   right=boundary(R.MIDI_GetPPQPosFromProjQN(take,range[2]))
  end
  local _,nn,nc,nt=R.MIDI_CountEvts(take)
  local out=J.array()
  local function add(t)
   t.qn=R.MIDI_GetProjQNFromPPQPos(take,t.tick)
   if t.endTick then t.endQN=R.MIDI_GetProjQNFromPPQPos(take,t.endTick) end
   if not range or (t.tick>=left and t.tick<right) then out[#out+1]=t end
  end
  for i=0,nn-1 do
   local _,sel,mute,pos,finish,ch,pitch,vel=R.MIDI_GetNote(take,i)
   add({kind="note",tick=pos,endTick=finish,channel=ch+1,pitch=pitch,velocity=vel,selected=sel,muted=mute,index=i})
  end
  for i=0,nc-1 do
   local _,sel,mute,pos,msg,ch,num,val=R.MIDI_GetCC(take,i)
   add({kind="cc",tick=pos,channel=ch+1,pitch=num,value=val,message=msg,selected=sel,muted=mute,index=i})
  end
  for i=0,nt-1 do
   local _,sel,mute,pos,kind,text=R.MIDI_GetTextSysexEvt(take,i)
   add({kind=kind==5 and "lyric" or "text",tick=pos,text=utf8.len(text) and text or nil,eventType=kind,selected=sel,muted=mute,index=i})
  end
  return out
 end
 C.loadModule("patch")(C,guid,events)
 local function read(a)
  local p=C.guard(a)
  local items=J.array()
  local wanted={}
  for _,id in ipairs(a.itemIds or {}) do wanted[id]=true end
  for i=0,R.CountMediaItems(p)-1 do
   local item=R.GetMediaItem(p,i)
   local id=guid(item)
   local trackId=R.GetTrackGUID(R.GetMediaItemTrack(item))
   if (not a.trackId or trackId==a.trackId) and (not a.itemIds or wanted[id]) then
    local take=R.GetActiveTake(item)
    if take and R.TakeIsMIDI(take) then
     local ev=events(take,a.rangeQN)
     local selected=R.IsMediaItemSelected(item)
     for _,e in ipairs(ev) do selected=selected or e.selected end
     if a.itemIds or selected or a.rangeQN and #ev>0 then
      local _,hash=R.MIDI_GetHash(take,false,"")
      local pos=R.GetMediaItemInfo_Value(item,"D_POSITION")
      local startTick=R.MIDI_GetPPQPosFromProjTime(take,pos)
      local endTick=R.MIDI_GetPPQPosFromProjTime(take,pos+R.GetMediaItemInfo_Value(item,"D_LENGTH"))
      if a.rangeQN then
       startTick=math.max(startTick,R.MIDI_GetPPQPosFromProjQN(take,a.rangeQN[1]))
       endTick=math.min(endTick,R.MIDI_GetPPQPosFromProjQN(take,a.rangeQN[2]))
      end
      local _,owned=R.GetSetMediaItemInfo_String(item,ownership,"",false)
      local external=R.GetMediaSourceFileName(R.GetMediaItemTake_Source(take),"")~=""
      items[#items+1]={ppq=R.MIDI_GetPPQPosFromProjQN(take,1)-R.MIDI_GetPPQPosFromProjQN(take,0),ownedHash=owned,external=external,startTick=boundary(startTick),endTick=boundary(endTick),trackId=trackId,itemId=id,takeId=guid(take,true),hash=hash,events=ev,takes=R.CountTakes(item)}
      wanted[id]=nil
     end
    end
   end
  end
  assert(not next(wanted),"ITEM_NOT_FOUND")
  return {items=items,revision=R.GetProjectStateChangeCount(p),ambiguous=#items>1}
 end
 C.handlers.music_read=read
 C.handlers.music_read_selection=read
 local function q(x) return x[1]/x[2] end
 local function integer(n)
  local v=math.floor(n+0.5)
  assert(math.abs(n-v)<0.0000001,"UNREPRESENTABLE_PPQ")
  return v
 end
 local function prepare(p,b,tracks,existing)
  local tr=b.trackId and C.track(p,b.trackId) or tracks[b.partKey]
  if not tr then
   local i=R.CountTracks(p)
   R.InsertTrackAtIndex(i,false)
   tr=R.GetTrack(p,i)
   if C.mark then C.mark(R.GetTrackGUID(tr)) end
   tracks[b.partKey]=tr
   R.GetSetMediaTrackInfo_String(tr,"P_NAME",b.partKey,true)
   if b.pluginId then
    local fx=R.TrackFX_AddByName(tr,b.pluginName,false,-1)
    assert(fx>=0 and matches(b.pluginId,select(2,R.TrackFX_GetNamedConfigParm(tr,fx,"fx_ident"))),"VERIFY_FAILED")
   end
  end
  local item=existing or assert(R.CreateNewMIDIItemInProj(tr,q(b.start),q(b["end"]),true),"CREATE_FAILED")
  if C.mark then C.mark(guid(item)) end
  if not existing then R.SetMediaItemInfo_Value(item,"B_LOOPSRC",0) end
  local take=assert(R.GetActiveTake(item))
  local pos=R.GetMediaItemInfo_Value(item,"D_POSITION")
  local finish=pos+R.GetMediaItemInfo_Value(item,"D_LENGTH")
  assert(math.abs(R.TimeMap2_timeToQN(p,pos)-q(b.start))<1e-9 and math.abs(R.TimeMap2_timeToQN(p,finish)-q(b["end"]))<1e-9,"VERIFY_FAILED")
  local ppq=integer(R.MIDI_GetPPQPosFromProjQN(take,1)-R.MIDI_GetPPQPosFromProjQN(take,0))
  local function tick(x)
   local n,d=x[1],x[2]
   while d~=0 do n,d=d,n%d end
   assert(x[2]>0 and ppq%(x[2]//n)==0,"UNREPRESENTABLE_PPQ")
   return integer(R.MIDI_GetPPQPosFromProjQN(take,q(x)))
  end
  tick(b.start); tick(b["end"])
  for _,e in ipairs(b.events) do
   e.tick=tick(e.start)
   if e["end"] then e.endTick=tick(e["end"]) end
  end
  local function insert()
   local inserted,err=pcall(function()
   if existing then
    local ok,nn,nc,nt=R.MIDI_CountEvts(take)
    assert(ok,"READ_FAILED")
    for i=nn-1,0,-1 do assert(R.MIDI_DeleteNote(take,i),"DELETE_FAILED") end
    for i=nc-1,0,-1 do assert(R.MIDI_DeleteCC(take,i),"DELETE_FAILED") end
    for i=nt-1,0,-1 do assert(R.MIDI_DeleteTextSysexEvt(take,i),"DELETE_FAILED") end
   end
   for _,e in ipairs(b.events) do
    local ok
    if e.kind=="note" then ok=R.MIDI_InsertNote(take,false,false,e.tick,e.endTick,e.channel-1,e.pitch,e.velocity,true)
    elseif e.kind=="cc" then ok=R.MIDI_InsertCC(take,false,false,e.tick,176,e.channel-1,e.pitch,e.value)
    elseif e.kind=="lyric" then ok=R.MIDI_InsertTextSysexEvt(take,false,false,e.tick,5,e.text) end
    assert(ok,"INSERT_FAILED")
   end
   end)
   R.MIDI_Sort(take)
   if not inserted then error(err) end
   local read,raw=R.MIDI_GetAllEvts(take,"")
   assert(read,"READ_FAILED")
   verifyRaw(raw,b.events)
   local function signature(e)
    return J.encode({kind=e.kind,tick=e.tick,endTick=e.kind=="note" and e.endTick or nil,pitch=e.pitch,channel=e.channel,velocity=e.velocity,value=e.value,text=e.text})
   end
   local counts={}
   for _,e in ipairs(b.events) do local k=signature(e); counts[k]=(counts[k] or 0)+1 end
   local actual=events(take)
   assert(#actual==#b.events,"VERIFY_FAILED")
   for _,e in ipairs(actual) do
    local k=signature(e)
    assert((counts[k] or 0)>0 and not e.muted,"VERIFY_FAILED")
    counts[k]=counts[k]-1
   end
   local _,hash=R.MIDI_GetHash(take,false,"")
   assert(hash and #hash>0 and R.GetSetMediaItemInfo_String(item,ownership,hash,true),"VERIFY_FAILED")
   return {partKey=b.partKey,trackId=R.GetTrackGUID(tr),itemId=guid(item),takeId=guid(take,true),hash=hash,ppq=ppq}
  end
  if existing then return function()return C.protectTake(take,insert)end end
  return insert
 end
 C.handlers.music_apply=function(a)
  local p=C.guard(a)
  assert(R.GetPlayStateEx(p)==0,"TRANSPORT_BUSY")
  local existing,seen={},{}
  for i,b in ipairs(a.items) do
   if b.replace then
    local t=b.replace
    assert(not seen[t.itemId],"DUPLICATE_ITEM");seen[t.itemId]=true
    local take=C.locate(p,t)
    local item=R.GetMediaItemTake_Item(take)
    assert(R.GetMediaItemTrack(item)==C.track(p,b.trackId),"STALE_SELECTION")
    assert(select(2,R.GetSetMediaItemInfo_String(item,ownership,"",false))==t.hash,"MANUAL_EDIT")
    existing[i]=item
   end
   if b.pluginId then
    for j=0,65535 do
     local ok,name,id=R.EnumInstalledFX(j)
     if not ok then break end
     if id==b.pluginId then assert(not b.pluginName,"AMBIGUOUS_FX");b.pluginName=name end
    end
    assert(b.pluginName,"FX_NOT_FOUND")
   end
   if b.trackId then C.track(p,b.trackId) end
   assert(q(b.start)>=0 and q(b["end"])>q(b.start),"INVALID_RANGE")
  end
  return C.undo(p,"Guitarist MIDI",function()
   local pending,items={},J.array()
   local tracks={}
   for i,b in ipairs(a.items) do pending[i]=prepare(p,b,tracks,existing[i]) end
   for i,insert in ipairs(pending) do items[i]=insert() end
   return {items=items,undoLabel="Guitarist MIDI"}
  end)
 end
 C.handlers.midi_audition=function(a)
  local p=C.guard(a)
  assert(not C.off and R.GetPlayStateEx(p)==0 and a.durationMs<=2000,"TRANSPORT_BUSY")
  local receivers=J.array()
  for i=0,R.CountTracks(p)-1 do
   local tr=R.GetTrack(p,i)
   local input=R.GetMediaTrackInfo_Value(tr,"I_RECINPUT")
   if R.GetMediaTrackInfo_Value(tr,"I_RECARM")==1 and input>=4096 then
    local device,channel=(input>>5)&127,input&31
    if (device==62 or device==63) and (channel==0 or channel==a.channel) then
     assert(device==62 and R.GetMediaTrackInfo_Value(tr,"I_RECMON")>0,"UNSAFE_ROUTE")
     receivers[#receivers+1]=R.GetTrackGUID(tr)
    end
   end
  end
  assert(#receivers>0 and J.encode(receivers)==J.encode(a.receivers),"UNSAFE_ROUTE")
  local untilTime=R.time_precise()+a.durationMs/1000
  C.changed=true
  C.off=function() R.StuffMIDIMessage(0,127+a.channel,a.pitch,0); C.off=nil end
  R.StuffMIDIMessage(0,143+a.channel,a.pitch,a.velocity)
  local function wait()
   if not C.off then return end
   if R.time_precise()>=untilTime or R.GetPlayState()~=0 then C.off() else R.defer(wait) end
  end
  R.defer(wait)
  return {status="started",route=a.route}
 end
end