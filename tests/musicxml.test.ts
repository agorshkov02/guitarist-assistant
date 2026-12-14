import test from 'node:test'
import assert from 'node:assert/strict'
import {readMusicXml} from '../src/notation/musicxml.ts'
import {expandRepeats} from '../src/notation/repeats.ts'
test('two endings, voices, divisions, chord and octave',()=>{
 const note=(prefix='')=>'<note>'+prefix+'<pitch><step>E</step><octave>2</octave></pitch><duration>2</duration></note>'
 const ending=(n:number)=>'<barline><ending number="'+n+'" type="start"/></barline>'
 const xml='<score-partwise><part id="P"><measure><attributes><divisions>2</divisions><transpose><octave-change>-1</octave-change></transpose></attributes><barline><repeat direction="forward"/></barline>'+note()+note('<chord/>')+'<backup><duration>2</duration></backup><forward><duration>1</duration></forward>'+note()+'</measure><measure>'+ending(1)+'<attributes><divisions>4</divisions></attributes>'+note()+'<barline><ending number="1" type="stop"/><repeat direction="backward"/></barline></measure><measure>'+ending(2)+note()+'<barline><ending number="2" type="stop"/></barline></measure></part></score-partwise>'
 const [{bars}]=readMusicXml(xml)
 assert.deepEqual(expandRepeats(bars).map(x=>[x.bar,x.pass]),[[1,1],[2,1],[1,2],[3,2]])
 assert.deepEqual(bars[0].events.map((e:any)=>e.at),[[0,1],[0,1],[1,2]])
 assert.equal(bars[0].events[0].pitch,28)
 assert.equal(bars[0].events[0].written,40)
 assert.deepEqual(bars[1].events[0].len,[1,2])
 assert.ok(!('page' in bars[0]))
 assert.throws(()=>readMusicXml('<!DOCTYPE x>'+xml))
})
