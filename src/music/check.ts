import {Score,type Q,type Issue} from './score.ts'
import {add,mul,cmp,normalize} from './grid.ts'
import type {packet} from '../protocol.ts'
import type {z} from 'zod'
export function planTiming(input:Score,origin:Q=[0,1]){
 const issues:Issue[]=[],positions:z.infer<typeof packet>[]=[]
 const parsed=Score.safeParse(input)
 if(!parsed.success)return {positions,issues:[{code:'BAD_SCORE'}]}
 origin=normalize(origin)
 const s=parsed.data,barLen=normalize([4*s.meter[0],s.meter[1]]),pickup:Q=s.pickup??[0,1]
 if(s.pickup&&(pickup[0]<=0||cmp(pickup,barLen)>=0))issues.push({code:'INVALID_PICKUP'})
 const end=add(origin,add(pickup,mul(barLen,[s.bars,1])))
 for(const p of s.parts){
  if(positions.some(x=>x.partKey===p.key))issues.push({part:p.key,code:'DUPLICATE_PART'})
  const events:z.infer<typeof packet>['events']=[]
  const ties=new Map<string,Extract<typeof events[number],{kind:'note'}>>()
  type Part=typeof p
  type Entry=NonNullable<Part['events'|'cc'|'lyrics'|'rests']>[number]
  const entries:Entry[]=[...p.events,...p.cc??[],...p.lyrics??[],...p.rests??[]]
  entries.sort((a,b)=>a.bar-b.bar||cmp(a.at,b.at))
  const spans=new Map<string,{note?:Q,rest?:Q}>()
  for(const e of entries){
   const issue=(code:string)=>issues.push({part:p.key,bar:e.bar,code})
   const start=add(origin,add(e.bar?add(pickup,mul(barLen,[e.bar-1,1])):[0,1],e.at))
   const finish='len' in e?add(start,e.len):undefined
   if(e.at[0]<0||cmp(e.at,e.bar?barLen:pickup)>=0||e.bar>s.bars||finish&&(cmp(finish,start)<=0||cmp(finish,end)>0))issue('OUT_OF_RANGE')
   if('voice' in e&&finish){
    const span=spans.get(e.voice)??{}
    const sounding='pitch' in e
    const opposite=sounding?span.rest:span.note
    if(opposite&&cmp(start,opposite)<0)issue('REST_OVERLAP')
    const kind=sounding?'note':'rest'
    if(!span[kind]||cmp(finish,span[kind]!)>0)span[kind]=finish
    spans.set(e.voice,span)
   }
   if('pitch' in e){
    const key=JSON.stringify([e.voice,e.channel,e.pitch])
    if(e.tie==='continue'||e.tie==='stop'){
     const prev=ties.get(key)
     if(!prev?.end||cmp(prev.end,start)!==0)issue('BROKEN_TIE')
     else prev.end=finish!
     if(e.tie==='stop')ties.delete(key)
    }else{
     if(ties.has(key))issue('BROKEN_TIE')
     const note={kind:'note' as const,start,end:finish!,channel:e.channel,pitch:e.pitch,velocity:e.velocity}
     events.push(note)
     if(e.tie==='start')ties.set(key,note)
    }
   }else if('controller' in e)events.push({kind:'cc',start,channel:e.channel,pitch:e.controller,value:e.value})
   else if('text' in e)events.push({kind:'lyric',start,end:finish!,text:e.text})
  }
  if(ties.size)issues.push({part:p.key,code:'BROKEN_TIE'})
  positions.push({partKey:p.key,start:origin,end,events:events.sort((a,b)=>cmp(a.start,b.start))})
 }
 return {positions,issues}
}
export const validate=(s:Score)=>planTiming(s).issues