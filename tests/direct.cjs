// Exercise PeerJS and actual Edge RTCDataChannels; keep the signaling service offline.
module.exports=async browser=>{
 const page=await browser.newPage();
 page.on("pageerror",error=>console.error(error.message));
 await page.route("https://capture.test/**",r=>r.fulfill({contentType:"text/html",body:"<body></body>"}));
 await page.goto("https://capture.test/");
 await page.evaluate(()=>{
   const peers=new Map(),RTC=window.RTCPeerConnection;
   window.RTCPeerConnection=class extends RTC{constructor(){super({iceServers:[]});}};
   window.WebSocket=class extends EventTarget{
     static OPEN=1;
     constructor(url){
       super();this.id=new URL(url).searchParams.get("id");peers.set(this.id,this);
       setTimeout(()=>{this.readyState=1;this.onopen?.({});this.onmessage({data:'{"type":"OPEN"}'});},10);
     }
     send(data){
       const packet=JSON.parse(data),to=peers.get(packet.dst);
       if(to)setTimeout(()=>to.onmessage({data:JSON.stringify({...packet,src:this.id})}),0);
     }
     close(){this.readyState=3;peers.delete(this.id);}
   };
 });
 await page.addScriptTag({path:"ui/peerjs.min.js"});
 await page.addScriptTag({path:"ui/direct.js"});
 await page.evaluate(()=>new Promise((resolve,reject)=>{
   const received=[];
   let last="starting";
   const timer=setTimeout(()=>reject(Error("Direct timeout "+last)),25000);
   const stop=Direct.host(fragment=>{
     const upload=Direct.phone(fragment,async s=>{
       last=s;if(!s.startsWith("Connected"))return;
       try{
         const clip=new Uint8Array(1500001);clip[1500000]=71;
         if(!(await upload(0,"photo")).ok||!(await upload(1,clip)).ok)throw Error("No receipt");
         if(received.join(";")!=="0,5,111;1,1500001,71")throw Error("Payload mismatch");
         clearTimeout(timer);stop();resolve();
       }catch(e){reject(e);}
     });
   },s=>last=s,async(type,body)=>{received.push([type,body.length,body.at(-1)]);return true;},()=>true);
 }));
 await page.close();
};
