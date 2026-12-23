const {chromium}=require("playwright-core");
const fs=require("fs"), assert=require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({channel:"msedge",args:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
  try {
    const p=await browser.newPage({viewport:{width:1500,height:920}});
    const ico=fs.readFileSync("CADAVER.ico");
    const code=fs.readFileSync("Tray.scad","utf8");
    const rows=[];
    let thumbnail,connected=false;
    const errors=[];
    p.on("pageerror",e=>{errors.push(e.message);console.error(e);});
    p.on("console",m=>{if(/Shader Error|VALIDATE_STATUS false/.test(m.text()))errors.push(m.text());});
    await p.route("http://127.0.0.1/**",route=>{
      const r=route.request(), key=new URL(r.url()).pathname.slice(1);
      if(["","i18n.js","inspection-i18n.js","views.js","app.js","flow.js","three.js","qr.js","peerjs.min.js","direct.js","capture.html"].includes(key)) return route.fulfill({path:"ui/"+(key==="three.js"?"three.min.js":key||"index.html")});
      if(key==="portrait.png") return route.fulfill({contentType:"image/png",body:ico.subarray(ico.readUInt32LE(18),ico.readUInt32LE(18)+ico.readUInt32LE(14))});
      if(key==="lab-logout"){connected=false;return route.fulfill({json:{}});}
      if(key==="lab-status")return route.fulfill({json:{connected}});
      if(key==="init") return route.fulfill({json:{id:"test",effects:{labs:{contactAO:"0",progressive:false}},projects:[{id:"test",name:"Sample"}],name:"Tray",code,variants:{}}});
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
    await p.waitForSelector("#connectSkip");
    await p.keyboard.press("Escape");
    assert(await p.isVisible("#startup"));
    connected=true;
    await p.click("#connectRetry");
    await p.waitForFunction("!!previousFull && !busy");
    await p.waitForFunction(()=>document.querySelector("#projectList img")?.src.startsWith("data:image/jpeg;base64,/9j/"));
    assert(thumbnail.length>1000);
    for(const width of [780,960,1280,1500]){
      await p.setViewportSize({width,height:920});
      assert(await p.locator("header").evaluate(el=>{
        const bounds=el.getBoundingClientRect();
        const pic=el.querySelector(".portrait");
        return pic.naturalWidth>0 && getComputedStyle(pic).objectFit==="contain" &&
          el.scrollWidth<=el.clientWidth && [pic,...el.querySelectorAll(".brandType svg")].every(node=>{
            const b=node.getBoundingClientRect();
            return b.width>=50 && b.height>=14 && b.top>bounds.top && b.bottom<bounds.bottom;
          });
      }),"Clipped Labs branding at "+width);
      assert(await p.locator("header").evaluate(el=>el.scrollHeight<=el.clientHeight),"Vertical toolbar overflow");
    }
    assert.equal(await p.innerText("#accountMenu"),"•••");
    assert.equal(await p.locator("#accountSlot,#accountBar,#login,#verify").count(),0);
    await p.click("#accountMenu");
    await p.click("#disconnect");
    await p.waitForSelector('#accountMenu[data-online="false"]');
    assert.equal(await p.innerText("#accountMenu"),"Connect ChatGPT");
    connected=true;
    await p.click("#accountMenu");
    await p.waitForSelector('#accountMenu[data-online="true"]');
    assert(!await p.isVisible("#startup"));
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
    await p.click("#settingsButton");
    assert(await p.isVisible("#languageSlot"));
    await p.selectOption("#uiLanguage","system");
    await p.click("#replayTour");
    for(let i=0;i<4;i++){
      await p.waitForSelector("#tourArt svg");
      assert((await p.innerText("#tourTitle")).startsWith("0"+(i+1)));
      if(i===2)await p.screenshot({path:"Tour.png"});
      await p.click("#tourNext");
    }
    await p.locator("#prefNav button").nth(2).click();
    assert.equal(await p.inputValue("#finish"),"Bone");
    await p.evaluate(()=>dockMotion?.finished);
    assert(await p.evaluate(()=>$("settings").contains(canvas)&&view.getBoundingClientRect().right<=$("prefSheet").getBoundingClientRect().left+1));
    const orbitStart=await p.evaluate(()=>yaw);
    const viewport=await p.locator("#scene").boundingBox();
    await p.mouse.move(viewport.x+viewport.width/2,viewport.y+viewport.height/2);
    await p.mouse.down();await p.mouse.move(viewport.x+viewport.width/2+40,viewport.y+viewport.height/2);await p.mouse.up();
    assert.notEqual(await p.evaluate(()=>yaw),orbitStart);
    await p.selectOption("#finish","Satin");
    assert.equal(await p.evaluate(()=>mesh.material.roughness),.38);
    await p.selectOption("#finish","Bone");
    await p.evaluate(()=>{
      const floorShader={vertexShader:T.ShaderLib.shadow.vertexShader,uniforms:T.ShaderLib.shadow.uniforms,fragmentShader:T.ShaderLib.shadow.fragmentShader};
      softenShadow(floorShader);
      if(!floorShader.fragmentShader.includes("gl_FragColor.a+="))throw Error("Missing floor alpha dither");
      const solid={uniforms:{...T.ShaderLib.standard.uniforms},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
      boneSurface(solid);
      if(!solid.vertexShader.includes("boneP=boneRest;"))throw Error("Bone uses animated coordinates");
      if(!solid.fragmentShader.includes("studioSpin * reflectVec"))throw Error("Studio reflection not linked");
      for(const token of ["studioProjection[j]","gl_FragColor.rgb+=","float growth="])
        if(!solid.fragmentShader.includes(token))throw Error("Missing shader stage "+token);
      if(solid.fragmentShader.includes("gl_FragColor.a+="))throw Error("Solid opacity changed");
    });
    assert(await p.evaluate(()=>areaShader.includes("depthSlope")&&shadowKernel.includes("areaVisibility")&&studioLightingChunk.includes("RE_Direct(directLight")));
    await p.evaluate(()=>{
      const pos=mesh.geometry.attributes.position.array.slice();
      for(const id of ["scattering","fibreStrength","poreDepth"]){
        const el=$(id),initial=el.value;
        el.value="0";el.dispatchEvent(new Event("input",{bubbles:true}));
        if(preferences()[id]!=="0")throw Error("Missing material preference");
        el.value=initial;el.dispatchEvent(new Event("input",{bubbles:true}));
      }
      if(pos.some((v,i)=>mesh.geometry.attributes.position.array[i]!==v))throw Error("Appearance changed model");
    });
    await p.evaluate(()=>{
      for(const mm of [1,6]){
        const testBox=new T.BoxGeometry(10,10,mm);
        testBox.computeBoundingBox();
        const entry=lightEntry(testBox,new V(0,0,1)),pixel=new Uint8Array(4);
        renderer.readRenderTargetPixels(entry.depth,entry.depth.width/2,entry.depth.height/2,1,1,pixel);
        const first=pixel.reduce((sum,c,i)=>sum+c*256**(i-4),0);
        const back=new V(0,0,-mm/2).applyMatrix4(entry.projection).z*.5+.5;
        if(Math.abs((back-first)*entry.span-mm)>.02)throw Error("Rim depth "+mm+" "+pixel);
        testBox.dispose();
        if(lightEntries.has(testBox))throw Error("Leaked rim target");
      }
      const sample=new T.BoxGeometry(10,10,10).toNonIndexed(),before=sample.attributes.position.array.slice();
      prepareBevel(sample);
      if(creaseLines.get(sample).length)throw Error("Convex cube should have no patina");
      if(!sample.userData.closedExterior)throw Error("Closed box misclassified");
      const starts=sample.attributes.rimStart.array;
      if(new Set(starts).size!==6||starts.includes(0))throw Error("Cube surface grouping");
      const cubeTree=bevelFields.get(sample).image.data;
      // Four leaves plus three internal boxes per face, no diagonal.
      for(const i of starts)if(cubeTree[i*4+3]-i!==22)throw Error("Cube diagonal");
      if(before.some((v,i)=>sample.attributes.position.array[i]!==v))throw Error("Geometry changed");
      if(sample.attributes.normal.array.some(x=>x!==0&&Math.abs(x)!==1))throw Error("Sharp cube rounded");
      const cylinder=new T.CylinderGeometry(8,8,12,32,1,false).toNonIndexed();
      for(const [i,x] of cylinder.attributes.position.array.entries())if(Math.abs(x)<1e-9)cylinder.attributes.position.array[i]=0;
      cylinder.computeVertexNormals();prepareBevel(cylinder);
      const n=cylinder.attributes.normal,p=cylinder.attributes.position;
      for(let j=0;j<n.count;j++){
        if(Math.abs(n.getY(j))>.99)continue;
        const start=cylinder.attributes.rimStart.getX(j);
        if(!start||start!==cylinder.attributes.rimStart.getX(0))throw Error("Split cylinder wall");
        if(bevelFields.get(cylinder).image.data[4*start+3]-start!==64*6-2)
          throw Error("Cylinder wall must see all 64 rim segments");
        if((p.getX(j)*n.getX(j)+p.getZ(j)*n.getZ(j))/8<.9999)throw Error("Facet band on cylinder");
      }
      cylinder.dispose();
      sample.dispose();
      // Floor + inside wall share an inward crease. Nearby detached
      // triangles must remain clean even inside the volume filter radius.
      const corner=new T.BufferGeometry();
      corner.setAttribute("position",new T.Float32BufferAttribute([
        0,0,0, 1,0,0, 0,1,0,  1,0,0, 1,1,0, 0,1,0,
        0,0,0, 0,1,0, 0,0,1,
        0,0,.01, 1,0,.01, 0,1,.01
      ],3));
      corner.computeVertexNormals();prepareBevel(corner);
      if(corner.attributes.recess.array.some((v,i)=>v!==Number(i<9)))throw Error("Stain crossed a separate surface");
      corner.dispose();
      const grazing=new T.BufferGeometry();
      grazing.setAttribute("position",new T.Float32BufferAttribute([
        0,0,0, 1,0,0, 101,.01,0, 1,0,0, 0,0,0, 0,0,1,
        101,.01,0, 1,0,0, 50,.002,0
      ],3));
      grazing.computeVertexNormals();prepareBevel(grazing);
      if(grazing.userData.closedExterior)throw Error("Open sheet misclassified");
      const start=grazing.attributes.rimStart.getX(0),tree=bevelFields.get(grazing).image.data;
      if(!start||start!==grazing.attributes.rimStart.getX(6)||tree[4*start+3]!==start+4)
        throw Error("Split grazing surface");
      const ends=[tree[4*start],tree[4*start+4]].sort((a,b)=>a-b);
      if(ends[0]!==0||ends[1]!==1)throw Error("Unbounded tangent");
      grazing.dispose();
      $("bevel").value=0;style();
      if(mesh.material.onBeforeCompile!==bevelBone||bevelWidth.value!==0)throw Error("Bevel off");
      $("bevel").value=.12;style();
      if(mesh.material.onBeforeCompile!==bevelBone)throw Error("Bevel on");
    });
    await p.uncheck("#softShadows");await p.check("#softShadows");
    await p.screenshot({path:"Settings.png"});
    await p.click("#prefsClose");
    await p.waitForFunction(()=>view.parentElement.tagName==="MAIN");
    assert.match(await p.textContent("#steps"),/Brief/);
    await p.evaluate(async()=>{
      const next=await api("render",{params:{height:50}});
      const old=mesh.geometry;
      sliderGesture=true;
      params.height=50;
      display(next,false);
      const plan=motionPlan(old,mesh.geometry,.6);
      if(plan.length!==1||plan[0].delta.z<=0)throw Error("Expected only tray to grow: "+plan.length);
      // Sample both animation phases deterministically, even on a slow GPU.
      function checkRest(g,move){
        const {position,boneRest}=g.attributes,base=position.array.slice();
        if(!boneRest||boneRest.array===position.array)throw Error("Missing independent rest coordinates");
        try{
          move(base,position.array);
          if(!base.some((v,i)=>Math.abs(v-position.array[i])>.001))throw Error("Stationary test frame");
          if(base.some((v,i)=>v!==boneRest.array[i]))throw Error("Material slid during motion");
        }finally{position.array.set(base);position.needsUpdate=true;}
      }
      checkRest(old,(base,out)=>approach(plan,base,out,.5));
      checkRest(mesh.geometry,(base,out)=>recoil(plan,base,.6).apply(out,.03));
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
    const plainView=await p.locator("#view").screenshot();
    await p.evaluate(()=>{
      const pos=mesh.geometry.attributes.position.array,before=pos.slice();
      $("finish").value="Polished bone";$("bevel").value=0;$("patina").value=0;applyView();
      if($("patinaRow").hidden||stainAmount.value!==0||mesh.material.onBeforeCompile!==polishedBevel||bevelWidth.value!==0)
        throw Error("Polished bone without bevel");
      const g=mesh.geometry,field=bevelFields.get(g);
      if(!field||!g.attributes.patchWidth.array.some(x=>x<1.5)||
        !g.attributes.patchWidth.array.some(x=>x>6))throw Error("Missing geometry-dependent stroke field");
      if(!creaseLines.get(g).length)throw Error("Missing tray recesses");
      $("bevel").value=.12;$("patina").value=58;applyView();
      if(preferences().finish!=="Polished bone"||preferences().patina!=="58"||
        stainAmount.value!==.58||mesh.material.onBeforeCompile!==polishedBevel||
        bevelFields.get(g)!==field||mesh.material.roughness!==.26)throw Error("Polished controls");
      if(renderer.capabilities.isWebGL2&&renderer.extensions.has("EXT_color_buffer_float")&&!mesh.material.envMap)
        throw Error("Missing studio reflection");
      if(before.some((v,i)=>pos[i]!==v))throw Error("Polish modified positions");
    });
    assert.deepEqual(errors,[]);
    const polishedView=await p.locator("#view").screenshot();
    assert(!plainView.equals(polishedView));
    await p.evaluate(()=>{
      // Compare only the WebGL framebuffer at the same camera pose, without
      // DOM overlays, focus, transitions or PNG encoder differences.
      const gl=renderer.getContext();
      function readView(){
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        const pixels=new Uint8Array(w*h*4);
        draw();
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      }
      const baseline=readView(),pos=mesh.geometry.attributes.position.array,before=pos.slice();
      $("finish").value="Carved bone";$("carving").value=0;applyView();
      const zero=readView();
      const changed=zero.reduce((n,x,i)=>n+(x!==baseline[i]),0);
      if(changed)throw Error("Zero carving changed "+changed+" channels out of "+baseline.length);
      if($("carvingRow").hidden||strokeStrength.value!==0||preferences().carving!=="0")
        throw Error("Carving zero");
      $("carving").value=50;applyView();
      if(!readView().some((x,i)=>Math.abs(x-zero[i])>4))throw Error("No carved relief");
      if(strokeStrength.value!==.5||preferences().finish!=="Carved bone")throw Error("Carving control");
      if(before.some((v,i)=>pos[i]!==v))throw Error("Carving modified positions");
    });
    const carvedView=await p.locator("#view").screenshot();
    assert(!polishedView.equals(carvedView),"Carving has no visible effect");
    // Track the same point during a 4 mm translation of the vertices.
    await p.evaluate(()=>{
      const pos=mesh.geometry.attributes.position;
      for(let j=0;j<pos.count;j++)pos.array[3*j]+=4;
      pos.needsUpdate=true;target.x+=4;draw();
    });
    const translatedView=await p.locator("#view").screenshot();
    await p.evaluate(()=>{
      const {position,boneRest}=mesh.geometry.attributes;
      position.array.set(boneRest.array);position.needsUpdate=true;target.x-=4;draw();
    });
    const rimPose=await p.evaluate(()=>{
      const previous=[zoom,yaw,pitch,...target.toArray()];
      zoom=35;yaw=Math.PI/4;pitch=.47;target.set(56.25,-35.25,30);draw();
      return previous;
    });
    const corners=await p.evaluate(()=>{
      const previous=$("studioAngle").value,shots=[];
      const s=studioShadow;
      if(s.count.value!==25||s.keyCount.value!==16||!s.target)throw Error("Missing studio depth atlas");
      const count=s.builds;draw();
      if(count!==s.builds)throw Error("Camera invalidated studio cache");
      for(const angle of [0,-5,5]){
        $("studioAngle").value=angle;applyView();
        shots.push(renderer.domElement.toDataURL().split(",")[1]);
      }
      if(s.builds<count+2)throw Error("Stale studio angle");
      $("softShadows").checked=false;applyView();
      if(s.target||s.count.value)throw Error("Retained studio shadows");
      $("studioAngle").value=previous;$("softShadows").checked=true;applyView();
      return shots;
    });
    const frames=await p.evaluate(()=>{
      const gl=renderer.getContext(),shots=[];
      function frame(mm,save=false){
        const el=$("bevel");el.value=String(mm);
        el.dispatchEvent(new Event("input",{bubbles:true}));
        if(bevelWidth.value!==mm||$("bevelValue").textContent!==mm.toFixed(2)+" mm")throw Error("Bevel input "+mm);
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,data=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
        if(save)shots.push(gl.canvas.toDataURL().split(",")[1]);
        return data;
      }
      const initial=frame(.12),zero=frame(0,true);
      const difference=(a,b)=>a.reduce((n,x,i)=>n+Math.abs(x-b[i]),0);
      const scores=[.06,.24,.4].map(mm=>difference(zero,frame(mm,true)));
      const errors=[difference(zero,frame(0)),difference(initial,frame(.12))];
      for(const finish of ["Bone","Carved bone"]){$("finish").value=finish;applyView();}
      errors.push(difference(initial,frame(.12)));
      const signal=difference(initial,zero);
      if(!(scores[0]>0&&scores[0]<signal&&signal<scores[1]&&scores[1]<scores[2])||
         errors.some(n=>n>signal*.001))throw Error("Bevel response "+JSON.stringify({signal,scores,errors}));
      return {shots,signal,scores,errors};
    });
    const [off,thin,medium,wide]=frames.shots.map(s=>Buffer.from(s,"base64"));
    console.log("Bevel response",frames.signal,frames.scores,frames.errors);
    // Sample a 90 degree edge symmetrically. The normal must turn only
    // once, continuously, with greatest setback at the original seam.
    console.log("Fillet profile",await p.evaluate(()=>{
      const geo=new T.BoxGeometry(10,10,10).toNonIndexed(),probe=new T.MeshStandardMaterial();
      const scene=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,.1,80);
      const rt=new T.WebGLRenderTarget(128,128),previous=renderer.getRenderTarget(),width=bevelWidth.value;
      try{
        prepareBevel(geo);geo.setAttribute("boneRest",geo.attributes.position);
        bevelMaterials.set(probe,bevelFields.get(geo));
        probe.onBeforeCompile=function(shader){
          bevelShader.call(this,shader);
          shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",
            "gl_FragColor=vec4(travel,0.,surfaceN.z,1.);return;");
        };
        scene.add(new T.Mesh(geo,probe));
        eye.position.set(0,-15,15);eye.up.set(0,0,1);eye.lookAt(0,-5,5);
        bevelWidth.value=.4;renderer.setRenderTarget(rt);renderer.render(scene,eye);
        const row=new Uint8Array(512);
        renderer.readRenderTargetPixels(rt,64,0,1,128,row);
        let maxStep=0,minStep=0,asymmetry=0;
        for(let i=1;i<128;i++){
          const step=row[i*4+2]-row[i*4-2];
          maxStep=Math.max(step,maxStep);minStep=Math.min(minStep,step);
          asymmetry=Math.max(asymmetry,Math.abs(row[i*4]-row[(127-i)*4]));
        }
        const center=row[256];
        if(row[2]>1||row[510]<254||maxStep>24||minStep< -1||center<31||center>38||asymmetry>2)
          throw Error("Fillet discontinuity "+JSON.stringify({maxStep,minStep,center,asymmetry}));
        // Invert the cube to look into an internal junction. Its exact
        // crease must have peak coverage on both sides at any bevel width.
        const inward=geo.clone(),v=inward.attributes.position;
        for(let i=0;i<v.count;i+=3){
          const a=new T.Vector3().fromBufferAttribute(v,i),b=new T.Vector3().fromBufferAttribute(v,i+1);
          v.setXYZ(i,...b.toArray());v.setXYZ(i+1,...a.toArray());
        }
        inward.computeVertexNormals();prepareBevel(inward);inward.setAttribute("boneRest",v);
        const mask=new T.MeshStandardMaterial();
        bevelMaterials.set(mask,bevelFields.get(inward));
        mask.onBeforeCompile=function(shader){
          bevelShader.call(this,shader);
          shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",
            "gl_FragColor=vec4(joint,abs(travel),0.,1.);return;");
        };
        scene.clear();scene.add(new T.Mesh(inward,mask));eye.position.set(0,0,0);eye.lookAt(0,-5,5);
        for(const width of [0,.12,.4]){
          bevelWidth.value=width;renderer.render(scene,eye);
          renderer.readRenderTargetPixels(rt,64,0,1,128,row);
          if(row[252]<250||row[256]<250||row[0]>1||row[508]>1)throw Error("Patina missed seam "+row[252]+"/"+row[256]);
          for(let k=1;k<128;k++){
            const slope=row[k*4]-row[k*4-4];
            if(row[k*4+1]||Math.abs(row[k*4]-row[(127-k)*4])>2||(k<64?slope< -1:slope>1))
              throw Error("Inverted joint profile "+k+" at "+width);
          }
        }
        inward.dispose();mask.dispose();
        return {maxStep,minStep,center,asymmetry};
      }finally{
        bevelWidth.value=width;renderer.setRenderTarget(previous);rt.dispose();probe.dispose();geo.dispose();
      }
    }));
    await p.evaluate(([z,y,t,...point])=>{zoom=z;yaw=y;pitch=t;target.fromArray(point);draw();},rimPose);
    const comparison=await browser.newPage();
    await comparison.setViewportSize(await p.locator("#view").evaluate(el=>({width:el.clientWidth,height:el.clientHeight*10})));
    await comparison.setContent('<style>body{margin:0}img{display:block}</style>'+
      [polishedView,carvedView,translatedView,off,thin,medium,wide,...corners.map(x=>Buffer.from(x,"base64"))].map(b=>'<img src="data:image/png;base64,'+b.toString("base64")+'">').join(""));
    await comparison.locator("body").screenshot({path:"Frizz.png"});
    await comparison.close();
    await p.evaluate(()=>{zoom=1.1;box.getCenter(target);draw();});
    const center=await p.locator("#scene").boundingBox();
    const cx=center.x+center.width/2,cy=center.y+center.height/2;
    const pose=()=>p.evaluate(()=>[yaw,pitch,zoom,...target.toArray()]);
    const initialPose=await pose();
    await p.mouse.move(cx,cy);await p.keyboard.down("Shift");
    await p.mouse.down({button:"right"});await p.mouse.move(cx+120,cy);await p.mouse.up({button:"right"});
    await p.keyboard.up("Shift");
    assert.deepEqual(await pose(),initialPose);
    await p.evaluate(()=>{
      if(preferences().studioAngle!=="66"||studioSpin.value.elements[0]>.6)throw Error("Studio drag");
      if(lightEntries.get(mesh.geometry).dir.distanceTo(rimLight.position.clone().normalize())>.0001)throw Error("Rim axis");
    });
    await p.mouse.down({button:"right"});await p.mouse.move(cx+90,cy+20);await p.mouse.up({button:"right"});
    assert.notDeepEqual(await pose(),initialPose);
    await p.evaluate(()=>{
      if($("studioAngle").value!=="66")throw Error("Pan rotated lights");
      box.getCenter(target);$("studioAngle").value=0;applyView();
    });
    const directView=await p.locator("#view").screenshot();
    await p.evaluate(()=>{
      $("contactAO").value=64;$("progressive").checked=true;applyView();
      const last=settlePass.epoch;
      drag={id:-1};draw();drag=null;
      if(settlePass.targets?.uniforms.ao.value!==.64||settlePass.count!==0)throw Error("AO missing during orbit");
      draw();refineView(last);
      if(settlePass.count)throw Error("Old sample used after camera changed");
    });
    await p.waitForFunction(()=>settlePass.count===8,null,{timeout:180000});
    assert.deepEqual(errors,[]);
    const stillView=await p.locator("#view").screenshot();
    assert(!directView.equals(stillView));
    const savedQuality=await p.evaluate(()=>preferences());
    await p.evaluate(()=>{
      if(preferences().quality!=="6")throw Error("Expected Ultra by default");
      window.testPositions=mesh.geometry.attributes.position.array.slice();
    });
    for(const level of [5,4,3,2,1,0]){
      await p.evaluate(level=>{
        $("quality").value=level;$("quality").dispatchEvent(new Event("input",{bubbles:true}));
        if(renderTier!==level||preferences().quality!==String(level))throw Error("Quality not applied");
        if(level<6&&fibres?.visible)throw Error("Frizz below Ultra");
        if(level<5&&boneScatter.value!==0)throw Error("Scattering active");
        if(level<4&&settlePass.targets)throw Error("Retained idle buffers");
        if(level<3&&mesh.material.envMap)throw Error("Retained studio map");
        if(level<2&&(!mesh.material.isMeshLambertMaterial||key.castShadow))throw Error("Minimum too heavy");
        if(level===0&&(!rasterPass||grid.visible||!$("qualityPanel").classList.contains("corrupt")))
          throw Error("Missing ASCII");
      },level);
    }
    const rasterViewShot=await p.locator("#view").screenshot();
    await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx-75,cy+18);await p.mouse.up();
    assert.notDeepEqual(await pose(),initialPose);
    assert(!rasterViewShot.equals(await p.locator("#view").screenshot()));
    await p.evaluate(()=>openPrefs(2));
    const stops=p.locator("#qualityStops span"),quality=p.locator("#quality");
    assert.equal(await stops.count(),7);
    async function checkStop(n){
      assert.equal(await quality.inputValue(),String(n));
      assert.equal(await stops.evaluateAll(nodes=>nodes.findIndex(el=>el.classList.contains("active"))),n);
      assert.equal(await p.locator("#qualityStops .passed").count(),n);
      assert(await quality.evaluate((slider,index)=>{
        const dot=document.querySelector("#qualityStops .active").getBoundingClientRect();
        const rail=slider.getBoundingClientRect(),width=parseFloat(getComputedStyle(slider).getPropertyValue("--knob"));
        return Math.abs(dot.x+dot.width/2-(rail.x+width/2+(rail.width-width)*index/6))<1;
      },n));
      assert.equal(await p.evaluate(()=>renderTier),n);
    }
    await checkStop(0);
    const centers=await stops.evaluateAll(items=>items.map(el=>{
      const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];
    }));
    await p.mouse.click(...centers[2]);await checkStop(2);
    await quality.press("ArrowLeft");await checkStop(1);
    await quality.press("ArrowLeft");await checkStop(0);
    await p.mouse.move(...centers[0]);await p.mouse.down();
    await p.mouse.move(...centers[1]);await checkStop(1);
    await p.mouse.move(...centers[3]);await p.mouse.up();await checkStop(3);
    await quality.press("ArrowRight");await checkStop(4);
    await p.screenshot({path:"Settings.png"});
    await p.mouse.click(...centers[6]);await checkStop(6);
    await p.click("#prefsClose");
    await p.waitForFunction(()=>view.parentElement.tagName==="MAIN"&&view.clientWidth>0);
    await p.evaluate(()=>{
      $("quality").value=6;applyView();
      if(rasterPass||!mesh.material.isMeshStandardMaterial||!boneScatter.value)throw Error("Ultra not restored");
      if(window.testPositions.some((v,i)=>mesh.geometry.attributes.position.array[i]!==v))throw Error("Quality edited geometry");
      delete window.testPositions;
    });
    assert.deepEqual(await p.evaluate(()=>preferences()),savedQuality);
    await p.evaluate(()=>{
      $("progressive").checked=false;$("contactAO").value=0;applyView();
      if(settlePass.count||settlePass.targets)throw Error("Refinement remained active");
    });
    await p.evaluate(()=>{
      zoom=18;
      $("color").value="#8fbccc";$("finish").selectedIndex=2;style();
      if(!fibres.material.color.equals(mesh.material.color)||fibres.material.metalness!==mesh.material.metalness||fibres.material.roughness!==mesh.material.roughness)throw Error("Frizz material mismatch");
    });
    // Exercise real chamfers, a rounded step, and an arch under the same wall.
    const scad=fs.readdirSync(".").find(dir=>dir.startsWith("OpenSCAD-")&&fs.existsSync(dir+"/openscad.com"));
    require("node:child_process").execFileSync(scad?require("path").resolve(scad,"openscad.com"):"openscad",
      ["--export-format","binstl","-o","rim.stl","tests/rim.scad"]);
    const fixture=await p.evaluate(encoded=>{
      const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
      $("finish").value="Carved bone";$("bevel").value=.32;$("hair").checked=false;
      $("color").value="#ebd9c2";$("contactAO").value=64;
      display(bytes.buffer,true);
      zoom=5.7;pitch=.62;yaw=.14;target.set(6.7,1.,39.4);applyView();
      const image=renderer.domElement.toDataURL();
      $("contactAO").value=0;applyView();
      const unoccluded=renderer.domElement.toDataURL();
      if(image===unoccluded)throw Error("Missing step contact shadows");
      const attr=mesh.geometry.attributes;
      if(!bevelFields.has(mesh.geometry)||!attr.rimStart.array.some(v=>v>0))throw Error("Missing step bevel");
      // Flat, untextured wall. Compare neighbouring 8px tile means to
      // reject pixel dither but catch low-contrast periodic shadow ramps.
      const views=[image,unoccluded],scores=[];
      $("finish").value="Polished bone";applyView();
      const smooth=renderer.domElement.toDataURL();
      const original=$("patina").value;
      $("patina").value=0;applyView();
      const clean=renderer.domElement.toDataURL();
      $("patina").value=100;applyView();
      const stained=renderer.domElement.toDataURL();
      if(clean===stained)throw Error("No pigment at the step");
      $("patina").value=original;applyView();
      $("finish").value="Polished bone";$("bevel").value=.12;
      $("grain").value=0;$("scattering").value=90;$("grid").checked=false;
      zoom=1.98;pitch=.21;ortho=true;
      const gl=renderer.getContext();
      function bandScore(left,top,width,height){
        const rgba=new Uint8Array(width*height*4);
        gl.readPixels(left,gl.drawingBufferHeight-top-height,width,height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
        let energy=0;
        for(let y=0;y<height;y+=8){
          let prev=0;
          for(let x=0;x<width;x+=8){
            let sum=0;
            for(let j=0;j<8;j++)for(let k=0;k<8;k++){
              const i=4*((y+j)*width+x+k);
              sum+=rgba[i]+rgba[i+1]+rgba[i+2];
            }
            if(x)energy+=((sum-prev)/192)**2;
            prev=sum;
          }
        }
        return Math.sqrt(energy/((height/8)*(width/8-1)));
      }
      for(const back of [false,true]){
        yaw=back?Math.PI:0;target.set(18,back?26:0,26);
        for(const angle of [133,134,135,136,137]){
          $("studioAngle").value=angle;applyView();
          const rms=bandScore(242,160,640,440);
          const ledge=back?0:bandScore(410,40,304,48);
          scores.push([back,angle,rms,ledge]);
          if(angle===133||angle===134)views.push(renderer.domElement.toDataURL());
        }
      }
      console.log("Grazing shadows "+JSON.stringify(scores));
      if(scores.some(([,angle,rms,ledge])=>!(rms<.19&&ledge<.19)))throw Error("Shadow bands "+JSON.stringify(scores));
      ortho=false;
      return [...views,smooth,clean,stained].map(x=>x.split(",")[1]);
    },fs.readFileSync("rim.stl").toString("base64"));
    const review=await browser.newPage();
    await review.setViewportSize(await p.locator("#view").evaluate(el=>({width:el.clientWidth,height:el.clientHeight*12})));
    await review.setContent('<style>body{margin:0}img{display:block}</style>'+
      [directView,stillView,rasterViewShot,...fixture.map(f=>Buffer.from(f,"base64"))].map(b=>'<img src="data:image/png;base64,'+b.toString("base64")+'">').join(""));
    await review.locator("body").screenshot({path:"Bone.png"});
    await review.close();
    const home={welcome:true,name:"",code:"// CADAVER LABS blank project",variants:{},projects:[{name:"Handle",id:"Handle.scad",edited:1700000000000},{name:"Organizer",id:"Organizer.scad",image:thumbnail,edited:1750000000000}]};
    await p.route("http://127.0.0.1/home",r=>r.fulfill({json:home}));
    await p.route("http://127.0.0.1/new",r=>r.fulfill({json:{name:"Sample",code:"// CADAVER LABS blank project",variants:{}}}));
    await p.route("http://127.0.0.1/lab-history",r=>r.fulfill({json:[]}));
    await p.route("http://127.0.0.1/lab-analyze",r=>r.fulfill({json:{note:"Tray",details:[{label:"Width",kind:"estimated",value:"80 mm",source:"Brief"}],questions:[{label:"Height?",options:["50 mm"]}]}}));
    let releaseModel;
    const generation=new Promise(resolve=>releaseModel=resolve);
    await p.route("http://127.0.0.1/lab-send",async r=>{
      await generation;
      const request=r.request().postDataJSON();
      return r.fulfill({json:{index:1,request,code,note:"Draft"}});
    });
    // Let SwiftShader finish the preceding close-up before timing UI actions.
    await p.evaluate(()=>renderer.getContext().finish());
    await p.click("#newProject",{timeout:30000});
    p.setDefaultTimeout(30000);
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
    await p.waitForSelector("#captureGuide svg");
    await p.screenshot({path:"Capture.png"});
    await p.evaluate(()=>{
      const card=add($("photos"),"button","Review video");
      card.className="clipCard";card.dataset.clip="ux-test";
      add(card,"small","Needs review").className="clipState";
      $("refNotes").value="Existing measurements";
      referenceState();
    });
    assert(await p.locator(".clipCard").evaluate(el=>el.classList.contains("guided")));
    assert.match(await p.innerText("#refCount"),/1 not added to notes/);
    await p.evaluate(()=>{
      flow.clipNotes={"ux-test":"Line one\nLine two"};
      $("refNotes").value="Existing measurements\nLine one\nLine two";
      referenceState();
    });
    assert.match(await p.innerText(".clipState"),/✓ Added to notes/);
    assert.match(await p.innerText("#refCount"),/0 not added to notes/);
    assert.equal(await p.evaluate(()=>mergeCaptureNote("Header\nLine one\nLine two\nFooter","Line one\nLine two","Revised")),"Header\nRevised\nFooter");
    assert.equal(await p.evaluate(()=>mergeCaptureNote("Header\nLine one\nLine two\nFooter",null,"Line one\nLine two")),"Header\nLine one\nLine two\nFooter");
    await p.evaluate(()=>{
      delete flow.clipNotes;$("refNotes").value="";
      $("photos").querySelector('[data-clip="ux-test"]').remove();referenceState();
    });

    await p.click("#referenceMeasurements");
    await p.click("#addMeasurement");
    await p.fill("#measurementLabel","Outer width");
    await p.fill("#measurementValue","82 mm");
    await p.fill("#measurementOrigin","Caliper");
    const savedMeasurements=p.waitForRequest(r=>r.url().endsWith("/lab-flow")&&r.postDataJSON().data.measurements?.length===1);
    await p.click("#measurementSave");
    assert.equal((await savedMeasurements).postDataJSON().data.measurements[0].include,true);
    await p.waitForFunction(()=>$("measurementForm").hidden);
    await p.click("#addMeasurement");
    await p.fill("#measurementLabel","Unconfirmed note");
    await p.fill("#measurementValue","79 mm");
    await p.selectOption("#measurementKind","estimated");
    await p.uncheck("#measurementInclude");
    await p.click("#measurementSave");
    await p.waitForFunction(()=>flow.measurements?.length===2);
    assert.deepEqual(await p.evaluate(()=>referenceMeasurements()),[{label:"Outer width",value:"82 mm",kind:"measured",source:"Caliper"}]);
    await p.screenshot({path:"MeasurementLibrary.png"});
    await p.click("#measurementClose");
    const firstReview=p.waitForRequest(r=>r.url().endsWith("/lab-analyze"));
    await p.click("#analyze");
    assert.deepEqual((await firstReview).postDataJSON().measurements,[{label:"Outer width",value:"82 mm",kind:"measured",source:"Caliper"}]);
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
    await p.waitForSelector("#modelWait progress");
    assert.match(await p.innerText("#modelPhase"),/Generating model/);
    releaseModel();
    await p.waitForFunction("stageIndex===2 && !busy && labRows.length===1");
    assert(!await p.isVisible("#modelWait"));
    assert.equal(await p.evaluate(()=>labRows[0].request.workflow.answers[0].answer),"50 mm");
    const detail=await p.evaluate(()=>labRows[0].request.workflow.details[0]);
    assert.equal(detail.kind,"measured");assert.equal(detail.value,"82 mm");
    assert.deepEqual(await p.evaluate(()=>labRows[0].request.workflow.measurements),[{label:"Outer width",value:"82 mm",kind:"measured",source:"Caliper"}]);
    await p.evaluate(()=>{
      const v=(x,y,z)=>new V(x,y,z);
      const cases=[
        ["distance",[v(0,0,0),v(3,4,0)],5],
        ["angle",[v(1,0,0),v(0,0,0),v(0,1,0)],90],
        ["circle",[v(0,5,0),v(0,0,5),v(0,-5,0)],10]
      ];
      for(const [mode,points,expected] of cases){
        if(Math.abs((measureGeometry(mode,points)?.value??Infinity)-expected)>1e-8)throw Error("Invalid "+mode);
      }
      if(measureGeometry("circle",[v(0,0,0),v(1,0,0),v(2,0,0)]))throw Error("Collinear circle accepted");
    });
    await p.click("#measureQuick");
    await p.waitForSelector("#measurePanel");
    const selection=await p.evaluate(()=>{
      const r=canvas.getBoundingClientRect(),hits=[];
      for(let iy=1;iy<16;iy++)for(let ix=1;ix<16;ix++){
        const clientX=Math.round(r.left+r.width*ix/16),clientY=Math.round(r.top+r.height*iy/16);
        if(document.elementFromPoint(clientX,clientY)!==canvas)continue;
        const picked=hit({target:canvas,clientX,clientY},mesh,camera);
        if(picked)hits.push({x:clientX,y:clientY,xyz:picked.point.toArray()});
      }
      if(!hits.length)throw Error("No visible measurement points");
      const a=hits[0],distance=b=>Math.hypot(...b.xyz.map((v,i)=>v-a.xyz[i]));
      const b=hits.find(x=>distance(x)>5);
      if(!b)throw Error("No suitable second point");
      return {a,b,value:distance(b)};
    });
    await p.mouse.click(selection.a.x,selection.a.y);
    await p.waitForFunction(()=>points.length===1);
    await p.mouse.click(selection.b.x,selection.b.y);
    await p.waitForFunction(()=>!!measureResult);
    assert(Math.abs(parseFloat(await p.innerText("#distance"))-selection.value)<.05);
    await p.screenshot({path:"Measurement.png"});
    await p.click("#keepMeasurement");
    await p.fill("#measurementLabel","Model snapshot");
    await p.click("#measurementSave");
    await p.waitForFunction(()=>flow.measurements?.length===3);
    const modelMeasure=await p.evaluate(()=>flow.measurements.find(m=>m.source==="model"));
    assert.equal(modelMeasure.include,false);
    assert.equal(modelMeasure.mode,"distance");
    assert.equal(modelMeasure.version,1);
    assert.equal(await p.evaluate(()=>contextData().measurements.length),1);
    await p.screenshot({path:"ModelMeasurements.png"});
    await p.click("#measurementClose");
    await p.click("#closeMeasure");
    await p.click("#approve");await p.waitForSelector("#savePrint");
    assert(await p.locator("#export").isHidden());
    assert.match(await p.innerText("#printNext"),/filename for each part/);
    assert.equal(await p.innerText("#savePrint"),"Export 2 STL files");
    await p.locator("#parts input").last().uncheck();
    await p.waitForFunction("!busy && !document.getElementById('savePrint').disabled");
    assert.match(await p.innerText("#printNext"),/save your STL/);
    await p.selectOption("#printer","mini");
    await p.selectOption("#sliceApp","orca");
    const prefs=p.waitForRequest(r=>r.url().endsWith("/effects")&&r.postDataJSON().labs.defaultPrinter==="mini");
    await p.click("#makeDefault");
    assert.equal((await prefs).postDataJSON().labs.defaultSlicer,"orca");
    assert.match(await p.innerText("#bedSize"),/180 × 180 × 180/);
    await p.route("**/export",r=>r.fulfill({json:{saved:"Example.stl"}}));
    const exporting=p.waitForRequest(r=>r.url().endsWith("/export"));
    await p.click("#savePrint");
    assert.deepEqual((await exporting).postDataJSON().buildVolume,[180,180,180]);
    await p.screenshot({path:"Final.png"});
    const launch=p.waitForRequest(r=>r.url().endsWith("/slicer"));
    await p.click("#slicer");
    assert.equal((await launch).postDataJSON().app,"orca");
    assert.deepEqual(errors,[]);
    await p.click("#returnDesign");await p.waitForSelector("#chat");
    await p.evaluate(()=>{
      anchor=[1,2,3];extraPoints=[[4,5,6],[7,8,9]];pointButtons();
      editPin(2);$("pinText").value="Third point note";$("pinText").dispatchEvent(new Event("input"));
      $("pinDone").click();
      $("pointList").children[1].lastChild.click();
      if($("pointList").children.length!==2||!$("pointList").children[1].textContent.startsWith("2 · Third point note"))throw Error("Renumber failed");
      $("promptText").value="Change 1 and 2";
    });
    let attempts=0;
    p.on("request",r=>{if(r.url().endsWith("/lab-send"))attempts++;});
    await p.click("#inspectSend");
    const preview=await p.innerText("#requestContents");
    assert.match(preview,/Change 1 and 2/);
    assert.match(preview,/82 mm/);
    assert.match(preview,/Use PETG/);
    await p.click("#closeRequest");
    assert.match(preview,/Third point note/);
    await p.fill("#promptText","");
    await p.evaluate(()=>{if(!changeMessage())throw Error("Point-only instructions missing");pointNotes=[];pointButtons();});
    await p.click("#submitTurn");
    assert.match(await p.innerText("#stateLabel"),/Not sent/);
    await p.evaluate(()=>{pointNotes=["","Third point note"];pointButtons()});
    await p.fill("#promptText","Change 1 and 2");
    await p.evaluate(()=>{$("code").value+=" // edit";});
    await p.click("#submitTurn");
    assert.match(await p.innerText("#connection"),/Apply or discard/);
    await p.evaluate(()=>{$("code").value=project.code;});
    assert.equal(attempts,0);
    // A real cancellation waits for the server response, preserves the
    // message and never creates a version. Status is tied to this request.
    let finishCancelled,activeRequest;
    const cancelledResponse=new Promise(resolve=>finishCancelled=resolve);
    await p.route("**/lab-job",r=>r.fulfill({json:{active:true,phase:"waiting"}}));
    await p.route("**/lab-cancel",async r=>{
      assert.equal(r.request().postDataJSON().requestId,activeRequest);
      await r.fulfill({json:{active:true,phase:"cancelled",cancelled:true}});
      finishCancelled();
    });
    await p.route("**/lab-send",async r=>{
      activeRequest=r.request().postDataJSON().requestId;
      await cancelledResponse;
      await r.fulfill({status:400,body:"Request cancelled. Your draft is unchanged."});
    },{times:1});
    await p.click("#submitTurn");
    await p.waitForFunction(()=>!!modelJob);
    await p.waitForFunction(()=>$("modelPhase").textContent==="Waiting for Codex…");
    await p.screenshot({path:"Request.png"});
    await p.click("#cancelModel");
    await p.waitForFunction(()=>!pendingTurn&&$("connection").dataset.state==="cancelled");
    assert.equal(await p.inputValue("#promptText"),"Change 1 and 2");
    assert.equal(await p.locator("#revisions button").count(),2);
    assert(!await p.isVisible("#modelWait"));
    await p.unroute("**/lab-job");await p.unroute("**/lab-cancel");
    attempts=0;
    // The following existing assertions count only the later attempts.
    await p.evaluate(()=>{flow.attempts=[];renderAttempts();});
    await p.route("**/lab-send",r=>r.fulfill({status:400,body:"Test failure"}),{times:1});
    await p.click("#submitTurn");
    await p.waitForSelector('#connection[data-state="error"]');
    assert.match(await p.innerText("#connection"),/Test failure/);
    assert.equal(await p.inputValue("#promptText"),"Change 1 and 2");
    const outgoing=p.waitForRequest(r=>r.url().endsWith("/lab-send"));
    await p.click("#submitTurn");
    assert.deepEqual((await outgoing).postDataJSON().points,[{number:1,xyz_mm:[1,2,3]},{number:2,xyz_mm:[7,8,9],note:"Third point note"}]);
    await p.waitForFunction(()=>!pendingTurn);
    assert.match(await p.innerText("#connection"),/identical code/);
    assert.equal(await p.inputValue("#promptText"),"Change 1 and 2");
    assert.equal(attempts,2);
    assert.equal(await p.locator("#revisions button").count(),2);
    assert.equal(await p.locator("#messages .attempt").count(),2);
    assert.match(await p.innerText("#stateLabel"),/No new version/);
    await p.fill("#promptText","");
    await p.locator(".attempt button").last().click();
    assert.equal(await p.inputValue("#promptText"),"Change 1 and 2");
    await p.route("**/lab-send",r=>r.fulfill({json:{unchanged:true,note:"Need width"}}),{times:1});
    await p.click("#submitTurn");
    await p.waitForFunction(()=>!pendingTurn && $("connection").textContent.includes("Need width"));
    assert.equal(await p.evaluate(()=>flow.attempts.length),3);
    const checkRetry=p.waitForRequest(r=>r.url().endsWith("/lab-history"));
    await p.click("#retryRequest");await checkRetry;
    await p.waitForFunction(()=>!$("retryRequest").disabled);
    assert.equal(await p.inputValue("#promptText"),"Change 1 and 2");
    assert.equal(await p.evaluate(()=>pendingTurn),false);
    await p.route("**/lab-send",r=>r.fulfill({json:{index:2,request:r.request().postDataJSON(),code:code.replace("height = 30;","height = 50;"),note:"Raised"}}),{times:1});
    await p.click("#submitTurn");
    await p.waitForFunction(()=>!pendingTurn&&!busy&&selectedRev===2);
    assert.equal(await p.innerText("#activeVersion"),"V2");
    assert.equal(await p.inputValue("#promptText"),"");
    assert.equal(await p.locator("#revisions button").count(),3);
    await p.screenshot({path:"Compact.png"});
    await p.route("http://127.0.0.1/init",r=>r.fulfill({json:{...home,locale:"system"}}));
    await p.addInitScript(()=>window.windowsLanguage="sv");
    await p.route("http://127.0.0.1/recent",r=>r.fulfill({json:{...home,welcome:false,name:"Handle"}}));
    await p.route("http://127.0.0.1/lab-flow",r=>r.fulfill({json:{brief:"A saved brief"}}));
    let renderCount=0;
    p.on("request",r=>{if(r.url().endsWith("/render"))renderCount++;});
    await p.reload();
    await p.waitForSelector("#projectHub[open]");
    assert.equal(await p.locator("#projectHub select").count(),0);
    assert.equal(await p.locator("#hubCards .hub-card").count(),2);
    await p.click("#hubClose");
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
    await p.waitForFunction(()=>document.querySelector("#projectList img")?.naturalWidth===320);
    assert.equal(await p.locator("#projectList time").count(),2);
    await p.screenshot({path:"Start.png"});
    const reopening=p.waitForRequest(r=>r.url().endsWith("/recent"));
    await p.locator("#projectList button").last().click();
    assert.equal((await reopening).postDataJSON().id,"Handle.scad");
    await p.waitForSelector("#refs");
    assert.equal(await p.textContent("#description"),"A saved brief");
    assert.equal(renderCount,0);
    await p.waitForFunction(()=>projectLoad===null);
    // Opening a saved model is one visible operation, through slow disk
    // access, history restoration and the first rendered active version.
    await p.locator("#steps button").first().click();
    let releaseRead,releaseHistory,releasePreview;
    const diskWait=new Promise(resolve=>releaseRead=resolve);
    const historyWait=new Promise(resolve=>releaseHistory=resolve);
    const previewWait=new Promise(resolve=>releasePreview=resolve);
    const activeCode=code.replace("height = 30;","height = 50;");
    await p.route("**/recent",async r=>{
      await diskWait;
      await r.fulfill({json:{...home,welcome:false,name:"Handle",id:"Handle.scad",code,variants:{}}});
    },{times:1});
    await p.route("**/lab-history",async r=>{
      await historyWait;
      await r.fulfill({json:[{index:1,code:activeCode,note:"Saved version",request:{message:"Edit",parent:0}}]});
    },{times:1});
    const startedPreview=p.waitForRequest(r=>r.url().endsWith("/render"),{timeout:30000});
    await p.route("**/render",async r=>{
      await previewWait;
      await r.fulfill({path:"raised.stl"});
    },{times:1});
    await p.locator("#projectList button").last().click();
    await p.waitForSelector('#projectLoading[open][data-phase="read"]');
    assert(await p.isVisible("#projectLoadProgress"));
    releaseRead();
    await p.waitForSelector('#projectLoading[open][data-phase="history"]');
    assert.equal(renderCount,0,"Rendered before loading version history");
    releaseHistory();
    assert.equal((await startedPreview).postDataJSON().code,activeCode.replace(/\r\n?/g,"\n"));
    await p.waitForSelector('#projectLoading[open][data-phase="render"]');
    assert.equal(await p.textContent("#projectLoadName"),"Handle");
    await p.keyboard.press("Escape");
    assert(await p.isVisible("#projectLoading"));
    await p.screenshot({path:"Loading.png"});
    releasePreview();
    await p.waitForFunction(()=>projectLoad===null&&!busy&&previousFull&&selectedRev===1);
    assert.equal(renderCount,1,"Rendered a redundant version while opening");
    assert(!await p.isVisible("#projectLoading"));
    // Cancelling the native file chooser must release the loading state.
    await p.route("**/open",r=>r.fulfill({status:400,body:"Cancelled"}),{times:1});
    assert.equal(await p.locator("#open,#openExisting").count(),0);
    await p.click("#projectsButton");
    await p.click("#hubImport");
    await p.waitForFunction(()=>projectLoad===null&&!$("newProject").disabled);
    assert(!await p.isVisible("#projectLoading"));
    assert.equal(await p.evaluate(()=>project.name),"Handle");
    // Catalog management is available directly from Design, without a project dropdown.
    await p.click("#projectsButton");
    await p.waitForSelector("#projectHub[open]");
    assert.equal(await p.locator("#projectHub select").count(),0);
    await p.fill("#hubSearch","Handle");
    assert.equal(await p.locator("#hubCards .hub-card").count(),1);
    await p.locator("#hubCards .hub-card").first().click();
    assert.equal(await p.innerText("#hubSelectedName"),"Handle");
    let catalog=await p.evaluate(()=>project.projects);
    await p.route("**/project-manage",async r=>{
      const data=r.request().postDataJSON();
      const item=catalog.find(x=>x.id===data.id);
      if(data.action==="rename")item.name=data.name;
      if(data.action==="archive")item.archived=data.archived;
      if(data.action==="favorite")item.favorite=data.favorite;
      if(data.action==="labels")item.labels=data.labels;
      if(data.action==="duplicate")catalog.push({...item,id:"Handle copy.scad",name:"Handle copy",favorite:false,archived:false});
      await r.fulfill({json:{projects:catalog}});
    });
    await p.click("#hubRename");
    await p.fill("#managerName","New handle label");
    await p.click("#managerRename");
    await p.waitForFunction(()=>project.projects.find(x=>x.id==="Handle.scad").name==="New handle label"&&!managing);
    await p.click("#hubFavorite");
    await p.waitForFunction(()=>project.projects.find(x=>x.id==="Handle.scad").favorite&&!managing);
    await p.fill("#hubTag","Workshop");
    await p.click("#hubAddTag");
    await p.waitForFunction(()=>project.projects.find(x=>x.id==="Handle.scad").labels?.includes("Workshop")&&!managing);
    await p.fill("#hubSearch","Workshop");
    assert.equal(await p.locator("#hubCards .hub-card").count(),1);
    await p.click("#hubFavorites");await p.fill("#hubSearch","");
    assert.equal(await p.locator("#hubCards .hub-card").count(),1);
    await p.click("#hubList");assert.equal(await p.getAttribute("#hubCards","data-layout"),"list");
    await p.click("#hubAll");await p.click("#hubAZ");
    assert.equal(await p.locator("#hubCards .hub-card").count(),2);
    assert.equal(await p.locator("#hubCards .hub-card").first().getAttribute("data-project-id"),"Handle.scad");
    await p.click("#hubRecent");
    // Use real preview rendering for additional harmless sample projects in the screenshot.
    await p.evaluate(()=>{
      const fixture= [
        ["Storage tray","Storage tray.scad",previousFull,["Home"],true],
        ["Shelf spacer","Shelf spacer.scad",new T.BoxGeometry(35,12,8),["Workshop"],false],
        ["Cable loop","Cable loop.scad",new T.TorusGeometry(13,2.4,16,48),["Desk"],false],
        ["End cap","End cap.scad",new T.CylinderGeometry(11,14,9,48),["Repair"],false]
      ];
      const samples=fixture.map(([name,id,geometry,labels,favorite],i)=>{
        geometry.computeBoundingBox();
        const image=projectImage(geometry);
        if(geometry!==previousFull)geometry.dispose();
        return {name,id,labels,favorite,image,edited:1745000000000-i*86400000};
      });
      project.projects=[...project.projects,...samples];
      renderProjects();
    });
    await p.click("#hubGrid");
    await p.locator("#hubCards .hub-card").filter({hasText:"Storage tray"}).click();
    await p.waitForFunction(()=>[...document.querySelectorAll("#hubCards img")].every(i=>i.complete&&i.naturalWidth>0));
    assert(await p.locator("#hubPreview img").evaluate(img=>{
      const frame=img.parentElement,box=frame.getBoundingClientRect(),image=img.getBoundingClientRect(),style=getComputedStyle(img);
      return style.objectFit==="contain"&&style.position==="absolute"&&image.top>=box.top&&image.bottom<=box.bottom+.5&&image.width<=box.width+.5;
    }),"Selected project thumbnail is clipped");
    assert.equal(await p.locator("#hubInspector").evaluate(el=>el.scrollTop),0);
    assert(await p.locator("#hubCards").evaluate(el=>{
      const first=el.firstElementChild.getBoundingClientRect();
      return [...el.children].filter(c=>Math.abs(c.getBoundingClientRect().top-first.top)<1)
        .every(c=>Math.abs(c.getBoundingClientRect().height-first.height)<1);
    }),"Uneven project card row");
    await p.screenshot({path:"Projects.png"});
    await p.click("#hubList");
    await p.screenshot({path:"ProjectsList.png"});
    // Responsive project hub; the inspector is still present in the cabinet.
    await p.setViewportSize({width:780,height:920});
    assert(await p.locator("#projectHub").evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth));
    assert(await p.isVisible("#hubInspector"));
    await p.screenshot({path:"ProjectsCompact.png"});
    await p.setViewportSize({width:1500,height:920});
    await p.evaluate(ids=>{project.projects=project.projects.filter(p=>ids.includes(p.id));renderProjects();},catalog.map(x=>x.id));
    await p.click("#hubGrid");
    await p.locator('[data-project-id="Handle.scad"]').click();
    await p.click("#managerArchive");
    await p.waitForFunction(()=>project.projects.find(x=>x.id==="Handle.scad").archived&&!managing);
    assert.equal(await p.locator("#hubCards .hub-card").count(),1);
    await p.click("#hubUndo");
    await p.waitForFunction(()=>!project.projects.find(x=>x.id==="Handle.scad").archived&&!managing);
    assert.equal(await p.locator("#hubCards .hub-card").count(),2);
    await p.locator('[data-project-id="Handle.scad"]').click();
    await p.click("#managerArchive");
    await p.waitForFunction(()=>project.projects.find(x=>x.id==="Handle.scad").archived&&!managing);
    await p.click("#hubArchived");
    assert.equal(await p.locator("#hubCards .hub-card").count(),1);
    await p.click("#managerArchive");
    await p.waitForFunction(()=>!project.projects.find(x=>x.id==="Handle.scad").archived&&!managing);
    assert.equal(await p.locator("#hubCards .hub-card").count(),0);
    await p.click("#hubAll");
    await p.locator('[data-project-id="Handle.scad"]').click();
    p.once("dialog",d=>d.accept());
    await p.click("#managerCopy");
    await p.waitForFunction(()=>project.projects.find(x=>x.id==="Handle copy.scad")&&!managing);
    assert.equal(await p.innerText("#hubSelectedName"),"Handle copy");
    // Return the two original fixture projects for the existing recovery test.
    catalog=catalog.filter(x=>x.id!=="Handle copy.scad");
    await p.evaluate(items=>{project.projects=items;renderProjects();},catalog);
    await p.click("#hubClose");
    await p.locator("#steps button").first().click();
    assert.equal(await p.locator("#projectList button").count(),2);
    // The lightweight recent-project list uses the same favorite and label metadata.
    await p.fill("#projectSearch","Workshop");
    assert.equal(await p.locator("#projectList button").count(),1);
    await p.fill("#projectSearch","");
    await p.click("#manageProjects");await p.waitForSelector("#projectHub[open]");await p.click("#hubClose");
    // Recovery must retain the draft and active version without changing the source.
    let session;
    await p.route("**/lab-session",r=>{session=r.request().postDataJSON();return r.fulfill({json:{}});});
    await p.evaluate(()=>{revision="test-revision";setStage(2);});
    await p.fill("#promptText","Unsaved recovery draft");
    await p.evaluate(()=>saveSessionNow(true));
    assert.equal(session.state.lab.draft,"Unsaved recovery draft");assert.equal(session.historyCount,1);
    assert.equal(session.id,"Handle.scad");
    await p.route("**/recent",r=>r.fulfill({json:{...home,welcome:false,name:"New handle label",id:"Handle.scad",revision:"test-revision",code,variants:{},resume:{...session.state,recovered:true}}}),{times:1});
    await p.route("**/lab-history",r=>r.fulfill({json:[{index:1,code:activeCode,note:"Saved version",request:{message:"Edit",parent:0}}]}),{times:1});
    await p.locator("#steps button").first().click();
    await p.locator('#projectList button[title="Handle.scad"]').click();
    await p.waitForFunction(()=>projectLoad===null&&!busy&&previousFull&&selectedRev===1);
    assert.equal(await p.inputValue("#promptText"),"Unsaved recovery draft");
    await p.unroute("**/project-manage");await p.unroute("**/lab-session");
    connected=false;
    await p.reload();
    await p.click("#connectSkip");
    await p.waitForSelector("#projectHub[open]");
    await p.click("#hubClose");
    await p.waitForSelector("#briefInput");
    assert(!await p.isVisible("#startup"));
    let releaseSpeech;
    const pendingSpeech=new Promise(resolve=>releaseSpeech=resolve);
    await p.route("**/lab-review",r=>r.fulfill({json:{}}));
    await p.route("**/lab-speech",async r=>{await pendingSpeech;await r.fulfill({json:{text:"Automatic"}});});
    const speech=p.waitForRequest(r=>r.url().endsWith("/lab-speech"));
    await p.evaluate(()=>reviewVideo("clip",{frames:[{time:0,image:"portrait.png",thumb:"portrait.png"}]}));
    await speech;
    assert(await p.isVisible("#speechWait"));
    assert(await p.isDisabled("#speechText"));
    await p.click("#videoFrames button");
    await p.fill("#briefText","Manual instructions");
    await p.click("#manualSpeech");
    await p.fill("#speechText","Manual");
    const response=p.waitForResponse(r=>r.url().endsWith("/lab-speech"));
    releaseSpeech();await (await response).finished();
    assert.equal(await p.inputValue("#speechText"),"Manual");
    assert(!await p.isVisible("#speechWait"));
    p.once("dialog",d=>d.accept());
    await p.click("#speechRetry");
    await p.waitForFunction(()=>document.getElementById("speechText").value==="Automatic");
    assert.equal(await p.inputValue("#briefText"),"Manual instructions");
    assert(await p.isEnabled("#draftBrief"));
    await p.click("#exitVideo");
    let inspected;
    await p.route("**/lab-brief",r=>{inspected=r.request().postDataJSON();return r.fulfill({json:{note:"Observed: a storage tray with a raised side. Missing: underside and verified dimensions."}});});
    const captured=JSON.parse(fs.readFileSync("CaptureTestFrames.json","utf8"));
    const recommended=captured.flatMap((f,i)=>f.recommended?[i]:[]);
    // Retain a known alternative even when a short clip recommends every view.
    const extra={...captured[captured.length-1],recommended:false};
    const all=[...captured,extra];
    await p.evaluate(frames=>reviewVideo("silent-clip",{silent:true,frames}),all);
    assert.equal(await p.inputValue("#speechText"),"");
    assert.equal(await p.locator("#videoFrames button:visible").count(),recommended.length);
    assert(await p.isEnabled("#draftBrief"));
    await p.click("#allViews");
    await p.click("#nextStill");
    assert.equal(await p.locator("#videoFrames .currentStill").count(),1);
    assert(await p.isVisible("#clipGuide"));
    assert(await p.isVisible("#clipJump"));
    await p.click("#clipJump");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"draftBrief");
    await p.emulateMedia({reducedMotion:"reduce"});
    assert.equal(await p.locator("#videoReview").evaluate(el=>getComputedStyle(el).animationName),"none");
    assert.equal(await p.locator("#clipGuide svg").evaluate(el=>getComputedStyle(el).animationName),"none");
    await p.emulateMedia({reducedMotion:"no-preference"});

    assert.equal(await p.locator('#videoFrames [aria-current="true"]').count(),1);
    assert(await p.evaluate(()=>getComputedStyle(document.querySelector("#videoFrames .currentStill"),"::before").content.includes("▶")));
    assert(await p.evaluate(()=>getComputedStyle(document.querySelector('#videoFrames [aria-pressed="true"]'),"::after").content.includes("✓")));
    assert.equal(await p.locator("#videoFrames button:visible").count(),all.length);
    await p.locator("#videoFrames button").last().click();
    assert.equal(await p.locator("#videoFrames [aria-pressed=true]").count(),recommended.length+1);
    await p.click("#recommendedViews");
    assert.equal(await p.locator("#videoFrames [aria-pressed=true]").count(),recommended.length);
    await p.click("#draftBrief");
    await p.waitForFunction(()=>document.querySelector("#briefText").value.startsWith("Observed:"));
    assert.deepEqual(inspected.frames,recommended);
    assert.equal(inspected.transcript,"");
    assert(await p.isEnabled("#useBrief"));
    await p.click("#clipJump");
    assert.equal(await p.evaluate(()=>document.activeElement.id),"useBrief");

    assert(await p.evaluate(()=>$("clipSteps").getBoundingClientRect().bottom<=$("clipContent").getBoundingClientRect().top+1));
    await p.screenshot({path:"InspectCapture.png"});
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
