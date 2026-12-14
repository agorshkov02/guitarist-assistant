import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {choose} from '../src/bridge.ts'
test('side by side setup preserves user configuration and edited Lua',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-install-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const home=join(dir,'GuitaristAssistant'),old=join(dir,'Scripts/GuitaristAssistant/old/bridge.lua')
 await mkdir(home);await mkdir(join(dir,'Scripts/GuitaristAssistant/old'),{recursive:true})
 const files=[join(home,'settings.json'),old,join(home,'map.json')]
 const contents=[JSON.stringify({resourcePath:dir,version:1}),'local mine=true','{}']
 for(const [i,f] of files.entries())await writeFile(f,contents[i])
 const run=()=>execFileSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-NonInteractive','-File',resolve('scripts/setup.ps1'),'-Update'],{cwd:dir,env:{...process.env,LOCALAPPDATA:dir},encoding:'utf8',stdio:'pipe'})
 assert.match(run(),/bridge.lua/)
 assert.throws(run)
 for(const [i,f] of files.entries())assert.equal(await readFile(f,'utf8'),contents[i])
 assert.throws(()=>choose([{version:2}]),/VERSION_MISMATCH/)
})
