class Capture extends AudioWorkletProcessor{
 constructor(){
  super()
  this.phase=0;this.sum=0;this.n=0;this.data=[];this.quiet=0;this.drop=false;this.frames=0
 }
 process(inputs){
  const input=inputs[0]?.[0]
  if(!input?.length){this.port.postMessage({lost:true});this.drop=true;this.data=[];return true}
  let peak=0
  for(const x of input)peak=Math.max(peak,Math.abs(x))
  if(++this.frames%16===0)this.port.postMessage({level:peak})
  if(peak>0.018)this.quiet=0
  else this.quiet+=input.length
  if(!this.drop&&(this.data.length||peak>0.018)){
   for(const x of input){
    this.sum+=x;this.n++;this.phase+=16000
    if(this.phase>=sampleRate){
     this.data.push(this.sum/this.n);this.phase-=sampleRate;this.sum=0;this.n=0
    }
   }
   if(this.data.length>64000){this.drop=true;this.data=[]}
  }
  if(this.quiet>sampleRate*0.35){
   if(!this.drop&&this.data.length>7200)this.port.postMessage({pcm:Float32Array.from(this.data),end:Date.now()-350})
   this.drop=false;this.data=[];this.phase=0;this.n=0;this.sum=0
  }
  return true
 }
}
registerProcessor('capture',Capture)