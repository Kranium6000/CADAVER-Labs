"use strict";
// Only signaling uses PeerServer. No TURN relay. Never give the broker the QR key.
window.Direct=(()=>{
 const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
 const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,"0")).join("");
 const peer=id=>new Peer(id,{secure:true,config:{iceServers:[{urls:"stun:stun.l.google.com:19302"}]}});
 const key=s=>crypto.subtle.importKey("raw",Uint8Array.from(s.match(/../g),x=>parseInt(x,16)),"AES-GCM",false,["encrypt","decrypt"]);
 const max=40000000;
 async function seal(k,body){
   const iv=bytes(12);
   const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},await k,body);
   return new Uint8Array(await new Blob([iv,cipher]).arrayBuffer());
 }
 async function open(k,data){
   return new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:data.subarray(0,12)},await k,data.subarray(12)));
 }
 function receiver(k,save,alive){
   const seen=new Set();
   let remaining=24;
   return dc=>{
     let parts=[],total=0,length=0,busy=false;
     dc.binaryType="arraybuffer";
     dc.onmessage=async({data})=>{
       try{
         if(!alive()||busy||!remaining)throw Error();
         if(!length){
           if(typeof data!=="string"||!/^\d{2,8}$/.test(data)||+data<30||+data>max+29)throw Error();
           length=+data;return;
         }
         if(!(data instanceof ArrayBuffer)||!data.byteLength||data.byteLength>16384||(total+=data.byteLength)>length)throw Error();
         parts.push(data);
         if(total!==length)return;
         busy=true;
         const packet=new Uint8Array(await new Blob(parts).arrayBuffer());
         parts=[];total=length=0;
         const body=await open(k,packet),id=hex(packet.slice(0,12));
         if(!alive()||!remaining||seen.has(id)||body[0]>1)throw Error();
         seen.add(id);remaining--;
         const ok=await save(body[0],body.subarray(1));
         const ack=await seal(k,Uint8Array.of(2,+!!ok,...packet.slice(0,12)));
         busy=false;dc.send(ack);
       }catch{dc.close();}
     };
   };
 }
 function host(ready,status,save,alive){
   const id=hex(bytes(16)),secret=hex(bytes(32)),p=peer(id);
   const receive=receiver(key(secret),save,alive);
   let active;
   p.on("open",()=>ready(id+"."+secret));
   p.on("error",()=>status("Connection failed. Restart Capture or use local HTTP."));
   p.on("connection",c=>{
     if(!alive()||active?.open||c.serialization!=="none")return c.close();
     c.on("open",()=>{
       if(!alive()||active?.open)return c.close();
       active=c;receive(c.dataChannel);status("Phone connected · Direct WebRTC");
     });
     c.on("close",()=>{if(active===c)status("Disconnected. Reload Capture on your phone.");});
   });
   return ()=>p.destroy();
 }
 async function send(dc,k,type,body){
   const packet=await seal(k,await new Blob([Uint8Array.of(type),body]).arrayBuffer());
   if(packet.length>max+29)throw Error("Upload too large.");
   const end=Date.now()+120000;
   dc.send(String(packet.length));
   for(let i=0;i<packet.length;i+=16384){
     while(dc.bufferedAmount>524288){
       if(Date.now()>end||dc.readyState!=="open"){dc.close();throw Error("Transfer interrupted.");}
       await new Promise(r=>setTimeout(r,15));
     }
     dc.send(packet.subarray(i,i+16384));
   }
   return new Promise((resolve,reject)=>{
     const fail=()=>{clearTimeout(timer);dc.close();reject(Error("No confirmation. Check Evidence before retrying."));};
     const timer=setTimeout(fail,30000);
     dc.onmessage=async e=>{
       try{
         const ack=await open(k,new Uint8Array(e.data));
         if(ack.length!==14||ack[0]!==2||hex(ack.slice(2))!==hex(packet.slice(0,12)))return fail();
         clearTimeout(timer);dc.onmessage=null;resolve({ok:ack[1]===1});
       }catch{fail();}
     };
   });
 }
 function phone(fragment,status){
   if(!/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(fragment))throw Error("Scan the QR code in CADAVER Labs.");
   const [id,s]=fragment.split("."),k=key(s),p=peer(hex(bytes(16)));
   let dc;
   const failed=()=>status("Connection unavailable. Reload or scan a new code.");
   const timer=setTimeout(failed,18000);
   p.on("error",failed);
   p.on("open",()=>{
     const c=p.connect(id,{serialization:"none",reliable:true});
     c.on("open",()=>{clearTimeout(timer);dc=c.dataChannel;dc.binaryType="arraybuffer";status("Connected · Direct WebRTC");});
     c.on("close",failed);
   });
   return (type,body)=>{
     if(dc?.readyState!=="open")throw Error("Reconnect to your PC.");
     return send(dc,k,type,body);
   };
 }
 return {host,phone,receiver,send,key};
})();
