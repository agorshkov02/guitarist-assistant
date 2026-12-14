type Bar={forward:boolean,backward:boolean,index:number,ending?:number}
export function expandRepeats(bars:Bar[]){
 const order:{bar:number,pass:number,soundingBar:number}[]=[]
 let first=0,opened=false,second=false
 function emit(b:Bar,pass:number){
  if(order.length>=1024)throw Error('REPEAT_LIMIT')
  order.push({bar:b.index,pass,soundingBar:order.length+1})
 }
 for(const [i,b] of bars.entries()){
  if(b.forward){
   if(opened)throw Error('NESTED_REPEAT')
   first=i;opened=true
  }
  if(b.ending===2&&!second)throw Error('ENDING_REQUIRES_REVIEW')
  if(b.ending!==2)second=false
  emit(b,second?2:1)
  if(b.backward){
   for(const x of bars.slice(first,i+1))if(x.ending!==1)emit(x,2)
   first=i+1;opened=false;second=true
  }
 }
 if(opened)throw Error('INCOMPLETE_REPEAT')
 return order
}
