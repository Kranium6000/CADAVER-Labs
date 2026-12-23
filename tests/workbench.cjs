const {chromium}=require("playwright-core");
const fs=require("fs"),assert=require("node:assert/strict"),path=require("node:path"),{spawnSync}=require("node:child_process");
(async()=>{
 const browser=await chromium.launch({channel:"msedge",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
 try{
   const p=await browser.newPage({viewport:{width:1500,height:920}});
   const code=fs.readFileSync("Tray.scad","utf8");
   const ico=fs.readFileSync("CADAVER.ico");
   const rows=[],images={},records=[];let session,packageExport=false,diffRequests=0;
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   p.on("console",m=>{if(/Shader Error|VALIDATE_STATUS false/.test(m.text()))errors.push(m.text());});
   await p.route("http://127.0.0.1/**",async route=>{
     const r=route.request(),key=new URL(r.url()).pathname.slice(1);
     if(["","i18n.js","inspection-i18n.js","views.js","app.js","flow.js","three.js","qr.js","peerjs.min.js","direct.js"].includes(key))return route.fulfill({path:"ui/"+(key==="three.js"?"three.min.js":key||"index.html")});
     if(key==="portrait.png")return route.fulfill({contentType:"image/png",body:ico.subarray(ico.readUInt32LE(18),ico.readUInt32LE(18)+ico.readUInt32LE(14))});
     if(key==="init")return route.fulfill({json:{id:"fixture",revision:"r1",name:"Tray",code,variants:{},projects:[{id:"fixture",name:"Tray"}],effects:{labs:{quality:"3",progressive:false,contactAO:"0"}}}});
     if(key==="lab-status")return route.fulfill({json:{connected:false}});
     if(key==="lab-photos")return route.fulfill({json:[]});
     if(key==="lab-history")return route.fulfill({json:rows});
     if(key==="lab-flow")return route.fulfill({json:{}});
     if(key==="lab-session"){session=r.postDataJSON();return route.fulfill({json:{}});}
     if(key==="lab-version-previews"){
       const v=r.postDataJSON();
       if(v.image){images[v.index]=v.image;return route.fulfill({json:{}});}
       return route.fulfill({json:images});
     }
     if(key==="lab-local-version"){
       const v=r.postDataJSON();assert.equal(v.count,rows.length);
       const row={index:rows.length+1,code:v.code,state:v.state,kind:"local",note:v.name,time:v.time,request:{parent:v.parent,message:v.name}};
       rows.push(row);return route.fulfill({json:row});
     }
     if(key==="lab-print-log"){
       const v=r.postDataJSON();if(v.entry)records.push(v.entry);
       return route.fulfill({json:records});
     }
     if(key==="pack-export"){packageExport=true;return route.fulfill({json:{saved:"Tray.cadaverproject"}});}
     if(key==="render"){
       const v=r.postDataJSON();
       if(v.code.includes("module cad_current")){
         diffRequests++;
         const source=path.resolve("cross-version-test.scad"),target=path.resolve("cross-version-test.stl");
         fs.writeFileSync(source,v.code);fs.rmSync(target,{force:true});
         const result=spawnSync(path.resolve("OpenSCAD-2026.12.14-x86-64","openscad.com"),["--backend","Manifold","--export-format","binstl","-o",target,source],{encoding:"utf8"});
         if(result.status!==0||!fs.existsSync(target))return route.fulfill({status:400,body:result.stderr||"Current top level object is empty"});
         return route.fulfill({body:fs.readFileSync(target),contentType:"application/octet-stream"});
       }
       return route.fulfill({path:v.params.height===50?"raised.stl":"smoke.stl"});
     }
     return route.fulfill({json:{}});
   });
   await p.goto("http://127.0.0.1/");
   await p.click("#connectSkip");await p.waitForFunction(()=>projectLoad===null&&!busy&&previousFull);
   await p.waitForFunction(()=>!!versionImages[0]);
   await p.click("#versionsQuick");
   await p.fill("#checkpointName","Initial print");await p.click("#saveCheckpoint");
   await p.waitForFunction(()=>selectedRev===1&&!railSaving&&labRows.length===1);
   assert.equal(rows[0].state.params.height,30);
   assert.equal(await p.locator("#versionCards button").count(),2);
   await p.click("#closeVersions");
   await p.evaluate(()=>{project.code=codeForTest();function codeForTest(){return project.code.replace("height = 30;","height = 50;");} $("code").value=project.code;$("apply").onclick();});
   await p.waitForFunction(()=>!busy&&params.height===50);
   await p.click("#versionsQuick");
   await p.fill("#checkpointName","Taller tray");await p.click("#saveCheckpoint");
   await p.waitForFunction(()=>selectedRev===2&&!railSaving);
   assert.equal(rows[1].state.params.height,50);
   await p.locator("#versionCards button").nth(1).click();
   // An older version can obtain a correct thumbnail without replacing the active model.
   await p.evaluate(()=>{delete versionImages[1];renderVersionRail();});
   await p.click("#versionPreview");
   await p.waitForFunction(()=>!!versionImages[1]&&!railPreviewing);
   assert.equal(await p.evaluate(()=>params.height),50);
   await p.screenshot({path:"Versions.png"});
   await p.click("#versionCompare");
   await p.waitForFunction(()=>!busy&&difference==="version");
   assert.equal(diffRequests,2);
   assert(await p.evaluate(()=>mesh.userData.diff&&mesh.visible));
   assert(await p.isVisible("#diffKey"));
   assert.match(await p.innerText("#diffKey"),/\+.*−/);
   assert(await p.evaluate(()=>mesh.geometry.attributes.cadFace.array.every(x=>Math.abs(x)===1)));
   await p.screenshot({path:"VersionDiff.png"});
   await p.click("#versionExitDiff");await p.waitForFunction(()=>!busy&&previousFull);
   p.once("dialog",d=>d.accept());await p.click("#versionRestore");
   await p.waitForFunction(()=>!busy&&params.height===30);
   assert.equal(await p.evaluate(()=>selectedRev),1);
   await p.click("#closeVersions");
   await p.evaluate(()=>{
     $("over").checked=true;style();
     if($("faceKey").hidden||$("overKey").hidden||!$("diffKey").hidden)throw Error("Missing overhang key");
     const marks=mesh.geometry.attributes.cadFace.array;
     for(let i=0;i<marks.length;i+=3){
       if(![0,2].includes(marks[i])||marks[i]!==marks[i+1]||marks[i]!==marks[i+2])throw Error("Partial face marking");
     }
     $("over").checked=false;style();
     if(!$("faceKey").hidden)throw Error("Inspection key remained visible");
   });
   await p.click("#inspectQuick");
   assert.equal(await p.evaluate(()=>$("axis").selectedIndex),3);
   await p.evaluate(()=>{$("sectionRange").value="25";$("sectionRange").dispatchEvent(new Event("input",{bubbles:true}));});
   assert(await p.evaluate(()=>!!sectionContour));
   await p.screenshot({path:"Section.png"});
   await p.click("#flipSection");assert(await p.evaluate(()=>sectionFlipped));
   await p.click('[data-inspect="explode"]');
   assert(await p.evaluate(()=>explodeGroup.children.length>=2&&!mesh.visible));
   await p.screenshot({path:"Exploded.png"});
   await p.click('[data-inspect="quality"]');
   assert(await p.evaluate(()=>!explodeGroup&&mesh.visible));
   assert.match(await p.innerText("#meshAudit"),/triangles/);
   await p.click("#auditWalls");await p.waitForFunction(()=>!$("auditWalls").disabled);
   assert(await p.innerText("#wallAudit"));
   await p.screenshot({path:"PrintAnalysis.png"});await p.click("#closeInspect");
   await p.keyboard.press("Control+k");await p.fill("#commandSearch","export project package");
   assert.equal(await p.locator("#commandResults button").count(),1);
   await p.screenshot({path:"Commands.png"});await p.keyboard.press("Enter");
   await p.waitForFunction(()=>$("msg").textContent.includes("Tray.cadaverproject"));
   assert(packageExport);
   await p.keyboard.press("Control+k");await p.fill("#commandSearch","print history");await p.keyboard.press("Enter");
   await p.waitForSelector("#printLogDialog[open]");
   await p.click("#newPrintLog");await p.click('[data-result="failed"]');
   await p.fill("#printLogNotes","Test print: check fit");
   await p.click("#savePrintLog");await p.waitForSelector(".print-log-row");
   assert.equal(records.length,1);assert.equal(records[0].version,1);assert.equal(records[0].result,"failed");
   assert.match(await p.innerText("#printLogList"),/check fit/);
   await p.screenshot({path:"PrintHistory.png"});
   await p.click("#closePrintLog");
   await p.fill("#promptText","Local recovery edit");await p.waitForTimeout(1000);
   assert.equal(session.state.lab.draft,"Local recovery edit");assert.equal(session.historyCount,2);
   assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
