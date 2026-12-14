import {McpServer,type ServerContext,type CallToolResult} from '@modelcontextprotocol/server'
import {serveStdio} from '@modelcontextprotocol/server/stdio'
import {Snapshot,commands,empty} from './protocol.ts'
import {Outcome} from './operations.ts'
import {connect} from './bridge.ts'
import {doctor} from './doctor.ts'
import {ensure} from './reaper/launch.ts'

serveStdio(()=>{
 const server=new McpServer({name:'guitarist-assistant-core',version:'0.1.1'},{capabilities:{tools:{}}})
 const tools={doctor:empty,reaper_ensure:empty,project_read:empty,operation_status:commands.operation_status}
 for(const name of Object.keys(tools) as (keyof typeof tools)[]){
  server.registerTool(name,{description:name.replaceAll('_',' '),inputSchema:tools[name]},async(args:unknown,{mcpReq:{signal}}:ServerContext):Promise<CallToolResult>=>{
   try{
    const result=name==='doctor'?await doctor():name==='reaper_ensure'?await ensure(signal):
      (name==='project_read'?Snapshot:Outcome).parse(await (await connect(undefined,undefined,signal)).call(name,args))
    return {content:[{type:'text',text:JSON.stringify(result)}]}
   }catch(e){return {isError:true,content:[{type:'text',text:e instanceof Error?e.message:'INTERNAL_ERROR'}]}}
  })
 }
 return server
})
