import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
test('explicit device B only, mute and stale worklet cannot send',async()=>{
 const elements:any={},calls:string[]=[],nodes:any[]=[]
 let stopped=0
 const track={getSettings:()=>({deviceId:'B'}),stop:()=>stopped++,onended:()=>{}}
 const env={location:{hash:'#key'},history:{replaceState(){}},window:{addEventListener(){}},setInterval(){},
 document:{getElementById:(id:string)=>elements[id]??={value:'B'}},
 navigator:{mediaDevices:{getUserMedia:async({audio}:any)=>{
  assert.equal(audio.deviceId.exact,'B')
  return {getTracks:()=>[track],getAudioTracks:()=>[track]}
 }}},fetch:async(path:string)=>{calls.push(path);return {ok:true,text:async()=>'1'}},
 AudioContext:class{audioWorklet={addModule(){}};resume(){};close(){};createMediaStreamSource(){return {connect(){return {connect(){}}}}}},
 AudioWorkletNode:class{port={};constructor(){nodes.push(this)}}}
 await runInNewContext('(async()=>{'+await readFile('voice/public/audio.js','utf8')+'})()',env)
 assert.deepEqual(calls,['/claim'])
 await elements.enable.onclick()
 track.onended()
 assert.equal(stopped,1)
 await elements.enable.onclick()
 nodes[0].port.onmessage({data:{pcm:new Float32Array(2),end:10}})
 assert.ok(!calls.includes('/segment'))
 nodes[1].port.onmessage({data:{lost:true}})
 assert.equal(stopped,2)
})
