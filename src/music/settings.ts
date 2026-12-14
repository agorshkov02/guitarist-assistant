import type {Q} from './score.ts'
export function quarterBpm(bpm:number,[n,d]:Q){
 if(!(bpm>0&&n>0&&d>0))throw Error('INVALID_TEMPO')
 return bpm*n/d
}