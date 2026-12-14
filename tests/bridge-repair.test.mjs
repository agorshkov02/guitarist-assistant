import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,existsSync,unlinkSync,rmSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'

test('bridge repair uses the saved profile and never replaces files', () => {
 const dir=mkdtempSync(join(tmpdir(),'ga-repair-'))
 try {
  const home=join(dir,'GuitaristAssistant'),resource=join(dir,'Ресурсы REAPER')
  mkdirSync(home);mkdirSync(resource)
  const settings=join(home,'settings.json')
  const config=JSON.stringify({version:1,profile:'main',resourcePath:resource})
  writeFileSync(settings,config)
  const run=mode=>execFileSync('powershell.exe',['-NoProfile','-ExecutionPolicy','RemoteSigned','-NonInteractive','-File',resolve('scripts/setup.ps1'),mode],{
   cwd:dir,env:{...process.env,LOCALAPPDATA:dir},encoding:'utf8',stdio:'pipe'
  })
  assert.throws(()=>run('-Check'))
  assert.equal(existsSync(join(resource,'Scripts')),false)
  assert.match(run('-Repair'),/bridge.lua/)
  const version=JSON.parse(readFileSync('package.json','utf8')).version+'-v3-full'
  const target=join(resource,'Scripts','GuitaristAssistant',version)
  const toml=join(home,'guitarist-'+version+'.toml')
  const module=join(target,'music.lua'),bridge=join(target,'bridge.lua')
  assert.match(readFileSync(toml,'utf8'),/mcp_servers\.guitarist/)
  assert.equal(readdirSync(target).includes('fx_probe.lua'),false)
  assert.match(run('-Check'),/OK/)
  unlinkSync(module);unlinkSync(toml)
  assert.throws(()=>run('-Check'))
  assert.ok(!existsSync(module)&&!existsSync(toml))
  run('-Repair');run('-Repair')
  assert.equal(readFileSync(module,'utf8'),readFileSync('reaper/music.lua','utf8'))
  writeFileSync(toml,'# personal')
  writeFileSync(bridge,'-- user edits')
  unlinkSync(module)
  assert.throws(()=>run('-Repair'))
  assert.equal(existsSync(module),false)
  assert.equal(readFileSync(bridge,'utf8'),'-- user edits')
  assert.equal(readFileSync(toml,'utf8'),'# personal')
  assert.equal(readFileSync(settings,'utf8'),config)
 } finally {rmSync(dir,{recursive:true,force:true,maxRetries:3})}
})
