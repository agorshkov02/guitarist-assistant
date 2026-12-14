import type {Score} from '../music/score.ts'
export type Ref=NonNullable<Score['parts'][number]['events'][number]['source']>[number]
export function references(score:Score){
 return score.parts.flatMap(p=>[...p.events,...p.cc??[],...p.rests??[],...p.lyrics??[]].flatMap(e=>e.source??[]))
}
export async function checkSources(refs:Ref[],load:(id:string)=>Promise<{sha256:string}>){
 const seen=new Map<string,string>()
 for(const ref of refs){
  if(!seen.has(ref.sourceId)){
   const file=await load(ref.sourceId).catch(()=>{throw Error('SOURCE_REQUIRED page '+(ref.page??ref.bar))})
   seen.set(ref.sourceId,file.sha256)
  }
  if(seen.get(ref.sourceId)!==ref.sha256)throw Error('STALE_SOURCE')
 }
}
