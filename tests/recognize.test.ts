import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
for(const sampleRate of [44100,48000])test('intact mono frames only at '+sampleRate,()=>{
 const packets:any[]=[]
 let node:any
 runInNewContext(readFileSync('voice/public/worklet.js','utf8'),{sampleRate,AudioWorkletProcessor:class{port={postMessage:(m:any)=>packets.push(m)}},registerProcessor:(_:string,C:any)=>node=new C()})
 const feed=(seconds:number,x=0)=>node.process([[new Float32Array(sampleRate*seconds).fill(x)]])
 feed(1,0.2);feed(0.4)
 assert.equal(packets.find(m=>m.pcm).pcm.length,22400)
 feed(4.1,0.2);feed(0.4)
 feed(0.4,0.2);node.process([]);feed(0.4,0.2);feed(0.4)
 assert.equal(packets.filter(m=>m.pcm).length,1)
 assert.ok(packets.some(m=>m.lost))
})
