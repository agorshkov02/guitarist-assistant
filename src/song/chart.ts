import {z} from 'zod'
import {q,int,id} from '../protocol.ts'
import {add,cmp,mul} from '../music/grid.ts'
import type {Q} from '../music/score.ts'
const time={bar:int.min(1),at:q,len:q}
export const Chart=z.strictObject({key:z.string().min(1),style:z.string().min(1),meter:z.tuple([int.min(1).max(64),int.min(1).max(64)]),bpm:z.number().positive(),
 sections:z.array(z.strictObject({id,roles:z.array(z.enum(['bass','keys','drums'])).min(1).optional(),bars:int.min(1).max(512),repeat:int.min(1).max(32).optional(),
 chords:z.array(z.strictObject({...time,symbol:z.string()})),lyrics:z.array(z.strictObject({...time,text:z.string(),origin:z.enum(['proposed','confirmed']).default('proposed')})).optional()})).min(1)})
export function songCheck(chart:z.infer<typeof Chart>){
 const bar:Q=[chart.meter[0]*4,chart.meter[1]]
 const segments=[],issues:string[]=[],lyrics=[]
 if(new Set(chart.sections.map(s=>s.id)).size!==chart.sections.length)issues.push('DUPLICATE_SECTION')
 if(!/^[A-G][#b]?(?:m| (?:minor|major|минор|мажор))?$/i.test(chart.key.trim()))issues.push('INVALID_KEY')
 if(!chart.style.trim())issues.push('INVALID_STYLE')
 let bars=0
 for(const section of chart.sections)for(let pass=1;pass<=(section.repeat??1);pass++){
  if(bars+section.bars>512)throw Error('SONG_TOO_LONG')
  const occurrenceId=section.id+'-'+pass
  for(const entry of [...section.chords,...section.lyrics??[]]){
   const startQN=add(mul(bar,[bars+entry.bar-1,1]),entry.at),endQN=add(startQN,entry.len)
   if(entry.at[0]<0||cmp(entry.at,bar)>=0||entry.len[0]<=0||cmp(endQN,mul(bar,[bars+section.bars,1]))>0)issues.push('OUT_OF_RANGE')
   const item={...entry,sectionId:section.id,occurrenceId,startQN,endQN}
   if('symbol' in entry){
    if(!/^[A-G][#b]?m?(?:\/[A-G][#b]?)?$/.test(entry.symbol))issues.push('UNSUPPORTED_CHORD')
    segments.push({...item,symbol:entry.symbol})
   }
   else {lyrics.push(item);if(entry.origin==='proposed')issues.push('UNCONFIRMED_LYRIC')}
  }
  bars+=section.bars
 }
 segments.sort((a,b)=>cmp(a.startQN,b.startQN))
 if(segments.some((s,i,all)=>i>0&&cmp(s.startQN,all[i-1].endQN)<0))issues.push('CHORD_OVERLAP')
 return {bars,segments,lyrics,issues,endQN:mul(bar,[bars,1])}
}