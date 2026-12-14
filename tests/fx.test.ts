import test from 'node:test'
import {lua} from './host.ts'
test('duplicate names, normalized units and read-only envelopes',()=>lua(String.raw`

 R.TrackFX_GetCount=function()return 2 end
 R.TrackFX_GetFXGUID=function(_,i)return 'id'..i end
 R.TrackFX_GetFXName=function()return true,'ReaEQ' end
 R.TrackFX_GetEnabled=function()return true end
 R.TrackFX_GetNumParams=function()return 1 end
 R.TrackFX_GetParamName=function()return true,'Gain'end
 R.TrackFX_GetFormattedParamValue=function()return true,'0 dB'end
 R.TrackFX_GetParamNormalized=function()return 0.5 end
 R.GetFXEnvelope=function(_,_,_,create)assert(not create);return 1 end
 dofile('fx.lua')(C)
 fails('AMBIGUOUS_FX',H.fx_params,{})
 assert(H.fx_params({fxId='id1'}).items[1].automated)
 fails('UNIT_UNSUPPORTED',H.fx_edit,{ops={{kind='param',index=0,fxId='id0',unit='abc'}}})
`))
