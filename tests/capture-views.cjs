const {chromium}=require("playwright-core"),assert=require("node:assert/strict"),fs=require("fs"),http=require("http");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,channel:process.env.CHROME?undefined:"msedge",args:["--no-sandbox"]});
 let packet;
 const server=http.createServer((req,res)=>{
   const name=req.url.slice(1);
   if(name==="clip"&&req.method==="POST"){let parts=[];req.on("data",c=>parts.push(c));req.on("end",()=>{packet=Buffer.concat(parts);res.writeHead(201);res.end();});return;}
   res.setHeader("Content-Type",name?"text/javascript":"text/html");
   if(["views.js","inspection-i18n.js","media.js"].includes(name))return res.end(fs.readFileSync("ui/"+name));
   if(!name)return res.end(fs.readFileSync("ui/capture-local.html"));
   res.writeHead(404);res.end();
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));server.unref();
 try{
   const p=await browser.newPage({viewport:{width:430,height:900}});
   p.on("pageerror",e=>console.error(e.message));
   await p.goto("http://127.0.0.1:"+server.address().port+"/");
   // Encode a genuinely seekable clip, unlike many MediaRecorder blobs.
   const w=320,h=240,fps=12,framesPerFace=8,buf=Buffer.alloc(w*h*3*framesPerFace*6);
   for(let f=0;f<6;f++)for(let n=0;n<framesPerFace;n++)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const inBox=x>45&&x<275&&y>40&&y<200;
     const hole=inBox&&x>62+(f%3)*66&&x<96+(f%3)*66&&y>52+Math.floor(f/3)*86&&y<83+Math.floor(f/3)*86;
     const rgb=hole?[32,30,29]:inBox?[[210,190,154],[161,140,110],[205,205,186],[160,177,168],[126,85,62],[172,146,180]][f]:[49,49,49];
     const off=(((f*framesPerFace+n)*h+y)*w+x)*3;
     buf[off]=rgb[0];buf[off+1]=rgb[1];buf[off+2]=rgb[2];
   }
   const ff=process.env.FFMPEG||(process.platform==="win32"?"node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe":"ffmpeg");
   // Use a file with proper duration metadata for browser seeking.
   const os=require("node:os"),path=require("node:path"),tmp=fs.mkdtempSync(path.join(os.tmpdir(),"cadaver-views-")),clip=path.join(tmp,"views.mp4");
   const result=require("node:child_process").spawnSync(ff,["-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s",w+"x"+h,"-r",String(fps),"-i","-","-c:v","libx264","-pix_fmt","yuv420p","-movflags","+faststart","-y",clip],{input:buf});
   assert.equal(result.status,0,String(result.stderr));const bytes=fs.readFileSync(clip);fs.rmSync(tmp,{recursive:true});
   await p.locator("#movie").setInputFiles({name:"box-views.mp4",mimeType:"video/mp4",buffer:bytes});
   await p.waitForSelector("#framesOnly");
   await p.click("#framesOnly");
   await p.waitForFunction(()=>document.querySelector("#status").textContent.startsWith("Frames saved."),{},{timeout:90000});
   assert(packet);
   const header=packet.readUInt32LE(),n=header&0x3fffffff,frames=JSON.parse(packet.subarray(4,n+4));
   assert(header&0x40000000);assert.equal(packet.length,n+4,"No audio in frames-only packet");
   assert(frames.length>=5&&frames.length<=48);
   const selected=frames.filter(f=>f.recommended);
   assert(selected.length>=4&&selected.length<=18);
   assert(selected.every((f)=>f.image.startsWith("data:image/jpeg;base64,/9j/")));
   assert(frames.every((f,i)=>!i||f.time>=frames[i-1].time));
   fs.writeFileSync("CaptureTestFrames.json",JSON.stringify(frames));
   console.log("Imported a real silent video; selected", selected.length, "of",frames.length,"retained images.");
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
