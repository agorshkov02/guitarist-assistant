import {z} from 'zod'
import {q,int,id,midi,channel} from '../protocol.ts'
export type Q=[number,number]
export const source=z.strictObject({sourceId:id,sha256:z.string().length(64),bar:int,voice:id,pass:int,soundingBar:int,page:int.optional(),rect:z.tuple([int,int,int,int]).optional()})
const pos={bar:int,at:q,source:z.array(source).optional()}
export const Score=z.strictObject({
 meter:z.tuple([int.min(1).max(64),int.min(1).max(64)]),bpm:z.number().positive(),pickup:q.optional(),bars:int.min(1).max(512),
 parts:z.array(z.strictObject({key:id,name:z.string(),
 events:z.array(z.strictObject({...pos,len:q,pitch:midi,velocity:midi.min(1),channel,voice:id,tie:z.enum(['start','continue','stop']).optional()})),
 rests:z.array(z.strictObject({...pos,len:q,voice:id})).optional(),
 cc:z.array(z.strictObject({...pos,controller:midi,value:midi,channel})).optional(),
 lyrics:z.array(z.strictObject({...pos,len:q,text:z.string().min(1)})).optional()
 })).min(1)
})
export type Score=z.infer<typeof Score>
export type Issue={part?:string,bar?:number,code:string}