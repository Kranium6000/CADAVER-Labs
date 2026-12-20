// Runs in the audio rendering thread. Downmix and average each 16 kHz sample interval.
class Speech extends AudioWorkletProcessor {
 constructor(){
  super();this.phase=0;this.sum=0;this.n=0;this.index=0;this.block=new Int16Array(1024);
 }
 process(inputs){
  const channels=inputs[0];
  if(!channels.length)return true;
  for(let i=0;i<channels[0].length;i++){
   for(const c of channels)this.sum+=c[i];
   this.n+=channels.length;
   this.phase+=16000;
   if(this.phase>=sampleRate){
    this.phase-=sampleRate;
    this.block[this.index++]=Math.round(32767*Math.max(-1,Math.min(1,this.sum/this.n)));
    this.sum=this.n=0;
    if(this.index===1024){
     this.port.postMessage(this.block,[this.block.buffer]);
     this.index=0;this.block=new Int16Array(1024);
    }
   }
  }
  return true;
 }
}
registerProcessor("speech-meter",Speech);
