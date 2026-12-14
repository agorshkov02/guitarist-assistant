import test from 'node:test'
import {lua} from './host.ts'
test('copy all before replacing original GUIDs',()=>lua(String.raw`

 local tracks={a={'A','B'},b={'C','D'}}
 local fail=true
 local wrong=false
 R.TrackFX_GetNamedConfigParm=function(t,i)return true,tracks[t][i+1]:sub(1,1) end
 R.TrackFX_GetNumParams=function()return 1 end
 R.TrackFX_GetParamNormalized=function(t,i)return wrong and t=="a" and 0 or 1 end
 R.TrackFX_GetCount=function(t)return #tracks[t]end
 R.TrackFX_GetFXGUID=function(t,i)return tracks[t][i+1]end
 R.TrackFX_GetFXName=function(t,i)return true,tracks[t][i+1]:sub(1,1)end
 R.TrackFX_GetEnabled=function()return true end
 R.TrackFX_CopyToTrack=function(src,i,dst,j)
  if fail and i==1 then return end
  table.insert(tracks[dst],j+1,tracks[src][i+1]..'2')
 end
 R.TrackFX_Delete=function(t,i)table.remove(tracks[t],i+1);return true end
 dofile('fx.lua')(C)
 local a={trackId='a',sourceTrackId='b',mode='replace',expected={'A','B'},sourceIds={'C','D'}}
 fails('VERIFY_FAILED',H.chain_apply,a)
 assert(tracks.a[1]=='A' and tracks.a[2]=='B')
 tracks.a={'A','B'};tracks.b={'C'};a.sourceIds={'C'};fail=false;a.mode='append'
 H.chain_apply(a);assert(table.concat(tracks.a)=='ABC2')
 tracks.a={'A','B'};a.mode='replace';wrong=true
 fails('VERIFY_FAILED',H.chain_apply,a)
 assert(tracks.a[1]=='A' and tracks.a[2]=='B')
 tracks.a={'A','B'};wrong=false
 H.chain_apply(a);assert(table.concat(tracks.a)=='C2')
`))
