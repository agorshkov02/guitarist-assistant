import test from 'node:test'
import assert from 'node:assert/strict'
import {select,patchPlan} from '../src/music/selection.ts'
test('selection is bound to revision and full interval',()=>{
 const s=select('p',{revision:4,items:[{itemId:'i',takeId:'t',takes:1,hash:'h',startTick:10,endTick:20,events:[{kind:'note',selected:true,tick:11,endTick:19,index:1}]}]})
 if(!('selectionId' in s))throw Error()
 const id=s.selectionId
 assert.throws(()=>patchPlan(id,[{kind:'remove',index:0}],'p',4))
 assert.throws(()=>patchPlan(id,[{kind:'remove',index:1}],'p',5))
 assert.throws(()=>patchPlan(id,[{kind:'add',note:{tick:15,endTick:21,velocity:90,pitch:60,channel:1}}],'p',4))
 assert.equal(patchPlan(id,[{kind:'remove',index:1}],'p',4).itemId,'i')
})
import {lua} from './host.ts'
test('failed edit restores only the original take and verifies bytes',()=>lua(`
 local raw="CC+SysEx"
 R.MIDI_GetAllEvts=function()return true,raw end
 R.MIDI_SetAllEvts=function(t,x)assert(t=="take");raw=x;return true end
 dofile("patch.lua")(C)
 fails("INSERT_FAILED",C.protectTake,"take",function()raw="bad";error("INSERT_FAILED")end)
 assert(raw=="CC+SysEx")
`))

test('shared source and multiple takes blocked before mutation',()=>lua(`
 R.CountMediaItems=function()return 2 end
 R.GetMediaItem=function(_,i)return i+1 end
 R.CountTakes=function()return 1 end
 R.GetTake=function()return 3 end
 R.GetActiveTake=R.GetTake
 R.TakeIsMIDI=function()return true end
 R.MIDI_GetHash=function()return true,"h" end
 R.GetMediaItemTake_Source=function()return 4 end
 R.GetMediaSourceFileName=function()return "" end
 R.GetMediaItemInfo_Value=function()return 0 end
 R.GetMediaItemTakeInfo_Value=function(_,k)return k=="D_PLAYRATE" and 1 or 0 end
 R.GetItemStateChunk=function()return true,"" end
 dofile("patch.lua")(C,tostring)
 local a={itemId="1",takeId="3",hash="h"}
 fails("SHARED_SOURCE",C.locate,1,a)
 R.CountTakes=function()return 2 end
 fails("STALE_SELECTION",C.locate,1,a)
`))
