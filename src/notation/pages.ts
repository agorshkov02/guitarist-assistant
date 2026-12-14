import {readFile,stat} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {files,root,inside} from '../paths.ts'
import {hash} from '../operations.ts'
import {createRequire} from 'node:module'
// Native Path2D objects must belong to the same addon as the rendering context.
const pdfRequire=createRequire(createRequire(import.meta.url).resolve('pdfjs-dist/legacy/build/pdf.mjs'))
const canvasModule=()=>pdfRequire('@napi-rs/canvas') as typeof import('@napi-rs/canvas')
const limit=16000000
export async function sources(path:string){
 const base=await root(path)
 return (await files(base,/\.(pdf|jpe?g|png|musicxml|xml)$/i)).map(relativePath=>({relativePath,sourceId:hash([base,relativePath])}))
}
export async function source(path:string,id:string){
 const item=(await sources(path)).find(x=>x.sourceId===id)
 if(!item)throw Error('SOURCE_NOT_FOUND')
 const file=await inside(await root(path),join(path,item.relativePath))
 if((await stat(file)).size>64000000)throw Error('SOURCE_TOO_LARGE')
 const data=await readFile(file)
 return {...item,data,sha256:createHash('sha256').update(data).digest('hex')}
}
const cache=new Map<string,{sourceId:string,sha256:string,png:Buffer}>()
export async function pages(path:string,sourceId:string,numbers:number[]){
 if(new Set(numbers).size!==numbers.length)throw Error('DUPLICATE_PAGE')
 if(numbers.some((n,i)=>i>0&&n!==numbers[i-1]+1))throw Error('PAGE_GAP')
 if(numbers.length>4)throw Error('PAGE_LIMIT')
 const {data,sha256,relativePath}=await source(path,sourceId)
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 const pdf=/\.pdf$/i.test(relativePath)?await (await import('pdfjs-dist/legacy/build/pdf.mjs')).getDocument({verbosity:0,data:new Uint8Array(data),isEvalSupported:false,stopAtErrors:true,maxImageSize:limit}).promise:null
 const out=[]
 try{
  for(const page of numbers){
   if(page<1||page>(pdf?.numPages??1))throw Error('PAGE_NOT_FOUND')
   const p=await pdf?.getPage(page)
   const img=p?null:await loadImage(data)
   const size=p?p.getViewport({scale:1}):img!
   const scale=p?Math.min(2,Math.sqrt((limit-20000)/(size.width*size.height))):1
   const width=Math.ceil(size.width*scale),height=Math.ceil(size.height*scale)
   if(width*height>limit)throw Error('PIXEL_LIMIT')
   const canvas=p?canvasModule().createCanvas(width,height):createCanvas(width,height)
   if(p)await p.render({canvas:canvas as unknown as HTMLCanvasElement,viewport:p.getViewport({scale})}).promise
   else canvas.getContext('2d').drawImage(img!,0,0)
   const imageId=randomUUID(),png=canvas.toBuffer('image/png')
   if(cache.size>=8)cache.delete(cache.keys().next().value!)
   cache.set(imageId,{sourceId,sha256,png})
   out.push({imageId,sourceId,sha256,page,width,height,png:png.toString('base64')})
  }
  return out
 }finally{await pdf?.destroy()}
}
export async function crop(path:string,id:string,[x,y,w,h]:number[]){
 const item=cache.get(id)
 if(!item||(await source(path,item.sourceId)).sha256!==item.sha256)throw Error('STALE_SOURCE')
 const {createCanvas,loadImage}=await import('@napi-rs/canvas')
 const image=await loadImage(item.png)
 if(x<0||y<0||w<1||h<1||x+w>image.width||y+h>image.height)throw Error('INVALID_RECT')
 const canvas=createCanvas(w,h)
 canvas.getContext('2d').drawImage(image,x,y,w,h,0,0,w,h)
 return canvas.toBuffer('image/png').toString('base64')
}