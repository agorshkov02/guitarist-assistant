import {midi} from '../protocol.ts'
export const soundingPitch=(written:number,transpose:number)=>midi.parse(written+transpose)
export function resolveDrum(symbol:string,legend:Record<string,string>){
 if(!Object.hasOwn(legend,symbol))throw Error('UNKNOWN_DRUM_SYMBOL')
 return legend[symbol]
}