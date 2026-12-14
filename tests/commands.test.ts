import {parseCommand} from '../voice/src/commands.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
test('exact command only',()=>{
 const u={id:'a',text:'Запись!',final:true,endedAt:0,generation:1,intact:true}
 assert.equal(parseCommand(u),'record')
 for(const text of ['не стоп','начать запись','старт стоп'])assert.equal(parseCommand({...u,text}),null)
 assert.equal(parseCommand({...u,intact:false}),null)
 assert.equal(parseCommand({...u,final:false}),null)
})