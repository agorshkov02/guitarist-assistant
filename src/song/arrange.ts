import {add,mul,cmp} from '../music/grid.ts'
import {drumMap,Hit,mapHits} from '../music/drums.ts'
import type {planTiming} from '../music/check.ts'
import type {Score,Q} from '../music/score.ts'
import type {Chart} from './chart.ts'
import {songCheck} from './chart.ts'
import type {z} from 'zod'
const tones:Record<string,number>={C:0,D:2,E:4,F:5,G:7,A:9,B:11}
function pitch(name:string){return tones[name[0]]+(name[1]==='#'?1:name[1]==='b'?-1:0)}
export function arrange(chart:z.infer<typeof Chart>,mapId='gm',hits:z.infer<typeof Hit>[]=[] ):Score{
 const {bars,issues}=songCheck(chart)
 if(issues.length)throw Error(issues[0])
 const parts:Score['parts']=['bass','keys','drums'].map(key=>({key,name:key,events:[]}))
 const {pitches}=drumMap(mapId)
 const ballad=/ballad|баллад/i.test(chart.style)
 const mapped=mapHits(hits,pitches)
 let offset=0,used=0
 for(const section of chart.sections)for(let pass=0;pass<(section.repeat??1);pass++){
  const roles=section.roles??['bass','keys','drums']
  for(const c of section.chords){
   const m=/^([A-G][#b]?)(m?)(?:\/([A-G][#b]?))?$/.exec(c.symbol)
   if(!m)throw Error('UNSUPPORTED_CHORD')
   const common={bar:c.bar+offset,at:c.at,len:c.len,velocity:84,voice:'1'}
   if(roles.includes('bass'))parts[0].events.push({...common,pitch:36+pitch(m[3]??m[1]),channel:1})
   if(roles.includes('keys'))for(const n of [0,m[2]?3:4,7])parts[1].events.push({...common,pitch:60+pitch(m[1])+n,channel:2})
  }
  if(section.lyrics?.length){
   const target=roles.includes('keys')?parts[1]:roles.includes('bass')?parts[0]:parts[2]
   target.lyrics??=[]
   for(const {at,len,text,bar} of section.lyrics)target.lyrics.push({bar:bar+offset,at,len,text})
  }
  if(roles.includes('drums')&&hits.length){
   for(const h of mapped.filter(h=>h.partKey==='drums'&&h.pass===pass+1&&h.bar>offset&&h.bar<=offset+section.bars)){
    used++
    parts[2].events.push({bar:h.bar,at:h.at,len:h.len,pitch:h.pitch,channel:10,velocity:h.velocity,voice:h.articulation})
   }
  }else if(roles.includes('drums'))for(let i=1;i<=section.bars;i++)for(let beat=0;beat<chart.meter[0];beat+=ballad?2:1)
   parts[2].events.push({bar:offset+i,at:[beat*4,chart.meter[1]],len:[1,16],pitch:beat%(ballad?4:2)?pitches.snare:pitches.kick,velocity:ballad?65:(pass||offset?100:90),voice:'1',channel:10})
  offset+=section.bars
 }
 if(used!==hits.length)throw Error('UNASSIGNED_HIT')
 return {parts:parts.filter(p=>p.events.length||p.lyrics?.length),bars,bpm:chart.bpm,meter:chart.meter}
}
export function splitSections(chart:z.infer<typeof Chart>,items:ReturnType<typeof planTiming>['positions'],origin:Q){
 const out:typeof items=[]
 let start=origin
 for(const section of chart.sections)for(let pass=0;pass<(section.repeat??1);pass++){
  const end=add(start,mul([section.bars*4,1],[chart.meter[0],chart.meter[1]]))
  for(const item of items){
   const events=item.events.filter(e=>cmp(e.start,start)>=0&&cmp(e.start,end)<0)
   if(!events.length)continue
   const finish=events.reduce((v,e)=>'end' in e&&cmp(e.end,v)>0?e.end:v,end)
   out.push({...item,start,end:finish,events})
  }
  start=end
 }
 return out
}
