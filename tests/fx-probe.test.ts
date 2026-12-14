import test from 'node:test'
import {lua} from './host.ts'
test('probe distinguishes unconfirmed modes',()=>lua(String.raw`

 local probe=dofile('fx_probe.lua')
 assert(probe('native',false,false)=='unavailable')
 assert(probe('sws',true,false)=='dialog')
 assert(probe('native',true,true)=='native' and probe('sws',true,true)=='sws')
 dofile('fx.lua')(C)
 R.EnumInstalledFX=function()return false end
 assert(H.fx_catalog().capabilities.load=='unavailable')
`))
