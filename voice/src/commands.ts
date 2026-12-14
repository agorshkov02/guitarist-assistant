export type Utterance={id:string,text:string,final:boolean,endedAt:number,intact:boolean,generation:number}
const commands=new Map([['старт','play'],['стоп','stop'],['запись','record'],['сначала','return_to_start']] as const)
export function parseCommand(u:Utterance){
 if(!u.final||!u.intact)return null
 const text=u.text.toLowerCase().trim().replace(/^[\p{P}]+|[\p{P}]+$/gu,'').trim()
 return commands.get(text as Parameters<typeof commands.get>[0])??null
}