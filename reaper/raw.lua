-- Compare actual channel messages and lyric bytes independently of MIDI_GetNote.
return function(raw,events)
 local expected={}
 local function count(tick,msg,delta)
  local key=string.pack("i8",tick)..msg
  expected[key]=(expected[key] or 0)+delta
 end
 for _,e in ipairs(events) do
  if e.kind=="note" then
   count(e.tick,string.char(143+e.channel,e.pitch,e.velocity),1)
   count(e.endTick,string.char(127+e.channel,e.pitch),1)
  elseif e.kind=="cc" then count(e.tick,string.char(175+e.channel,e.pitch,e.value),1)
  elseif e.kind=="lyric" then count(e.tick,string.char(255,5)..e.text,1) end
 end
 local tick,pos=0,1
 while pos<=#raw do
  local delta,flags,msg
  delta,flags,msg,pos=string.unpack("i4Bs4",raw,pos)
  tick=tick+delta
  local status=msg:byte(1)
  if status and not (pos>#raw and status>>4==11 and msg:byte(2)==123 and msg:byte(3)==0) then
   assert(flags&2==0,"VERIFY_FAILED")
   if status>>4==8 or status>>4==9 and msg:byte(3)==0 then msg=string.char(128+(status&15),msg:byte(2)) end
   count(tick,msg,-1)
  end
 end
 for _,n in pairs(expected) do assert(n==0,"VERIFY_FAILED") end
end
