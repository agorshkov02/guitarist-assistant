const names=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B']
type Note={qn:number,endQN:number,pitch:number}
type Bar={index:number,startQN:number,endQN:number}
function candidates(){
 return names.flatMap((name,root)=>[false,true].map(minor=>({
  symbol:name+(minor?'m':''),
  triad:[0,minor?3:4,7].map(n=>(root+n)%12),
  scale:(minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]).map(n=>(root+n)%12)
 })))
}
export function melodyContext(notes:Note[],bars:Bar[],hash:string){
 if(!notes.length||!bars.length)throw Error('EMPTY_MELODY')
 const totals=Array<number>(12).fill(0)
 const chords=bars.map(bar=>{
  const weights=Array<number>(12).fill(0)
  for(const note of notes){
   const overlap=Math.min(note.endQN,bar.endQN)-Math.max(note.qn,bar.startQN)
   if(overlap<=0)continue
   const strong=note.qn<=bar.startQN+0.001
   const weight=overlap*(strong?2:1)
   weights[note.pitch%12]+=weight
   totals[note.pitch%12]+=weight
  }
  const options=candidates().map(({symbol,triad})=>({
   symbol,weight:triad.reduce((s,k)=>s+weights[k],0),
   matched:triad.filter(k=>weights[k]>0).map(k=>names[k])
  })).filter(x=>x.weight>0).sort((a,b)=>b.weight-a.weight).slice(0,3)
  return {...bar,options}
 })
 const keys=candidates().map(({symbol,scale,triad})=>({
  symbol,weight:scale.reduce((s,k)=>s+totals[k],0)+totals[triad[0]]*0.25,
  outside:names.filter((_,k)=>totals[k]>0&&!scale.includes(k))
 })).sort((a,b)=>b.weight-a.weight).slice(0,3)
 if(!keys[0].weight)throw Error('OUTSIDE_MAP')
 return {hash,notes,keys,chords,ambiguous:keys[1].weight>=keys[0].weight*0.95,
  basis:'Длительность звучания, двойной вес на первой доле и дополнительный вес тоники'}
}