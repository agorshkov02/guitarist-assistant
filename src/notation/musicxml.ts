import {XMLParser,XMLValidator} from 'fast-xml-parser'
import {add,normalize,typeGuard} from './xml-time.ts'
import type {Q} from '../music/score.ts'
import {soundingPitch} from './transcribe.ts'
type Node=Record<string,any>
const child=(nodes:Node[],key:string):Node[]=>nodes.find(x=>key in x)?.[key]??[]
const value=(nodes:Node[],key:string)=>child(nodes,key)[0]?.['#text']
export function readMusicXml(xml:string){
 if(xml.length>8000000)throw Error("XML_LIMIT")
 if(/<!ENTITY|<!DOCTYPE|<midi-instrument[^>]*>\s*<!/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('INVALID_XML')
 const parser=new XMLParser({preserveOrder:true,ignoreAttributes:false,processEntities:false,parseTagValue:false})
 const score=child(parser.parse(xml),'score-partwise')
 const parts=score.filter(n=>n.part).map(part=>{
  let divisions=1,transpose=0,activeEnding=0,fifths=0,clef=""
  const bars=part.part.filter((m:Node)=>m.measure).map((m:Node,index:number)=>{
   if(index>=512)throw Error('XML_LIMIT')
   let ending=activeEnding
   let chordVoice:string|undefined
   let at:Q=[0,1],last:Q=[0,1],forward=false,backward=false
   const events=[]
   for(const n of m.measure){
    if(n.attributes){
     divisions=typeGuard(Number(value(n.attributes,'divisions')??divisions))
     fifths=Number(value(child(n.attributes,'key'),'fifths')??fifths)
     clef=String(value(child(n.attributes,'clef'),'sign')??clef)
     const tr=child(n.attributes,'transpose')
     if(tr.length)transpose=Number(value(tr,'chromatic')??0)+12*Number(value(tr,'octave-change')??0)
    }
    if(n.barline){
     const r=n.barline.find((x:Node)=>x.repeat)?.[':@']?.['@_direction']
     forward ||= r==='forward'; backward ||= r==='backward'
     const attrs=n.barline.find((x:Node)=>x.ending)?.[':@']
     if(attrs){
      const number=Number(attrs['@_number'])
      if(number!==1&&number!==2)throw Error('ENDING_REQUIRES_REVIEW')
      if(attrs['@_type']==='start')ending=activeEnding=number
      else if(activeEnding===number)activeEnding=0
      else throw Error('ENDING_REQUIRES_REVIEW')
     }
     const times=n.barline.find((x:Node)=>x.repeat)?.[':@']?.['@_times']
     if(times&&times!=='2')throw Error('REPEAT_REQUIRES_REVIEW')
    }
    const body=n.note??n.backup??n.forward
    if(!body)continue
    const len=normalize([typeGuard(Number(value(body,'duration'))),divisions])
    if(n.backup||n.forward)chordVoice=undefined
    if(n.backup){at=add(at,[-len[0],len[1]]);if(at[0]<0)throw Error('INVALID_BACKUP');continue}
    if(n.forward){at=add(at,len);continue}
    const chord=body.some((x:Node)=>x.chord)
    const voice=String(value(body,'voice')??1)
    if(chord&&chordVoice!==voice)throw Error('INVALID_CHORD')
    if(!chord)last=at
    chordVoice=body.some((x:Node)=>x.rest)?undefined:voice
    const pitch=child(body,'pitch')
    const step:Record<string,number>={C:0,D:2,E:4,F:5,G:7,A:9,B:11}
    const written=pitch.length?12*(Number(value(pitch,'octave'))+1)+step[value(pitch,'step')]+Number(value(pitch,'alter')??0):null
    const rest=body.some((x:Node)=>x.rest)
    if(written===null&&!rest)throw Error('UNKNOWN_DRUM_SYMBOL')
    const ties=body.filter((x:Node)=>x.tie).map((x:Node)=>x[':@']['@_type'])
    const tie=ties.length===2?'continue':ties[0]
    events.push({written,transpose,tie,bar:index+1,at:last,len,voice:String(value(body,'voice')??1),pitch:written===null?null:soundingPitch(written,transpose),rest})
    if(!chord)at=add(at,len)
   }
   return {index:index+1,ending,fifths,clef,events,forward,backward}
  })
  return {key:part[':@']?.['@_id'],bars}
 })
 if(!parts.length)throw Error('INVALID_XML')
 return parts
}