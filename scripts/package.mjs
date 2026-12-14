import {execFileSync} from 'node:child_process'
import {copyFileSync,cpSync,readFileSync,mkdirSync,writeFileSync,readdirSync,existsSync,mkdtempSync,rmSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
if(process.version!=='v24.14.0'||process.arch!=='x64'||process.platform!=='win32')throw Error('Use Node 24.14.0 x64 matching LICENSE-node.txt')
const core=process.argv[2]==='core'
const out=resolve(process.env.GA_ARTIFACTS??'artifacts')
mkdirSync(out,{recursive:true})
const temp=mkdtempSync(join(tmpdir(),'ga-release-'))
const main=join(temp,'main')
function copy(dir,file,dest=file){
 const target=join(dir,dest)
 mkdirSync(dirname(target),{recursive:true})
 copyFileSync(file,target)
}
function deps(dir,prefix=''){
 const clean=join(temp,prefix?'voice-ci':'main-ci')
 for(const file of ['package.json','package-lock.json'])copy(clean,prefix+file,file)
 const npm=process.env.npm_execpath
 if(!npm)throw Error('Use npm run package:core or package:win')
 execFileSync(process.execPath,[npm,'ci','--ignore-scripts','--omit=dev','--no-audit','--no-fund'],{cwd:clean,stdio:'inherit'})
 const lock=JSON.parse(readFileSync(prefix+'package-lock.json')).packages
 const licenses=[]
 for(const [path,pkg] of Object.entries(lock)){
  if(!path||pkg.dev||!existsSync(join(clean,path)))continue
  if(core&&!/^node_modules\/(?:@modelcontextprotocol\/(core|server)|@opentelemetry\/api|zod)$/.test(path))continue
  licenses.push([path,pkg.version,pkg.license,pkg.integrity])
  cpSync(join(clean,path),join(dir,path),{recursive:true})
 }
 writeFileSync(join(dir,'dependencies.json'),JSON.stringify(licenses,null,2))
}
function archive(dir,kind){
 const zip=join(out,'guitarist-assistant'+kind+'-win-x64.zip')
 if(existsSync(zip)||existsSync(zip+'.sha256'))throw Error('Preserve previous archive before rebuilding: '+zip)
 execFileSync(join(process.env.SystemRoot,'System32','tar.exe'),['-a','-cf',zip,'-C',dir,...readdirSync(dir)])
 const digest=createHash('sha256').update(readFileSync(zip)).digest('hex')
 writeFileSync(zip+'.sha256',digest+'\n',{flag:'wx'})
 console.log(zip,digest)
}
try{
 const build=join(temp,'build')
 execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--outDir',build],{stdio:'inherit'})
 for(const f of ['setup.cmd','doctor.cmd','scripts/setup.ps1','scripts/bridge.config.json','settings.example.json','scripts/doctor.mjs','docs/windows.md','docs/release.md','reaper/LICENSE-json.txt'])copy(main,f)
 writeFileSync(join(main,'package.json'),JSON.stringify({name:'guitarist-assistant',version:'0.1.1',type:'module',edition:core?'core':'full'}))
 copy(main,process.execPath,'node.exe')
 copy(main,'scripts/LICENSE-node.txt','LICENSE-node.txt')
 const manifest=JSON.parse(readFileSync('scripts/bridge.config.json','utf8'))
 const modules=[...manifest.core]
 if(!core)for(const f of ['docs/contract.md','docs/fx-compatibility.md'])copy(main,f)
 if(!core)modules.push(...manifest.full)
 for(const m of modules)copy(main,'reaper/'+m+'.lua')
 if(core){
  const lua=join(main,'reaper/bridge.lua')
  writeFileSync(lua,readFileSync(lua,'utf8').replace('local coreOnly=false','local coreOnly=true'))
  for(const name of ['core','settings','bridge','protocol','doctor','operations','reaper/launch'])copy(main,join(build,name+'.js'),'dist/'+(name==='core'?'server':name)+'.js')
 }else cpSync(build,join(main,'dist'),{recursive:true})
 deps(main)
 archive(main,core?'-core':'')
 if(!core){
  const extra=join(temp,'extra')
  for(const f of ['voice.cmd','docs/voice-setup.md','voice/package.json','voice/public/index.html','voice/public/audio.js','voice/public/worklet.js'])copy(extra,f)
  for(const name of ['main','commands','client','recognize','auth'])copy(extra,'voice/src/'+name+'.ts')
  for(const name of ['LICENSE-sherpa.txt','LICENSE-onnxruntime.txt','ThirdPartyNotices-onnxruntime.txt'])copy(extra,'scripts/'+name,'voice/'+name)
  deps(join(extra,'voice'),'voice/')
  archive(extra,'-voice')
 }
}finally{rmSync(temp,{recursive:true,force:true,maxRetries:3})}
