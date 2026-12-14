import {readFileSync} from 'node:fs'
import {join,isAbsolute} from 'node:path'
import {Settings} from './protocol.ts'
export const home=join(process.env.LOCALAPPDATA??process.cwd(),'GuitaristAssistant')
export function settings(){
 const s=Settings.parse(JSON.parse(readFileSync(join(home,'settings.json'),'utf8').replace(/^\uFEFF/,'')))
 if(![s.projectsRoot,s.importRoot,s.reaperExe,s.resourcePath,...s.readOnlyFxRoots].every(isAbsolute))throw Error('INVALID_SETTINGS')
 return s
}