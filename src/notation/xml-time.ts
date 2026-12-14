export {add,normalize} from '../music/grid.ts'
export function typeGuard(n:number){if(!Number.isSafeInteger(n)||n<=0)throw Error('INVALID_DURATION');return n}