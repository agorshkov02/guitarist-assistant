import test from 'node:test'
import {lua} from './host.ts'
test('REAPER catalog paths match only verified VST instances',()=>lua(String.raw`
 local match=dofile("identity.lua")
 local path=[[C:\Plugins\reaeq.dll]]
 assert(match(path,path.."<1919247729"))
 assert(match("Synth.vst3","Synth.vst3<714224766{4172747541564953416C617650726F63"))
 assert(match("synth","synth"))
 assert(not match(path,path.."2<123"))
 assert(not match(path,path.."<invalid"))
 assert(not match("Synth.vst3","Synth.vst3<123{ABC"))
 assert(not match("Other.dll",path.."<1919247729"))
`))
