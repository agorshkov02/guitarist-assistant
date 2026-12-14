import {LuaFactory} from 'wasmoon'
import {readFile,readdir} from 'node:fs/promises'
export async function lua(src:string){
 const factory=new LuaFactory()
 for(const f of await readdir('reaper'))if(f.endsWith('.lua'))await factory.mountFile(f,await readFile('reaper/'+f))
 const vm=await factory.createEngine()
 try{await vm.doString(`
 local J=dofile('json.lua')
 local R={GetPlayStateEx=function()return 0 end,GetAppVersion=function()return '7.86' end}
 local H={}
 local C={R=R,J=J,handlers=H,guard=function()return 1 end,track=function(_,id)return id end,
 loadModule=function(name)return dofile(name..'.lua') end,undo=function(_,_,fn)return fn()end}
 local function fails(code,fn,...)
  local ok,msg=pcall(fn,...)
  assert(not ok and tostring(msg):find(code,1,true),code..' expected, got '..tostring(msg))
 end
 `+src)}finally{vm.global.close()}
}
