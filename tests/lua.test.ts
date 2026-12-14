import test from 'node:test'
import {readFile,readdir} from 'node:fs/promises'
import {LuaFactory} from 'wasmoon'

for(const name of ['bridge','operations']){
 test('Lua 5.4 / '+name,async()=>{
  const factory=new LuaFactory()
  for(const file of await readdir('reaper')){
   if(file.endsWith('.lua'))await factory.mountFile('reaper/'+file,await readFile('reaper/'+file))
  }
  const script='tests/'+name+'.test.lua'
  await factory.mountFile(script,await readFile(script))
  const lua=await factory.createEngine()
  try{await lua.doFile(script)}finally{lua.global.close()}
 })
}
