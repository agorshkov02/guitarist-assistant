import {join} from 'node:path'
import {mkdir} from 'node:fs/promises'
import {files,inside,root,safeName} from './paths.ts'
import {hash} from './operations.ts'
export async function projectList(path:string,query=''){
 return (await files(path,/\.rpp$/i)).filter(p=>p.toLowerCase().includes(query.toLowerCase())).map(relativePath=>({projectId:hash([path,relativePath]),relativePath}))
}
export async function projectPath(path:string,id:string){
 const item=(await projectList(path)).find(x=>x.projectId===id)
 if(!item)throw Error('PROJECT_NOT_FOUND')
 return inside(await root(path),join(path,item.relativePath))
}
export async function reserve(path:string,name:string,signal?:AbortSignal){
 const base=await root(path),dir=join(base,safeName(name))
 signal?.throwIfAborted()
 await mkdir(dir).catch(e=>{throw Error(e.code==='EEXIST'?'PROJECT_EXISTS':'CREATE_FAILED')})
 await inside(base,dir)
 await mkdir(join(dir,'Media'))
 return join(dir,name+'.rpp')
}