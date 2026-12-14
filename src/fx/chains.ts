import {join} from 'node:path'
import {readFile} from 'node:fs/promises'
import {files,inside,root} from '../paths.ts'
import {createHash} from 'node:crypto'
import {hash} from '../operations.ts'
export async function chains(roots:string[],query='',unavailable:string[]=[] ){
 const items=[]
 for(const path of roots){
  const base=await root(path).catch((e:Error)=>{
   if(e.message!=='ROOT_UNAVAILABLE')throw e
   unavailable.push(hash(path))
  })
  if(!base)continue
  const rootId=hash(base)
  for(const relativePath of await files(base,/\.RfxChain$/i)){
   if(!relativePath.toLowerCase().includes(query.toLowerCase()))continue
   const data=await readFile(await inside(base,join(base,relativePath)))
   items.push({relativePath,rootId,chainId:hash([rootId,relativePath]),hash:createHash('sha256').update(data).digest('hex')})
  }
 }
 return items
}
import {safeName} from '../paths.ts'
import {lstat} from 'node:fs/promises'
export async function resolveChain(roots:string[],id:string,expected:string){
 const item=(await chains(roots)).find(x=>x.chainId===id)
 if(!item)throw Error('CHAIN_NOT_FOUND')
 if(item.hash!==expected)throw Error('STALE_CHAIN')
 return item
}
export async function newChain(roots:string[],rootId:string,name:string){
 for(const dir of roots){
  const base=await root(dir)
  if(hash(base)!==rootId)continue
  const relativePath=safeName(name)+'.RfxChain'
  if(await lstat(join(base,relativePath)).catch(e=>{if(e.code!=='ENOENT')throw e}))throw Error('FILE_EXISTS')
  return {rootId,relativePath}
 }
 throw Error('ROOT_UNAVAILABLE')
}
