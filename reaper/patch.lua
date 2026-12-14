return function(C,guid,events)
 local R,J=C.R,C.J
 local function locate(p,a)
  local item
  for i=0,R.CountMediaItems(p)-1 do
   local candidate=R.GetMediaItem(p,i)
   if guid(candidate)==a.itemId then item=candidate;break end
  end
  assert(item and R.CountTakes(item)==1,"STALE_SELECTION")
  local take=R.GetActiveTake(item)
  assert(take and guid(take,true)==a.takeId and R.TakeIsMIDI(take),"STALE_SELECTION")
  local _,hash=R.MIDI_GetHash(take,false,"")
  assert(hash==a.hash,"STALE_SELECTION")
  local source=R.GetMediaItemTake_Source(take)
  assert(R.GetMediaSourceFileName(source,"")=="" and R.GetMediaItemInfo_Value(item,"B_LOOPSRC")==0,"UNSAFE_SOURCE")
  assert(R.GetMediaItemTakeInfo_Value(take,"D_STARTOFFS")==0 and R.GetMediaItemTakeInfo_Value(take,"D_PLAYRATE")==1,"UNSAFE_SOURCE")
  local ok,chunk=R.GetItemStateChunk(item,"",false)
  assert(ok and #chunk<4000000,"UNSAFE_SOURCE")
  local pool=chunk:match("POOLEDEVTS%s+({[%x%-]+})")
  for i=0,R.CountMediaItems(p)-1 do
   local other=R.GetMediaItem(p,i)
   if other~=item then
    for j=0,R.CountTakes(other)-1 do
     assert(R.GetMediaItemTake_Source(R.GetTake(other,j))~=source,"SHARED_SOURCE")
    end
    if pool then
     local success,text=R.GetItemStateChunk(other,"",false)
     assert(success and #text<4000000 and not text:find(pool,1,true),"SHARED_SOURCE")
    end
   end
  end
  return take
 end
 C.locate=locate
 function C.protectTake(take,fn)
  local readable,before=R.MIDI_GetAllEvts(take,"")
  assert(readable,"READ_FAILED")
  local ok,result=pcall(fn)
  if ok then return result end
  assert(R.MIDI_SetAllEvts(take,before),"RESTORE_FAILED")
  local read,restored=R.MIDI_GetAllEvts(take,"")
  assert(read and restored==before,"RESTORE_FAILED")
  error(result)
 end
 C.handlers.music_patch=function(a)
  local p=C.guard(a)
  assert(R.GetPlayStateEx(p)==0,"TRANSPORT_BUSY")
  local take=locate(p,a)
  local pos=R.GetMediaItemInfo_Value(R.GetMediaItemTake_Item(take),"D_POSITION")
  local length=R.GetMediaItemInfo_Value(R.GetMediaItemTake_Item(take),"D_LENGTH")
  assert(a.startTick>=R.MIDI_GetPPQPosFromProjTime(take,pos)-1e-7 and a.endTick<=R.MIDI_GetPPQPosFromProjTime(take,pos+length)+1e-7,"OUT_OF_SELECTION")
  local removed,edited,added={},{},{}
  for _,op in ipairs(a.changes) do
   local n=op.note
   if n then assert(n.tick>=a.startTick and n.endTick<=a.endTick and n.tick<n.endTick,"OUT_OF_SELECTION") end
   if op.kind=="add" then added[#added+1]=n
   else
    assert(not edited[op.index],"DUPLICATE_EDIT")
    local ok,sel,muted,start,finish=R.MIDI_GetNote(take,op.index)
    assert(ok and sel and not muted and start>=a.startTick and finish<=a.endTick,"OUT_OF_SELECTION")
    edited[op.index]=op
    if op.kind=="remove" then removed[#removed+1]=op.index end
   end
  end
  local function signature(e)
   local t={}
   for k,v in pairs(e) do if k~="index" and k~="qn" and k~="endQN" then t[k]=v end end
   return J.encode(t)
  end
  local expected={}
  local function expect(e)
   local k=signature(e);expected[k]=(expected[k] or 0)+1
  end
  for _,e in ipairs(events(take)) do
   local op=e.kind=="note" and edited[e.index]
   if not op then expect(e)
   elseif op.note then for k,v in pairs(op.note) do e[k]=v end;expect(e) end
  end
  for _,n in ipairs(added) do
   expect({kind="note",tick=n.tick,endTick=n.endTick,pitch=n.pitch,velocity=n.velocity,channel=n.channel,selected=true,muted=false})
  end
  return C.undo(p,"Guitarist MIDI patch",function()
   if C.mark then C.mark(a.itemId) end
   return C.protectTake(take,function()
   local rawOk,raw=R.MIDI_GetAllEvts(take,"")
   assert(rawOk,"READ_FAILED")
   local function untouched(data)
    local tick,pos,out=0,1,{}
    while pos<=#data do
     local delta,flags,msg
     delta,flags,msg,pos=string.unpack("i4Bs4",data,pos)
     tick=tick+delta
     local status=(msg:byte(1) or 0)>>4
     if status~=8 and status~=9 then out[#out+1]=string.pack("i8Bs4",tick,flags,msg) end
    end
    return table.concat(out)
   end
   local ok,err=pcall(function()
   for index,op in pairs(edited) do
    local n=op.note
    if n then assert(R.MIDI_SetNote(take,index,true,false,n.tick,n.endTick,n.channel-1,n.pitch,n.velocity,true),"UPDATE_FAILED") end
   end
   table.sort(removed,function(x,y)return x>y end)
   for _,index in ipairs(removed) do assert(R.MIDI_DeleteNote(take,index),"DELETE_FAILED") end
   for _,n in ipairs(added) do assert(R.MIDI_InsertNote(take,true,false,n.tick,n.endTick,n.channel-1,n.pitch,n.velocity,true),"INSERT_FAILED") end
   end)
   R.MIDI_Sort(take)
   if not ok then error(err) end
   local read,after=R.MIDI_GetAllEvts(take,"")
   assert(read and untouched(raw)==untouched(after),"VERIFY_FAILED")
   for _,e in ipairs(events(take)) do
    local k=signature(e)
    assert((expected[k] or 0)>0,"VERIFY_FAILED")
    expected[k]=expected[k]-1
   end
   for _,v in pairs(expected) do assert(v==0,"VERIFY_FAILED") end
   local _,hash=R.MIDI_GetHash(take,false,"")
   return {itemId=a.itemId,takeId=a.takeId,hash=hash,undoLabel="Guitarist MIDI patch"}
   end)
  end)
 end
end