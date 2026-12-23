// HTTPS only. Video stays on the phone. Send the actual metered PCM and timestamped stills.
(()=>{
 if(!securePage||embedded)return;
 const launch=document.createElement("button");
 launch.textContent="Record video";
 el("record").parentElement.hidden=true;el("videos").prepend(launch);
 const panel=document.createElement("div");
 panel.hidden=true;
 panel.innerHTML=`<video id="live" muted playsinline autoplay style="width:100%;height:39vh;background:black"></video>
 <section><b>MIC</b><meter id="level" min="0" max="1" value="0" style="flex:1;height:24px"></meter><output id="elapsed">0:00</output></section>
 <p id="micStatus" role="status">Say a few words to check the microphone.</p>
 <section><button id="begin" disabled style="background:#bf3228">Start recording</button><button id="cancelMic">Cancel</button></section>
 <div id="reviewMic" hidden><p>Check the exact microphone track that will go to your PC.</p>
 <audio id="voice" controls style="width:100%"></audio>
 <button id="sendMic" style="background:#bf3228;width:100%">Send video references to PC</button><button id="stillOnly" style="width:100%">Send frames only · no audio</button></div>`;
 el("videos").after(panel);
 const live=el("live"),voice=el("voice"),begin=el("begin"),status=el("micStatus");
 let session;
 function release(s){
  clearInterval(s.timer);
  if(s.rec?.state==="recording")s.rec.stop();
  s.stream?.getTracks().forEach(t=>t.stop());
  if(s.ctx&&s.ctx.state!=="closed")s.ctx.close().catch(()=>{});
 }
 function close(){
  const s=session;if(!s)return;
  session=null;release(s);
  for(const item of [live,voice]){
   item.pause();item.srcObject=null;
   if(item.src.startsWith("blob:"))URL.revokeObjectURL(item.src);
   item.removeAttribute("src");item.load();
  }
  panel.hidden=true;el("videos").inert=el("sources").inert=false;
  el("clipPanel").hidden=!movieFile;
 }
 function fail(s,message){
  if(session!==s)return;
  close();say(message+" You can also use Camera, then Choose video.");
 }
 function still(s){
  if(!live.videoWidth||live.readyState<2)return;
  const delay=s.pool.add(live,s.count/16000);
  s.next=s.count+Math.round(16000*delay);
 }
 function stop(s){
  if(s!==session||!s.running)return;
  s.stopping=true;s.running=false;begin.disabled=true;begin.textContent="Preparing…";
  s.rec.stop();clearInterval(s.timer);
 }
 function review(s){
  if(session!==s)return;
  const interrupted=s.running;
  s.running=false;release(s);
  s.frames=s.pool.finish();s.pool=null;
  if(interrupted||!s.frames.length||s.count<8000||!s.chunks.length)return fail(s,"Recording interrupted or too short.");
  const wav=new ArrayBuffer(44),v=new DataView(wav);
  const str=(i,t)=>[...t].forEach((c,j)=>v.setUint8(i+j,c.charCodeAt(0)));
  str(0,"RIFF");str(8,"WAVEfmt ");str(36,"data");
  for(const [i,n] of [[4,36+s.count*2],[16,16],[24,16000],[28,32000],[40,s.count*2]])v.setUint32(i,n,true);
  for(const [i,n] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(i,n,true);
  voice.src=URL.createObjectURL(new Blob([wav,...s.audio],{type:"audio/wav"}));
  live.srcObject=null;live.autoplay=false;live.controls=true;live.muted=false;
  live.src=URL.createObjectURL(new Blob(s.chunks,{type:s.rec.mimeType||s.chunks[0].type}));
  live.onplay=()=>voice.pause();voice.onplay=()=>live.pause();
  begin.hidden=true;el("cancelMic").textContent="Discard";
  el("reviewMic").hidden=false;el("sendMic").disabled=!s.heard;
  status.textContent=s.heard?"Play the audio below to check your measurements, then tap Send.":"No microphone signal recorded. You can still send the visual references.";
 }
 launch.onclick=async()=>{
  if(session)return;
  const s=session={chunks:[],pool:CaptureViews.pool(),audio:[],count:0,next:0};
  film.pause();el("clipPanel").hidden=true;panel.hidden=false;el("videos").inert=el("sources").inert=true;
  live.controls=false;live.muted=true;live.autoplay=true;
  begin.hidden=false;begin.disabled=true;begin.textContent="Start recording";
  el("cancelMic").textContent="Cancel";el("level").value=0;el("elapsed").textContent="0:00";
  el("reviewMic").hidden=true;status.textContent="Allow camera and microphone access.";say("");
  let step="Audio engine";
  try{
   s.ctx=new AudioContext();
   const resume=s.ctx.resume();resume.catch(()=>{});
   step="Device access";
   s.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:true});
   if(session!==s)return release(s);
   if(!s.stream.getAudioTracks().length)throw Error("No microphone track");
   live.srcObject=s.stream;
   step="Camera preview";
   try{await live.play();}
   catch(e){
    if(session!==s)return;
    if(e.name!=="NotAllowedError")throw e;
    status.textContent="Tap Play to start the camera preview.";
    live.controls=true;
    await new Promise(resolve=>live.addEventListener("playing",resolve,{once:true}));
    live.controls=false;
   }
   if(session!==s)return;
   step="Audio engine";
   await resume;
   step="Microphone meter";
   await s.ctx.audioWorklet.addModule("./mic.js");
   if(session!==s)return;
   step="Video recorder";
   s.rec=new MediaRecorder(s.stream,{videoBitsPerSecond:2400000});
   s.rec.ondataavailable=e=>{if(e.data.size)s.chunks.push(e.data)};
   s.rec.onstop=()=>review(s);
   s.rec.onerror=()=>fail(s,"Camera recording failed.");
   step="Microphone meter";
   s.node=new AudioWorkletNode(s.ctx,"speech-meter");
   s.source=s.ctx.createMediaStreamSource(s.stream);
   s.source.connect(s.node).connect(s.ctx.destination);
   status.textContent="Speak to test your microphone. Start recording becomes available when the meter moves.";
   s.node.port.onmessage=({data})=>{
    if(session!==s||begin.hidden)return;
    let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x));
    el("level").value=Math.min(1,peak/10000);
    if(peak>32){
     s.last=performance.now();
     if(!s.running&&s.rec.state==="inactive"&&!s.stopping){
      begin.disabled=false;status.textContent="Mic signal detected · Up to 5 minutes";
     }
    }
    if(!s.running)return;
    if(peak>32)s.heard=true;
    s.audio.push(data);s.count+=data.length;
    if(s.count>=s.next)still(s);
    if(s.count+1024>4800000)stop(s);
   };
   s.timer=setInterval(()=>{
    if(!s.running)return;
    const t=Math.floor((performance.now()-s.start)/1000);
    el("elapsed").textContent=Math.floor(t/60)+":"+String(t%60).padStart(2,"0");
    status.textContent=performance.now()-s.last>3500?"No recent mic signal. Check the meter.":"Recording · Keep Capture open";
    if(t>3&&t-s.count/16000>2)return fail(s,"Microphone stream interrupted.");
    if(t>=300)stop(s);
   },250);
  }catch(e){
   if(step==="Device access"&&e.name==="NotAllowedError"){
    if(session!==s)return;
    close();
    say("");
    const box=el("status"),title=document.createElement("strong");
    title.textContent="Allow camera and microphone access";
    title.style.cssText="display:block;color:#fff0d6;margin-bottom:6px";
    const help=/CriOS/.test(navigator.userAgent)
      ?"Open Settings → Apps → Chrome. Turn on Camera and Microphone, then come back here. If both are on, check permissions for this site in Chrome."
      :"Allow camera and microphone access for your browser in device settings and for this site in your browser.";
    const retry=document.createElement("button");
    retry.id="retryAccess";retry.textContent="Try again";
    retry.style.cssText="display:block;margin-top:12px;background:#bf3228;color:white;width:100%";
    retry.onclick=()=>launch.click();
    box.append(title,help,retry);
   }else fail(s,step+" failed ("+e.name+").");
  }
 };
 begin.onclick=()=>{
  const s=session;if(!s)return;
  if(s.running)return stop(s);
  try{s.rec.start(1000);s.start=performance.now();s.running=true;begin.textContent="Stop recording";still(s);}
  catch{fail(s,"Could not start recording.");}
 };
 el("cancelMic").onclick=close;
 el("sendMic").onclick=()=>send(false);
 el("stillOnly").onclick=()=>send(true);
 async function send(silent){
  const s=session;if(!s?.frames||(!silent&&!s.heard))return;
  live.pause();voice.pause();el("stillOnly").disabled=el("sendMic").disabled=el("cancelMic").disabled=true;
  try{
   const bytes=new TextEncoder().encode(JSON.stringify(s.frames));
   const packet=new Blob([new Uint32Array([bytes.length|(silent?0x40000000:0)]),bytes,...(silent?[]:s.audio)]);
   if(packet.size>40000000)throw Error("Clip too large");
   status.textContent=silent?"Sending frames only…":"Sending audio and frames…";
   if(!(await upload(1,packet)).ok)throw Error("PC rejected clip");
   close();say(silent?"Frames saved. Return to your PC and choose Review video to select keyframes.":"Saved. Choose Review video on your PC. Transcription starts automatically.");
  }catch(e){status.textContent=e.message;}
  finally{el("sendMic").disabled=!s.heard;el("stillOnly").disabled=el("cancelMic").disabled=false;}
 };
 window.addEventListener("pagehide",close);
 document.addEventListener("visibilitychange",()=>{if(document.hidden&&session?.running)stop(session);});
})();

