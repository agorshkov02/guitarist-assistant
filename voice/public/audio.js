const $=id=>document.getElementById(id)
let epoch=0
let key=location.hash.slice(1),stream,ctx,generation
history.replaceState(null,'','/')
async function post(path,body,headers={}){
 const r=await fetch('/'+path,{method:'POST',body,headers:{Authorization:key,...headers}})
 if(!r.ok)throw Error('Отключено. Перезапустите голосовой клиент.')
 return r.text()
}
key=await post('claim')
function release(){
 epoch++
 generation=null
 stream?.getTracks().forEach(t=>t.stop())
 stream=null
 ctx?.close();ctx=null
 $('level').value=0
 $('state').textContent='Выключено'
}
function stop(){release();post('disable').catch(()=>{})}
const timer=setInterval(()=>post('ping').catch(()=>{clearInterval(timer);release();$('state').textContent='Соединение потеряно'}),900)
$('list').onclick=async()=>{
 const probe=await navigator.mediaDevices.getUserMedia({audio:true})
 probe.getTracks().forEach(t=>t.stop())
 const inputs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'&&!['default','communications',''].includes(d.deviceId))
 $('device').replaceChildren(...inputs.map(d=>new Option(d.label,d.deviceId)))
 $('enable').disabled=!inputs.length
}
$('enable').onclick=async()=>{
 release()
 const run=epoch
 try{
  await post('disable')
  const deviceId=$('device').value
  if(run!==epoch)return
  const acquired=await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:deviceId},channelCount:1}})
  if(run!==epoch){acquired.getTracks().forEach(t=>t.stop());return}
  stream=acquired
  const track=stream.getAudioTracks()[0]
  if(track.getSettings().deviceId!==deviceId)throw Error('Неверный вход')
  track.onended=track.onmute=()=>{if(run===epoch)stop()}
  ctx=new AudioContext()
  await ctx.audioWorklet.addModule('/worklet.js')
  if(run!==epoch)return
  await ctx.resume()
  if(run!==epoch)return
  const active=await post('enable')
  if(run!==epoch)return
  generation=active
  const node=new AudioWorkletNode(ctx,'capture')
  node.port.onmessage=({data})=>{
   if(run!==epoch)return
   if(data.lost){stop();return}
   if(data.pcm&&generation)post('segment',data.pcm,{generation,end:String(Math.round(data.end))}).catch(()=>{if(run===epoch)stop()})
   if(data.level!==undefined)$('level').value=data.level
  }
  ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination)
  $('state').textContent='Слушаю'
 }catch(e){if(run!==epoch)return;stop();$('state').textContent=e.message}
}
$('disable').onclick=stop
$('device').onchange=stop
window.addEventListener('pagehide',stop)