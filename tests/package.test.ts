import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
test('unpack full and voice into fresh directory, load x64 native modules',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-zip-'))
 t.after(()=>rm(dir,{recursive:true,force:true,maxRetries:5}))
 for(const suffix of ['','-voice']){
  const file=resolve(process.env.GA_ARTIFACTS??'artifacts','guitarist-assistant'+suffix+'-win-x64.zip')
  assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),(await readFile(file+'.sha256','utf8')).trim().toLowerCase())
  const names=execFileSync('tar.exe',['-tf',file],{encoding:'utf8'}).replaceAll('\\','/')
  assert.doesNotMatch(names,/\.rpp$|\.onnx$|\.vst3$|\.env$|\.song\.json$|settings\.json$|node_modules\/(typescript|wasmoon|@types)\//im)
  if(suffix){
   assert.match(names,/voice\/public\/worklet.js/)
   assert.match(names,/LICENSE-sherpa/)
  }else{
   assert.doesNotMatch(names,/voice\/|sherpa-onnx/)
   for(const mod of ['bridge','raw','operations','settings','patch','music','projects','fx','transport','validate','sha256','json'])assert.ok(names.includes('reaper/'+mod+'.lua'))
   assert.match(names,/dist\/music\/drums.js/)
  }
  execFileSync('tar.exe',['-xf',file,'-C',dir])
 }
 execFileSync(join(dir,'node.exe'),['-e',"require('@napi-rs/canvas').createCanvas(1,1);if(!require('./voice/node_modules/sherpa-onnx-node').OfflineRecognizer)throw Error();import('./dist/server.js')"],{cwd:dir})
})
