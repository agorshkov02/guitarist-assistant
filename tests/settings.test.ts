import test from 'node:test'
import {lua} from './host.ts'
test('track readback and nonempty project guard',()=>lua(String.raw`

 local v={D_VOL=1,D_PAN=0,B_MUTE=0,I_SOLO=0}
 R.GetMediaTrackInfo_Value=function(_,k)return v[k]end
 R.SetMediaTrackInfo_Value=function(_,k,x)v[k]=x end
 R.CountTracks=function()return 1 end
 dofile("settings.lua")(C)
 fails("PROJECT_NOT_EMPTY",H.project_init,{})
 local result=H.track_set({trackId="t",db=-6,pan=-0.25})
 assert(result.after.pan==-0.25 and math.abs(result.after.volume-10^(-6/20))<1e-6)
`))

import {quarterBpm} from '../src/music/settings.ts'
import assert from 'node:assert/strict'
import {planTiming} from '../src/music/check.ts'
test('6/8 tempo and a pickup before full bar',()=>{
 assert.equal(quarterBpm(90,[3,2]),135)
 const {positions}=planTiming({meter:[6,8],pickup:[1,1],bars:1,bpm:135,parts:[{name:'a',key:'a',events:[]}]})
 assert.deepEqual(positions[0].end,[4,1])
})
test('REAPER 7.86 measure number maps to zero-based index at and inside bars',()=>lua(String.raw`
 R.TimeMap_QNToMeasures=function(_,q) return 1+math.floor(q/4),q-q%4,q-q%4+4 end
 R.TimeMap_GetMeasureInfo=function(_,i) return i*2,i*4,i*4+4,4,4,120 end
 R.CountTempoTimeSigMarkers=function() return 0 end
 dofile("settings.lua")(C)
 for _,q in ipairs({0,1,4,7}) do
  local bars=H.project_map({startQN=q,bars=2}).bars
  assert(bars[1].startQN==q-q%4 and bars[2].endQN==q-q%4+8)
 end
`))
