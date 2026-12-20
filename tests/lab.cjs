const {chromium}=require("playwright-core");
const fs=require("fs"), assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:"msedge",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
  try {
    const p=await browser.newPage({viewport:{width:1500,height:920}});
    const ico=fs.readFileSync("CADAVER.ico");
    const code=fs.readFileSync("Tray.scad","utf8");
    const rows=[];
    let thumbnail;
    p.on("pageerror",console.error);
    await p.route("http://127.0.0.1/**",route=>{
      const r=route.request(), key=new URL(r.url()).pathname.slice(1);
      if(["","i18n.js","app.js","flow.js","three.js","qr.js","peerjs.min.js","direct.js","capture.html"].includes(key)) return route.fulfill({path:"ui/"+(key==="three.js"?"three.min.js":key||"index.html")});
      if(key==="portrait.png") return route.fulfill({contentType:"image/png",body:ico.subarray(ico.readUInt32LE(18),ico.readUInt32LE(18)+ico.readUInt32LE(14))});
      if(key==="init") return route.fulfill({json:{id:"test",projects:[{id:"test",name:"Sample"}],name:"Tray",code,variants:{}}});
      if(key==="thumbnail"){thumbnail=r.postDataJSON().image;return route.fulfill({json:{}});}
      if(key==="lab-photos") return route.fulfill({json:[]});
      if(key==="lab-history") return route.fulfill({json:rows});
      if(key==="lab-demo") {
        rows.push({index:1,request:r.postDataJSON(),note:"Offline demo · Raised the tray from 30 to 50 mm. The lid is unchanged.",code:code.replace("height = 30;","height = 50;")});
        return route.fulfill({json:rows[0]});
      }
      if(key==="render") return route.fulfill({path:r.postDataJSON().params.height===50?"raised.stl":"smoke.stl"});
      return route.fulfill({status:204});
    });
    await p.goto("http://127.0.0.1/");
    await p.waitForFunction("!!previousFull && !busy");
    await p.waitForFunction(()=>document.querySelector("#projectList img")?.src.startsWith("data:image/jpeg;base64,/9j/"));
    assert(thumbnail.length>1000);
    await p.evaluate(()=>{
      Locale.sample("Jag vill ha en mindre låda");
      Locale.sample("Jag vill ha en mindre låda");
      if(document.querySelector("dialog[data-verbatim]"))throw Error("Repeated text triggered suggestion");
      Locale.sample("The handle should be longer");
      Locale.sample("Gör den gärna lite högre");
      if(document.querySelector("dialog[data-verbatim]"))throw Error("Mixed inputs triggered suggestion");
      Locale.sample("Jag behöver ett hål för skruven");
    });
    const preference=p.waitForRequest(r=>r.url().endsWith("/locale"));
    await p.getByText("Byt till svenska",{exact:true}).click();
    assert.equal((await preference).postDataJSON().mode,"sv");
    assert.equal(await p.getAttribute("html","lang"),"sv");
    assert.match(await p.textContent("#steps"),/Beskrivning/);
    assert.equal(await p.inputValue("#language"),"auto");
    await p.selectOption("#uiLanguage","system");
    assert.match(await p.textContent("#steps"),/Brief/);
    await p.evaluate(async()=>{
      const next=await api("render",{params:{height:50}});
      const old=mesh.geometry;
      sliderGesture=true;
      params.height=50;
      display(next,false);
      const plan=motionPlan(old,mesh.geometry,.6);
      if(plan.length!==1||plan[0].delta.z<=0)throw Error("Expected only tray to grow: "+plan.length);
      const positions=mesh.geometry.attributes.position.array.slice();
      await new Promise(resolve=>setTimeout(resolve,950));
      stopMotion?.();
      if(!mesh.visible||positions.some((v,i)=>mesh.geometry.attributes.position.array[i]!==v))throw Error("Motion did not restore STL");
    });
    await p.reload();
    await p.waitForFunction("!!previousFull && !busy");
    await p.click("#demoRun");
    await p.waitForTimeout(600); console.log(await p.evaluate(()=>[document.getElementById("connection").textContent,params.height,labRows.length]));
    await p.waitForFunction("!busy && params.height===50");
    await p.evaluate(()=>{
      pitch=.84; yaw=.45; zoom=1.1; draw();
      const p=mesh.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const point=new V().fromBufferAttribute(p,i);
        if(point.z>46 && point.y<0 && point.x>0){
          anchor=point.toArray().map(x=>+x.toFixed(2));
          break;
        }
      }
      if(!anchor) throw Error("No point");
      pointButtons();
      updateMark();
      $("promptText").value="Round this corner a little more. Keep the lid flush.";
    });
    await p.waitForTimeout(1100);
    await p.screenshot({path:"Compact.png"});
    await p.click("#layout");
    await p.waitForTimeout(400);
    await p.screenshot({path:"Split.png"});
    await p.click("#backChat");await p.click("#historyBox summary");
    await p.click("#revisions button:first-child");
    await p.waitForFunction("!busy && params.height===30");
    await p.reload();
    await p.waitForFunction("!busy && labRows.length===1");
    assert.equal(await p.locator("#revisions button").count(),2);
  await require("./capture.cjs")(browser,await p.locator("#view").screenshot());
  await require("./direct.cjs")(browser);
    await p.evaluate(()=>{
      zoom=18;yaw=.32;pitch=.47;draw();
      const p=fibres.geometry.attributes.position;
      let best=Infinity;
      for(let i=0;i<p.count;i+=66){
        const point=new V().fromBufferAttribute(p,i);
        const score=point.distanceTo(new V(15,-39,30));
        if(score<best){best=score;target.copy(point);}
      }
      draw();
      if(!Number.isFinite(best))throw Error("Missing frizz");
    });
    await p.locator("#view").screenshot({path:"Frizz.png"});
    await p.evaluate(()=>{
      $("color").value="#8fbccc";$("finish").selectedIndex=2;style();
      if(!fibres.material.color.equals(mesh.material.color)||fibres.material.metalness!==mesh.material.metalness||fibres.material.roughness!==mesh.material.roughness)throw Error("Frizz material mismatch");
    });
    const home={welcome:true,name:"",code:"// CADAVER LABS blank project",variants:{},projects:[{name:"Handle",id:"Handle.scad",edited:1700000000000},{name:"Organizer",id:"Organizer.scad",image:thumbnail,edited:1750000000000}]};
    await p.route("http://127.0.0.1/home",r=>r.fulfill({json:home}));
    await p.route("http://127.0.0.1/new",r=>r.fulfill({json:{name:"Sample",code:"// CADAVER LABS blank project",variants:{}}}));
    await p.route("http://127.0.0.1/lab-history",r=>r.fulfill({json:[]}));
    await p.route("http://127.0.0.1/lab-analyze",r=>r.fulfill({json:{note:"Tray",details:[{label:"Width",kind:"estimated",value:"80 mm",source:"Brief"}],questions:[{label:"Height?",options:["50 mm"]}]}}));
    await p.route("http://127.0.0.1/lab-send",r=>{
      const request=r.request().postDataJSON();
      return r.fulfill({json:{index:1,request,code,note:"Draft"}});
    });
    p.setDefaultTimeout(7500);
    await p.click("#newProject");
    await p.click("#continueBrief");
    assert.match(await p.innerText("#briefHint"),/one sentence/);
    assert(await p.locator("#steps button").nth(2).isDisabled());
    await p.fill("#briefInput","A tray");
    assert.doesNotMatch(await p.innerText("#briefHint"),/one sentence/);
    assert(await p.locator("#dims").isHidden());
    assert.match(await p.innerText("#msg"),/New project/);
    assert.equal(await p.inputValue("#projectTitle"),"A tray");
    await p.fill("#projectTitle","Sample");
    await p.fill("#briefInput","A tray with a lid");
    assert.equal(await p.inputValue("#projectTitle"),"Sample");
    assert.equal(await p.locator("#projectList strong").first().innerText(),"Organizer");
    const creation=p.waitForRequest(r=>r.url().endsWith("/new"));
    await p.screenshot({path:"Brief.png"});
    await p.click("#continueBrief");
    assert.equal((await creation).postDataJSON().title,"Sample");
    await p.click("#analyze");
    await p.waitForSelector("#questions input");
    assert.match(await p.innerText("#questionCount"),/1 of 1/);
    await p.check("#detailsReview input[type=checkbox]");
    await p.click("#generate");
    assert(await p.locator("#questions input").evaluate(el=>el===document.activeElement));
    await p.click("#questions button:first-of-type");
    assert.match(await p.innerText("#questionCount"),/Ready/);
    await p.fill("#refNotes","Use PETG");
    assert(await p.locator("#generate").isHidden());
    await p.click("#analyze");
    await p.waitForSelector("#questions input");
    assert.equal(await p.inputValue("#questions input"),"50 mm");
    const confirmed=p.locator("#detailsReview input[type=checkbox]");
    assert(!await confirmed.isChecked());
    await confirmed.check();
    await p.fill("#detailsReview input[type=text]","82 mm");
    assert(!await confirmed.isChecked());
    await p.selectOption("#detailsReview select","measured");
    await p.click("#generate");
    assert(await confirmed.evaluate(el=>el===document.activeElement));
    await confirmed.check();
    await p.screenshot({path:"References.png"});
    await p.click("#generate");
    await p.waitForFunction("stageIndex===2 && !busy && labRows.length===1");
    assert.equal(await p.evaluate(()=>labRows[0].request.workflow.answers[0].answer),"50 mm");
    const detail=await p.evaluate(()=>labRows[0].request.workflow.details[0]);
    assert.equal(detail.kind,"measured");assert.equal(detail.value,"82 mm");
    await p.click("#approve");await p.waitForSelector("#savePrint");
    assert(await p.locator("#export").isHidden());
    assert.match(await p.innerText("#printNext"),/filename for each part/);
    assert.equal(await p.innerText("#savePrint"),"Export 2 STL files");
    await p.locator("#parts input").last().uncheck();
    await p.waitForFunction("!busy && !document.getElementById('savePrint').disabled");
    assert.match(await p.innerText("#printNext"),/save your STL/);
    await p.screenshot({path:"Final.png"});
    await p.click("#returnDesign");await p.waitForSelector("#chat");
    await p.evaluate(()=>{
      anchor=[1,2,3];extraPoints=[[4,5,6],[7,8,9]];pointButtons();
      $("pointList").children[1].click();
      if($("pointList").children.length!==2||!$("pointList").children[1].textContent.startsWith("2 · 7"))throw Error("Renumber failed");
      $("promptText").value="Change 1 and 2";
    });
    const outgoing=p.waitForRequest(r=>r.url().endsWith("/lab-send"));
    await p.click("#submitTurn");
    assert.deepEqual((await outgoing).postDataJSON().points,[{number:1,xyz_mm:[1,2,3]},{number:2,xyz_mm:[7,8,9]}]);
    await p.route("http://127.0.0.1/init",r=>r.fulfill({json:{...home,locale:"system"}}));
    await p.addInitScript(()=>window.windowsLanguage="sv");
    await p.route("http://127.0.0.1/recent",r=>r.fulfill({json:{...home,welcome:false,name:"Handle"}}));
    await p.route("http://127.0.0.1/lab-flow",r=>r.fulfill({json:{brief:"A saved brief"}}));
    let renderCount=0;
    p.on("request",r=>{if(r.url().endsWith("/render"))renderCount++;});
    await p.reload();
    await p.waitForSelector("#projectList button");
    assert.equal(await p.getAttribute("html","lang"),"sv");
    assert.equal(await p.inputValue("#briefInput"),"");
    assert.doesNotMatch(await p.innerText("body"),/Tray|Explore sample/);
    await p.fill("#briefInput","Jag behöver ett nytt handtag.");
    assert.equal(await p.inputValue("#projectTitle"),"Nytt handtag");
    await p.fill("#briefInput","");
    for(const width of [780,1500]){
      await p.setViewportSize({width,height:920});
      const rail=await p.locator("#projectRail").boundingBox(), form=await p.locator("#briefInput").boundingBox();
      assert(rail.x+rail.width<form.x && form.width>350 && form.height<250,"Project sidebar overlaps Brief");
      assert(await p.locator("#continueBrief").evaluate(el=>el.getBoundingClientRect().bottom<innerHeight));
    }
    await p.waitForFunction(()=>document.querySelector("#projectList img")?.naturalWidth===160);
    assert.equal(await p.locator("#projectList time").count(),2);
    await p.screenshot({path:"Start.png"});
    const reopening=p.waitForRequest(r=>r.url().endsWith("/recent"));
    await p.locator("#projectList button").last().click();
    assert.equal((await reopening).postDataJSON().id,"Handle.scad");
    await p.waitForSelector("#refs");
    assert.equal(await p.textContent("#description"),"A saved brief");
    assert.equal(renderCount,0);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
