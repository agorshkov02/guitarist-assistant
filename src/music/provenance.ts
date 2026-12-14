import {replacementTarget} from '../protocol.ts'
import type {z} from 'zod'
type Target=z.infer<typeof replacementTarget>
export function replacement(target:Target,current:Target&{ownedHash?:string,takes:number,external?:boolean}){
 if(current.takes!==1||current.external)throw Error('UNSAFE_SOURCE')
 if(target.itemId!==current.itemId||target.takeId!==current.takeId||target.trackId!==current.trackId)throw Error('STALE_SELECTION')
 if(current.hash!==target.hash||current.ownedHash!==target.hash)throw Error('MANUAL_EDIT')
 return replacementTarget.parse(target)
}
