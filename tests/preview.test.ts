import test from 'node:test'
import assert from 'node:assert/strict'
import {Previews} from '../src/music/preview.ts'
test('preview is immutable, bound, single use and expires',()=>{
 const p=new Previews<{x:number}>(),data={x:1}
 const {previewId}=p.create(data,'s',0)
 data.x=2
 assert.equal(p.consume(previewId,'s',1).x,1)
 assert.throws(()=>p.consume(previewId,'s',2))
 assert.throws(()=>p.consume(p.create(data,'s',0).previewId,'s',600000))
 assert.throws(()=>p.consume(p.create(data,'s').previewId,'t'))
})
import {planTiming} from '../src/music/check.ts'
test('outside packet has issues and no authorization',()=>{
 const plan=planTiming({meter:[4,4],bpm:90,bars:1,parts:[{key:'bass',name:'bass',events:[{bar:1,voice:'v',at:[3,1],len:[2,1],velocity:90,pitch:45,channel:1}]}]})
 assert.equal(plan.issues[0].code,'OUT_OF_RANGE')
 assert.equal('previewId' in plan,false)
})
