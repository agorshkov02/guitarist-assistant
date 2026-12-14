import type {Snapshot} from './protocol.ts'
export function prepare(s:Snapshot){
 const armed=s.tracks.filter(t=>t.armed)
 if(!armed.length)throw Error('NO_ARMED_TRACK')
 return armed.map(({trackId,input,mode,path,secondary})=>{
  if(mode!==0||input<0||input>=4096||path!=='Media'||secondary)throw Error('UNSAFE_INPUT')
  return {trackId,input,mode,path,secondary}
 })
}