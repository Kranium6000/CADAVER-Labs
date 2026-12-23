const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
 try{
  const p=await b.newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror",e=>console.error(e.message));
  const fs=require("node:fs");
  const server=require("node:http").createServer((req,res)=>{
   const name=req.url.slice(1);
   res.setHeader("Content-Type",name?"text/javascript":"text/html");
   if(name==="direct.js")return res.end('window.Direct={phone:(id,status)=>{status("Connected");return async(t,b)=>{window.result=await b.arrayBuffer();return {ok:true}}}}');
   if(["views.js","inspection-i18n.js","i18n.js","record.js","mic.js"].includes(name))return res.end(fs.readFileSync("ui/"+name));
   if(name)return res.end(" ");
   res.end(fs.readFileSync("public/index.html","utf8").replace('location.protocol==="https:"','true'));
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));server.unref();
  p.on("console",m=>console.log(m.text().slice(0,200)));
  await p.goto("http://127.0.0.1:"+server.address().port+"/");
  await p.evaluate(()=>new MutationObserver(()=>console.log(document.querySelector("#status").textContent)).observe(document.querySelector("#status"),{childList:true}));
  await p.evaluate(()=>{
    const d=navigator.mediaDevices,original=d.getUserMedia.bind(d);
    d.getUserMedia=()=>{d.getUserMedia=original;return Promise.reject(new DOMException("Test","NotAllowedError"));};
  });
  await p.evaluate(async()=>{
    const sample=document.createElement("canvas");sample.width=400;sample.height=300;
    await show({clean:sample.toDataURL(),marks:[],note:""});
    el("tool").value="arrow";
  });
  const box=await p.locator("#photo").boundingBox();
  for(const ofs of [0,30]){
    await p.mouse.move(box.x+box.width*.4,box.y+box.height*.4+ofs);
    await p.mouse.down();await p.mouse.move(box.x+box.width*.6,box.y+box.height*.5+ofs);await p.mouse.up();
    await p.locator("#markFields input").last().fill("Note "+ofs);
  }
  assert.deepEqual(await p.evaluate(()=>current.marks.map(m=>m.note)),["Note 0","Note 30"]);
  await p.evaluate(()=>{el("work").hidden=true;queue=[];});
  await p.click("#videos button");
  await p.waitForSelector("#retryAccess");
  assert.match(await p.innerText("#status"),/Allow camera and microphone access/);
  assert(await p.locator("#movie").isEnabled());
  await p.selectOption("#uiLanguage","sv");
  assert.match(await p.innerText("#status"),/Tillåt kamera och mikrofon/);
  assert.equal(await p.innerText("#retryAccess"),"Försök igen");
  await p.click("#retryAccess");
  await p.click("#begin");
  await p.waitForTimeout(2400);
  await p.click("#begin");
  await p.waitForSelector("#voice");
  const audio=await p.evaluate(async()=>new Uint8Array(await (await fetch(document.querySelector("#voice").src)).arrayBuffer()).slice(44).join(","));
  await p.click("#sendMic");
  const packet=Buffer.from(await p.evaluate(()=>Array.from(new Uint8Array(window.result))));
  const n=packet.readUInt32LE(),frames=JSON.parse(packet.subarray(4,4+n));
  assert(frames.length>=2 && frames.some(f=>f.recommended));
  const pcm=packet.subarray(4+n);
  assert(pcm.length>32000&&pcm.some(x=>x!==0));
  assert.equal(pcm.join(","),audio);
  assert(await p.evaluate(()=>!document.querySelector("#live").srcObject));
  console.log("Verified mic preview matches transmitted PCM",pcm.length,frames.length);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
