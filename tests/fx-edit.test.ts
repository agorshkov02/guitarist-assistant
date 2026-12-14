import test from 'node:test'
import {lua} from './host.ts'
test('edit second instance and protect automation',()=>lua(String.raw`

 local values={0.1,0.2}
 R.TrackFX_GetCount=function()return 2 end
 R.TrackFX_GetFXGUID=function(_,i)return 'id'..i end
 R.TrackFX_GetFXName=function()return true,'ReaEQ' end
 R.TrackFX_GetEnabled=function()return true end
 R.TrackFX_GetNumParams=function()return 1 end
 R.TrackFX_GetParamNormalized=function(_,i)return values[i+1]end
 R.TrackFX_SetParamNormalized=function(_,i,_,v)values[i+1]=v;return true end
 R.GetFXEnvelope=function(_,i)return i==0 and 1 or nil end
 R.EnumInstalledFX=function()return false end
 dofile('fx.lua')(C)
 local op={kind='param',fxId='id1',index=0,value=0.35}
 H.fx_edit({ops={op}})
 assert(values[1]==0.1 and values[2]==0.35)
 op.fxId='id0'
 fails('AUTOMATION_PRESENT',H.fx_edit,{ops={op}})
 fails('FX_NOT_FOUND',H.fx_edit,{ops={{kind='add',pluginId='bad'}}})
`))
