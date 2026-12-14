import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {sources,pages,crop} from '../src/notation/pages.ts'

test('two vector PDF pages render and crop with the same native canvas as PDF.js',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ga-vector-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 let stream='0.7 w '+[40,56,72,88,104].map(y=>'12 '+y+' m 408 '+y+' l S').join(' ')+' 70 22 11 7 re f 80 23 1 47 re f\n'
 let pdf='%PDF-1.4\n',offsets:number[]=[]
 for(let obj of ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>',...Array(2).fill('<< /Type /Page /Parent 2 0 R /Resources << >> /MediaBox [0 0 420 160] /Contents 5 0 R >>'),'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream']){offsets.push(pdf.length);pdf+=offsets.length+' 0 obj\n'+obj+'\nendobj\n'}
 let start=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(o=>(''+o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n'
 await writeFile(join(dir,'staff.pdf'),pdf)
 const [{sourceId}]=await sources(dir)
 const result=await pages(dir,sourceId,[1,2])
 assert.deepEqual(result.map(p=>[p.width,p.height]),[[840,320],[840,320]])
 for(const page of result)assert.ok(await crop(dir,page.imageId,[0,0,200,100]))
})
