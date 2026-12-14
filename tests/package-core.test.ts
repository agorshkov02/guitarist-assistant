import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawn,execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
test('core zip runs standalone and rejects stale Lua',{timeout:30000},async t=>{
 const zip=resolve(process.env.GA_ARTIFACTS??'artifacts','guitarist-assistant-core-win-x64.zip')
 const bytes=await readFile(zip)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),(await readFile(zip+'.sha256','utf8')).trim().toLowerCase())
 const dir=await mkdtemp(join(tmpdir(),'Гитара тест-'))
 t.after(()=>rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200}))
 const tar=join(process.env.SystemRoot!,'System32','tar.exe')
 const names=execFileSync(tar,['-tf',zip],{encoding:'utf8'}).replaceAll('\\','/')
 assert.doesNotMatch(names,/voice\/|dist\/(music|fx|notation|song)\/|settings.json|\.env|secret\.txt|canvas\/|typescript\//)
 assert.match(names,/LICENSE-node.txt/)
 execFileSync(tar,['-xf',zip,'-C',dir])
 const child=spawn(join(dir,'node.exe'),[join(dir,'dist/server.js')],{cwd:tmpdir(),env:{...process.env,LOCALAPPDATA:dir},windowsHide:true})
 const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
 try{
  async function rpc(id:number,method:string,params:unknown){
   child.stdin.write(JSON.stringify({id,jsonrpc:'2.0',method,params})+'\n')
   return JSON.parse((await lines.next()).value!).result
  }
  await rpc(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'check',version:'1'}})
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
  assert.deepEqual((await rpc(2,'tools/list',{})).tools.map((x:any)=>x.name).sort(),['doctor','operation_status','project_read','reaper_ensure'])
  const {mkdir,writeFile}=await import('node:fs/promises')
  const home=join(dir,'GuitaristAssistant'),session='bridge-123'
  await mkdir(join(home,session),{recursive:true})
  await writeFile(join(home,'settings.json'),JSON.stringify({version:1,profile:'p',projectsRoot:dir,importRoot:dir,reaperExe:join(dir,'reaper.exe'),resourcePath:dir,readOnlyFxRoots:[]}))
  await writeFile(join(home,session,'heartbeat.json'),JSON.stringify({profile:'p',resourcePath:dir,session,time:Date.now(),version:0}))
  assert.match((await rpc(3,'tools/call',{name:'project_read',arguments:{}})).content[0].text,/VERSION_MISMATCH/)
 }finally{child.stdin.end();if(child.exitCode===null)await new Promise(r=>child.once('exit',r))}
})
