import {randomBytes} from 'node:crypto'
export function access(invitation:string,origin:string){
 let session=''
 return {
  claim(from?:string,key?:string){
   if(!invitation||from!==origin||key!==invitation)throw Error('UNAUTHORIZED')
   invitation=''
   session=randomBytes(32).toString('hex')
   return session
  },
  valid:(from?:string,key?:string)=>!!session&&from===origin&&key===session,
  close(){session='';invitation=''}
 }
}
