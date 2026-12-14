import {connect} from './bridge.ts'
import {reaperRunning} from './reaper/launch.ts'
export function supportsCreate(host:string){
 const match=/^(\d+)\.(\d+)/.exec(host)
 return !!match&&(+match[1]>7||+match[1]===7&&+match[2]>=86)
}
export async function doctor(find=connect,running=reaperRunning){
 try{
  const b=await find()
  const bridge=await b.call('doctor',{},2500) as {host:string,version:number,create?:boolean}
  const create=!b.uncertain&&supportsCreate(bridge.host)&&bridge.create!==false
  const hint=b.uncertain?'INVALID_HEARTBEAT: check other bridge instances before writing':!create?'Project creation requires the full bridge and REAPER 7.86+ with Main_SaveProjectEx':undefined
  return {mcp:true,heartbeat:true,session:b.session,bridge,capabilities:{create},hint}
 }catch(e){
  let error=e instanceof Error?e.message:'OFFLINE'
  if(error==='BRIDGE_OFFLINE'&&await running().catch(()=>undefined)===false)error='REAPER_NOT_RUNNING'
  return {mcp:true,heartbeat:false,error}
 }
}