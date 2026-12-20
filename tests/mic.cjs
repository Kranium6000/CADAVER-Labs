const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
 try{
  const p=await b.newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror",e=>console.error(e.message));
  await p.route("https://capture.test/**",r=>{
   const name=new URL(r.request().url()).pathname.slice(1);
   if(name==="direct.js")return r.fulfill({contentType:"text/javascript",body:'window.Direct={phone:(id,status)=>{status("Connected");return async(t,b)=>{window.result=await b.arrayBuffer();return {ok:true}}}}'});
   if(name==="peerjs.min.js")return r.fulfill({contentType:"text/javascript",body:" "});
   return r.fulfill({path:name?"ui/"+name:"public/index.html",contentType:name?"text/javascript":"text/html"});
  });
  await p.goto("https://capture.test/");
  await p.click("#videos button");
  await p.click("#begin");
  await p.waitForTimeout(2400);
  await p.click("#begin");
  await p.waitForSelector("#voice");
  const audio=await p.evaluate(async()=>new Uint8Array(await (await fetch(document.querySelector("#voice").src)).arrayBuffer()).slice(44).join(","));
  await p.click("#sendMic");
  const packet=Buffer.from(await p.evaluate(()=>Array.from(new Uint8Array(window.result))));
  const n=packet.readUInt32LE(),frames=JSON.parse(packet.subarray(4,4+n));
  assert(frames.length>=2);
  const pcm=packet.subarray(4+n);
  assert(pcm.length>32000&&pcm.some(x=>x!==0));
  assert.equal(pcm.join(","),audio);
  assert(await p.evaluate(()=>!document.querySelector("#live").srcObject));
  console.log("Verified mic preview matches transmitted PCM",pcm.length,frames.length);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
