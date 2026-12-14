import test from 'node:test'
import {lua} from './host.ts'
test('raw MIDI verifies channels, both ends, CC and lyric',()=>lua(String.raw`

 local function event(delta,...)
  return string.pack("i4Bs4",delta,0,string.char(...))
 end
 local raw,notes="",{}
 for _,channel in ipairs({1,10,16}) do
  raw=raw..event(0,143+channel,60,90)
  table.insert(notes,{kind="note",channel=channel,pitch=60,velocity=90,tick=0,endTick=960})
 end
 raw=raw..event(0,176,64,127)..event(0,255,5,string.byte("ла",1,-1))
 table.insert(notes,{kind="cc",tick=0,channel=1,pitch=64,value=127})
 table.insert(notes,{kind="lyric",tick=0,text="ла"})
 for _,ch in ipairs({1,10,16}) do raw=raw..event(ch==1 and 960 or 0,127+ch,60,0) end
 local verify=dofile("raw.lua")
 verify(raw,notes)
 notes[2].endTick=961
 fails("VERIFY_FAILED",verify,raw,notes)
`))
