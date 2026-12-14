import {z} from 'zod'
export const version=3
export const settingsVersion=1
export const id=z.string().regex(/^[A-Za-z0-9_{}.-]{1,120}$/)
export const int=z.int().nonnegative(), midi=int.max(127), channel=int.min(1).max(16)
export const q=z.tuple([z.int(),z.int().positive()])
export const Settings=z.strictObject({version:z.literal(settingsVersion),profile:id,projectsRoot:z.string(),resourcePath:z.string(),reaperExe:z.string(),importRoot:z.string(),readOnlyFxRoots:z.array(z.string())})
export type Settings=z.infer<typeof Settings>
export const armed=z.strictObject({trackId:id,input:z.int(),mode:z.int(),path:z.string(),secondary:z.string()})
export const Snapshot=z.strictObject({sessionProjectId:id,revision:int,filename:z.string(),tracks:z.array(armed.extend({name:z.string(),armed:z.boolean(),pan:z.number(),volume:z.number()})),generation:int,state:int,cursorSec:z.number(),startSec:z.number().nullable()})
export type Snapshot=z.infer<typeof Snapshot>
export const TransportResult=z.strictObject({before:int,after:int,changed:z.boolean(),startSec:z.number().nullable(),cursorSec:z.number()})
export const empty=z.strictObject({}), address={sessionProjectId:id}, write={...address,revision:int,operationId:z.uuid(),settingsVersion:z.literal(settingsVersion)}
const track={...address,trackId:id}
const event=z.discriminatedUnion('kind',[
 z.strictObject({kind:z.literal('note'),start:q,end:q,channel,pitch:midi,velocity:midi.min(1)}),
 z.strictObject({kind:z.literal('cc'),start:q,channel,pitch:midi,value:midi}),
 z.strictObject({kind:z.literal('lyric'),start:q,end:q,text:z.string().min(1)})
])
const note=z.strictObject({tick:int.max(2147483647),endTick:int.min(1).max(2147483647),pitch:midi,velocity:midi.min(1),channel}).refine(n=>n.tick<n.endTick)
const index=int.max(10000000)
export const changes=z.array(z.discriminatedUnion('kind',[
 z.strictObject({kind:z.literal('update'),index,note}),
 z.strictObject({kind:z.literal('remove'),index}),
 z.strictObject({kind:z.literal('add'),note})
])).min(1).max(256)
export const replacementTarget=z.strictObject({itemId:id,takeId:id,trackId:id,hash:z.string().min(1)})
export const packet=z.strictObject({replace:replacementTarget.optional(),pluginId:z.string().min(1).optional(),partKey:id,trackId:id.optional(),start:q,end:q,events:z.array(event).max(10000)})
export const commands={
 doctor:empty,project_read:empty,operation_status:z.strictObject({operationId:z.uuid()}),
 project_open:z.strictObject({...write,path:z.string().min(1).regex(/^[^\0]+$/)}),project_create:z.strictObject({...write,path:z.string().min(1).regex(/^[^\0]+$/)}),
 transport:z.strictObject({...write,action:z.enum(['play','stop','record','return_to_start']),generation:int,prepared:z.array(armed.extend({input:int.max(4095),mode:z.literal(0),path:z.literal('Media'),secondary:z.literal('')})).min(1).optional()})
  .refine(a=>a.action==='record'?!!a.prepared:a.prepared===undefined),
 project_map:z.strictObject({...address,startQN:z.number().min(0).max(1e9),bars:int.min(1).max(512)}),
 project_init:z.strictObject({...write,bpm:z.number().min(0.01).max(960),numerator:int.min(1).max(64),denominator:z.union([z.literal(2),z.literal(4),z.literal(8),z.literal(16)])}),
 track_set:z.strictObject({...write,trackId:id,db:z.number().min(-100).max(12).optional(),pan:z.number().min(-1).max(1).optional(),mute:z.boolean().optional(),solo:z.boolean().optional()})
  .refine(a=>[a.db,a.pan,a.mute,a.solo].some(v=>v!==undefined)),
 music_read:z.strictObject({...address,itemIds:z.array(id).min(1)}),
 music_read_selection:z.strictObject({...address,trackId:id.optional(),rangeQN:z.tuple([z.number(),z.number()]).refine(([start,end])=>start<end).optional()}),
 music_patch:z.strictObject({...write,itemId:id,takeId:id,hash:z.string().min(1),startTick:z.number(),endTick:z.number(),changes}).refine(a=>a.startTick<a.endTick),
 music_apply:z.strictObject({...write,items:z.array(packet).min(1).max(128)}),
 midi_audition:z.strictObject({...write,receivers:z.array(id).min(1),route:z.literal('virtual'),pitch:midi,velocity:midi.min(1),channel,durationMs:int.min(1).max(2000)}),
 fx_catalog:empty,fx_list:z.strictObject(track),fx_params:z.strictObject({...track,fxId:id}),fx_presets:z.strictObject({...track,fxId:id}),
 chain_apply:z.strictObject({...write,trackId:id,sourceTrackId:id,mode:z.enum(['append','replace']),expected:z.array(id),sourceIds:z.array(id).min(1)}),
 fx_edit:z.strictObject({...write,trackId:id,ops:z.array(z.discriminatedUnion('kind',[
 z.strictObject({kind:z.literal('param'),fxId:id,index:int.max(65535),value:z.number().min(0).max(1)}),
 z.strictObject({kind:z.literal('move'),fxId:id,to:int}),
 z.strictObject({kind:z.literal('remove'),fxId:id}),
 z.strictObject({kind:z.literal('preset'),fxId:id,name:z.string().min(1)}),
 z.strictObject({kind:z.literal('envelope'),fxId:id,index:int.max(65535),time:z.number().nonnegative(),value:z.number().min(0).max(1)}),
 z.strictObject({kind:z.literal('enable'),fxId:id,enabled:z.boolean()}),
 z.strictObject({kind:z.literal('add'),pluginId:z.string().min(1)})])).min(1).max(64)})
}
export type Op=keyof typeof commands
export type BridgeRequest={ [K in Op]:{version:typeof version,id:string,session:string,op:K,args:z.infer<typeof commands[K]>,expiresAt:number} }[Op]
const envelope=z.strictObject({version:z.literal(version),id:z.uuid(),session:id,op:z.enum(Object.keys(commands) as [Op,...Op[]]),args:z.unknown(),expiresAt:int})
export function decodeRequest(value:unknown):BridgeRequest{
 const r=envelope.safeParse(value)
 if(!r.success) throw Error('BAD_REQUEST')
 const args=commands[r.data.op].safeParse(r.data.args)
 if(!args.success) throw Error('BAD_REQUEST')
 return {...r.data,args:args.data} as BridgeRequest
}
export const effect=z.enum(['none','partial','full','unknown'])
export const Reply=z.discriminatedUnion('ok',[
 z.strictObject({id:z.uuid(),ok:z.literal(true),result:z.json(),effect}),
 z.strictObject({id:z.uuid(),ok:z.literal(false),error:z.string().min(1),effect})
])
export type Reply=z.infer<typeof Reply>
