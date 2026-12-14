import {q} from '../protocol.ts'
import type {Q} from './score.ts'
export function fraction(n:bigint,d:bigint):Q{
 if(d<=0n)throw Error('BAD_DENOMINATOR')
 let a=n<0n?-n:n,b=d
 while(b)[a,b]=[b,a%b]
 return q.parse([Number(n/a),Number(d/a)])
}
export function normalize(v:Q){const [n,d]=q.parse(v);return fraction(BigInt(n),BigInt(d))}
export function add([n,d]:Q,[m,e]:Q){return fraction(BigInt(n)*BigInt(e)+BigInt(m)*BigInt(d),BigInt(d)*BigInt(e))}
export function mul([n,d]:Q,[m,e]:Q){return fraction(BigInt(n)*BigInt(m),BigInt(d)*BigInt(e))}
export function cmp([n,d]:Q,[m,e]:Q){return Math.sign(Number(BigInt(n)*BigInt(e)-BigInt(m)*BigInt(d)))}
export function ticks(v:Q,ppq:number){
 const [n,d]=mul(normalize(v),q.parse([ppq,1]))
 if(d!==1)throw Error('UNREPRESENTABLE_PPQ')
 return n
}