import {realpath,lstat,readdir} from 'node:fs/promises'
import {isAbsolute,relative,join} from 'node:path'
export async function root(path:string){
 const base=await realpath(path).catch(()=>{throw Error('ROOT_UNAVAILABLE')})
 if(relative(path,base)|| (await lstat(path)).isSymbolicLink() || !(await lstat(base)).isDirectory())throw Error('ROOT_UNAVAILABLE')
 return base
}
export async function inside(base:string,path:string){
 const actual=await realpath(path), rel=relative(base,actual)
 if(relative(path,actual)||!rel||isAbsolute(rel)||/^\.\.(?:[\\/]|$)/.test(rel)||(await lstat(path)).isSymbolicLink())throw Error('OUTSIDE_ROOT')
 return actual
}
export async function files(path:string,extension:RegExp){
 const base=await root(path),seen=new Set<string>(),out:string[]=[]
 async function walk(dir:string){
  if(seen.has(dir))return
  seen.add(dir)
  for(const entry of await readdir(dir,{withFileTypes:true})){
   if(entry.isSymbolicLink())continue
   const file=await inside(base,join(dir,entry.name))
   if(entry.isDirectory())await walk(file)
   else if(entry.isFile()&&extension.test(file))out.push(relative(base,file))
  }
 }
 await walk(base)
 return out.sort()
}
export function safeName(name:string){
 if(!name||name.length>100||/[<>:"/\\|?*\x00-\x1f]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name))throw Error('INVALID_NAME')
 return name
}