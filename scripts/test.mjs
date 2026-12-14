import {readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const files=readdirSync('tests').filter(f=>/\.test\.(ts|mjs)$/.test(f)&&!/^package(-core)?\.test\.ts$/.test(f))
const result=spawnSync(process.execPath,['--test',...files.map(f=>'tests/'+f)],{stdio:'inherit'})
process.exitCode=result.status??1
