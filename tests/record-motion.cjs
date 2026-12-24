const {chromium}=require("playwright-core");
const fs=require("fs"),assert=require("node:assert/strict");
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const browser=await chromium.launch({channel:process.platform==="win32"?"msedge":"chrome",args:["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},recordVideo:{dir:"motion",size:{width:1440,height:900}},locale:"en-US",reducedMotion:"no-preference"});
 const p=await ctx.newPage(),errors=[];
 p.setDefaultTimeout(20000);
 p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
 const ico=fs.readFileSync("CADAVER.ico");
 const project={id:"Tray.scad",name:"Storage tray",code:"// CADAVER LABS blank project",variants:{},projects:[{id:"Tray.scad",name:"Storage tray",edited:1760000000000}],effects:{labs:{quality:"2",tourSeen:true,progressive:false,contactAO:"0"}},locale:"en"};
 let ready=false,frames=[],saved={},notes={};
 await p.route("http://127.0.0.1/**",async route=>{
  const r=route.request(),key=new URL(r.url()).pathname.slice(1);
  if(["","inspection-i18n.js","views.js","app.js","flow.js","three.js","qr.js","peerjs.min.js","direct.js","capture.html"].includes(key))return route.fulfill({path:"ui/"+(key==="three.js"?"three.min.js":key||"index.html")});
  if(key==="portrait.png")return route.fulfill({contentType:"image/png",body:ico.subarray(ico.readUInt32LE(18),ico.readUInt32LE(18)+ico.readUInt32LE(14))});
  if(key==="init")return route.fulfill({json:project});
  if(key==="lab-status")return route.fulfill({json:{connected:true}});
  if(key==="lab-history")return route.fulfill({json:[]});
  if(key==="lab-flow"){let d=r.postDataJSON();if(d.data)notes=d.data;return route.fulfill({json:notes});}
  if(key==="lab-photos")return route.fulfill({json:ready?["demo-clip"]:[]});
  if(key==="lab-photo")return route.fulfill({json:{frames,silent:false}});
  if(key==="lab-review"){let d=r.postDataJSON();if(d.data)saved=d.data;return route.fulfill({json:saved});}
  if(key==="lab-audio")return route.fulfill({status:200,body:""});
  if(key==="lab-speech"){await delay(4000);return route.fulfill({json:{text:"[0.0s] The tray is 120 millimetres wide. [2.4s] The wall is 2.4 millimetres thick."}});}
  if(key==="lab-brief"){await delay(2400);return route.fulfill({json:{note:"Storage tray with two compartments and rounded corners. Width: 120 mm. Wall: 2.4 mm. Verify overall depth and height before modelling."}});}
  if(key==="lab-job")return route.fulfill({json:{active:true,phase:"waiting"}});
  if(key==="lab-pair")return route.fulfill({json:{url:"http://192.0.2.1:8080/capture"}});
  return route.fulfill({json:{}});
 });
 // A pointer indicator tracks actual Playwright mouse events, without modifying app styles.
 await p.addInitScript(()=>{
   addEventListener("DOMContentLoaded",()=>{
     const c=document.createElement("div");c.setAttribute("aria-hidden","true");c.style.cssText="position:fixed;left:0;top:0;width:15px;height:15px;border:2px solid ivory;background:#15151599;border-radius:50%;pointer-events:none;z-index:2147483647;transform:translate(-50%,-50%);display:none";
     document.body.append(c);
     addEventListener("mousemove",e=>{c.style.display="block";c.style.left=e.clientX+"px";c.style.top=e.clientY+"px";});
   });
 });
 const pause=ms=>p.waitForTimeout(ms);
 const click=async selector=>{const el=p.locator(selector).first();await el.scrollIntoViewIfNeeded();const b=await el.boundingBox();if(b)await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10});await pause(170);await el.click();};
 try{
  await p.goto("http://127.0.0.1/");
  await p.waitForFunction(()=>projectLoad===null&&!$("startup").open);
  await p.waitForSelector("#briefInput");
  // Illustrative frame data, drawn as different views of a test storage tray, not a real scan.
  frames=await p.evaluate(()=>{
   return Array.from({length:6},(_,i)=>{
    const c=document.createElement("canvas");c.width=640;c.height=400;const x=c.getContext("2d");
    x.fillStyle="#333538";x.fillRect(0,0,640,400);x.save();x.translate(320,200);x.rotate((i-2)*.13);x.scale(1,.70+i*.045);
    x.shadowColor="#0009";x.shadowBlur=23;x.shadowOffsetY=20;x.fillStyle="#d8c2a3";
    x.beginPath();x.roundRect(-218,-140,436,280,18);x.fill();x.shadowColor="transparent";
    x.fillStyle="#8d7e69";x.beginPath();x.roundRect(-194,-114,388,228,12);x.fill();
    x.fillStyle="#b7a58d";x.fillRect(-182,-100,364,196);x.fillStyle="#e1ceb0";x.fillRect(-8,-114,16,228);
    x.restore();
    x.fillStyle="#e7dfd1";x.font="16px sans-serif";x.fillText("TEST REFERENCE • "+(i+1),18,28);
    const image=c.toDataURL("image/jpeg",.88);return {time:i*.8,image,thumb:image,recommended:i!==4};
   });
  });
  await p.fill("#briefInput","A two-compartment storage tray with rounded corners.");
  await pause(750);
  await click("#continueBrief");
  await p.waitForSelector("#captureGuide svg");
  await pause(2900);
  // Start the actual local Capture dialog using its existing pairing function. Only the server is mocked.
  await p.evaluate(()=>startPair(true));
  await p.waitForSelector("#qr img");
  await pause(2700);
  ready=true;
  await p.evaluate(()=>refreshPhotos());
  await p.waitForSelector(".clipCard");
  await pause(2400);
  await click(".clipCard");
  await p.waitForSelector("#videoReview[open]");
  await pause(850);
  await click("#nextStill");
  await pause(600);
  await click("#allViews");
  await pause(550);
  await click("#videoFrames button:last-child");
  await p.waitForFunction(()=>$("speechText").value.includes("120 millimetres"));
  await click('#clipSteps [data-step="transcriptPanel"]');
  await pause(1400);
  await click("#clipJump");
  await pause(800);
  await click("#draftBrief");
  await p.waitForFunction(()=>$("briefText").value.includes("Storage tray"));
  await pause(1900);
  await click("#clipJump");
  await pause(950);
  await click("#useBrief");
  await p.waitForFunction(()=>!$("videoReview").open&&document.querySelector(".clipCard.used"));
  await pause(2700);
  await click("#projectsButton");
  await p.waitForSelector("#projectHub[open]");
  await pause(1800);
  await click("#hubClose");
  await pause(800);
  assert.deepEqual(errors,[]);
  console.log("Recorded real Capture workflow with test data.");
 }finally{
   const video=p.video();
   await ctx.close();
   if(video){await video.saveAs("motion/CADAVER_1.0.70_live.webm");const orig=await video.path();if(!orig.endsWith("CADAVER_1.0.70_live.webm"))fs.unlinkSync(orig);}
   await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
