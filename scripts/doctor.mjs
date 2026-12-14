import {version} from '../dist/protocol.js'
import {doctor} from '../dist/doctor.js'
import {join} from 'node:path'
import {existsSync} from 'node:fs'
const result=await doctor()
result.optional={voice:existsSync(new URL('../voice/src/main.ts',import.meta.url)),model:['tokens.txt','model.onnx'].every(f=>existsSync(join(process.env.GA_MODEL||join(process.env.LOCALAPPDATA||'.','GuitaristAssistant','models','giga-am-v2'),f)))}
if(!result.heartbeat)result.hint='Load the matching v3 bridge.lua in REAPER Actions and stop old bridge instances.'
console.log(JSON.stringify(result,null,2))
process.exitCode=result.heartbeat&&result.bridge?.version===version&&!result.hint?.startsWith('INVALID_HEARTBEAT')&&(result.capabilities?.create||!existsSync(new URL('../reaper/projects.lua',import.meta.url)))?0:1
