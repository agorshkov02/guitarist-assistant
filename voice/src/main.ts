import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {randomBytes,randomUUID} from 'node:crypto'
import {Worker} from 'node:worker_threads'
import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {client} from './client.ts'
import {access} from './auth.ts'
const origin='http://127.0.0.1:47863'
const token=()=>randomBytes(32).toString('hex')
const invite=token(),gate=access(invite,origin)
let session='',last=0
const api=client()
const worker=new Worker(new URL('./recognize.ts',import.meta.url))
const pending=new Map<string,{endedAt:number,generation:number}>()
worker.on('message',async({id,text})=>{
 const info=pending.get(id);pending.delete(id)
 if(info&&Date.now()-last<3000){
  const result=await api.handle({...info,id,text,final:true,intact:true})
  if(result==='rearm')shutdown()
  console.log(result)
 }
})
function disable(){pending.clear();api.disable()}
const server=createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'")
 try{
  if(req.headers.host!=='127.0.0.1:47863')throw Error()
  const path=req.url
  if(req.method==='GET'&&(path==='/'||path==='/audio.js'||path==='/worklet.js')){
   res.setHeader('Content-Type',path==='/'?'text/html; charset=utf-8':'text/javascript')
   res.end(await readFile(new URL('../public'+(path==='/'?'/index.html':path),import.meta.url)));return
  }
  if(req.method!=='POST'||req.headers.origin!==origin)throw Error()
  const key=req.headers.authorization
  if(path==='/claim'){session=gate.claim(req.headers.origin,key);last=Date.now();res.end(session);return}
  if(!session||!gate.valid(req.headers.origin,key))throw Error()
  if(path==='/ping'){last=Date.now();res.end();return}
  if(path==='/disable'){disable();res.end();return}
  if(path==='/enable'){res.end(String(await api.activate()));return}
  if(path!=='/segment'||pending.size>=2||Date.now()-last>3000)throw Error()
  const chunks:Buffer[]=[];let size=0
  for await(const chunk of req){size+=chunk.length;if(size>256000)throw Error();chunks.push(chunk)}
  if(!session||session!==key||pending.size>=2||Date.now()-last>3000||!size||size%4||size!==Number(req.headers['content-length']))throw Error()
  const id=randomUUID(),endedAt=Number(req.headers.end),generation=Number(req.headers.generation)
  if(!Number.isSafeInteger(endedAt)||!Number.isSafeInteger(generation))throw Error()
  pending.set(id,{endedAt,generation})
  worker.postMessage({id,samples:new Float32Array(Uint8Array.from(Buffer.concat(chunks)).buffer)})
  res.end()
 }catch{res.writeHead(403);res.end()}
})
let checking=false,closed=false
function shutdown(){
 if(closed)return
 closed=true
 gate.close();session='';disable()
 clearInterval(bindingTimer);clearInterval(pageTimer)
 server.close();server.closeAllConnections()
 api.close();void worker.terminate()
}
const bindingTimer=setInterval(async()=>{
 if(!session||checking)return
 checking=true
 try{if(!await api.checkBinding())shutdown()}finally{checking=false}
},1000)
const opened=Date.now()
const pageTimer=setInterval(()=>{
 if(session?Date.now()-last>3000:Date.now()-opened>60000)shutdown()
},500)
server.on('error',()=>{api.close();void worker.terminate();process.exitCode=1;process.exit(1)})
server.listen(47863,'127.0.0.1',()=>{
 const edge=join(process.env['ProgramFiles(x86)']!,'Microsoft','Edge','Application','msedge.exe')
 const browser=spawn(edge,['--app='+origin+'/#'+invite],{windowsHide:true,stdio:'ignore'})
 browser.on('error',shutdown)
 browser.unref()
})