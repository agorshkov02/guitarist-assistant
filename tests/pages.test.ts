import test from 'node:test'
import assert from 'node:assert/strict'
import {sources,pages,crop} from '../src/notation/pages.ts'
import {createCanvas} from '@napi-rs/canvas'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('page and pixel limits, updated source, corrupt PDF',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-score-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const file=join(dir,'a.png')
 await writeFile(file,createCanvas(20,10).toBuffer('image/png'))
 await writeFile(join(dir,'b.pdf'),'broken')
 const [{sourceId:id},pdf]=await sources(dir)
 await assert.rejects(pages(dir,id,[1,2,3,4,5]),/PAGE_LIMIT/)
 await assert.rejects(pages(dir,id,[1,1]),/DUPLICATE_PAGE/)
 await assert.rejects(pages(dir,id,[2]),/PAGE_NOT_FOUND/)
 const [img]=await pages(dir,id,[1])
 assert.equal(img.width,20)
 assert.ok(await crop(dir,img.imageId,[0,0,5,5]))
 await writeFile(file,'changed')
 await assert.rejects(crop(dir,img.imageId,[0,0,5,5]),/STALE_SOURCE/)
 await assert.rejects(pages(dir,pdf.sourceId,[1]))
})

test('EXIF rotated JPEG and missing page are explicit',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-jpeg-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const jpg=createCanvas(12,8).toBuffer('image/jpeg')
 const exif=Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000','hex')
 await writeFile(join(dir,'a.jpg'),Buffer.concat([jpg.subarray(0,2),exif,jpg.subarray(2)]))
 const [{sourceId}]=await sources(dir)
 const [img]=await pages(dir,sourceId,[1])
 assert.deepEqual([img.width,img.height],[8,12])
 await assert.rejects(pages(dir,sourceId,[1,3]),/PAGE_GAP/)
})
