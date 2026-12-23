"use strict";
const $ = (id) => document.getElementById(id),
  T = THREE,
  V = T.Vector3,
  view = $("view"),
  canvas = $("scene");
for (const b of document.querySelectorAll("[data-icon]"))
  b.insertAdjacentHTML(
    "afterbegin",
    '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="' +
      b.dataset.icon +
      '"/></svg>',
  );
let sectionFlipped=false,explodeGroup=null,sectionContour=null,workbenchInspection="";
const msg = (s) => {
  if(document.body.classList.contains("intake") && (s==="Rendering…" || s.includes(".scad · Ready") || s.includes(".scad · Draft")))return;
  $("msg").textContent = $("msg").title = s;
};
$("msg").onclick = () => alert($("msg").title);
// Each document owns a lease, including a second tab or a page reload.
const headers = { "X-Cadaver": location.hash.slice(1) };
async function watchWindow() {
  headers["X-Window"] = crypto.randomUUID();
  document.title = "CADAVER LABS [" + headers["X-Window"].slice(0, 8) + "]";
  try {
    const response = await fetch("/watch", { method: "POST", headers });
    if (!response.ok) return;
    const reader = response.body.getReader();
    while (!(await reader.read()).done) {}
  } catch {}
}
watchWindow();
window.addEventListener("pagehide", () => {
  fetch("/close", { method: "POST", headers, keepalive: true }).catch(() => {});
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) watchWindow();
});
async function api(route, body = {}, transfer) {
  if(["open","new","export","slicer","lab-send","lab-analyze","lab-brief","project-manage","pack-export","pack-import"].includes(route))body={...body,uiLanguage:Locale.language};
  const r = await fetch("/" + route, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  if (!r.ok){
    const reason=(await r.text())||"OpenSCAD failed";
    if(reason==="Sign in with ChatGPT first")showAccount(false);
    throw Error(reason);
  }
  if (transfer) {
    const length = Number(r.headers.get("content-length"));
    transfer(0);
    if (length > 0 && r.body) {
      const reader = r.body.getReader(),
        data = new Uint8Array(length);
      let offset = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        data.set(value, offset);
        offset += value.length;
        transfer(offset / length);
      }
      if (offset !== length) throw Error("Incomplete mesh transfer");
      return data.buffer;
    }
  }
  return route === "render"
    ? r.arrayBuffer()
    : JSON.parse((await r.text()) || "{}");
}
setInterval(
  () => api("ping").catch(() => msg("Session ended. Reopen CADAVER.")),
  30000,
);
window.onunhandledrejection = (e) => msg(e.reason.message);
const scene = new T.Scene(),
  renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true }),
  target = new V(),
  key = new T.DirectionalLight(0xfff5ec, 2.1),
  grid = new T.Mesh(
    new T.PlaneGeometry(20000, 20000),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
    varying vec2 mm;
    void main(){mm=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
  `,
      fragmentShader: `
    varying vec2 mm;
    float lines(float stepMM,float width){
      vec2 uv=mm/stepMM;
      vec2 px=max(fwidth(uv),vec2(.000001));
      vec2 dist=abs(fract(uv+0.5)-0.5)/px;
      vec2 coverage=(1.0-smoothstep(vec2(0.),vec2(width),dist))*(1.0-smoothstep(vec2(.12),vec2(.33),px));
      return max(coverage.x,coverage.y);
    }
    void main(){
      float alpha=max(.23*lines(10.,1.05),.37*lines(50.,1.25));
      gl_FragColor=vec4(.492,.507,.554,alpha);
      #include <colorspace_fragment>
    }
  `,
    }),
  );
renderer.localClippingEnabled = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
key.castShadow = true;
const shadowSize=Math.min(3072,renderer.capabilities.maxTextureSize);
key.shadow.mapSize.set(shadowSize,shadowSize);
key.shadow.radius=1.65;
key.shadow.normalBias = 0.18;
key.shadow.bias = -0.00042;
grid.renderOrder = 2;
const floor = new T.Mesh(
  new T.PlaneGeometry(2000, 2000),
  new T.ShadowMaterial({ opacity: 0.32, depthWrite: false, dithering:true }),
);
floor.receiveShadow = true;
// Orthographic views across a finite studio source. Cache in model space:
// orbiting, zooming and changing the finish do not move the light or caster.
const studioShadow={
  target:null,geometry:null,version:-1,axis:new V(),builds:0,
  atlas:{value:null},tile:{value:0},count:{value:0},span:{value:1},
  keyCount:{value:0},fillCount:{value:0},transforms:{value:Array.from({length:25},()=>new T.Matrix4())},
  camera:new T.OrthographicCamera(),scene:new T.Scene(),
  depth:new T.MeshDepthMaterial({colorWrite:false}),caster:null
};
function clearStudioShadow(){
  const s=studioShadow;
  s.target?.dispose();s.target=null;s.atlas.value=null;s.count.value=0;
  if(s.caster)s.scene.remove(s.caster);
  s.geometry=s.caster=null;
}
function prepareStudioShadow(){
  const s=studioShadow;
  if(!mesh?.visible||!key.castShadow||renderTier<3||!renderer.capabilities.isWebGL2||
     mesh.userData.draft||mesh.userData.diff||$("axis").selectedIndex||$("wire").checked||$("ghost").checked){
    if(s.target)clearStudioShadow();
    return;
  }
  // Moving vertices invalidate the atlas every frame. Keep the live
  // directional map for these frames, then rebuild once at rest.
  if(stopMotion){s.count.value=0;return;}
  const g=mesh.geometry,version=g.attributes.position.version;
  const axis=key.position.clone().sub(key.target.position).normalize();
  const grid=renderTier===6?5:renderTier===5?4:renderTier===4?3:2;
  const keys=s.keyCount.value=[0,0,2,5,10,16][grid],fills=s.fillCount.value=[0,0,1,2,3,4][grid];
  const tile=Math.min(640,Math.floor(renderer.capabilities.maxTextureSize/grid));
  const size=tile*grid;
  if(s.target&&(s.target.width!==size||s.geometry!==g))clearStudioShadow();
  if(s.target&&s.axis.distanceToSquared(axis)<1e-12&&version===s.version){
    s.count.value=grid*grid;return;
  }
  if(!s.target){
    s.target=new T.WebGLRenderTarget(size,size,{format:T.RedFormat,
      depthTexture:new T.DepthTexture(size,size,T.UnsignedIntType),
      minFilter:T.NearestFilter,magFilter:T.NearestFilter});
    s.atlas.value=s.target.depthTexture;s.tile.value=tile;
    s.geometry=g;s.caster=new T.Mesh(g,s.depth);s.scene.add(s.caster);
    g.addEventListener("dispose",releaseStudioCaster);
  }
  // For a closed solid the first exit is a genuine blocker even at
  // grazing angles. Open sheets must cast from either side.
  s.depth.side=g.userData.closedExterior?T.BackSide:T.DoubleSide;
  const span=s.span.value=Math.max(.01,box.getSize(new V()).length())*1.08;
  const cam=s.camera,r=span*.5;
  Object.assign(cam,{left:-r,right:r,bottom:-r,top:r,near:r,far:3*r});
  cam.up.set(0,0,1);cam.updateProjectionMatrix();
  const sources=[axis,fill.position.clone().normalize(),rimLight.position.clone().normalize()].map(dir=>{
    const right=new V().crossVectors(dir,cam.up).normalize();
    return {dir,right,up:new V().crossVectors(right,dir)};
  });
  const old=renderer.getRenderTarget(),auto=renderer.autoClear;
  try{
    renderer.autoClear=false;
    s.target.viewport.set(0,0,size,size);
    renderer.setRenderTarget(s.target);renderer.clear(false,true,false);
    for(let i=0;i<grid*grid;i++){
      const group=i<keys?0:i<keys+fills?1:2;
      const j=i-[0,keys,keys+fills][group],count=[keys,fills,grid*grid-keys-fills][group];
      const {dir:center,right,up}=sources[group];
      const angle=j*2.39996323,radius=count===1?0:[.105,.18,.12][group]*Math.sqrt((j+.5)/count);
      const dir=center.clone().addScaledVector(right,radius*Math.cos(angle))
        .addScaledVector(up,radius*Math.sin(angle)).normalize();
      cam.position.copy(key.target.position).addScaledVector(dir,span);
      cam.lookAt(key.target.position);cam.updateMatrixWorld();
      s.transforms.value[i].multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
      s.target.viewport.set((i%grid)*tile,Math.floor(i/grid)*tile,tile,tile);
      renderer.setRenderTarget(s.target);renderer.render(s.scene,cam);
    }
    s.axis.copy(axis);s.version=version;s.count.value=grid*grid;s.builds++;
  }finally{renderer.setRenderTarget(old);renderer.autoClear=auto;}
}
function releaseStudioCaster(event){
  if(event.target===studioShadow.geometry)clearStudioShadow();
}
const areaShader=`
  varying vec3 studioPoint;
  uniform highp sampler2D studioDepth;
  uniform mat4 studioProjection[25];
  uniform float studioTile,studioSpan;
  uniform int studioCount,studioKey,studioFill;
  float areaVisibility(int i,mat4 lightVP,vec3 point,vec3 n){
    vec3 local=(lightVP*vec4(point,1.)).xyz*.5+.5;
    vec3 projected=mat3(lightVP)*n*(studioSpan*.5);
    float cosine=-projected.z;
    if(cosine<=0.)return 0.;
    if(any(lessThan(local,vec3(0.)))||any(greaterThan(local,vec3(1.))))return 1.;
    float grid=sqrt(float(studioCount));
    vec2 cell=local.xy*studioTile-.5;
    vec2 base=floor(cell),f=fract(cell);
    vec2 origin=vec2(mod(float(i),grid),floor(float(i)/grid))*studioTile;
    vec2 depthSlope=projected.xy/max(cosine,.04);
    float visibility=0.;
    for(int j=0;j<4;j++){
      vec2 bit=vec2(mod(float(j),2.),floor(float(j)*.5));
      vec2 uv=origin+clamp(base+bit,vec2(0.),vec2(studioTile-1.))+.5;
      float z=texture2D(studioDepth,uv/(studioTile*grid)).x;
      float gap=(z-local.z)*studioTile-dot(depthSlope,base+bit-cell);
      vec2 w=mix(1.-f,f,bit);
      visibility+=w.x*w.y*smoothstep(-.52,-.04,gap);
    }
    return mix(1.,visibility,smoothstep(.04,.13,cosine));
  }
`;
// Three's shadow-only floor receives the same key source as the solid.
const shadowKernel=T.ShaderChunk.shadowmap_pars_fragment.replace(
  "#if defined( SHADOWMAP_TYPE_PCF )",`
    if(studioCount>0){
      float visibility=0.;
      for(int i=0;i<16;i++){
        if(i>=studioKey)break;
        visibility+=areaVisibility(i,studioProjection[i],studioPoint,vec3(0.,0.,1.));
      }
      return visibility/float(studioKey);
    }
    #if defined( SHADOWMAP_TYPE_PCF )`);
// Integrate Three's physical BRDF separately for every visible direction.
// No extra sheen or unshadowed wrap term after the lighting integral.
const studioLightingChunk=T.ShaderChunk.lights_fragment_begin.replace(
  /#pragma unroll_loop_start\s*for \( int i = 0; i < NUM_DIR_LIGHTS; i \+\+ \)[\s\S]*?#pragma unroll_loop_end/,
  `
  #if NUM_DIR_LIGHTS == 3
  if(studioCount>0){
    vec3 receiverPoint=studioPoint;
    vec3 receiverNormal=inverseTransformDirection(normalize(vNormal),viewMatrix)*faceDirection;
    #ifdef CAD_ROUNDED
      receiverPoint+=surfaceP-rimCoord.xyz;
      receiverNormal=surfaceN*faceDirection;
    #endif
    for(int j=0;j<25;j++){
      if(j>=studioCount)break;
      mat4 lightVP=studioProjection[j];
      vec3 direction=-vec3(lightVP[0].z,lightVP[1].z,lightVP[2].z)*(studioSpan*.5);
      if(dot(direction,receiverNormal)<=0.)continue;
      float vis=areaVisibility(j,lightVP,receiverPoint,receiverNormal);
      if(vis<=0.)continue;
      directLight.direction=mat3(viewMatrix)*direction;
      directLight.visible=true;
      if(j<studioKey)directLight.color=directionalLights[0].color*(vis/float(studioKey));
      else if(j<studioKey+studioFill)directLight.color=directionalLights[1].color*(vis/float(studioFill));
      else directLight.color=directionalLights[2].color*(vis/float(studioCount-studioKey-studioFill));
      RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
    }
  }else
  #endif
  {
    $&
  }`);
function softenShadow(shader){
  const s=studioShadow;
  Object.assign(shader.uniforms,{samplePhase,studioSpin,studioDepth:s.atlas,studioTile:s.tile,
    studioSpan:s.span,studioCount:s.count,studioProjection:s.transforms,studioKey:s.keyCount,studioFill:s.fillCount});
  shader.vertexShader="varying vec3 studioPoint;\n"+shader.vertexShader.replace("#include <project_vertex>",
    "#include <project_vertex>\nstudioPoint=(modelMatrix*vec4(transformed,1.)).xyz;");
  shader.fragmentShader=areaShader+shader.fragmentShader;
  const env=T.ShaderChunk.envmap_physical_pars_fragment.replace(
    /textureCubeUV\(\s*envMap,\s*(worldNormal|reflectVec)\s*,/g,"textureCubeUV( envMap, studioSpin * $1,");
  shader.fragmentShader="uniform mat3 studioSpin; uniform float samplePhase;\n"+
    shader.fragmentShader.replace("#include <envmap_physical_pars_fragment>",env);
  if(shader.uniforms.roughness){
    shader.fragmentShader=shader.fragmentShader.replace("#include <lights_fragment_begin>",studioLightingChunk)
      .replace("#include <lights_fragment_end>",`
        #include <lights_fragment_end>
        #ifdef CAD_ROUNDED
          // The environment map describes the unobstructed studio. Remove
          // the fraction of indirect light hidden by the neighbouring face.
          reflectedLight.indirectDiffuse*=1.-.45*joint;
          reflectedLight.indirectSpecular*=1.-.72*joint;
        #endif
      `);
  }else shader.fragmentShader=shader.fragmentShader.replace("#include <shadowmap_pars_fragment>",shadowKernel);
  // One monochrome quantisation step in display space, stationary between frames.
  const noise="(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)";
  shader.fragmentShader=shader.fragmentShader.replace("#include <dithering_fragment>",
    `gl_FragColor.rgb+=vec3(${noise}/255.);`);
  // ShadowMaterial composites black through alpha. RGB dithering alone
  // cannot smooth its gradient. Preserve fully transparent pixels.
  if(shader.uniforms.opacity && !shader.uniforms.roughness)
    shader.fragmentShader=shader.fragmentShader.replace(/}\s*$/, `
      gl_FragColor.a+=${noise}*min(1./255.,gl_FragColor.a);
    }`);

}
floor.material.onBeforeCompile=softenShadow;
const rimLight=new T.DirectionalLight(0xffe6c9,.35);
rimLight.position.set(1,1.6,1);
const skyLight=new T.HemisphereLight(0xfff6e8,0x927c77,.91);
skyLight.position.set(0,0,1);
const fill = new T.DirectionalLight(0xd5e6ff, .32);
fill.position.set(-1,.8,1.4);
scene.add(
  key,
  key.target,
  fill,
  rimLight, skyLight,
  grid,
  floor,
);
const cr = new T.WebGLRenderer({
    canvas: $("cube"),
    alpha: true,
    antialias: true,
  }),
  cc = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10),
  cs = new T.Scene();
cr.setSize(82, 82);
cr.setPixelRatio(2);
const cube = new T.Mesh(
  new T.BoxGeometry(),
  ["X", "−X", "Y", "−Y", "Z", "−Z"].map((s, i) => {
    const a = document.createElement("canvas");
    a.width = a.height = 128;
    const c = a.getContext("2d");
    c.fillStyle = [
      "#575354",
      "#575354",
      "#343436",
      "#343436",
      "#767274",
      "#767274",
    ][i];
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "#ff352d";
    c.lineWidth = 5;
    c.strokeRect(0, 0, 128, 128);
    c.fillStyle = "white";
    c.font = "bold 54px Arial";
    c.textAlign = "center";
    c.fillText(s, 64, 83);
    let map = new T.CanvasTexture(a);
    map.colorSpace = T.SRGBColorSpace;
    return new T.MeshBasicMaterial({ map });
  }),
);
cs.add(cube);
let camera,
  mesh,
  box,
  size = 100,
  yaw = 0.65,
  pitch = 0.61,
  zoom = 1,
  ortho = false,
  drag,
  points = [],
  line,
  measuring = false;
// Keep the detail outside the printable geometry and stable across camera moves.
let fibres;
const rimCache=new WeakMap();
function printRims(g){
  if(rimCache.has(g))return rimCache.get(g);
  const edges=new T.EdgesGeometry(g,18),pos=edges.attributes.position;
  const span=g.boundingBox.getSize(new V()).length(), rims=[];
  let weight=0;
  for(let i=0;i<pos.count;i+=2){
    const a=new V().fromBufferAttribute(pos,i),b=new V().fromBufferAttribute(pos,i+1);
    const length=a.distanceTo(b);
    if(!length || Math.max(a.z,b.z)<=g.boundingBox.min.z+span*1e-5)continue;
    const slope=Math.abs(a.z-b.z)/length;
    if(slope>.85)continue;
    weight+=length*(1-slope*slope);
    rims.push({a,b,weight});
  }
  edges.dispose();
  const result={span,rims,weight};
  rimCache.set(g,result);
  return result;
}
function makeFibres(g){
  const {span,rims,weight}=printRims(g);
  let seed=19377;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const vertices=[], normals=[], indices=[];
  const count=Math.round(Math.min(136,weight/Math.min(14,span*.065))*fx.hair/100);
  for(let j=0;j<count;j++){
    const pick=rand()*weight;
    let lo=0,hi=rims.length-1;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(rims[mid].weight<pick)lo=mid+1;else hi=mid;
    }
    const {a,b}=rims[lo], root=a.clone().lerp(b,rand());
    const along=b.clone().sub(a).normalize().multiplyScalar(rand()<.5?-1:1);
    const side=new V(along.y,-along.x,0).normalize();
    const length=Math.min(1.25,span*.009)*(.24+.76*rand()**2);
    const radius=Math.min(.045,span*.00036)*(.52+.48*rand());
    const phase=rand()*Math.PI*2, drift=rand()*.65-.325, lift=.12+rand()*.23;
    const path=[];
    for(let k=0;k<=8;k++){
      const t=k/8;
      const p=root.clone().addScaledVector(along,length*t)
        .addScaledVector(side,length*(drift*t+.082*Math.sin(8*t+phase)*Math.sin(Math.PI*t)));
      p.z+=length*(lift*Math.sin(t*2.7)+.043*Math.sin(t*11)*t);
      path.push(p);
    }
    const tube=new T.TubeGeometry(new T.CatmullRomCurve3(path),10,radius,5,false);
    const offset=vertices.length/3, {position,normal}=tube.attributes;
    for(let i=0;i<position.count;i++){
      const n=new V().fromBufferAttribute(normal,i);
      const t=Math.floor(i/6)/10;
      const p=new V().fromBufferAttribute(position,i).addScaledVector(n,-radius*t*t*.94);
      vertices.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);
    }
    for(const i of tube.index.array)indices.push(offset+i);
    tube.dispose();
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
  geo.setIndex(indices);
  const strand=new T.MeshStandardMaterial({transparent:true,depthWrite:false,side:T.DoubleSide});
  strand.forceSinglePass=true;
  strand.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
      outgoingLight+=diffuseColor.rgb*(.18+.48*grazing);
      diffuseColor.a*=.56+.34*grazing;
      #include <opaque_fragment>`);
  };
  return new T.Mesh(geo,strand);
}
function detailLayer() {
  if(fibres && fibres.userData.owner!==mesh?.geometry) {
    scene.remove(fibres);
    fibres.geometry.dispose();
    fibres.material.dispose();
    fibres=null;
  }
  const visible=renderTier===6 && zoom>2 && fx.hair>0 && mesh?.visible && !mesh.userData.diff && !measuring &&
    !stopMotion && !dragGhost && $("hair").checked && !$("axis").selectedIndex &&
    !$("wire").checked && !$("over").checked && !$("ghost").checked;
  if(visible && !fibres) {
    fibres=makeFibres(mesh.geometry);
    fibres.userData.owner=mesh.geometry;
    scene.add(fibres);
  }
  if(fibres) {
    fibres.visible=!!visible;
    if(visible){
      const m=fibres.material;
      m.color.copy(mesh.material.color);
      m.roughness=mesh.material.roughness;
      m.metalness=mesh.material.metalness;
      m.opacity=.88*minJerk((zoom-2)/1.6);
    }
  }
}

// The last detent renders the live scene into a character grid. No pixels
// leave the GPU and all picking still uses the original camera and geometry.
let renderTier=6,rasterPass=null;
function createRaster(){
  const chars=".,:;-=+i!oxX%#@M";
  const atlas=document.createElement("canvas");
  atlas.width=chars.length*16;atlas.height=24;
  const ctx=atlas.getContext("2d");
  ctx.fillStyle="white";ctx.font="bold 23px monospace";ctx.textAlign="center";
  for(let i=0;i<chars.length;i++)ctx.fillText(chars[i],i*16+8,19);
  const glyphs=new T.CanvasTexture(atlas);
  glyphs.generateMipmaps=false;glyphs.minFilter=glyphs.magFilter=T.LinearFilter;
  const source=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const material=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{imageCells:{value:source.texture},glyphs:{value:glyphs},cells:{value:new T.Vector2()}},
    vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
    varying vec2 coord;
    uniform sampler2D imageCells,glyphs;
    uniform vec2 cells;
    float luminanceAt(vec2 uv){
      return dot(texture2D(imageCells,uv).rgb,vec3(.2126,.7152,.0722));
    }
    void main(){
      vec2 cell=floor(coord*cells),uv=(cell+.5)/cells;
      vec4 c=texture2D(imageCells,uv);
      if(c.a<.025){gl_FragColor=vec4(.047,.046,.054,1.);return;}
      vec2 stepUV=1./cells;
      float lum=dot(c.rgb,vec3(.2126,.7152,.0722));
      float relief=(lum-luminanceAt(uv+vec2(0.,stepUV.y)))*.85+
                   (lum-luminanceAt(uv-vec2(stepUV.x,0.)))*.55;
      float noise=fract(52.9829189*fract(dot(cell,vec2(.06711056,.00583715))));
      float value=clamp(.05+.92*lum+relief+.16*(noise-.5),.03,.999);
      vec2 inner=fract(coord*cells);
      float code=floor(value*16.);
      float ink=texture2D(glyphs,vec2((code+inner.x)/16.,inner.y)).a;
      vec3 tint=sqrt(max(c.rgb,vec3(0.)));
      tint/=max(.1,max(tint.r,max(tint.g,tint.b)));
      vec3 paper=vec3(.047,.046,.054);
      gl_FragColor=vec4(mix(paper,tint*(.42+.68*value),ink),1.);
    }`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  return {source,quad,dispose(){source.dispose();glyphs.dispose();material.dispose();quad.geometry.dispose();}};
}
function rasterView(w,h){
  const {source,quad}=rasterPass??=createRaster();
  const columns=Math.max(1,Math.floor(w/5)),rows=Math.max(1,Math.floor(h/8));
  source.setSize(columns*2,rows*2);
  quad.material.uniforms.cells.value.set(columns,rows);
  const previous=renderer.getRenderTarget();
  try{
    renderer.setRenderTarget(source);renderer.render(scene,camera);
    renderer.setRenderTarget(previous);renderer.render(quad,camera);
  }finally{renderer.setRenderTarget(previous);}
}
function nativeShadows(){}

// Accumulate only while idle. No previous camera pose survives a draw().
const settlePass={timer:0,frame:0,count:0,epoch:0,targets:null};
const samplePhase={value:0},studioSpin={value:new T.Matrix3()};
function stopRefining(){
  clearTimeout(settlePass.timer);cancelAnimationFrame(settlePass.frame);
  settlePass.epoch++;settlePass.count=0;
}
function releaseTargets(){
  const t=settlePass.targets;
  if(!t)return;
  for(const item of [t.color,t.contact,t.horizons,...t.history,t.resolve,t.display,t.quad.geometry])item.dispose();
  settlePass.targets=null;
}
function makeTargets(w,h){
  const color=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)});
  const type=renderer.extensions.has("EXT_color_buffer_float")?T.HalfFloatType:T.UnsignedByteType;
  const history=[0,1].map(()=>new T.WebGLRenderTarget(w,h,{type,depthBuffer:false}));
  const vertexShader='varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const uniforms={currentImage:{value:color.texture},depthImage:{value:color.depthTexture},previousImage:{value:null},
    invProj:{value:new T.Matrix4()},pixel:{value:new T.Vector2(1/w,1/h)},sampleIndex:{value:0},ao:{value:0}};
  const contact=new T.WebGLRenderTarget(w,h,{format:T.RedFormat,depthBuffer:false,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  uniforms.contactImage={value:contact.texture};
  const horizons=new T.ShaderMaterial({vertexShader,uniforms,depthWrite:false,depthTest:false,fragmentShader:`
    varying vec2 coord;
    uniform sampler2D currentImage,depthImage,previousImage;
    uniform mat4 invProj;
    uniform vec2 pixel;
    uniform float sampleIndex,ao;
    vec3 surface(vec2 p){
      vec4 q=invProj*vec4(p*2.-1.,texture2D(depthImage,p).x*2.-1.,1.);
      return q.xyz/q.w;
    }
    vec3 closer(vec3 a,vec3 b){return dot(a,a)<dot(b,b)?a:b;}
    // Integrate the cosine-weighted visible arc between two horizons
    // in each view-space slice. Reconstruct normals on the nearer side of edges.
    float visibility(vec3 p){
      vec3 dx=closer(surface(coord+vec2(pixel.x,0.))-p,p-surface(coord-vec2(pixel.x,0.)));
      vec3 dy=closer(surface(coord+vec2(0.,pixel.y))-p,p-surface(coord-vec2(0.,pixel.y)));
      vec3 normalView=cross(dx,dy);
      if(dot(normalView,normalView)<1.e-18)return 1.;
      normalView=normalize(normalView);
      vec3 eye=invProj[3][3]==1.&&invProj[2][3]==0.?vec3(0.,0.,1.):normalize(-p);
      if(dot(normalView,eye)<0.)normalView=-normalView;
      float mm=max(1.e-5,min(length(dx),length(dy)));
      // Fixed per-pixel strata break up coherent bands along an occluder.
      // Only idle accumulation cycles the sequence.
      float radius=clamp(14./mm,4.,86.);
      float range=max(14.,mm*5.);
      vec2 cell=mod(floor(gl_FragCoord.xy),4.);
      float rng=fract((cell.x*5.+cell.y*3.+.5)/16.+sampleIndex*.618034);
      float phase=fract((cell.x+4.*cell.y+.5)/16.+sampleIndex*.381966);
      float total=0.;
      for(int s=0;s<4;s++){
        float angle=(float(s)+rng)*.78539816;
        vec2 ray=vec2(cos(angle),sin(angle));
        vec3 axis=normalize(cross(vec3(ray,0.),eye));
        vec3 along=cross(eye,axis);
        vec3 projN=normalView-axis*dot(normalView,axis);
        float len=length(projN);
        if(len<.0001)continue;
        float n=atan(dot(projN,along),max(.0001,dot(projN,eye)));
        float cn=cos(n),sn=sin(n);
        for(int side=0;side<2;side++){
          float signRay=side==0?-1.:1.;
          float horizon=-1.;
          for(int k=0;k<7;k++){
            float stride=(float(k)+fract(phase+.37*float(s)+.5*float(side)))/7.;
            vec2 uv=coord+floor(ray*signRay*(1.+stride*stride*radius)+.5)*pixel;
            if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))continue;
            vec3 delta=surface(uv)-p;
            float d=length(delta);
            float cosH=(dot(delta,eye)-.045*mm)/max(d,.00001);
            horizon=max(horizon,mix(cosH,-1.,smoothstep(.2*range,range,d)));
          }
          float h=n+clamp(signRay*acos(clamp(horizon,-1.,1.))-n,-1.57079633,1.57079633);
          total+=len*.25*(cn+2.*h*sn-cos(2.*h-n));
        }
      }
      return clamp(total/4.,0.,1.);
    }
    void main(){
      float occ=texture2D(depthImage,coord).x<.999999?max(0.,.965-visibility(surface(coord))):0.;
      gl_FragColor=vec4(occ,0.,0.,1.);
    }`});
  // Filter only contact visibility. Reject samples across silhouettes
  // using their distance from the local receiver plane in depth space.
  const resolve=new T.ShaderMaterial({vertexShader,uniforms,depthWrite:false,depthTest:false,fragmentShader:`
    varying vec2 coord;
    uniform sampler2D currentImage,depthImage,previousImage,contactImage;
    uniform vec2 pixel;
    uniform float sampleIndex,ao;
    float slope(vec2 stepUV,float z){
      float a=texture2D(depthImage,coord+stepUV).r-z;
      float b=z-texture2D(depthImage,coord-stepUV).r;
      return abs(a)<abs(b)?a:b;
    }
    void main(){
      vec4 c=texture2D(currentImage,coord);
      float z=texture2D(depthImage,coord).r;
      if(ao>0. && z<.999999){
        vec2 gradient=vec2(slope(vec2(pixel.x,0.),z),slope(vec2(0.,pixel.y),z));
        float epsilon=max(.000002,length(gradient)*.65);
        float sum=0.,weight=0.;
        for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
          vec2 offset=vec2(float(x),float(y)),uv=coord+offset*pixel;
          float error=abs(texture2D(depthImage,uv).r-z-dot(gradient,offset));
          float w=exp2(-.26*dot(offset,offset))*(1.-smoothstep(epsilon,3.*epsilon,error));
          sum+=w*texture2D(contactImage,uv).r;
          weight+=w;
        }
        c.rgb*=1.-ao*vec3(.86,.95,1.03)*(sum/max(1.,weight));
      }
      gl_FragColor=sampleIndex==0.?c:mix(texture2D(previousImage,coord),c,1./(1.+sampleIndex));
    }`});
  const display=new T.ShaderMaterial({vertexShader,depthTest:false,depthWrite:false,
    uniforms:{refinedImage:{value:null}},fragmentShader:`
      varying vec2 coord;
      uniform sampler2D refinedImage;
      void main(){
        vec4 c=texture2D(refinedImage,coord);
        gl_FragColor=vec4(c.rgb/max(c.a,.00001),c.a);
        #include <colorspace_fragment>
        gl_FragColor.rgb*=c.a;
      }`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),resolve);
  quad.frustumCulled=false;
  return {color,contact,horizons,history,resolve,display,quad,uniforms};
}
const jitter=[[-.375,.125],[.375,-.125],[.125,.375],[-.125,-.375],[-.4375,-.3125],[.4375,.3125],[-.1875,.4375],[.1875,-.4375]];
function refineView(epoch,live=false){
  if(epoch!==settlePass.epoch||(!live&&(drag||stopMotion))||!mesh?.visible||document.hidden||!view.clientWidth)return;
  const w=canvas.width,h=canvas.height;
  if(settlePass.targets?.color.width!==w||settlePass.targets?.color.height!==h)releaseTargets();
  const t=settlePass.targets??=makeTargets(w,h);
  const i=settlePass.count,limit=$("progressive").checked?2*(renderTier-2):1;
  const cam=camera.clone(),offset=live||limit===1?[0,0]:jitter[i];
  cam.setViewOffset(w,h,offset[0],offset[1],w,h);
  const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
  try{
    // Only idle accumulation can reuse the preceding shadow map.
    renderer.shadowMap.autoUpdate=live;
    samplePhase.value=i;
    renderer.setRenderTarget(t.color);renderer.render(scene,cam);
    t.uniforms.invProj.value.copy(cam.projectionMatrixInverse);
    t.uniforms.ao.value=+$("contactAO").value/100;
    t.uniforms.sampleIndex.value=i;t.uniforms.previousImage.value=t.history[1-i%2].texture;
    if(t.uniforms.ao.value>0){
      t.quad.material=t.horizons;
      renderer.setRenderTarget(t.contact);renderer.render(t.quad,cam);
    }
    t.quad.material=t.resolve;
    renderer.setRenderTarget(t.history[i%2]);renderer.render(t.quad,cam);
    t.display.uniforms.refinedImage.value=t.history[i%2].texture;
    t.quad.material=t.display;
    renderer.setRenderTarget(null);renderer.render(t.quad,cam);
  }finally{
    renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=auto;samplePhase.value=0;
  }
  if(live)return;
  settlePass.count++;
  if(settlePass.count<limit)settlePass.frame=requestAnimationFrame(()=>refineView(epoch));
}
function supportsResolve(){
  return renderTier>=4&&renderer.capabilities.isWebGL2&&mesh?.visible&&!mesh.userData.draft&&!mesh.userData.diff&&
    !dragGhost&&!measuring&&!isExploded()&&!$("axis").selectedIndex&&!$("wire").checked&&
    !$("ghost").checked&&!$("over").checked&&!document.hidden;
}
function queueRefinement(){
  if(!supportsResolve()||drag||stopMotion)return;
  if(!$("progressive").checked){if(!+$("contactAO").value)releaseTargets();return;}
  const epoch=settlePass.epoch;
  settlePass.timer=setTimeout(()=>{settlePass.frame=requestAnimationFrame(()=>refineView(epoch));},240);
}
function studioAngle(){
  const degrees=+$("studioAngle").value,radians=degrees*Math.PI/180;
  $("angleValue").textContent=degrees+"°";
  const z=new V(0,0,1);
  fill.position.set(-1,.8,1.4).applyAxisAngle(z,radians);
  rimLight.position.set(1,1.6,1).applyAxisAngle(z,radians);
  studioSpin.value.setFromMatrix4(new T.Matrix4().makeRotationZ(-radians));
  if(!mesh||!box)return;
  const span=Math.max(.01,box.getSize(new V()).length());
  key.position.copy(key.target.position).addScaledVector(new V(-1,-1,1.55).applyAxisAngle(z,radians),span);
  if(renderTier>=5&&mesh.material.userData.polishGeometry)lightEntry(mesh.geometry);
}
function draw() {
  stopRefining();
  const w = view.clientWidth,
    h = view.clientHeight;
  if (!w || !h) {releaseTargets();return;}
  const ratio = Math.min(2, devicePixelRatio);
  if (
    renderer.getPixelRatio() !== ratio ||
    canvas.width !== Math.floor(w * ratio) ||
    canvas.height !== Math.floor(h * ratio)
  ) {
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
  }
  let a = w / h,
    d = ((size * 1.12) / zoom) * Math.max(1, 1 / a),
    dir = new V(
      Math.sin(yaw) * Math.cos(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
      Math.sin(pitch),
    );
  // Scale the near plane with the eye distance to keep thin walls distinct.
  const distance = ortho ? size * 3 : d * 1.54;
  const near = distance * 0.005;
  const far =
    distance * 5 + size * 5 + (box ? box.getSize(new V()).length() : 0);
  camera = ortho
    ? new T.OrthographicCamera(
        (-d * a) / 2,
        (d * a) / 2,
        d / 2,
        -d / 2,
        near,
        far,
      )
    : new T.PerspectiveCamera(36, a, near, far);
  camera.position.copy(target).addScaledVector(dir, distance);
  camera.up.set(0, 0, 1);
  camera.lookAt(target);
  cc.position.copy(dir).multiplyScalar(3);
  cc.up.copy(camera.up);
  cc.lookAt(0, 0, 0);
  grid.visible = renderTier!==0 && $("grid").checked && pitch > 0;
  floor.visible = grid.visible && key.castShadow;
  hideInk();
  detailLayer();
  updateMark();
  prepareStudioShadow();
  if(renderTier===0&&!mesh?.material.vertexColors)rasterView(w,h);
  else if(supportsResolve()&&+$("contactAO").value)refineView(settlePass.epoch,true);
  else renderer.render(scene,camera);
  cr.render(cs, cc);
  queueRefinement();
}
new ResizeObserver(draw).observe(view);
function hit(e, obj, cam) {
  let r = e.target.getBoundingClientRect(),
    ray = new T.Raycaster();
  ray.setFromCamera(
    {
      x: (2 * (e.clientX - r.left)) / r.width - 1,
      y: 1 - (2 * (e.clientY - r.top)) / r.height,
    },
    cam,
  );
  return ray.intersectObject(obj)[0];
}
$("cube").onclick = (e) => {
  let n = hit(e, cube, cc)?.face.normal;
  if (!n) return;
  pitch = Math.asin(n.z) * 0.99999;
  yaw = n.z ? 0 : Math.atan2(n.x, -n.y);
  draw();
};
function fit() {
  if (box) {
    box.getCenter(target);
    size = box.getSize(new V()).length();
  }
  zoom = 1;
  draw();
}
$("fit").onclick = fit;
$("iso").onclick = () => {
  yaw = 0.65;
  pitch = 0.61;
  fit();
};
$("projection").onclick = () => {
  ortho = !ortho;
  $("projection").textContent = ortho ? "Orthographic" : "Perspective";
  draw();
};
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  if (drag || e.button > 2) return;
  if (measuring && e.button === 0 && !e.shiftKey) {
    if(!canMeasure())return $("measureInstruction").textContent="Wait for a finished model. Turn off Section and Diff.";
    const p=hit(e,mesh,camera)?.point;
    if(p)recordMeasurePoint(p);
    return;
  }
  stopRefining();
  canvas.setPointerCapture(e.pointerId);
  // pointermove.button is normally -1. Keep the original gesture until release.
  drag = {
    id: e.pointerId,
    button: e.button,
    lighting:e.button===2&&e.shiftKey,startAngle:+$("studioAngle").value,startX:e.clientX,
    clientX: e.clientX,
    clientY: e.clientY,
  };
};
canvas.onpointerup =
  canvas.onpointercancel =
  canvas.onlostpointercapture =
    (e) => {
      if (drag?.id !== e.pointerId)return;
      if(drag.lighting)storeEffects();
      drag=null;stopRefining();queueRefinement();
    };
window.addEventListener("blur", () => {
  if(drag?.lighting)storeEffects();
  drag = null;
});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden)stopRefining();else draw();
});
canvas.onpointermove = (e) => {
  if (drag?.id !== e.pointerId) return;
  let dx = e.clientX - drag.clientX,
    dy = e.clientY - drag.clientY;
  if(drag.lighting){
    const value=Math.round(drag.startAngle+(e.clientX-drag.startX)*.55);
    $("studioAngle").value=((value%360+540)%360)-180;
    studioAngle();
  } else if (drag.button === 0) {
    yaw -= dx * 0.009;
    pitch = Math.max(-1.57, Math.min(1.57, pitch + dy * 0.009));
  } else {
    target.add(
      new V(-dx, dy, 0)
        .applyQuaternion(camera.quaternion)
        .multiplyScalar(
          (size * 1.12) /
            zoom /
            Math.min(canvas.clientHeight, canvas.clientWidth),
        ),
    );
  }
  drag.clientX = e.clientX;
  drag.clientY = e.clientY;
  draw();
};
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom = Math.max(0.08, Math.min(35, zoom * Math.exp(-e.deltaY * 0.0015)));
  draw();
};
let measureDots=null,measureResult=null;
const measureLabels={distance:"Distance",angle:"Angle",circle:"Circle diameter"};
function canMeasure(){
 return !!mesh?.visible&&!busy&&!difference&&!mesh.userData.draft&&!mesh.userData.diff&&
    mesh.geometry===previousFull&&JSON.stringify(params)===fullValues&&!$("axis").selectedIndex;
}
function dropMeasureObject(obj){if(obj){scene.remove(obj);obj.geometry.dispose();obj.material.dispose();}}
function clearMeasure(close=true){
 dropMeasureObject(line);dropMeasureObject(measureDots);line=measureDots=null;
 points=[];measuring=false;measureResult=null;
 $("distance").textContent="";$("measureComponents").textContent="";$("keepMeasurement").disabled=true;
 if(close){$("measurePanel").hidden=true;$("measureQuick").setAttribute("aria-pressed","false");}
}
function measureGeometry(mode,p){
 if(mode==="distance"&&p.length===2){
   const delta=p[1].clone().sub(p[0]);
   if(delta.length()<1e-6)return null;
   return {value:delta.length(),unit:"mm",axes:delta.toArray().map(Math.abs),segments:p};
 }
 if(p.length!==3)return null;
 const u=p[0].clone().sub(p[1]),v=p[2].clone().sub(p[1]);
 if(u.length()<1e-6||v.length()<1e-6||p[0].distanceTo(p[2])<1e-6)return null;
 if(mode==="angle")return {value:u.angleTo(v)*180/Math.PI,unit:"°",segments:p};
 if(mode!=="circle")return null;
 const cross=u.clone().cross(v),n2=cross.lengthSq();
 // Reject nearly collinear selections. An arbitrary rim on the triangle mesh is only an estimate.
 if(n2<.0003*u.lengthSq()*v.lengthSq())return null;
 const center=p[1].clone().add(v.clone().cross(cross).multiplyScalar(u.lengthSq()).add(cross.clone().cross(u).multiplyScalar(v.lengthSq())).multiplyScalar(.5/n2));
 const radius=center.distanceTo(p[1]);
 if(!Number.isFinite(radius)||radius<1e-6)return null;
 const a=p[1].clone().sub(center).normalize(),b=cross.clone().normalize().cross(a);
 const segments=Array.from({length:65},(_,i)=>{
   const theta=i*2*Math.PI/64;
   return center.clone().addScaledVector(a,radius*Math.cos(theta)).addScaledVector(b,radius*Math.sin(theta));
 });
 return {value:2*radius,unit:"mm",segments};
}
function measureInstructions(){
 const mode=$("measureMode").value;
 if(mode==="angle")return ["Select the first arm.","Select the angle vertex.","Select the second arm."];
 if(mode==="circle")return ["Select three points on the same circular rim.","Select another point on the rim.","Select a third well-spaced point."];
 return ["Select first point","Select second point"];
}
function showMeasureDots(){
 dropMeasureObject(measureDots);
 measureDots=new T.Points(new T.BufferGeometry().setFromPoints(points),new T.PointsMaterial({color:0xff6b58,size:9,sizeAttenuation:false,depthTest:false,depthWrite:false}));
 measureDots.renderOrder=12;scene.add(measureDots);
}
function recordMeasurePoint(p){
 if(!measuring||!canMeasure())return;
 points.push(p.clone());showMeasureDots();
 const mode=$("measureMode").value,need=mode==="distance"?2:3;
 if(points.length<need){$("measureInstruction").textContent=measureInstructions()[points.length];draw();return;}
 const result=measureGeometry(mode,points);
 if(!result){
   clearMeasure(false);measuring=true;
   $("measureInstruction").textContent="Points are too close or unsuitable. Select again.";draw();return;
 }
 line=new T.Line(new T.BufferGeometry().setFromPoints(result.segments),new T.LineBasicMaterial({color:0xff5945,depthTest:false,depthWrite:false}));
 line.renderOrder=11;scene.add(line);
 const value=result.value.toFixed(2)+(result.unit==="°"?"°":" mm");
 measureResult={value,mode,version:selectedRev,variant:$("variant").value||"",parts:parts.filter(p=>p.checked).map(p=>p.value),
   parameters:JSON.stringify(snapshot()).slice(0,320),created:Date.now()};
 $("distance").textContent=value;
 $("measureComponents").textContent=result.axes?result.axes.map((n,i)=>"XYZ"[i]+" "+n.toFixed(2)+" mm").join(" · "):mode==="circle"?"Three-point estimate · not automatic feature recognition.":"Angle at the second point.";
 measuring=false;
 $("measureInstruction").textContent="Measurement ready. Orbit, save it or start over.";
 $("keepMeasurement").disabled=false;style();
}
function startMeasure(){
 if(workbenchInspection)closeInspection();$("versionRail").hidden=true;
 if(!canMeasure()){msg("Wait for a finished model. Turn off Section and Diff.");return;}
 cancelTests();stopMotion?.();pickMode=false;pointButtons();
 $("tools").hidden=true;$("source").hidden=true;
 clearMeasure(false);measuring=true;$("measurePanel").hidden=false;$("measureQuick").setAttribute("aria-pressed","true");
 $("measureInstruction").textContent=measureInstructions()[0];style();
}
function toggleMeasure(){if($("measurePanel").hidden)startMeasure();else{clearMeasure();style();}}
$("measure").onclick=$("measureQuick").onclick=toggleMeasure;
$("closeMeasure").onclick=()=>{clearMeasure();style();};
$("measureMode").onchange=$("measureAgain").onclick=startMeasure;
$("measureLibraryView").onclick=()=>openMeasurementLibrary("model");
$("keepMeasurement").onclick=()=>{if(measureResult&&canMeasure())openMeasurementLibrary("model",{model:{...measureResult}});};
// Model-space grain stays attached while orbiting. Derivative filtering
// fades detail below pixel size. Nothing here changes the exported triangles.
// Linear HDR studio. Three prefilters the equirectangular map into roughness
// levels for MeshStandardMaterial. Keep it out of the viewport background.
let studioMap=null;
function studioLighting(){
  if(studioMap)return studioMap;
  if(!renderer.capabilities.isWebGL2 || !renderer.extensions.has("EXT_color_buffer_float"))return null;
  const w=512,h=256,data=new Uint16Array(w*h*4);
  for(let y=0;y<h;y++){
    // Three uses asin(Y) and atan(Z,X) for equirectangular textures.
    const latitude=Math.PI*((y+.5)/h-.5),r=Math.cos(latitude),v=Math.sin(latitude);
    for(let x=0;x<w;x++){
      const lon=2*Math.PI*((x+.5)/w-.5),u=r*Math.cos(lon),z=r*Math.sin(lon);
      const panel=Math.pow(Math.max(0,-.477*u-.477*v+.739*z),18)*3.9;
      const strip=Math.pow(Math.max(0,.47*u+.75*v+.47*z),54)*2.1;
      const base=.055+.11*Math.max(z,0);
      const offset=4*(y*w+x);
      data[offset]=T.DataUtils.toHalfFloat(base+panel+strip*.84);
      data[offset+1]=T.DataUtils.toHalfFloat(base+panel*.96+strip*.94);
      data[offset+2]=T.DataUtils.toHalfFloat(base+panel*.88+strip);
      data[offset+3]=0x3c00;
    }
  }
  studioMap=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
  studioMap.mapping=T.EquirectangularReflectionMapping;
  studioMap.minFilter=studioMap.magFilter=T.LinearFilter;
  studioMap.needsUpdate=true;
  return studioMap;
}

const creaseLines=new WeakMap();
const grainAmount={value:.65},bonePores={value:.58},boneFibres={value:.52},boneScatter={value:.55};
// Cache the first entry depth from the fixed rim light in model space.
// This estimates optical path length for a solid. A cavity between surfaces
// counts toward the path, so disconnected shells err on the darker side.
const lightEntries=new WeakMap();
function lightEntry(g,direction=rimLight.position){
  const cached=lightEntries.get(g);
  if(cached&&cached.dir.distanceToSquared(direction.clone().normalize())<1.e-12)return cached;
  const size=Math.min(1536,renderer.capabilities.maxTextureSize);
  const depth=cached?.depth??new T.WebGLRenderTarget(size,size,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const span=Math.max(.01,g.boundingBox.getSize(new V()).length())*1.04;
  const center=g.boundingBox.getCenter(new V()),dir=direction.clone().normalize();
  const camera=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,span*.5,span*1.5);
  camera.position.copy(center).addScaledVector(dir,span);
  camera.lookAt(center);camera.updateMatrixWorld();
  const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const scene=new T.Scene(),mat=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.FrontSide});
  scene.add(new T.Mesh(g,mat));
  const previous=renderer.getRenderTarget(),clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
  try{
    renderer.setRenderTarget(depth);renderer.setClearColor(0xffffff,1);
    renderer.render(scene,camera);
  }finally{
    renderer.setRenderTarget(previous);renderer.setClearColor(clear,alpha);mat.dispose();
  }
  if(cached){
    cached.projection.copy(projection);cached.dir.copy(dir);return cached;
  }
  const entry={depth,projection,span,dir};
  lightEntries.set(g,entry);
  g.addEventListener("dispose",()=>{depth.dispose();lightEntries.delete(g);});
  return entry;
}
const strokeStrength={value:.5},stainAmount={value:.58};
function polishedBone(shader){
  boneSurface(shader);
  const entry=lightEntries.get(this.userData.polishGeometry)||
    {depth:{texture:null},projection:new T.Matrix4(),span:1,dir:new V(0,0,1)};
  Object.assign(shader.uniforms,{strokeStrength,rimEntry:{value:entry.depth.texture},
    rimProjection:{value:entry.projection},rimSpan:{value:entry.span},rimAxis:{value:entry.dir},
    stainAmount});
  shader.vertexShader="attribute float patchWidth; varying float workWidth; varying vec3 cutNormal;\n"+shader.vertexShader.replace("#include <begin_vertex>",
    "#include <begin_vertex>\ncutNormal=normal;workWidth=patchWidth;");
  shader.fragmentShader=`
    varying float workWidth;
    varying vec3 cutNormal;
    uniform float stainAmount,strokeStrength,rimSpan;
    uniform mat4 rimProjection;
    uniform sampler2D rimEntry;
    uniform vec3 rimAxis;
    // Sample a finite light footprint in millimetres. Compute attenuation
    // before averaging so a distant divider cannot black out an entire tap group.
    vec3 rimTransmission(vec3 q,vec3 planeNormal,float phaseRim){
      float a=6.2831853*fract(.618034*phaseRim+52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      vec2 disk=vec2(cos(a),sin(a));
      vec3 sumLight=vec3(0.);
      float sumRim=0.;
      float radiusMM=min(3.2,.032*rimSpan);
      vec2 dz=-planeNormal.xy*sign(planeNormal.z)/max(.25,abs(planeNormal.z));
      for(int i=0;i<24;i++){
        float f=(float(i)+.5)/24.;
        vec2 shift=radiusMM*sqrt(f)*disk;
        disk=mat2(-.737369,.67549,-.67549,-.737369)*disk;
        vec4 depthBytes=texture2D(rimEntry,q.xy+shift/rimSpan);
        float z=dot(depthBytes,vec4(1./16777216.,1./65536.,1./256.,1.))*(255./256.);
        float distanceMM=(q.z-z)*rimSpan+dot(dz,shift);
        float w=(1.-f)*(1.-smoothstep(.998,1.,z))*smoothstep(-.15,.12,distanceMM);
        sumLight+=w*exp(-max(0.,distanceMM)*vec3(.31,.53,.85));
        sumRim+=w;
      }
      return sumLight/max(3.,sumRim);
    }
    // Curved, tapered gouge impressions. Overlapping cuts take the deepest
    // profile, leaving a soft arris between neighbouring strokes.
    float boneHash(vec3 p);
    float gouges(vec2 uv,float seed){
      vec2 cell=floor(uv);
      float depthCut=0.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 keyCut=cell+vec2(float(x),float(y));
        vec3 h=vec3(boneHash(vec3(keyCut,seed)),boneHash(vec3(keyCut,seed+17.)),boneHash(vec3(keyCut,seed+31.)));
        vec2 d=uv-keyCut-.5-.8*(h.xy-.5);
        d.x+=(h.z-.5)*d.y*.53+.12*d.y*d.y;
        float width=.54+.25*h.z;
        float profile=1.-d.x*d.x/(width*width)-d.y*d.y*1.46;
        float cut=max(0.,profile)*(.63+.37*h.x);
        cut*=smoothstep(0.,.23,cut);
        // Keep the first derivative continuous where two strokes meet.
        float overlap=max(.18-abs(depthCut-cut),0.);
        depthCut=max(depthCut,cut)+overlap*overlap/(4.*.18)*smoothstep(0.,.18,min(depthCut,cut));
      }
      return depthCut;
    }
  `+shader.fragmentShader.replace("float relief=bundles",`
    #ifdef CAD_ROUNDED
      vec3 materialNormal=surfaceN;
    #else
      vec3 materialNormal=normalize(cutNormal);
    #endif
    #ifdef CAD_ROUNDED
      float sheltered=joint;
      float nearEdge=toolProximity;
    #else
      float sheltered=0.,nearEdge=0.;
    #endif
    float patina=clamp(stainAmount*sheltered*(1.13+.33*marrow+.21*growth),0.,1.);
    float endGrain=abs(dot(materialNormal,axisBone));
    float cutTone=smoothstep(.15,.95,endGrain+.16*marrow);
    pitDepth*=.085+.4*patina;
    bundles*=.22+.35*patina;
    diffuseColor.rgb*=mix(vec3(1.12,1.21,1.32),vec3(1.01,1.025,1.07),cutTone);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.49,.32),patina);
    float tool=0.;
    if(strokeStrength>0. && footprint<1.2){
      vec3 nCut=materialNormal;
      vec3 weights=abs(vec3(dot(nCut,crossBone),dot(nCut,cross(axisBone,crossBone)),dot(nCut,axisBone)));
      weights*=weights;weights*=weights;
      weights/=max(dot(weights,vec3(1.)),.001);
      vec3 toolP=fibresP+vec3(.32*growth,.4*grainBend,.65*marrow);
      float fine=max(1.-smoothstep(.75,5.5,workWidth),smoothstep(.015,.8,nearEdge));
      // Crossfade two anchored sets of strokes. Scaling the coordinates by
      // edge distance would stretch and repeat the marks near every corner.
      float broadCut=0.,detailCut=0.;
      if(fine<.999){
        if(weights.x>.001)broadCut+=weights.x*gouges(toolP.yz/vec2(1.7,9.2),74.);
        if(weights.y>.001)broadCut+=weights.y*gouges(toolP.xz/vec2(1.85,10.6),123.);
        if(weights.z>.001)broadCut+=weights.z*gouges(toolP.xy/vec2(1.48,8.1),182.);
      }
      if(fine>.001&&footprint<.56){
        if(weights.x>.001)detailCut+=weights.x*gouges(toolP.yz/vec2(.52,1.35),37.);
        if(weights.y>.001)detailCut+=weights.y*gouges(toolP.xz/vec2(.57,1.65),98.);
        if(weights.z>.001)detailCut+=weights.z*gouges(toolP.xy/vec2(.46,1.2),164.);
      }
      tool=strokeStrength*mix((broadCut-.34)*(1.-smoothstep(.28,1.2,footprint)),
        .27*(detailCut-.34)*(1.-smoothstep(.1,.56,footprint)),fine);
      diffuseColor.rgb*=1.-tool*vec3(.065,.092,.13);
    }
    float relief=-tool*1.85+bundles`).replace("roughnessFactor=clamp(roughnessFactor+",
    "roughnessFactor=clamp(roughnessFactor+.11*tool+.32*patina+.045*cutTone+")
    .replace(".32,.96);",".19,.96);")
    .replace("vec3 high=max(outgoingLight",`
      vec3 shadowPoint=(rimProjection*vec4(materialPoint,1.)).xyz*.5+.5;
      float backFace=max(0.,-dot(materialNormal,rimAxis));
      if(backFace>.001 && boneScatter>0.){
        vec3 rimN=normalize(mat3(rimProjection)*materialNormal);
        vec3 transmissionRGB=rimTransmission(shadowPoint,rimN,samplePhase);
        outgoingLight+=diffuseColor.rgb*transmissionRGB*vec3(.25,.20,.16)*
          boneScatter*backFace*(1.-.6*patina);
      }
      vec3 high=max(outgoingLight`)
    .replace("normal-.049*slope","normal-.018*slope")
    .replace("grainAmount*(vein-.5)*vec3(.13,.21,.29)","grainAmount*(vein-.5)*vec3(.055,.105,.17)");
}
function polishedBevel(shader){polishedBone.call(this,shader);bevelShader.call(this,shader);}
function boneSurface(shader){
  softenShadow(shader);
  Object.assign(shader.uniforms,{grainAmount,bonePores,boneFibres,boneScatter});
  // launch() and settle() deform position in-place. Keep every material
  // lookup, including the baked thickness and crease fields, in rest space.
  shader.vertexShader="attribute vec3 boneRest; varying vec3 boneP;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n boneP=boneRest;");
  shader.fragmentShader=`
    varying vec3 boneP;
    uniform float grainAmount,bonePores,boneFibres,boneScatter;
    float boneHash(vec3 p){
      #if __VERSION__ >= 300
        // Mix all three signed lattice coordinates without a short tile period.
        uvec3 h=uvec3(ivec3(p));
        h=h*1664525u+1013904223u;
        h.x+=h.y*h.z; h.y+=h.z*h.x; h.z+=h.x*h.y;
        h^=h>>16u;
        h.x+=h.y*h.z;
        return float(h.x>>8u)*(1./16777216.);
      #else
        p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
      #endif
    }
    float boneNoise(vec3 p){
      vec3 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
      vec3 x=vec3(1,0,0),y=x.yxz,z=x.yzx;
      return mix(mix(mix(boneHash(i),boneHash(i+x),f.x),mix(boneHash(i+y),boneHash(i+y+x),f.x),f.y),
                 mix(mix(boneHash(i+z),boneHash(i+z+x),f.x),mix(boneHash(i+z+y),boneHash(i+z+y+x),f.x),f.y),f.z);
    }
  `+shader.fragmentShader.replace("#include <color_fragment>",`
    #include <color_fragment>
    #ifdef CAD_ROUNDED
      vec3 materialPoint=surfaceP;
    #else
      vec3 materialPoint=boneP;
    #endif
    float footprint=length(fwidth(materialPoint));
    // Bounded 3D domain warp in model millimetres. A varying rotation
    // about the origin used to stretch grain on distant parts of a model.
    mat3 turn=mat3(.8,.6,0.,-.48,.64,.6,.36,-.48,.8);
    vec3 broad=turn*materialPoint;
    float growth=boneNoise(broad*.063+12.7)-.5;
    float grainBend=boneNoise(broad.yzx*.119-7.3)-.5;
    vec3 axisBone=normalize(vec3(.39,.23,1.));
    vec3 crossBone=normalize(cross(axisBone,vec3(0.,1.,0.)));
    vec3 fibresP=vec3(dot(materialPoint,crossBone),dot(materialPoint,cross(axisBone,crossBone)),dot(materialPoint,axisBone));
    fibresP.xy+=vec2(growth,grainBend)*vec2(1.42,.84);
    float marrow=boneNoise(fibresP*vec3(.38,.4,.105)+3.6)-.5;
    float vein=.5+.68*marrow+.54*growth;
    fibresP.xy+=vec2(.21,-.13)*marrow;
    float fibre=(boneNoise(fibresP*vec3(3.8,3.8,.47))-.5)*(1.-smoothstep(.08,.55,footprint));
    float striae=(boneNoise(fibresP*vec3(11.,11.,1.4)+fibre)-.5)*(1.-smoothstep(.025,.16,footprint));
    vec3 grainP=broad+vec3(grainBend,marrow,growth)*.32;
    float pores=.65*boneNoise(grainP*7.1+fibre)+.35*boneNoise(turn*grainP*12.7);
    float pits=smoothstep(.64,.94,pores+.14*marrow+.085*grainBend)*(1.-smoothstep(.045,.25,footprint));
    float pitDepth=grainAmount*bonePores*pits;
    float bundles=grainAmount*boneFibres*(fibre+.36*striae);
    float relief=bundles*.215-pitDepth*.48;
    diffuseColor.rgb*=1.+grainAmount*(vein-.5)*vec3(.13,.21,.29)+bundles*.14-pitDepth*.39;
  `).replace("#include <roughnessmap_fragment>",`
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.30*pitDepth+.33*bundles+.26*grainAmount*(vein-.5),.32,.96);
  `).replace("#include <normal_fragment_maps>",`
    #include <normal_fragment_maps>
    vec3 gx=dFdx(mat3(viewMatrix)*materialPoint),gy=dFdy(mat3(viewMatrix)*materialPoint);
    vec3 rx=cross(gy,normal),ry=cross(normal,gx);
    float detBone=dot(gx,rx);
    vec3 slope=(dFdx(relief)*rx+dFdy(relief)*ry)*sign(detBone)/max(abs(detBone),.0000001);
    normal=normalize(normal-.049*slope);
  `).replace("#include <opaque_fragment>",`
    vec3 high=max(outgoingLight-vec3(.69),vec3(0.));
    outgoingLight=min(outgoingLight,vec3(.69))+high/(1.+high*3.23);
    #include <opaque_fragment>`);
}
// Exact STL edge adjacency, stored once on each full-resolution preview.
function prepareBevel(g){
  const pos=g.attributes.position.array,norm=g.attributes.normal.array;
  const count=pos.length/3,pairs=[];
  // Group adjacent smooth triangles, retaining whether each patch actually
  // touches a concave edge. A convex rim separates the face from its sides.
  // Share shading normals only through genuinely adjacent, shallow edges.
  // Keep the triangle soup and STL coordinates intact.
  const joins=new Uint32Array(count),boundaries=[];
  for(let i=0;i<count;i++)joins[i]=i;
  function cornerRoot(i){
    while(joins[i]!==i){joins[i]=joins[joins[i]];i=joins[i];}
    return i;
  }
  const creases=[],parent=new Uint32Array(count/3),contact=new Uint8Array(count/3);
  for(let f=0;f<parent.length;f++)parent[f]=f;
  function root(f){
    while(parent[f]!==f){parent[f]=parent[parent[f]];f=parent[f];}
    return f;
  }
  const keys=new Map(),edges=new Map(),ids=new Uint32Array(count);
  let oriented=true,volume6=0;
  for(let i=0;i<count;i++){
    const j=i*3,key=pos[j]+","+pos[j+1]+","+pos[j+2];
    let id=keys.get(key);
    if(id===undefined){id=keys.size;keys.set(key,id);}
    ids[i]=id;
  }
  keys.clear();
  const a=new V(),b=new V(),c=new V(),na=new V(),nb=new V();
  for(let i=0;i<count;i+=3){
    for(let k=0;k<3;k++){
      const u=i+(k+1)%3,v=i+(k+2)%3;
      const lo=Math.min(ids[u],ids[v]),hi=Math.max(ids[u],ids[v]);
      if(lo===hi)continue;
      const key=lo*count+hi,other=edges.get(key);
      if(other===undefined){edges.set(key,i+k);continue;}
      edges.delete(key);
      if(ids[other-other%3+(other%3+1)%3]!==ids[v])oriented=false;
      na.fromArray(norm,i*3);nb.fromArray(norm,other*3);
      const cosine=na.dot(nb);
      if(cosine>.94){
        const base=other-other%3;
        for(const vertex of [u,v]){
          const pair=ids[base]===ids[vertex]?base:ids[base+1]===ids[vertex]?base+1:base+2;
          joins[cornerRoot(vertex)]=cornerRoot(pair);
        }
      }
      const left=root(i/3),right=root(Math.floor(other/3));
      if(cosine>.94){
        if(left!==right){parent[right]=left;contact[left]|=contact[right];}
        continue;
      }
      if(cosine<-.985)continue;
      boundaries.push(u,v,other);
      a.fromArray(pos,u*3);b.fromArray(pos,v*3).sub(a).normalize();
      c.fromArray(pos,other*3).sub(a);
      const direction=Math.sign(-c.dot(na));
      if(direction<0){
        contact[left]=contact[right]=1;
        creases.push(u,v,Math.round(255*Math.sqrt(Math.min(1,1-cosine))));
      }
      if(cosine<=.9063&&direction)pairs.push(i+k,other,direction);
    }
  }
  const sums=new Float32Array(pos.length);
  // Corner-angle weighting keeps long, skinny STL triangles from biasing
  // highlights. Area / boundary length distinguishes lettering from panels.
  const areas=new Float64Array(count/3),perimeters=new Float64Array(count/3);
  for(let i=0;i<count;i+=3){
    for(let k=0;k<3;k++){
      const index=i+k,j=index*3,r=cornerRoot(index)*3;
      a.fromArray(pos,j);
      b.fromArray(pos,3*(i+(k+1)%3)).sub(a);
      c.fromArray(pos,3*(i+(k+2)%3)).sub(a);
      const cross=na.crossVectors(b,c).length(),angle=Math.atan2(cross,b.dot(c));
      if(k===0){areas[root(i/3)]+=cross*.5;volume6+=a.dot(na);}
      for(let d=0;d<3;d++)sums[r+d]+=norm[j+d]*angle;
    }
  }
  for(let i=0;i<boundaries.length;i+=3){
    const u=boundaries[i],v=boundaries[i+1],other=boundaries[i+2];
    const length=a.fromArray(pos,3*u).distanceTo(b.fromArray(pos,3*v));
    perimeters[root(Math.floor(u/3))]+=length;
    perimeters[root(Math.floor(other/3))]+=length;
  }
  const widths=new Float32Array(count);
  for(let i=0;i<count;i++){
    const patch=root(Math.floor(i/3));
    widths[i]=2*areas[patch]/Math.max(.0001,perimeters[patch]);
    a.fromArray(sums,cornerRoot(i)*3);
    if(a.lengthSq()>1e-10)a.normalize().toArray(norm,i*3);
  }
  g.attributes.normal.needsUpdate=true;
  g.setAttribute("patchWidth",new T.BufferAttribute(widths,1));
  const recess=new Uint8Array(count);
  for(let i=0;i<count;i+=3)recess.fill(contact[root(i/3)],i,i+3);
  g.setAttribute("recess",new T.BufferAttribute(recess,1));
  creaseLines.set(g,new Uint32Array(creases));
  g.userData.closedExterior=oriented&&!edges.size&&volume6>0;
  indexRims(g,pairs,root,ids);
}
// Each smooth surface owns an index of finite boundary segments. The two
// normals come from the *other* side of the crease, smoothed at its ends.
// A fragment anywhere on the patch can therefore find the same rim, even
// on a cap triangulated as a fan of long, thin triangles.
const bevelFields=new WeakMap(),bevelMaterials=new WeakMap();
function indexRims(g,pairs,root,ids){
  const pos=g.attributes.position.array,norm=g.attributes.normal.array;
  const groups=new Map(),starts=new Float32Array(pos.length/3);
  function side(face,other,sign){
    const base=face-face%3,k=face%3,u=base+(k+1)%3,v=base+(k+2)%3;
    const j=other-other%3,l=other%3,s=j+(l+1)%3,t=j+(l+2)%3;
    const patch=root(base/3);
    if(!groups.has(patch))groups.set(patch,[]);
    // Both sides need the same setback. Do not let two roundings
    // extend past the middle of a thin, already chamfered surface.
    const widths=g.attributes.patchWidth.array;
    const limit=.48*Math.min(widths[face],widths[other]);
    groups.get(patch).push(ids[u]===ids[s]?[u,v,s,t,sign*limit]:[u,v,t,s,sign*limit]);
  }
  for(let i=0;i<pairs.length;i+=3){
    side(pairs[i],pairs[i+1],pairs[i+2]);side(pairs[i+1],pairs[i],pairs[i+2]);
  }
  // Preorder boxes with a forward jump over each subtree. Four texels per
  // leaf, two per internal node. Texel zero is the empty patch sentinel.
  const texels=1+4*pairs.length-2*groups.size;
  const width=Math.min(1024,renderer.capabilities.maxTextureSize);
  const height=Math.ceil(texels/width);
  g.setAttribute("rimStart",new T.BufferAttribute(starts,1));
  if(!pairs.length||height>renderer.capabilities.maxTextureSize||texels>=16777216||
     (!renderer.capabilities.isWebGL2&&!renderer.extensions.has("OES_texture_float")))return;
  const data=new Float32Array(width*height*4);
  let cursor=1;
  function put(src,i){
    const offset=4*cursor++;
    data[offset]=src[3*i];data[offset+1]=src[3*i+1];data[offset+2]=src[3*i+2];
  }
  function build(list){
    const start=cursor;
    if(list.length===1){
      const [a,b,c,d,setback]=list[0];
      put(pos,a);put(pos,b);put(norm,c);put(norm,d);
      data[4*start+7]=setback;
    }else{
      const low=4*start,high=low+4;
      cursor+=2;
      for(let k=0;k<3;k++){
        let lo=Infinity,hi=-Infinity;
        for(const [a,b] of list){
          lo=Math.min(lo,pos[a*3+k],pos[b*3+k]);
          hi=Math.max(hi,pos[a*3+k],pos[b*3+k]);
        }
        data[low+k]=lo;data[high+k]=hi;
      }
      let axis=0;
      for(let k=1;k<3;k++)if(data[high+k]-data[low+k]>data[high+axis]-data[low+axis])axis=k;
      const center=e=>pos[e[0]*3+axis]+pos[e[1]*3+axis];
      list.sort((a,b)=>center(a)-center(b));
      const mid=list.length>>1;
      build(list.slice(0,mid));build(list.slice(mid));
    }
    data[4*start+3]=cursor;
    return start;
  }
  for(const [patch,list] of groups)starts[patch*3]=build(list);
  for(let i=0;i<starts.length;i+=3)starts.fill(starts[root(i/3)*3],i,i+3);
  const map=new T.DataTexture(data,width,height,T.RGBAFormat,T.FloatType);
  map.needsUpdate=true;
  bevelFields.set(g,map);
  g.addEventListener("dispose",()=>{map.dispose();bevelFields.delete(g);});
}
const bevelWidth={value:.12};
function bevelShader(shader){
  const map=bevelMaterials.get(this);
  Object.assign(shader.uniforms,{bevelWidth,rimTree:{value:map},
    rimDims:{value:new T.Vector2(map.image.width,map.image.height)}});
  shader.vertexShader="attribute float rimStart; varying vec4 rimCoord; varying vec3 rimSurface;\n"+
    shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nrimCoord=vec4(boneRest,rimStart);rimSurface=normal;");
  if(!shader.vertexShader.includes("attribute vec3 boneRest;"))
    shader.vertexShader="attribute vec3 boneRest;\n"+shader.vertexShader;
  shader.fragmentShader=`
    #define CAD_ROUNDED
    uniform float bevelWidth;
    float joint=0.,toolProximity=0.;
    uniform mat4 projectionMatrix;
    vec3 surfaceN;
    vec3 surfaceP;
    float surfaceBlend;
    bool rimMiss=false;
    uniform highp sampler2D rimTree;
    uniform vec2 rimDims;
    varying vec4 rimCoord;
    varying vec3 rimSurface;
    vec4 readRim(float i){
      return texture2D(rimTree,(vec2(mod(i,rimDims.x),floor(i/rimDims.x))+.5)/rimDims);
    }
    // Quadratic smooth intersection in the plane perpendicular to a crease.
    // A ray entering the two half spaces has signed distances -u*t and
    // -gap-v*t. Solving (k-gap+(u-v)*t)^2 = 4*k*u*t gives both the
    // depth and the gradient at the same hit. A recess is a junction,
    // never a new convex strip of material.
    vec3 surfaceHit(vec3 p,vec3 n,vec3 eye,out float travel,out float blend){
      travel=0.;blend=0.;
      float i=floor(rimCoord.w+.5);
      if(i<.5)return n;
      float endRim=readRim(i).w;
      float u=max(dot(n,eye),.00001);
      vec3 sum=vec3(0.);
      float total=0.,setbackSum=0.;
      for(int stepIndex=0;stepIndex<256;stepIndex++){
        if(i>=endRim)break;
        vec4 a=readRim(i),b=readRim(i+1.);
        if(a.w>i+4.){
          vec3 outside=max(max(a.xyz-p,p-b.xyz),vec3(0.));
          i=dot(outside,outside)>2.25?a.w:i+2.;
          continue;
        }
        vec3 edge=b.xyz-a.xyz;
        float t=clamp(dot(p-a.xyz,edge)/max(dot(edge,edge),1.e-16),0.,1.);
        float d=distance(p,a.xyz+t*edge);
        // Each patch only indexes edges that actually bound it. Measure
        // in rest-space millimetres, independent of global texture resolution,
        // bevel width, normal maps and the other side of a thin wall.
        toolProximity=max(toolProximity,1.-smoothstep(0.,1.5,d));
        if(b.w<0.){
          float radius=clamp(-b.w,.12,.95);
          if(d<radius){
            vec3 neighbour=normalize(mix(readRim(i+2.).xyz,readRim(i+3.).xyz,t));
            float enclosure=clamp(1.-dot(n,neighbour),0.,1.);
            joint=max(joint,enclosure*(1.-smoothstep(0.,radius,d)));
          }
          i=a.w;continue;
        }
        float width=min(bevelWidth,b.w);
        if(d<width){
          vec3 m=normalize(mix(readRim(i+2.).xyz,readRim(i+3.).xyz,t));
          // Adjacent segments describe one boundary. Blend their normals,
          // then solve once at the closest distance to avoid scalloping.
          float s=1.-d/width;
          float weight=s*s;
          sum+=weight*m;
          setbackSum+=weight*width;
          total+=weight;
          blend=max(blend,s);
        }
        i=a.w;
      }
      if(total<.0000001||length(sum)<.0000001)return n;
      vec3 m=normalize(sum);
      float disc=mix(u,dot(m,eye),blend);
      rimMiss=disc<0.;
      float denom=sqrt(u)+sqrt(max(0.,disc));
      float turn=blend*sqrt(u)/denom;
      travel=setbackSum/total*min(2.,length(cross(n,m))*blend*blend/(denom*denom));
      return normalize(mix(n,m,turn));
    }
  `+shader.fragmentShader.replace("#include <color_fragment>",`
    float facingSign=gl_FrontFacing?1.:-1.;
    vec3 eyeRay=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
    vec3 objectEye=inverseTransformDirection(eyeRay,viewMatrix);
    float travel;
    surfaceN=surfaceHit(rimCoord.xyz,normalize(rimSurface),objectEye*facingSign,travel,surfaceBlend);
    vec3 offset=objectEye*(travel*facingSign);
    surfaceP=rimCoord.xyz-offset;
    #if __VERSION__ >= 300
      vec4 hitClip=projectionMatrix*vec4(-vViewPosition-eyeRay*(travel*facingSign),1.);
      gl_FragDepth=travel==0.?gl_FragCoord.z:clamp(.5+.5*hitClip.z/hitClip.w,0.,1.);
    #endif
    #include <color_fragment>
  `).replace("#include <normal_fragment_begin>",`
    #include <normal_fragment_begin>
    normal=faceDirection*normalize(mat3(viewMatrix)*surfaceN);
    nonPerturbedNormal=normal;
  `).replace("#include <opaque_fragment>",`
    // Derivatives of the relief and receiver plane need all lanes.
    if(rimMiss)discard;
    #include <opaque_fragment>
  `);
}
function bevelBone(shader){boneSurface(shader);bevelShader.call(this,shader);}
function bevelPlain(shader){softenShadow(shader);bevelShader.call(this,shader);}
// A face carries a category independent of material colour. Screen-space
// marks remain legible across model scales, viewing angles and lighting.
function inspectionMarks(shader){
  shader.vertexShader="attribute float cadFace; varying float cadMark;\n"+
    shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ncadMark=cadFace;");
  shader.fragmentShader="varying float cadMark;\n"+shader.fragmentShader.replace("#include <dithering_fragment>",`
    #include <dithering_fragment>
    if(abs(cadMark)>.5){
      vec2 xy=gl_FragCoord.xy;
      float ink;
      if(cadMark>1.5){
        // Steep underside, with the build plate contact area excluded.
        ink=1.-smoothstep(1.,2.,abs(mod(xy.x-xy.y,10.)-5.));
      }else{
        vec2 d=abs(mod(xy,18.)-9.);
        float bar=max(d.x-4.5,d.y-1.);
        if(cadMark>0.)bar=min(bar,max(d.y-4.5,d.x-1.));
        ink=1.-smoothstep(-.35,.55,bar);
      }
      vec3 base=gl_FragColor.rgb;
      if(cadMark<0.){
        gl_FragColor.rgb=mix(base*.56,vec3(1.),ink);
      }else{
        gl_FragColor.rgb=mix(mix(base,vec3(1.),.30),vec3(.025),ink);
      }
    }
  `);
}
function studioInspection(shader){inspectionMarks(shader);softenShadow(shader);}
function style() {
  if (!mesh) return;
  const basic=renderTier<2;
  if(!!mesh.material.isMeshLambertMaterial!==basic||
    (mesh.material.userData.polishGeometry&&mesh.material.userData.transmission!==(renderTier>=5))){
    mesh.material.dispose();
    const ModelMaterial=basic?T.MeshLambertMaterial:T.MeshStandardMaterial;
    mesh.material=new ModelMaterial({side:T.DoubleSide});
  }
  let m = mesh.material;
  const previousHook=m.onBeforeCompile;
  m.vertexColors = mesh.userData.diff || $("over").checked;
  m.color.set(m.vertexColors ? "white" : $("color").value);
  const bone=renderTier>=3&&$("finish").selectedIndex>=3&&!m.vertexColors&&!$("wire").checked&&!$("ghost").checked;
  bevelWidth.value=+$("bevel").value;
  $("bevelValue").textContent=bevelWidth.value.toFixed(2)+" mm";
  if(renderTier>=3&&!mesh.userData.draft&&!mesh.userData.diff&&!mesh.geometry.attributes.rimStart)prepareBevel(mesh.geometry);
  // Zero is a uniform value, not a change of shader program.
  const bevel=bevelFields.has(mesh.geometry)&&renderTier>=3&&!m.vertexColors&&!$("wire").checked&&!$("ghost").checked&&!measuring&&!$("axis").selectedIndex&&!mesh.userData.draft;
  // A rounded silhouette can expose the back of the original sharp
  // wall. Cull that wall only on outward closed previews. Keep both
  // sides of open sheets, sections and the original shadow caster.
  m.side=bevel&&mesh.geometry.userData.closedExterior?T.FrontSide:T.DoubleSide;
  m.shadowSide=T.DoubleSide;
  if(bevel)bevelMaterials.set(m,bevelFields.get(mesh.geometry));
  if((bevel||bone)&&!mesh.geometry.attributes.boneRest){
    const pos=mesh.geometry.attributes.position;
    mesh.geometry.setAttribute("boneRest",pos.count>motionLimit?pos:pos.clone());
  }
  studioAngle();
  const polished=bone&&$("finish").selectedIndex>=4&&!mesh.userData.draft;
  strokeStrength.value=$("finish").selectedIndex===5 ? +$("carving").value/100 : 0;
  stainAmount.value=+$("patina").value/100;
  m.envMap=renderTier<3||m.vertexColors||$("wire").checked||$("ghost").checked?null:studioLighting();
  m.envMapIntensity=polished ? .62 : .46;
  m.onBeforeCompile=renderTier<3?nativeShadows:bone? (bevel?bevelBone:boneSurface):(bevel?bevelPlain:softenShadow);
  if(polished){
    if(renderTier>=5)lightEntry(mesh.geometry);
    m.userData.transmission=renderTier>=5;
    m.userData.polishGeometry=mesh.geometry;
    m.onBeforeCompile=bevel?polishedBevel:polishedBone;
  }else delete m.userData.polishGeometry;
  if(m.vertexColors)m.onBeforeCompile=renderTier<3?inspectionMarks:studioInspection;
  $("faceKey").hidden=!m.vertexColors||!mesh.visible;
  $("diffKey").hidden=!mesh.userData.diff;
  $("overKey").hidden=!!mesh.userData.diff;
  // Three caches programs per material, but the uniform dictionary belongs
  // to the last compiled hook. Drop that binding when changing shader family.
  if(previousHook!==m.onBeforeCompile&&previousHook!==T.Material.prototype.onBeforeCompile)m.dispose();
  grainAmount.value=+$("grain").value/100;
  bonePores.value=+$("poreDepth").value/100;
  boneFibres.value=+$("fibreStrength").value/100;
  boneScatter.value=renderTier>=5?+$("scattering").value/100:0;
  m.dithering=true;
  m.roughness = [0.83,0.38,0.3,.68,.26,.26][$("finish").selectedIndex];
  m.metalness = $("finish").selectedIndex === 2 ? 0.53 : 0;
  // Preserve the inspection marks even in ASCII and wireframe modes.
  // Show the original display preferences again when inspection ends.
  m.wireframe = $("wire").checked && !m.vertexColors;
  m.transparent = $("ghost").checked;
  m.opacity = m.transparent ? (m.vertexColors ? .78 : .4) : 1;
  let i = $("axis").selectedIndex - 1;
  m.clippingPlanes =
    i < 0
      ? []
      : [
          new T.Plane(
            new V().setComponent(i, sectionFlipped ? 1 : -1),
            (sectionFlipped ? -1 : 1)*(box.min.getComponent(i) +
              (box.getSize(new V()).getComponent(i) * $("slice").value) / 100),
          ),
        ];
  if (dragGhost) {
    dragGhost.material.clippingPlanes = m.clippingPlanes;
    for (const line of dragGhost.children) line.material.clippingPlanes = m.clippingPlanes;
  }
  m.needsUpdate = true;
  const power=+$("light").value;
  key.intensity=power*1.22;
  const support=Math.min(1,power/2.1);
  fill.intensity=.32*support;
  rimLight.intensity=.35*support;
  m.envMapIntensity*=.35+.65*support;
  if(typeof updateSectionContour==="function")updateSectionContour();
  draw();
}
$("tools").oninput = () => { stopMotion?.(); if($("axis").selectedIndex&&!$("measurePanel").hidden)clearMeasure(); style(); };
const timings = new Map();
let pulse, current;
function updateProgress() {
  if (!current || current.id !== version) return;
  const { start, part, count, estimate, bytes, draft } = current;
  const elapsed = performance.now() - start;
  const index = count > 1 ? " " + (part + 1) + "/" + count : "";
  let f = 0;
  if(projectLoad&&projectLoad.doc===project&&!projectLoad.defer){
    if(bytes!==null&&bytes<1)projectLoadPhase("transfer",bytes);
    else if(bytes===null)projectLoadPhase("render");
  }
  if (bytes !== null) {

    phase.textContent =
      bytes === 1
        ? "Preparing mesh"
        : "Loading mesh" + index + " · " + Math.floor(bytes * 100) + "%";
  } else {
    const label = (draft ? "Previewing" : "Rendering") + index;
    if (estimate) {
      f = 0.84 * (1 - Math.exp((-1.85 * elapsed) / estimate));
      phase.textContent =
        label + " · est. " + Math.floor((100 * (part + f)) / count) + "%";
    } else
      phase.textContent = label + " · " + (elapsed / 1000).toFixed(1) + " s";
  }

}
let cache = new Map(), cacheBytes = 0, hits = 0;
function resetCache() {
  cache = new Map();
  cacheBytes = 0;
  timings.clear();
}
function previewParams(params, code, draft) {
  if (!draft || !/^\s*draft_segments\s*=\s*\d+\s*;\s*\/\/ cadaver-adaptive\s*$/m.test(code))
    return params;
  const ms = timings.get(JSON.stringify([params.part, true]));
  const draft_segments = ms > 450 ? 8 : ms > 220 ? 12 : ms < 100 ? 24 : 16;
  return { ...params, draft_segments };
}
async function renderPart(id, draft, params, code, part, count) {
  params = previewParams(params, code, draft);
  // Cache only deterministic, self-contained previews in the current document.
  const owner = cache;
  const reusable = code === project.code &&
    !/\b(include|use|import|surface|rands|import_stl|import_dxf|dxf_dim|dxf_cross)\b/.test(code);
  const signature = JSON.stringify(params);
  if (reusable && owner.has(signature)) {
    const mesh = owner.get(signature);
    owner.delete(signature);
    owner.set(signature, mesh);
    hits++;
    return mesh;
  }
  const key = JSON.stringify([params.part, draft]);
  const start = performance.now();
  const job = {
    id,
    draft,
    part,
    count,
    start,
    estimate:
      timings.get(key) || timings.get(JSON.stringify([params.part, !draft])),
    bytes: null,
  };
  current = job;
  updateProgress();
  job.ticket = crypto.randomUUID();
  const result = await api("render", { params, code, ticket: job.ticket }, (ratio) => {
    if (job.bytes === null && owner === cache) {
      const dt = performance.now() - start;
      timings.set(
        key,
        timings.has(key) ? 0.65 * timings.get(key) + 0.35 * dt : dt,
      );
    }
    job.bytes = ratio;
    updateProgress();
  });
  job.ticket = null;
  const limit = 64 * 1024 * 1024;
  if (reusable && owner === cache && result.byteLength <= limit) {
    while (cache.size >= 24 || cacheBytes + result.byteLength > limit) {
      const oldest = cache.keys().next().value;
      cacheBytes -= cache.get(oldest).byteLength;
      cache.delete(oldest);
    }
    cache.set(signature, result);
    cacheBytes += result.byteLength;
  }
  return result;
}
// Sample the front surface once per character cell in the same camera.
// No OpenSCAD calls, no continuous render loop, no edits to the STL.
const ink = $("changeInk"), pen = ink.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)");
let previousFull, fullValues, inkTimer, inkFrame = 0, referenceKey;
still.addEventListener("change",hideInk);
function hideInk() {
  inkFrame++;
  clearInterval(inkTimer);
  inkTimer = null;
  ink.style.opacity = "0";
}
const probe = new T.Scene();
const depthInk = new T.ShaderMaterial({
  side: T.DoubleSide,
  vertexShader: `
    varying float distanceMM;
    void main() {
      vec4 p = modelViewMatrix * vec4(position,1.);
      distanceMM = -p.z;
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    varying float distanceMM;
    void main() {
      float d = min(16777215.,floor(distanceMM*100.+.5));
      gl_FragColor = vec4(mod(d,256.),mod(floor(d/256.),256.),floor(d/65536.),255.) / 255.;
    }`
});
const samples = new T.WebGLRenderTarget(1,1);
const nextSamples = samples.clone();
async function paintChanges(before, after) {
  const frame = inkFrame;
  const gl = renderer.getContext();
  if (!gl.fenceSync) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h || still.matches || !$("ascii").checked ||
      $("axis").selectedIndex || $("wire").checked || $("ghost").checked) return;
  const cols = Math.ceil(w/8), rows = Math.ceil(h/11);
  const oldTarget = renderer.getRenderTarget();
  function capture(geometry, buffer) {
    buffer.setSize(cols,rows);
    const object = new T.Mesh(geometry,depthInk);
    probe.add(object);
    try {
      renderer.setRenderTarget(buffer);
      renderer.render(probe,camera);
    } finally {
      probe.remove(object);
      renderer.setRenderTarget(oldTarget);
    }
  }
  // All drafts in a gesture share the last full surface and camera.
  const key = [before.uuid,cols,rows,...camera.projectionMatrix.elements,
    ...camera.matrixWorldInverse.elements].join(",");
  if (key !== referenceKey) {
    capture(before,samples);
    referenceKey = key;
  }
  capture(after,nextSamples);
  // Let the GPU finish both passes without blocking the next interaction.
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if (!fence) return;
  gl.flush();
  try {
    for (;;) {
      await new Promise(requestAnimationFrame);
      if (frame !== inkFrame || gl.isContextLost()) return;
      const status = gl.clientWaitSync(fence,0,0);
      if (status === gl.WAIT_FAILED) return;
      if (status !== gl.TIMEOUT_EXPIRED) break;
    }
  } finally { gl.deleteSync(fence); }
  const [a,b] = [samples,nextSamples].map(buffer=>{
    const data = new Uint8Array(cols*rows*4);
    renderer.readRenderTargetPixels(buffer,0,0,cols,rows,data);
    return data;
  });
  const depth = (buf,i) => buf[i]+256*buf[i+1]+65536*buf[i+2];
  const ratio = renderer.getPixelRatio();
  ink.width = canvas.width;
  ink.height = canvas.height;
  pen.scale(ratio,ratio);
  pen.font = "bold 10px Consolas, monospace";
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  const chars = "01:+/x#";
  const cells = [];
  const changed = i => (!!a[i+3] !== !!b[i+3]) ||
    (a[i+3] && b[i+3] && Math.abs(depth(b,i)-depth(a,i))>10);
  for(let n=0; n<cols*rows; n++) {
    const i=n*4;
    // Include receding surfaces and cuts as well as additions.
    if(!changed(i)) continue;
    // Reject isolated samples from coarser draft tessellation.
    const neighbors = [n%cols && changed(i-4), n%cols<cols-1 && changed(i+4),
      changed(i-4*cols), changed(i+4*cols)];
    if(neighbors.filter(Boolean).length<2) continue;
    cells.push([(n%cols+.5)*w/cols,h-(Math.floor(n/cols)+.5)*h/rows]);
  }
  if(!cells.length) return;
  function scramble() {
    pen.clearRect(0,0,w,h);
    for(const [x,y] of cells) {
      if(Math.random()>.34) continue;
      pen.globalAlpha=.48+Math.random()*.52;
      pen.fillText(chars[Math.floor(Math.random()*chars.length)],x,y);
    }
  }
  pen.fillStyle="#ed281c";
  ink.style.opacity=".68";
  scramble();
  inkTimer=setInterval(scramble,90);
}
function markPending() {
  clearInterval(pulse);
  pulse=setInterval(updateProgress,100);
}
function clearPending() {
  clearInterval(pulse);
  current=null;
}
// Smooth particle fade.
const fxSpec = [
  ["chips","Bone fragments",35,0,120,1,""],
  ["grains","Dust particles",350,0,1200,10,""],
  ["density","Smoke density",65,0,100,1,"%"],
  ["size","Smoke size",180,50,300,5,"%"],
  ["turb","Turbulence",30,0,100,1,"%"],
  ["drag","Air resistance",45,0,100,1,"%"],
  ["life","Lifetime",3.5,1,7,.1," s"],
  ["force","Impact strength",100,0,175,5,"%"],
  ["stiff","Spring stiffness",100,50,180,5,"%"],
  ["damp","Damping",100,55,160,5,"%"],
  ["hair","Frizz density",50,0,100,1,"%"]
];
const fx = Object.fromEntries(fxSpec.map(([id,,v])=>[id,v]));
function minJerk(t) {
  t = Math.max(0, Math.min(1, t));
  return t*t*t*(10 + t*(-15 + 6*t));
}
// Measure speed in slider ranges per second. Latch it before waiting for OpenSCAD.
let stroke, releaseSpeed = 0;
function sampleStroke(slider, at, begin = false) {
  const x = (+slider.value - +slider.min) / (+slider.max - +slider.min || 1);
  const old = stroke;
  const dt = old ? Math.max(8, at - old.at) : 0;
  let speed = 0;
  if (!begin && old?.slider === slider && dt < 240) {
    const retain = Math.exp(-dt/42);
    speed = old.speed*retain + (1-retain)*(x-old.x)*1000/dt;
  }
  stroke = {slider,x,at,speed};
}
function latchStroke(at) {
  releaseSpeed = stroke ? Math.min(1,Math.abs(stroke.speed)/1.45) *
    Math.exp(-Math.max(0,at-stroke.at-28)/90) : 0;
  stroke = null;
}
// Two coupled masses along the moving edge. The first takes the impulse,
// the other follows through the spring. Integrate with bounded substeps.
function impact(speed) {
  const k=fx.stiff/100, d=fx.damp/100;
  let a=0, b=0, va=33+60*speed, vb=9+24*speed, time=0;
  return t=>{
    while(time<t) {
      const dt=Math.min(1/480,t-time);
      const coupling=820*k*(a-b)+5*d*(va-vb);
      va-=dt*(2050*k*a+19*d*va+coupling);
      vb-=dt*(1220*k*b+17*d*vb-coupling);
      a+=va*dt;
      b+=vb*dt;
      time+=dt;
    }
    return [a,b];
  };
}
// Area-weighted STL sampling. Bias towards the moving end without concentrating
// the whole burst on the vertices of a few densely tessellated corners.
function impactEmitter(source,weights,span) {
  const pos=new T.BufferAttribute(source,3), tri=new T.Triangle();
  const cdf=[], ids=[];
  let sum=0;
  for(let i=0;i<pos.count;i+=3) {
    tri.setFromAttributeAndIndices(pos,i,i+1,i+2);
    const w=(weights[i]+weights[i+1]+weights[i+2])/3;
    const area=tri.getArea()*w*w;
    if(area>0) {sum+=area; cdf.push(sum); ids.push(i);}
  }
  if(!sum) return null;
  return ()=>{
    const pick=Math.random()*sum;
    let lo=0,hi=ids.length-1;
    while(lo<hi){
      const m=(lo+hi)>>1;
      if(cdf[m]<pick) lo=m+1; else hi=m;
    }
    const i=ids[lo];
    tri.setFromAttributeAndIndices(pos,i,i+1,i+2);
    const n=tri.getNormal(new V());
    const a=Math.sqrt(Math.random()), b=Math.random();
    const p=tri.a.clone().multiplyScalar(1-a).addScaledVector(tri.b,a*(1-b))
      .addScaledVector(tri.c,a*b).addScaledVector(n,span*.001);
    return {p,n};
  };
}

// A single draw call for turbulent dust wisps and individually drifting grains.
function puff(emit,span,energy,tint,floorZ) {
  const vertices=[], drift=[], params=[];
  const random=Math.random;
  const mistCount=fx.density ? 112 : 0;
  for(let j=0;j<mistCount+fx.grains;j++){
    const fine=j>=mistCount;
    const {p,n}=emit();
    const velocity=n.multiplyScalar(fine?.1+.35*random():.11+.08*random());
    velocity.z+=fine?.08+.2*random():.13;
    velocity.multiplyScalar(span*(.58+energy*.55)*fx.force/100);
    vertices.push(...p.toArray());
    drift.push(...velocity.toArray());
    params.push(random()**2*.14*fx.life/3.5,fx.life*(fine?.30+.51*random():.67+.28*random()),
      random()*40, fine?.001+random()*.0028:(.088+.066*random())*fx.size/100);
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  g.setAttribute("drift",new T.Float32BufferAttribute(drift,3));
  g.setAttribute("data4",new T.Float32BufferAttribute(params,4));
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{age:{value:0},span:{value:span},tint:{value:tint},floorZ:{value:floorZ},
      pixels:{value:900},density:{value:fx.density/100},
      turbulence:{value:fx.turb/30},resistance:{value:.25+fx.drag/60}},
    vertexShader:`
      attribute vec3 drift;
      attribute vec4 data4;
      uniform float age,span,pixels,floorZ,turbulence,resistance;
      varying vec4 field;
      varying vec4 vState;
      void main(){
        float t=max(0.,age-data4.x), f=t/data4.y, s=data4.z;
        float mist=step(.01,data4.w);
        float drag=resistance*mix(1.7+.35*sin(s),3.8,mist);
        vec3 p=position+drift*(1.-exp(-drag*t))/drag;
        vec3 flow=position/span*6.+age*vec3(.85,-.7,.64);
        vec3 wind=vec3(.016,0.,0.)+turbulence*.014*vec3(sin(flow.y+flow.z),cos(flow.x-flow.z),sin(flow.x+flow.y));
        p+=span*t*(wind+vec3(0.,0.,mix(-.053,.009,mist)));
        p.z=max(floorZ,p.z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        float scale=pixels*projectionMatrix[1][1]*.5/gl_Position.w;
        float growth=mix(1.,.52+1.22*sqrt(f),mist);
        gl_PointSize=clamp(data4.w*span*growth*scale,1.,320.);
        field=vec4(p/span,gl_PointSize/(scale*span));
        float alpha=smoothstep(0.,.065,t)*(1.-smoothstep(.09,1.,f));
        vState=vec4(t,s,mist,alpha);
      }`,
    fragmentShader:`
      uniform vec3 tint;
      uniform float age,density,turbulence;
      varying vec4 field;
      varying vec4 vState;
      float hash(vec2 p){
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),u=fract(p);
        u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
      }
      void main(){
        if(vState.w<=0.) discard;
        vec2 uv=gl_PointCoord-.5;
        float s=vState.y,t=vState.x;
        float a=.86*(1.-smoothstep(.1,.5,length(uv)));
        float light=.72+.5*fract(s);
        if(vState.z>.5){
          // Reconstruct each sprite fragment in the same model-space noise field.
          vec3 pos=field.xyz+vec3(uv.x,-uv.y,0.)*mat3(viewMatrix)*field.w;
          vec2 q=vec2(pos.x+.37*pos.y,pos.z+.57*pos.y)*10.-age*vec2(.17,.33);
          float driftTime=age*turbulence;
          q+=.78*vec2(noise(q+driftTime*.3),noise(q+4.-driftTime*.32));
          float d=.53*noise(q)+.28*noise(q*2.15-driftTime*.45)+.13*noise(q*4.4+driftTime*.6)+.06*noise(q*9.);
          a=density*(.045+.135*smoothstep(.16,.84,d))*(1.-smoothstep(.0,.5,length(uv)));
          light=.8+.68*d+.3*smoothstep(.15,.48,length(uv));
          a*=.78;
        }
        gl_FragColor=vec4(tint*light,a*vState.w);
        #include <colorspace_fragment>
      }`
  });
  const cloud=new T.Points(g,m);
  cloud.onBeforeRender=r=>{m.uniforms.pixels.value=r.domElement.height;};
  cloud.frustumCulled=false;
  scene.add(cloud);
  return cloud;
}
let stopMotion, sliderGesture = false;
// STL has no part IDs. Group triangles sharing exact vertices. Integrate
// oriented tetrahedra relative to a nearby point to avoid world-origin error.
function solids(g){
  const pos=g.attributes.position, parent=new Int32Array(pos.count/3), seen=new Map();
  function find(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  }
  for(let i=0;i<parent.length;i++){
    parent[i]=i;
    for(let j=3*i;j<3*i+3;j++){
      const key=pos.getX(j)+","+pos.getY(j)+","+pos.getZ(j);
      if(seen.has(key))parent[find(i)]=find(seen.get(key));else seen.set(key,i);
    }
  }
  const groups=new Map(), tri=new T.Triangle(), cross=new V(), center=new V();
  for(let i=0;i<parent.length;i++){
    const id=find(i);
    tri.setFromAttributeAndIndices(pos,i*3,i*3+1,i*3+2);
    const {a,b,c}=tri;
    if(!groups.has(id))groups.set(id,{ids:[],box:new T.Box3(),ref:a.clone(),mass:0,com:new V()});
    const p=groups.get(id);
    p.ids.push(9*i);
    p.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    a.sub(p.ref);b.sub(p.ref);c.sub(p.ref);
    const v=a.dot(cross.crossVectors(b,c));
    p.mass+=v;
    p.com.addScaledVector(center.copy(a).add(b).add(c),v);
  }
  for(const p of groups.values()){
    p.size=p.box.getSize(new V());
    p.mid=p.box.getCenter(new V());
    if(Math.abs(p.mass)>1e-10*p.size.length()**3)p.com.multiplyScalar(.25/p.mass).add(p.ref);
    else p.com.copy(p.mid);
    if(!p.box.containsPoint(p.com))p.com.copy(p.mid);
  }
  return [...groups.values()];
}
const motionLimit=300000;
function motionPlan(before,after,speed){
  if(Math.max(before.attributes.position.count,after.attributes.position.count)>motionLimit)return [];
  const old=solids(before), parts=solids(after);
  if(old.length*parts.length>65536)return [];
  const pairs=[];
  for(const a of old)for(const b of parts){
    const scale=Math.max(1e-8,a.size.length()+b.size.length());
    const score=(a.mid.distanceTo(b.mid)+.65*a.size.distanceTo(b.size))/scale;
    pairs.push({a,b,score});
  }
  // Match unchanged parts first, even if the STL writer reordered them.
  const plan=[],used=new Set();
  for(const {a,b} of pairs.sort((x,y)=>x.score-y.score)){
    if(used.has(a)||used.has(b))continue;
    used.add(a);used.add(b);
    const delta=b.com.clone().sub(a.com), stretch=b.size.clone().sub(a.size);
    const span=b.size.length(), travel=delta.length()+stretch.length()*.5;
    if(travel<span*.0005||!span)continue;
    const gain=new V();
    for(let k=0;k<3;k++)gain.setComponent(k,stretch.getComponent(k)/(a.size.getComponent(k)||1));
    // Terminal velocity of the quadratic approach, in model mm/s.
    const duration=(175-62*speed)/1000;
    const velocity=delta.clone().multiplyScalar(2/duration);
    const strain=stretch.clone().multiplyScalar(2/duration);
    plan.push({a,b,delta,gain,velocity,strain,travel,span});
  }
  return plan;
}
function approach(plan,src,out,u){
  for(const {a,delta,gain} of plan){
    const {x,y,z}=a.com;
    for(const j of a.ids)for(let i=j;i<j+9;i+=3){
      out[i]=src[i]+u*(delta.x+(src[i]-x)*gain.x);
      out[i+1]=src[i+1]+u*(delta.y+(src[i+1]-y)*gain.y);
      out[i+2]=src[i+2]+u*(delta.z+(src[i+2]-z)*gain.z);
    }
  }
}
function recoil(plan,source,speed,floorZ=-Infinity){
  const weights=new Float32Array(source.length/3);
  const local=new Float32Array(source.length);
  for(const part of plan){
    const {b,span,velocity,strain}=part;
    const peak=velocity.length()+strain.length()*.5||1;
    const impulse=Math.min(.012*peak,.035*span)*fx.force/100;

    const dir=velocity.clone().normalize();
    const support=b.mid.clone();
    support.z=b.box.min.z;
    const lever=support.sub(b.com).multiplyScalar(1/span);
    // A centred stretch excites no rigid rotation. Off-centre impulses
    // excite the coupled mode about the component's own centre of mass.
    part.spin=lever.cross(dir).multiplyScalar(impulse*3/span);
    part.spring=impact(speed);
    const v=new V(), r=new V();
    for(const j of b.ids)for(let i=j;i<j+9;i+=3){
      r.fromArray(source,i).sub(b.com);
      v.set(r.x/(b.size.x||1),r.y/(b.size.y||1),r.z/(b.size.z||1)).multiply(strain).add(velocity);
      weights[i/3]=Math.min(1,v.length()/peak);
      v.multiplyScalar(impulse/peak).toArray(local,i);
    }
  }
  return {weights,apply(out,t){
    const r=new V(),v=new V(),rot=new V();
    for(const {b,spin,spring} of plan){
      const [a,c]=spring(t), fade=1-minJerk((t-.43)/.15);
      const turn=(c-a)*fade;
      for(const j of b.ids)for(let i=j;i<j+9;i+=3){
        r.fromArray(source,i).sub(b.com);
        rot.crossVectors(spin,r).multiplyScalar(turn);
        v.fromArray(local,i).multiplyScalar((.78*a+.22*c)*fade).add(rot);
        out[i]=source[i]+v.x;out[i+1]=source[i+1]+v.y;
        out[i+2]=Math.max(floorZ,source[i+2]+v.z);
      }
    }
  }};
}
function settle(oldBox, lastBox, geometry, rate=1, onComplete=null, plan=null) {
  if (still.matches || measuring || $("axis").selectedIndex || $("over").checked ||
      (!$("flex").checked && !$("chips").checked && !$("dust").checked)) return;
  const end = geometry.boundingBox;
  const span = end.getSize(new V()).length();
  const attr = geometry.attributes.position;
  if (!span || attr.count > motionLimit) return;
  const speed=releaseSpeed,source=geometry.attributes.boneRest?.array??attr.array.slice(),floorZ=end.min.z;
  if(!plan){
    // Effects preview simulates the same relative resize on each solid.
    const prev=geometry.clone(), pos=prev.attributes.position;
    for(const p of solids(geometry))for(const j of p.ids)for(let i=j;i<j+9;i+=3){
      for(let k=0;k<3;k++){
        const d=end.max.getComponent(k)-end.min.getComponent(k)||1;
        const f=(source[i+k]-p.box.min.getComponent(k))/(p.size.getComponent(k)||1);
        pos.array[i+k]+=((1-f)*(oldBox.min.getComponent(k)-end.min.getComponent(k))+f*(oldBox.max.getComponent(k)-end.max.getComponent(k)))*p.size.getComponent(k)/d;
      }
    }
    plan=motionPlan(prev,geometry,speed);
    prev.dispose();
  }
  if(!plan.length){onComplete?.();return;}
  const motion=recoil(plan,source,speed,end.min.z),weights=motion.weights;
  const delta=Math.max(...plan.map(p=>p.travel));
  const emit=((renderTier>=6&&$("dust").checked)||(renderTier>=5&&$("chips").checked)) && impactEmitter(source,weights,span);
  const life=fx.life;
  const energy=Math.min(1,.22+speed*.52+Math.abs(delta)/span*1.6);
  const tint=new T.Color($("color").value);
  let dust, debris, pieces = [], frame, start, last = 0, restored = false;
  function restore() {
    if (restored) return;
    attr.array.set(source);
    attr.needsUpdate = true;
    restored = true;
  }
  function finish() {
    cancelAnimationFrame(frame);
    restore();
    if (dust) {
      scene.remove(dust);
      dust.geometry.dispose();
      dust.material.dispose();
    }
    if (debris) {
      scene.remove(debris);
      debris.geometry.dispose();
      debris.material.dispose();
      debris.dispose();
    }
    stopMotion = null;
    draw();
  }
  function scatter() {
    const count=fx.chips;
    const shard=new T.OctahedronGeometry(1);
    const verts=shard.attributes.position;
    for(let i=0;i<verts.count;i++){
      const x=verts.getX(i), y=verts.getY(i), z=verts.getZ(i);
      verts.setXYZ(i,x+.32*y-.15*z,y+.2*x*x,z+.21*y*y);
    }
    shard.computeVertexNormals();
    debris=new T.InstancedMesh(shard,new T.MeshStandardMaterial({roughness:.89}),count);
    debris.frustumCulled=false;
    for(let j=0;j<count;j++){
      const {p,n}=emit();
      const chip=new T.Object3D(), rand=Math.random;
      const r=span*(.0018+.0044*rand()**2);
      const shape=new V(.9+rand()*1.25,.4+rand()*.45,.22+rand()*.4);
      chip.position.copy(p).addScaledVector(n,r);
      chip.rotation.set(j,2*j,3*j);
      const velocity=n.multiplyScalar(.14+rand()*.37)
        .add(new V((rand()-.5)*.24,(rand()-.5)*.24,.08+rand()*.37))
        .multiplyScalar(span*(.58+.58*energy)*fx.force/100);
      pieces.push({chip,velocity,r,shape,spin:8+rand()*25,birth:rand()**2*.17,
        life:life*(.38+rand()*.43),bounce:.28+.25*rand()});
      debris.setColorAt(j,tint.clone().multiplyScalar(.62+rand()*.6));
    }
    scene.add(debris);
  }
  function step(now) {
    start ??= now;
    const t = (now-start)*rate/1000;
    if (still.matches) return finish();
    if (!restored && $("flex").checked && t<.58) {
      motion.apply(attr.array,t);
      attr.needsUpdate = true;
    } else restore();
    if (renderTier>=6 && !dust && (fx.grains || fx.density) && t<.32 && $("dust").checked && emit)
      dust=puff(emit,span,energy,tint,floorZ);
    if(dust) dust.material.uniforms.age.value=t;
    if (renderTier>=5 && !debris && fx.chips && t>=.025 && t<.32 && $("chips").checked && emit) scatter();
    if (debris) {
      pieces.forEach((piece,j)=>{
        const {chip,velocity,r,shape,life,birth,bounce}=piece;
        const age=t-birth;
        let left=Math.min(.25,age,t-last);
        while(left>0) {
          const dt=Math.min(1/120,left);
          velocity.z-=span*3.35*dt;
          chip.position.addScaledVector(velocity,dt);
          if(chip.position.z<floorZ+r*.45){
            chip.position.z=floorZ+r*.45;
            velocity.z=Math.abs(velocity.z)*bounce;
            velocity.x*=.8; velocity.y*=.8;
            piece.spin*=.72;
          }
          chip.rotation.x+=piece.spin*dt;
          chip.rotation.y+=piece.spin*.6*dt;
          left-=dt;
        }
        chip.scale.copy(shape).multiplyScalar(age<0?0:r*(1-minJerk((age/life-.72)/.28)));
        chip.updateMatrix();
        debris.setMatrixAt(j,chip.matrix);
      });
      debris.instanceMatrix.needsUpdate = true;
    }
    last = t;
    if (t >= (dust || debris ? life : .58)) {
      finish();
      onComplete?.();
      return;
    }
    draw();
    frame = requestAnimationFrame(step);
  }
  stopMotion = finish;
  frame = requestAnimationFrame(step);
}
for (const id of ["flex","chips","dust","measure","axis","over"])
  $(id).addEventListener("click",()=>stopMotion?.());

// Keep the full-detail surface fixed in model coordinates across draft frames.
let dragGhost;
function clearBaseline() {
  if (!dragGhost) return;
  scene.remove(dragGhost);
  dragGhost.children[0]?.geometry.dispose();
  dragGhost.children.forEach(line => {
    line.material.dispose();
  });
  dragGhost.geometry.dispose();
  dragGhost.material.dispose();
  dragGhost = null;
}
function showBaseline(goal) {
  if (dragGhost?.geometry === goal) return;
  clearBaseline();
  const tint = 0xff9182;
  dragGhost = new T.Mesh(goal, new T.MeshBasicMaterial({
    color: tint, transparent: true, opacity: 0.16, depthTest: false, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  }));
  dragGhost.renderOrder = 4;
  // Suppress triangulation lines. Bound the temporary edge map on dense models.
  if (goal.attributes.position.count <= 75000) {
    const edges = new T.EdgesGeometry(goal,24);
    for(const [color,depthFunc,opacity] of [
      [0xff9990,T.LessEqualDepth,.84], [0xb30711,T.GreaterDepth,.94]
    ]) {
      const line=new T.LineSegments(edges,new T.LineBasicMaterial({
        color,transparent:true,opacity,depthFunc,depthWrite:false
      }));
      line.userData.alpha=opacity;
      line.renderOrder=5;
      dragGhost.add(line);
    }
  } else {
    dragGhost.material.depthTest = false;
    dragGhost.material.opacity = 0.1;
  }
  scene.add(dragGhost);
}
// Move the intact old solid in world space. Never pair STL vertices across
// renders: even a tessellation change can reorder the entire triangle soup.
function launch(origin, targetMesh) {
  const from = origin.geometry.boundingBox, to = targetMesh.geometry.boundingBox;
  const plan=motionPlan(origin.geometry,targetMesh.geometry,releaseSpeed);
  const travel=plan.length>0;
  const duration=travel?175-62*releaseSpeed:165;
  const pos=origin.geometry.attributes.position, original=travel?(origin.geometry.attributes.boneRest?.array??pos.array.slice()):null;
  origin.frustumCulled=false;
  const oldMat = origin.material, newMat = targetMesh.material;
  const opacity = newMat.opacity, transparent = newMat.transparent;
  let frame, start;
  newMat.transparent = true;
  oldMat.depthWrite = !transparent;
  origin.renderOrder = 2;
  targetMesh.visible = false;
  function finish() {
    cancelAnimationFrame(frame);
    scene.remove(origin);
    oldMat.dispose();
    origin.geometry.dispose();
    clearBaseline();
    targetMesh.visible = true;
    newMat.opacity = opacity;
    newMat.transparent = transparent;
    newMat.needsUpdate = true;
    stopMotion = null;
    draw();
  }
  function step(now) {
    start ??= now;
    if (still.matches) return finish();
    const t = Math.min(1,(now-start)/duration);
    const u = t*t;
    const fade = minJerk(travel ? (t-.70)/.30 : t);
    if (travel) {
      approach(plan,original,pos.array,u);
      pos.needsUpdate=true;
    }
    oldMat.transparent = transparent || fade>0;
    oldMat.opacity = opacity*(1-fade);
    targetMesh.visible = fade>0;
    newMat.opacity = opacity*fade;
    if (dragGhost) {
      dragGhost.material.opacity = .16*(1-fade);
      for (const edge of dragGhost.children) edge.material.opacity=edge.userData.alpha*(1-fade);
    }
    if (t===1) {
      finish();
      if (travel) settle(from,to,targetMesh.geometry,1,null,plan);
      return;
    }
    draw();
    frame = requestAnimationFrame(step);
  }
  stopMotion = finish;
  frame = requestAnimationFrame(step);
}
function display(buff, reset, added = null, draft = false) {
  stopMotion?.();
  const animate = !draft && !reset && added === null && sliderGesture &&
    previousFull && JSON.stringify(params)!==fullValues;
  const origin = animate && !still.matches && !measuring && !$("axis").selectedIndex &&
    !$("over").checked && $("flex").checked && mesh?.geometry===previousFull ? mesh : null;
  const b = new DataView(buff),
    n = b.getUint32(80, true);
  if (!n || 84 + n * 50 !== buff.byteLength) throw Error("Invalid STL");
  const g = new T.BufferGeometry(),
    pos = new Float32Array(n * 9);
  for (let f = 0; f < n; f++)
    for (let j = 0; j < 9; j++)
      pos[9 * f + j] = b.getFloat32(96 + 50 * f + 4 * j, true);
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  if (draft && !reset && previousFull && mesh?.geometry===previousFull) {
    if (JSON.stringify(params)===fullValues) {
      clearBaseline();
      g.dispose();
    } else {
      showBaseline(g);
    }
    $("dims").textContent = g.boundingBox.getSize(new V()).toArray()
      .map(x=>+x.toFixed(2)).join(" × ")+" mm";
    style();
    if (dragGhost&&renderTier>1) paintChanges(previousFull,g).catch(error=>console.warn("Change overlay unavailable",error));
    return;
  }
  box = g.boundingBox;
  const dims = box.getSize(new V()),
    center = box.getCenter(new V());
  if (reset) size = dims.length();
  const colors = new Float32Array(pos.length).fill(1);
  const categories=new Int8Array(n*3);
  for(let f=0;f<n;f++){
    const j=f*9;
    const over=g.attributes.normal.array[j+2]<-Math.SQRT1_2 &&
      Math.max(pos[j+2],pos[j+5],pos[j+8])>box.min.z+.01;
    const mark=added===null?(over?2:0):(f<added?1:-1);
    if(!mark)continue;
    categories.fill(mark,f*3,f*3+3);
    for(let i=j;i<j+9;i+=3){
      colors[i]=mark===1 ? .06 : 1;
      colors[i+1]=mark===1 ? .52 : .48;
      colors[i+2]=mark===1?1:.035;
    }
  }
  g.setAttribute("cadFace",new T.BufferAttribute(categories,1));
  printBounds=added===null?dims.toArray():null;updateFit();
  $("analysis").textContent = added === null ?
    (parts.length > 1 && parts.filter(p=>p.checked).length > 1 ?
      "Assembly bounds · select one part for individual fit\n" : "") + printStats(pos,dims)
    : "Exit Diff to inspect the model";
  g.setAttribute("color", new T.BufferAttribute(colors, 3));
  clearMeasure();
  if (mesh && !origin) {
    scene.remove(mesh);
    if(mesh.geometry !== previousFull) mesh.geometry.dispose();
    mesh.material.dispose();
  }
  mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.72 }),
  );

  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.draft=draft;
  mesh.userData.diff = added !== null;
  scene.add(mesh);
  grid.position.set(0, 0, box.min.z - 0.08);
  floor.position.copy(grid.position);
  floor.position.z -= 0.01;
  const span = Math.max(.01,dims.length());
  key.shadow.normalBias=span*1.14/shadowSize;
  key.shadow.bias=-.46/shadowSize;
  key.position.copy(center).addScaledVector(new V(-1, -1, 1.55), span);
  key.target.position.copy(center);
  Object.assign(key.shadow.camera, {
    left: -.68*span,right:.68*span,top:.68*span,bottom:-.68*span,
    near:span*1.35,far:span*3.65,
  });
  key.shadow.camera.updateProjectionMatrix();
  $("dims").textContent =
    dims
      .toArray()
      .map((x) => +x.toFixed(2))
      .join(" × ") + " mm";
  if (reset) {
    target.copy(center);
    zoom = 1;
  }
  if (origin) mesh.visible = false;
  else clearBaseline();
  style();
  if (origin) launch(origin,mesh);
  if (!draft || reset) {
    if (!origin && animate && !$("flex").checked) settle(previousFull.boundingBox,box,g,1,null,motionPlan(previousFull,g,releaseSpeed));
    sliderGesture = false;
    if (!origin) previousFull?.dispose();
    previousFull = draft || added !== null ? null : g;
    fullValues = JSON.stringify(params);
  }
}
let project,
  params = {},
  parts = [],
  version = 0,
  busy = false,
  pending,
  reset = true;
function values(part) {
  return { ...params, ...(part ? { part } : {}) };
}
let generation = 0, projectLoad=null;
const previewIdleWaiters=[];
function waitForPreviewIdle(){
  return busy?new Promise(resolve=>previewIdleWaiters.push(resolve)):Promise.resolve();
}
const badge = $("progress"),
  badgeText = $("change"),
  phase = $("phase");
let dismiss;
function feedback(state, detail) {
  clearTimeout(dismiss);
  badge.hidden = false;
  badge.dataset.state = state;
  if (detail) badgeText.textContent = detail;
  phase.textContent = state;
  if (state === "Updated")
    dismiss = setTimeout(() => (badge.hidden = true), 850);
}
// Render only the committed geometry, without viewport effects or the build plate.
function projectImage(g){
 const width=320,height=208,aspect=width/height,target=new T.WebGLRenderTarget(width,height),old=renderer.getRenderTarget();
 const scene=new T.Scene(), material=new T.MeshStandardMaterial({color:0xecd5b7,roughness:.8,side:T.DoubleSide});
 try{
   target.texture.colorSpace=T.SRGBColorSpace;
   scene.background=new T.Color(0x242325);
   const center=g.boundingBox.getCenter(new V()), radius=Math.max(.001,g.boundingBox.getSize(new V()).length()/2);
   const camera=new T.OrthographicCamera(-1,1,1,-1,.01*radius,8*radius);
   camera.up.set(0,0,1);
   camera.position.copy(center).addScaledVector(new V(1,-1.45,1.15).normalize(),3*radius);
   camera.lookAt(center);camera.updateMatrixWorld();
   const bounds=g.boundingBox.clone().applyMatrix4(camera.matrixWorldInverse);
   const extent=Math.max(Math.abs(bounds.min.x)/aspect,bounds.max.x/aspect,Math.abs(bounds.min.y),bounds.max.y)*1.12;
   camera.left=-extent*aspect;camera.right=extent*aspect;camera.bottom=-extent;camera.top=extent;camera.updateProjectionMatrix();
   const light=new T.DirectionalLight(0xfff7ef,2.5);
   light.position.set(-2,-4,6);
   scene.add(new T.Mesh(g,material),new T.AmbientLight(0xffeeee,1.1),light);
   const pixels=new Uint8Array(width*height*4);
   renderer.setRenderTarget(target);renderer.render(scene,camera);
   renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
   const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
   const ctx=canvas.getContext("2d"),image=ctx.createImageData(width,height);
   for(let y=0;y<height;y++)image.data.set(pixels.subarray(y*width*4,(y+1)*width*4),(height-1-y)*width*4);
   ctx.putImageData(image,0,0);
   let jpeg=canvas.toDataURL("image/jpeg",.87);
   for(const quality of [.72,.56,.4]){if(jpeg.length<=80000)break;jpeg=canvas.toDataURL("image/jpeg",quality);}
   return jpeg.length<=80000?jpeg:null;
 }finally{renderer.setRenderTarget(old);material.dispose();target.dispose();}
}
let thumbnailTimer;
function queueThumbnail(doc,g){
 clearTimeout(thumbnailTimer);
 if(!doc.id||!g)return;
 const item=doc.projects?.find(p=>p.id===doc.id);
 if(!item)return;
 thumbnailTimer=setTimeout(async()=>{
   if(doc!==project||g!==previousFull||difference||busy)return;
   try{
     const image=projectImage(g);
     if(item.image===image)return;
     await api("thumbnail",{id:doc.id,image});
     item.image=image;
     if(project===doc)renderProjects();
   }catch(e){console.warn("Project thumbnail unavailable",e);}
 },350);
}
function preview(draft = false, detail) {
  // Do not render the original source before loading the active saved revision.
  if(projectLoad?.defer&&projectLoad.doc===project){
    projectLoad.needsPreview=true;
    return;
  }
  cancelTests();
  stopMotion?.();
  clearMeasure();
  closeInspection();
  if (draft) sliderGesture = true;
  feedback(draft ? "Previewing" : "Rendering", detail || "Model");
  if (!draft || JSON.stringify(params)===fullValues) hideInk();
  markPending();
  // Let intermediate drafts finish during a continuous drag to avoid starvation.
  if (!draft || (busy && current && !current.draft && current.id === version)) {
    generation++;
    if (busy && current?.ticket) {
      api("cancel/" + current.ticket).catch(() => {});
      current.ticket = null;
    }
  }
  const id = ++version;
  pending = { id, draft, epoch: generation };
  $("launchStatus").textContent="";$("slicer").hidden = true;
  if (busy) return;
  run();
}
async function run() {
  busy = true;
  try {
  jobs: while (pending) {
    const started = performance.now();
    hits = 0;
    let { id, draft, epoch } = pending;
    pending = null;
    try {
      msg("Rendering…");
      let list = parts.filter((p) => p.checked);
      if (parts.length && !list.length) throw Error("Select a part");
      let p = values(
        parts.length
          ? list.length === parts.length
            ? "All"
            : list[0].value
          : null,
      );
      if (project.code.includes("// cadaver-draft")) p.draft = draft;
      const code = project.code;
      const count =
        list.length > 1 && list.length < parts.length ? list.length : 1;
      if (difference) {
        if (count > 1) throw Error("Compare one part or all parts");
        if (draft) { feedback("Preview","Release to compare"); continue; }
        await compareMeshes(code,p,id);
        continue;
      }
      let buf = await renderPart(id, draft, p, code, 0, count);
      if (list.length > 1 && list.length < parts.length) {
        const buffers = [buf];
        for (const item of list.slice(1)) {
          if (epoch !== generation) continue jobs;
          buffers.push(
            await renderPart(
              id,
              draft,
              { ...p, part: item.value },
              code,
              buffers.length,
              count,
            ),
          );
        }
        let joined = new Uint8Array(
            84 + buffers.reduce((n, x) => n + x.byteLength - 84, 0),
          ),
          offset = 84;
        for (const item of buffers) {
          joined.set(new Uint8Array(item, 84), offset);
          offset += item.byteLength - 84;
        }
        buf = joined.buffer;
        new DataView(buf).setUint32(80, (offset - 84) / 50, true);
      }
      // Show intermediate frames from this drag, never from an older model.
      if (epoch === generation) {
        if (id === version) clearPending();
        if(projectLoad&&projectLoad.doc===project&&!projectLoad.defer){
          projectLoadPhase("viewport");
          await projectPaint();
          if(epoch!==generation)continue jobs;
        }
        display(buf, reset, null, draft);
        if(!draft&&id===version){
          queueThumbnail(project,previousFull);
          if(typeof onWorkbenchPreview==="function")onWorkbenchPreview(project,previousFull);
        }
        if(cameraAfterUpdate) {
          const c=cameraAfterUpdate;
          cameraAfterUpdate=null;
          yaw=c.yaw; pitch=c.pitch; zoom=c.zoom; ortho=c.ortho; size=c.size;
          target.fromArray(c.target);
          $("projection").textContent=ortho?"Orthographic":"Perspective";
          draw();
        }
        reset = false;
        if (id === version)
          requestAnimationFrame(() => {
            if (id === version) feedback(draft ? "Preview" : "Updated");
          });
        const elapsed = Math.round(performance.now() - started);
        const triangles = (buf.byteLength - 84) / 50;
        msg(project.name + ".scad · " + (draft ? "Draft" : "Ready") +
          (hits === count ? " · Cached" : "") + " · " + elapsed +
          " ms · " + triangles.toLocaleString("en-US") + " tris");
      }
    } catch (e) {
      if (id === version) {
        clearPending();
        clearBaseline();
        sliderGesture = false;
        feedback("Failed");
        if(waitingForPreview){
          const reason=Locale.translate("Version saved. Could not display it.")+" · "+e.message;
          sendStatus("preview",reason);
          if(previewRequest)recordRequest(previewRequest,"preview",reason);
        }
        msg(e.message);
        if (mesh) mesh.visible = false;
        if(previousFull && previousFull !== mesh?.geometry) previousFull.dispose();
        previousFull = null;
        printBounds=null;updateFit();
        $("analysis").textContent = "Preview unavailable";
        $("dims").textContent = "";
        draw();
      }
    }
  }
  }finally{
    busy = false;
    if(typeof refreshWorkbench==="function")refreshWorkbench();
    queueWorkspaceSave();
    if(waitingForPreview){previewRequest=null;endModelWait();}
    for(const resolve of previewIdleWaiters.splice(0))resolve();
    if(stageIndex===3)printState();
  }
}
function add(parent, tag, text) {
  let e = document.createElement(tag);
  if (text != null) e.textContent = text;
  parent.append(e);
  return e;
}
function option(sel, label, value) {
  let o = add(sel, "option", label);
  o.value = value;
}
const past = [], future = [], setters = new Map();
let baseline, committed, difference = "", revision, checking = false, versionReference=null;
function snapshot() { return {...params}; }
function buttons() {
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
  $("swap").disabled = !baseline; $("diff").disabled = !baseline&&!versionReference;
  $("diff").textContent = difference ? "Exit diff" : "Diff";
  $("changes").textContent = baseline ? Object.keys(params)
    .filter(k => params[k] !== baseline[k])
    .map(k => k + "  " + baseline[k] + " → " + params[k]).join("\n") || "Matches reference" : "";
}
function commitEdit() {
  if (committed && Object.keys(params).some(k => params[k] !== committed[k])) {
    past.push(committed);
    if (past.length > 100) past.shift();
    future.length = 0;
  }
  committed = snapshot();
  buttons();
}
function restore(state) {
  for (const [k, set] of setters) set(state[k]);
  committed = snapshot();
  buttons();
  preview();
}
function travel(from, to) {
  commitEdit();
  if (!from.length) return;
  to.push(committed);
  restore(from.pop());
}
$("undo").onclick = () => travel(past, future);
$("redo").onclick = () => travel(future, past);
document.addEventListener("keydown", e => {
  if($("startup").open)return;
  if (e.key === "Escape" && !$("measurePanel").hidden && !$("measurementLibrary").open) { clearMeasure(); style(); return; }
  if (!e.ctrlKey || e.altKey || e.target.matches("textarea,input:not([type]),input[type=text],input[type=number]")) return;
  const k = e.key.toLowerCase();
  if (k === "z" || k === "y") {
    e.preventDefault();
    (k === "y" || e.shiftKey ? $("redo") : $("undo")).click();
  }
});
$("pin").onclick = () => { baseline = snapshot(); buttons(); if (difference) preview(); };
$("swap").onclick = () => {
  const other = baseline;
  baseline = snapshot();
  for (const [k,set] of setters) set(other[k]);
  commitEdit();
  preview();
};
$("diff").onclick = () => {
  difference = difference ? "" : "active";
  versionReference=null;
  $("legend").hidden = !difference;
  $("export").title = difference ? "Exit Diff to export" : "";
  buttons();
  preview();
};
function comparisonCode(code, state) {
  // Scope two copies separately. OpenSCAD applies the last assignments in each scope.
  const body = (name, data) => "module "+name+"(){\n"+code+"\n"+
    Object.entries(data).map(([k,v])=>k+"="+JSON.stringify(v)+";").join("\n")+"\n}\n";
  const other=versionReference;
  const referenceData=other?{...other.params,...(state.part?{part:state.part}:{})}:{...state,...baseline};
  const referenceBody=(name,data,source)=>"module "+name+"(){\n"+source+"\n"+
    Object.entries(data).map(([k,v])=>k+"="+JSON.stringify(v)+";").join("\n")+"\n}\n";
  return body("cad_current",state) + referenceBody("cad_reference",referenceData,other?.code||code);
}
function fineDrag(slider, sync, refresh) {
  slider.title = "Shift + drag for 10× finer steps";
  const normalStep = +slider.step;
  let start;
  slider.addEventListener("pointerdown", e => {
    if (!e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    slider.setPointerCapture(e.pointerId);
    start = {id:e.pointerId,x:e.clientX,value:+slider.value,step:normalStep};
    slider.step = start.step / 10;
  });
  slider.onpointermove = e => {
    if (start?.id !== e.pointerId) return;
    const value = start.value + Math.round((e.clientX-start.x)/4)*start.step/10;
    slider.value = value;
    if (+slider.value === start.last) return;
    start.last = +slider.value;
    sampleStroke(slider,e.timeStamp);
    sync(+slider.value);
    refresh(true);
  };
  slider.onlostpointercapture = e => {
    if (start?.id !== e.pointerId) return;
    latchStroke(e.timeStamp);
    slider.step = start.step;
    start = null;
    commitEdit();
    refresh();
  };
}
$("reload").onclick = () => {
  if (confirm(Locale.translate("Reload from disk? Unsaved edits and history will be discarded.")))
    fileAction(() => load("init"));
};
setInterval(async () => {
  if (checking || !revision || busy || document.hidden || $("newProject").disabled) return;
  checking = true;
  const doc = project;
  try {
    const stamp = await api("revision");
    if (doc === project) $("reload").hidden = stamp === revision;
  } catch { if (doc === project) msg("Source file unavailable"); }
  finally { checking = false; }
}, 2500);
async function compareMeshes(code,p,id) {
  if (/\b(use|include|import|surface|rands|import_stl|import_dxf|dxf_dim|dxf_cross)\b/.test(code+"\n"+(versionReference?.code||""))) throw Error("Diff requires a deterministic standalone model");
  const source = comparisonCode(code,p);
  const chunks = [];
  for (const pair of ["cad_current();cad_reference();","cad_reference();cad_current();"]) {
    if (id !== version) return;
    try {
      chunks.push(await renderPart(id,false,{},source+"difference(){"+pair+"}",chunks.length,2));
    } catch (e) {
      if (!/Current top level object is empty/i.test(e.message) ||
          e.message.split("\n").some(l=>l.includes("ERROR:")&&!l.includes("object is empty"))) throw e;
      chunks.push(new ArrayBuffer(84));
    }
  }
  if (id !== version) return;
  const [a,b]=chunks, bytes=new Uint8Array(a.byteLength+b.byteLength-84);
  bytes.set(new Uint8Array(a));
  bytes.set(new Uint8Array(b,84),a.byteLength);
  new DataView(bytes.buffer).setUint32(80,(bytes.byteLength-84)/50,true);
  clearPending();
  if (bytes.length===84) {
    $("faceKey").hidden=true;
    if (mesh) mesh.visible=false;
    clearMeasure();
    $("dims").textContent="";
    $("analysis").textContent="No difference";
    draw();
    msg("No solid difference detected");
  } else {
    display(bytes.buffer,reset,(a.byteLength-84)/50);
    reset=false;
    msg("Difference · + Added / − Removed");
  }
  feedback("Updated");
}
function printStats(pos,dims) {
  let volume=0, area=0, steep=0;
  const a=new V(),b=new V(),c=new V(),normal=new V();
  for(let i=0;i<pos.length;i+=9) {
    a.fromArray(pos,i);
    b.fromArray(pos,i+3).sub(a);
    c.fromArray(pos,i+6).sub(a);
    normal.crossVectors(b,c);
    const length=normal.length();
    area+=length;
    volume+=a.dot(normal);
    if(normal.z < -Math.SQRT1_2*length && Math.max(pos[i+2],pos[i+5],pos[i+8])>box.min.z+0.01) steep+=length;
  }
  return [
    "Solid volume ≈ "+(Math.abs(volume)/6000).toFixed(2)+" cm³",
    "Surface ≈ "+(area/200).toFixed(1)+" cm²",
    "Overhangs >45° ≈ "+(100*steep/(area||1)).toFixed(1)+"% of area",
    "Current preview · assumes a closed mesh"].join("\n");
}

function controls(saved = {}, selected) {
  setters.clear();
  past.length = future.length = 0;
  committed = null;
  let root = $("params");
  root.replaceChildren();
  $("parts").replaceChildren();
  params = {};
  parts = [];
  let pm = project.code.match(/\/\/\s*cadaver-parts:\s*(.+)/);
  if (pm) {
    add($("parts"), "h3", "Parts");
    for (let s of pm[1].split(",")) {
      let l = add($("parts"), "label"),
        cb = add(l, "input");
      cb.type = "checkbox";
      cb.value = s.trim();
      cb.checked = !selected || selected.includes(cb.value);
      cb.onchange = () => {
        reset = true;
        preview();
      };
      l.append(cb.value);
      parts.push(cb);
    }
  }
  let hidden = false,
    group = root;
  for (let line of project.code.split("\n")) {
    let title = line.match(/^\s*\/\*\s*\[([^\]]+)\]/);
    if (title) {
      hidden = title[1] === "Hidden";
      if (!hidden) {
        group = add(root, "details");
        group.open = title[1] !== "Advanced";
        add(group, "summary", title[1]);
      }
      continue;
    }
    if (/^\s*(module|function)\b|\{/.test(line)) break;
    let m = line.match(
      /^([A-Za-z_]\w*)\s*=\s*(.+?)\s*;\s*(?:\/\/\s*\[(.*?)\])?/,
    );
    if (!m || hidden) continue;
    let [, k, literal, hint] = m,
      initial;
    try {
      initial = JSON.parse(literal);
    } catch {
      continue;
    }
    if (initial === null || typeof initial === "object" || k === "__proto__")
      continue;
    let val = (params[k] =
      typeof saved[k] === typeof initial ? saved[k] : initial);
    let field = add(group, "div");
    field.className = "field";
    let label = add(
      field,
      "label",
      k[0].toUpperCase() + k.slice(1).replaceAll("_", " "),
    );
    let row = add(field, "div");
    row.className = "row";
    let numeric = typeof val === "number",
      bool = typeof val === "boolean",
      choices = hint?.includes(","),
      slider,
      input;
    if (numeric && !choices && hint) {
      let a = hint.split(":").map(Number);
      if (a.every(Number.isFinite)) {
        slider = add(row, "input");
        slider.className = "grow";
        slider.type = "range";
        slider.min = a.length === 1 ? 0 : a[0];
        slider.max = a.at(-1);
        slider.step = a.length === 3 ? a[1] : 1;
        slider.value = val;
      }
    }
    input = add(row, choices ? "select" : "input");
    input.id = "param-" + k;
    label.htmlFor = input.id;
    if (choices) {
      for (const entry of hint.split(",")) {
        let [v, t] = entry.trim().split(":");
        option(input, t || v, v);
      }
    } else {
      input.type = bool ? "checkbox" : numeric ? "number" : "text";
      if (numeric) input.step = slider?.step || "any";
    }
    if (!slider && !bool) input.className = "grow";
    function markChanged(changed){
      input.classList.toggle("changed",changed);
      field.classList.toggle("editedValue",changed);
      if(changed)input.setAttribute("aria-description",Locale.translate("Changed from default")+" · "+initial);
      else input.removeAttribute("aria-description");
    }
    function sync(x) {
      params[k] = x;
      input.value = x;
      input.checked = !!x;
      if (slider) slider.value = x;
      markChanged(x !== initial);
    }
    setters.set(k,sync);
    sync(val);
    input.onchange = () => {
      if (numeric && input.value === "") sync(params[k]);
      commitEdit();
    };
    const refresh = (draft = false) =>
      preview(draft, label.textContent + "  " + params[k]);
    input.oninput = () => {
      if (numeric && input.value === "") return;
      params[k] = bool
        ? input.checked
        : numeric
          ? Number(input.value)
          : input.value;
      if (slider) slider.value = params[k];
      markChanged(params[k] !== initial);
      refresh();
    };
    if (slider) {
      let sliding = false;
      slider.addEventListener("pointerdown",e=>sampleStroke(slider,e.timeStamp,true));
      slider.oninput = e => {
        sampleStroke(slider,e.timeStamp);
        sliding = true;
        sync(+slider.value);
        refresh(true);
      };
      slider.onchange = e => { latchStroke(e?.timeStamp ?? performance.now()); sliding = false; commitEdit(); refresh(); };
      // Browsers may omit change when the thumb returns to its starting value.
      const finish = () => setTimeout(()=>{ if(sliding && slider.isConnected) slider.onchange(); },0);
      slider.onpointerup = slider.onpointercancel = finish;
      slider.onblur = finish;
      fineDrag(slider,sync,refresh);
    }
    let back = add(row, "button", "↺");
    back.title = "Reset " + k;
    back.onclick = () => {
      sync(initial);
      commitEdit();
      refresh();
    };
  }
  if (!Object.keys(params).length)
    add(
      root,
      "small",
      "No editable literals found. Use Code to adjust this model.",
    );
  commitEdit();
  reset = true;
  if(project.code!==blankSource)preview();
}
function variants(name = "") {
  let s = $("variant");
  s.replaceChildren();
  option(s, "Default", "");
  for (let k of Object.keys(project.variants)) option(s, k, k);
  s.value = name;
}
$("variant").onchange = () => controls(project.variants[$("variant").value]);
$("save").onclick = async () => {
  let name = prompt(Locale.translate("Variant name"))?.trim();
  if (
    !name ||
    name === "__proto__" ||
    (Object.hasOwn(project.variants, name) && !confirm(Locale.translate("Replace variant?")))
  )
    return;
  let v = { ...project.variants, [name]: params };
  await api("variants", v);
  project.variants = JSON.parse(JSON.stringify(v));
  variants(name);
  msg("Variant saved · parameter values only");
};
const projectLoadStages={
 save:["Saving current project…","Saving your notes before switching projects."],
 previous:["Finishing current preview…","Waiting for the previous OpenSCAD operation to finish."],
 picker:["Selecting and reading project…","Choose a file or cancel in the file picker."],
 read:["Reading project…","Loading the SCAD source and saved variants."],
 history:["Loading project details…","Restoring notes, references and version history."],
 render:["Rendering 3D preview…","OpenSCAD is calculating the model. Larger models can take a while."],
 transfer:["Loading preview mesh…","Receiving the geometry from OpenSCAD."],
 viewport:["Preparing viewport…","Building the model preview and applying your appearance settings."]
};
function projectPaint(){
  // Give the browser a paint before synchronous mesh preparation. A timer
  // fallback also allows project loading to complete when minimized.
  if(document.hidden)return Promise.resolve();
  return new Promise(resolve=>{
    const timer=setTimeout(resolve,80);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve();}));
  });
}
function projectLoadPhase(phase,ratio){
  const dialog=$("projectLoading"),bar=$("projectLoadProgress");
  if(dialog.dataset.phase!==phase){
    dialog.dataset.phase=phase;
    [$("projectLoadPhase").textContent,$("projectLoadHint").textContent]=projectLoadStages[phase];
  }
  if(Number.isFinite(ratio))bar.value=ratio;
  else if(bar.hasAttribute("value"))bar.removeAttribute("value");
}
function showProjectLoad(phase){
  const dialog=$("projectLoading");
  $("projectLoadName").textContent=projectLoad.doc?.name||"";
  projectLoadPhase(phase);
  if(!dialog.open)dialog.showModal();
  const tick=()=>$("projectLoadClock").textContent=elapsedLabel(projectLoad.started);
  clearInterval(projectLoad.timer);tick();projectLoad.timer=setInterval(tick,1000);
}
$("projectLoading").oncancel=e=>e.preventDefault();
let sessionSignature="",sessionWrite=null;
function sessionState(){
 return {lab:{originalSource,selectedRev,draft:$("promptText").value,anchor,extraPoints,pointNotes:[...pointNotes],photos:[...attached]},
   code:project.code,editor:$("code").value,params:snapshot(),baseline,variant:$("variant").value,
   parts:parts.filter(p=>p.checked).map(p=>p.value),stage:stageIndex,
   camera:{yaw,pitch,zoom,ortho,size,target:target.toArray()}};
}
async function saveSessionNow(allowOpening=false){
 if(!project||welcome||!project.id||!revision||pendingTurn||reviewing||updating||(!allowOpening&&projectLoad))return true;
 if(project.recoveryConflict?.endsWith("session.state")){ $("sessionStatus").textContent="Workspace not saved";return false;}
 if(sessionWrite){if(!allowOpening)return true;await sessionWrite;}
 const owner=project;
 const payload={id:owner.id,revision,historyCount:labRows.length,state:sessionState()};
 const sig=JSON.stringify(payload);
 if(sig===sessionSignature)return true;
 $("sessionStatus").textContent="Saving workspace…";
 sessionWrite=api("lab-session",payload).then(()=>{
   if(owner===project){sessionSignature=sig;$("sessionStatus").textContent="Workspace saved";}
   return true;
 }).catch(e=>{if(owner===project)$("sessionStatus").textContent=Locale.translate("Workspace not saved")+" · "+e.message;return false;});
 try{return await sessionWrite;}finally{sessionWrite=null;}
}
// Render jobs do not modify workspace state. Capture edits while they run, too.
let workspaceTimer;
function queueWorkspaceSave(){
 clearTimeout(workspaceTimer);
 workspaceTimer=setTimeout(()=>saveSessionNow(),350);
}
document.addEventListener("input",queueWorkspaceSave);
document.addEventListener("change",queueWorkspaceSave);
document.addEventListener("visibilitychange",()=>{if(document.hidden)saveSessionNow();});
window.addEventListener("pagehide",()=>{
 if(!project||welcome||!project.id||!revision||pendingTurn||reviewing||projectLoad||sessionWrite||updating||project.recoveryConflict?.endsWith("session.state"))return;
 const payload=JSON.stringify({id:project.id,revision,historyCount:labRows.length,state:sessionState()});
 // Keepalive has a small browser-side quota. Larger workspaces are already
 // protected by the debounced and periodic saves, not an unreliable close upload.
 if(payload!==sessionSignature&&new Blob([payload]).size<60000)
   fetch("/lab-session",{method:"POST",headers,body:payload,keepalive:true}).catch(()=>{});
});
setInterval(()=>saveSessionNow(),1000);
async function load(route,options={}){
  if(projectLoad)return;
  if(railPreviewing)return msg(tr("Wait for the version preview to finish."));
  const first=!project;
  if(!first&&welcome&&route!=="new"&&($("briefInput").value.trim()||$("projectTitle").value.trim())&&
     !confirm(Locale.translate("Discard this unsaved brief?")))return;
  const opening=projectLoad={started:Date.now(),doc:null,defer:true};
  try{
    if(!first){
      showProjectLoad("save");
      await projectPaint();
      await persistFlow();
      if(busy){
        projectLoadPhase("previous");
        await waitForPreviewIdle();
      }
      if(!await saveSessionNow(true)&&!confirm(Locale.translate("The workspace could not be saved. Switch projects anyway?")))return;
      projectLoadPhase(route==="open"||route==="new"||route==="pack-import"?"picker":"read");
      await projectPaint();
    }else{
      $("startupStatus").textContent="Reading project…";
    }
    project = await api(route,options);
    opening.doc=project;
    clearMeasure();
    if($("measurementLibrary").open)$("measurementLibrary").close();
    sessionSignature="";$("sessionStatus").textContent="";
    if(first){
      Locale.init(project.locale,mode=>api("locale",{mode}));
      await connectAtLaunch();
    }
    Locale.reset();
    showProjectLoad("history");
    await projectPaint();
    if(first){initEffects(project.effects || {});loadPreferences(project.effects?.labs);}
    revision = project.revision;
    $("reload").hidden = true;
    baseline = null;
    difference = "";versionReference=null;
    $("legend").hidden = true;
    $("export").title = "";
    resetCache();
    const state = project.resume;
    if (state) project.code=state.code;
    $("code").value = state?.editor ?? project.code;
    $("source").hidden = !state || state.editor===project.code;
    variants(state?.variant || "");
    baseline = state?.baseline;
    cameraAfterUpdate = state?.camera;
    controls(state?.params, state?.parts);
    await startLab(state?.lab);
    await openFlow(route);
    await startWorkbench();
    opening.defer=false;
    if(opening.needsPreview&&project.code!==blankSource){
      projectLoadPhase("render");
      await projectPaint();
      preview();
      await waitForPreviewIdle();
    }
    if(state?.recovered){
      if(Number.isInteger(state.stage)&&state.stage>=0&&state.stage<=3)setStage(state.stage);
      $("sessionStatus").textContent="Workspace restored";
    }
    if(project.recoveryConflict){
      msg(Locale.translate("Source or history changed. Previous recovery was kept at:")+" "+project.recoveryConflict);
      $("sessionStatus").title=Locale.translate("Previous recovery backup")+" · "+project.recoveryConflict;
    }else $("sessionStatus").title="";
  }finally{
    clearInterval(opening.timer);
    if($("projectLoading").open)$("projectLoading").close();
    projectLoad=null;
  }
}
async function fileAction(action) {
  cancelTests();
  const buttons = ["newProject", "export", "slicer","printer","sliceApp","settingsButton","printSetup"].map($);
  if (buttons.some((b) => b.disabled)) return;
  buttons.forEach((b) => (b.disabled = true));
  try {
    await action();
  } catch (error) {
    msg(error.message);
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}

$("tool").onclick = () => {
  $("source").hidden = true;
  $("tools").hidden = !$("tools").hidden;
  if($("tools").hidden) cancelTests();
};
$("edit").onclick = () => {
  cancelTests();
  $("tools").hidden = true;
  $("source").hidden = !$("source").hidden;
};
$("apply").onclick = () => {
  baseline = null;
  difference = "";versionReference=null;
  $("legend").hidden = true;
  $("export").title = "";
  resetCache();
  project.code = $("code").value;
  variants();
  controls();
  $("source").hidden = true;
  queueWorkspaceSave();
};
async function exportModel() {
  if (difference) return msg("Exit Diff to export the current model");
  if(railPreviewing)return msg(tr("Wait for the version preview to finish."));
  closeInspection();
  let list = parts.length
    ? parts.filter((p) => p.checked).map((p) => p.value)
    : [null];
  if (!list.length) return msg("Select a part");

  const code = project.code,
    base = project.name + ($("variant").value ? "-" + $("variant").value : ""),
    snapshot = { ...params };
  for (let part of list) {
    msg("Rendering full resolution…");
    let payload = {
      code,buildVolume:volume(),
      params: { ...snapshot, ...(part ? { part } : {}) },
      name:
        (base + (part ? "-" + part : "")).replace(/[\\/:*?"<>|]/g, "_") +
        ".stl",
    };
    let r = await api("export", payload);
    if (r.warning) {
      if (!confirm(r.warning + " "+Locale.translate("Export anyway?"))) return msg("Cancelled");
      r = await api("export", { ...payload, accept: true });
    }
    msg("Saved " + r.saved);
    $("launchStatus").textContent=r.saved;
    $("slicer").hidden = false;
  }
}
$("export").onclick = () => fileAction(exportModel);
$("slicer").title =
  "Choose the slicer executable on first use. Shift-click to change.";
$("slicer").onclick = (e) =>
  fileAction(async () => {
    try{await api("slicer", { app:$("sliceApp").value,change: e.shiftKey });}
    catch(error){$("launchStatus").textContent=error.message;return;}
    $("launchStatus").textContent=Locale.translate("Sent to slicer")+" · "+$("sliceApp").selectedOptions[0].textContent;
    msg("Sent to slicer");
    $("printNext").textContent="Sent to slicer. Review orientation, material and layers there before printing.";
  });
const bridge = window.chrome?.webview, panel = $("updatePanel");
let updating=false, cameraAfterUpdate;
if(bridge) {
  $("updates").hidden=false;
  $("updates").onclick=()=>panel.showModal();
  $("check").onclick=()=>bridge.postMessage("check");
  for (const id of ["automatic","download","experimental"])
    $(id).onchange=()=>bridge.postMessage("prefs:"+JSON.stringify({
      automatic:$("automatic").checked,download:$("download").checked,experimental:$("experimental").checked
    }));
  bridge.addEventListener("message",e=>{
    const data=e.data;
    $("updates").textContent=data.tag?"Update "+data.tag:"Updates";
    $("updates").classList.toggle("available",!!data.tag);
    $("updateVersion").textContent="CADAVER LABS "+data.version;
    $("updateStatus").textContent=data.status;
    $("notes").textContent=data.notes||"";
    for (const id of ["automatic","download","experimental"]) $(id).checked=data.prefs[id];
    for (const id of ["automatic","download","experimental","check","install"]) $(id).disabled=data.running;
    $("install").hidden=!data.tag;
    $("updateProgress").hidden=!data.running;
    if(Number.isFinite(data.percent)&&data.percent>=0)$("updateProgress").value=data.percent;
    else $("updateProgress").removeAttribute("value");
    $("install").textContent="Update & Restart "+data.tag;
    if (!data.running) updating=false;
  });
  panel.oncancel=e=>{if(updating)e.preventDefault()};
  $("dismissUpdate").onclick=()=>{if(!updating)panel.close()};
  $("install").onclick=async()=>{
    if(updating || busy || pendingTurn || reviewing || $("videoReview").open || $("editBox").open || !project || $("newProject").disabled) {
      $("updateStatus").textContent="Finish the current operation first."; return;
    }
    updating=true;
    $("updateStatus").textContent="Saving session before restart…";
    $("updateProgress").hidden=false;$("updateProgress").removeAttribute("value");
    $("install").disabled=true;
    try {
      await persistFlow();
      if(!await saveEffectsNow())throw Error("Could not save settings.");
      window.cadaverCheckpoint=await api("checkpoint",{
        lab:{originalSource,selectedRev,draft:$("promptText").value,anchor,extraPoints,pointNotes:[...pointNotes],photos:[...attached]},code:project.code,editor:$("code").value,params:snapshot(),baseline,
        variant:$("variant").value,parts:parts.filter(p=>p.checked).map(p=>p.value),
        camera:{yaw,pitch,zoom,ortho,size,target:target.toArray()}
      });
      bridge.postMessage("install");
    } catch(e) {updating=false;$("updateProgress").hidden=true;$("install").disabled=false;$("updateStatus").textContent=e.message}
  };
  bridge.postMessage("startup");
}

let fxTimer, replayTimer, saveTimer, testing=false;
const fxFlags=["ascii","flex","chips","dust","hair"];
function storeEffects(){
 clearTimeout(saveTimer);
 saveTimer=setTimeout(saveEffectsNow,180);
}
async function saveEffectsNow(){
 clearTimeout(saveTimer);
 const flags=Object.fromEntries(fxFlags.map(k=>[k,$(k).checked]));
 try{await api("effects",{...fx,flags,speed:$("fxRate").value,labs:preferences()});$("prefStatus").textContent="";return true;}
 catch{$("prefStatus").textContent="Could not save settings.";msg("Could not save effects settings");return false;}
}
function cancelTests(){
  clearTimeout(fxTimer);
  clearTimeout(replayTimer);
  $("fxLoop").checked=false;
  if(testing) stopMotion?.();
  testing=false;
}
function testImpact(){
  clearTimeout(fxTimer);
  clearTimeout(replayTimer);
  if(!mesh?.visible || busy || mesh.userData.diff || measuring || still.matches ||
      $("over").checked || $("axis").selectedIndex || mesh.geometry.attributes.position.count>motionLimit ||
      !($("chips").checked || $("dust").checked || $("flex").checked)){
    cancelTests();
    msg("Impact needs an idle solid up to 100k triangles, motion enabled and inspection modes off.");
    return;
  }
  stopMotion?.();
  const end=mesh.geometry.boundingBox, from=end.clone();
  from.max.z-=end.getSize(new V()).z*.5;
  testing=true;
  const old=releaseSpeed;
  releaseSpeed=.72;
  settle(from,end,mesh.geometry,+$("fxRate").value,()=>{
    testing=false;
    if($("fxLoop").checked) replayTimer=setTimeout(testImpact,280);
  });
  releaseSpeed=old;
}
function editFX(){
  storeEffects();
  if(testing || $("fxLoop").checked){
    clearTimeout(replayTimer);
    clearTimeout(fxTimer);
    fxTimer=setTimeout(testImpact,130);
  }
}
function initEffects(saved={}){
  for(const [id,,v,min,max] of fxSpec){
    const range=$("fx-"+id);
    range.value=Number.isFinite(saved[id])?Math.max(min,Math.min(max,saved[id])):v;
    range.oninput();
  }
  for(const k of fxFlags) $(k).checked=saved.flags?.[k]!==false;
  $("fxRate").value=["1","0.5","0.25"].includes(saved.speed)?saved.speed:"1";
}
for(const [id,name,v,min,max,step,unit] of fxSpec){
  const row=add($("fxRanges"),"label");
  add(row,"span",name);
  const range=add(row,"input"), out=add(row,"output");
  Object.assign(range,{id:"fx-"+id,type:"range",min,max,step,value:v});
  range.oninput=()=>{
    fx[id]=+range.value;
    out.textContent=range.value+unit;
    if(id==="hair" && fibres) {
      scene.remove(fibres);
      fibres.geometry.dispose();
      fibres.material.dispose();
      fibres=null;
    }
  };
}
$("fxPanel").oninput=e=>{
  e.stopPropagation();
  if(e.target.id==="fxLoop") return;
  if(e.target.id==="fx-hair" || e.target.id==="hair") draw();
  editFX();
};
$("fxLoop").onchange=()=> $("fxLoop").checked ? testImpact() : cancelTests();
$("fxPlay").onclick=testImpact;
$("fxReset").onclick=()=>{cancelTests();initEffects();storeEffects();draw();};
$("fxPanel").ontoggle=()=>{if(!$("fxPanel").open) cancelTests();};

let labRows=[], originalSource="", selectedRev=0, pickMode=false, anchor=null, pendingTurn=false;
let extraPoints=[],pointNotes=[],editingPin=-1;
const ux=(en,sv)=>Locale.language==="sv"?sv:en;
function pinPosition(x,y){
 const el=$("pinEditor");
 el.style.left=Math.max(4,Math.min(view.clientWidth-el.offsetWidth-5,x+18))+"px";
 el.style.top=Math.max(4,Math.min(view.clientHeight-el.offsetHeight-6,y+18))+"px";
}
function closePin(){view.querySelectorAll(".editingPoint").forEach(n=>n.classList.remove("editingPoint"));editingPin=-1;$("pinEditor").hidden=true;}
function editPin(i){
 if(pendingTurn||!currentPoints()[i])return;
 editingPin=i;$("pinLabel").textContent=ux("Point ","Punkt ")+(i+1)+" · "+currentPoints()[i].join(" / ")+" mm";
 $("pinEditor").hidden=false;$("pinText").value=pointNotes[i]||"";
 pinPosition(view.clientWidth/2-140,view.clientHeight/2-50);
 updateMark();$("pinText").focus();
}
function pointCaption(xyz,i){return (i+1)+" · "+(pointNotes[i]?.trim()||xyz.join(" / ")+" mm");}
$("pinText").oninput=e=>{
 if(editingPin<0)return;
 pointNotes[editingPin]=e.target.value;
 $("pointList").children[editingPin].firstChild.textContent=pointCaption(currentPoints()[editingPin],editingPin);
};
$("pinDone").onclick=closePin;
$("pinEditor").onkeydown=e=>{e.stopPropagation();if(!e.isComposing&&["Enter","Escape"].includes(e.key)){e.preventDefault();closePin();}};
$("pinEditor").onpointerdown=e=>e.stopPropagation();
function changeMessage(){return $("promptText").value.trim()||(currentPoints().some((_,i)=>pointNotes[i]?.trim())?ux("Apply the instructions at the marked points.","Följ instruktionerna vid de markerade punkterna."):"");}

function currentPoints(){return anchor?[anchor,...extraPoints]:[];}
function updateMark(){
 const pts=currentPoints();
 const nodes=[$("mark"),...view.querySelectorAll(".extraMark")];
 if(!camera)return;
 camera.updateMatrixWorld();
 nodes.forEach((node,i)=>{
   node.classList.toggle("editingPoint",i===editingPin);
   if(!pts[i]||document.body.classList.contains("final")){node.hidden=true;return;}
   const p=new V(...pts[i]).project(camera);
   node.hidden=Math.abs(p.z)>1;
   node.style.left=(1+p.x)*canvas.clientWidth/2+"px";
   node.style.top=(1-p.y)*canvas.clientHeight/2+"px";
   if(i===editingPin&&!node.hidden)pinPosition(parseFloat(node.style.left),parseFloat(node.style.top));
 });
}
function pointButtons(){
 updateAttachments();
 view.querySelectorAll(".extraMark").forEach(n=>n.remove());
 $("pointList").replaceChildren();
 currentPoints().forEach((xyz,i)=>{
   const pin=i?add(view,"div",String(i+1)):$("mark");
   if(i)pin.className="extraMark";
   pin.onpointerdown=e=>e.stopPropagation();pin.onclick=()=>editPin(i);
   const row=add($("pointList"),"div","");
   const b=add(row,"button",pointCaption(xyz,i));b.dataset.verbatim="";
   b.title=xyz.join(" / ")+" mm";b.onclick=()=>editPin(i);
   const remove=add(row,"button","×");remove.title=ux("Remove point ","Ta bort punkt ")+(i+1);
   remove.setAttribute("aria-label",remove.title);
   remove.onclick=()=>{
     if(pendingTurn)return;
     closePin();pointNotes.splice(i,1);
     const pts=currentPoints();pts.splice(i,1);
     anchor=pts.shift()||null;extraPoints=pts;pointButtons();
   };
 });
 $("pickPoint").classList.toggle("active",pickMode);
 $("pickPoint").textContent=pickMode?"Click a surface · Cancel":"＋ Mark point";
 $("pickPoint").disabled=currentPoints().length>=8;
 updateMark();
}
function resetMark(){closePin();pointNotes=[];anchor=null;extraPoints=[];pickMode=false;pointButtons();}
$("pickPoint").onclick=()=>{
 if(!$("measurePanel").hidden){clearMeasure();style();}
 closePin();pickMode=!pickMode;
 if(pickMode)stopMotion?.();
 pointButtons();
};
canvas.addEventListener("pointerdown",e=>{
 if(!pickMode||e.button!==0)return;
 e.stopImmediatePropagation();
 if(!mesh?.visible||busy||difference||$("axis").selectedIndex)return msg("Select a finished solid with Section and Diff off.");
 const point=hit(e,mesh,camera)?.point;
 if(!point)return;
 const xyz=point.toArray().map(n=>+n.toFixed(2));
 if(anchor)extraPoints.push(xyz);else anchor=xyz;
 pickMode=false;pointButtons();editPin(currentPoints().length-1);
},true);
function populate(){
  const revs=$("revisions"), feed=$("messages");
  $("activeVersion").textContent=selectedRev?"V"+selectedRev:"Original";
  revs.replaceChildren(); feed.replaceChildren();
  for(let i=0;i<=labRows.length;i++){
    const button=add(revs,"button",i?"V"+i:"Original");
    button.classList.toggle("selected",selectedRev===i);
    button.onclick=()=>{if(!pendingTurn && !busy) activate(i);};
    if(!i) continue;
    const row=labRows[i-1];
    add(feed,"b",row.kind==="local"?"LOCAL   /   "+(row.request.parent?"V"+row.request.parent:"ORIGINAL"):"YOU   /   "+(row.request.parent?"V"+row.request.parent:"ORIGINAL"));
    add(feed,"p",row.request.message).className="human";
    for(const pt of row.request.points||[])add(feed,"small",pt.number+" · "+pt.xyz_mm.join(" / ")+" mm"+(pt.note?" · "+pt.note:"")+"\n");
    if(row.request.point) add(feed,"small","① "+row.request.point.join(" / ")+" mm");
    add(feed,"b","CADAVER   /   V"+i);
    add(feed,"p",row.note).dataset.verbatim="";
  }
  if(!labRows.length){
    add(feed,"b","READY TO EDIT");
    add(feed,"p","Describe the change below. For a precise location, click Mark point and then a surface.");
    if(project.name==="Tray")add(feed,"p","Try offline raises the sample tray to 50 mm without contacting Codex.");
  }
  renderAttempts();
  feed.scrollTop=feed.scrollHeight;
  revs.querySelector(".selected")?.scrollIntoView({block:"nearest",inline:"nearest"});
  if(typeof renderVersionRail==="function")renderVersionRail();
  $("demoRun").hidden=!project.code.includes("height = 30; // [12:1:110]") || project.name!=="Tray";
}
function activate(i){
  if(i<0||i>labRows.length)return;
  selectedRev=i;
  resetMark();
  versionReference=null;difference="";baseline=null;
  $("legend").hidden=true;$("export").title="";
  const entry=i?labRows[i-1]:null;
  project.code=(entry?.code??originalSource).replace(/\r\n?/g,"\n");
  $("code").value=project.code;
  $("source").hidden=true;
  resetCache();variants();
  controls(entry?.state?.params,entry?.state?.parts);
  populate();queueWorkspaceSave();
}
async function startLab(saved){
  resetPhotos();
  originalSource=saved?.originalSource??project.code;
  $("projectName").textContent=project.name;
  $("connection").textContent="";
  $("promptText").value="";
  resetMark();
  selectedRev=0;
  labRows=project.welcome?[]:await api("lab-history");
  if(saved){
    selectedRev=Math.min(saved.selectedRev,labRows.length);
    $("promptText").value=saved.draft;
    anchor=saved.anchor;
    extraPoints=saved.extraPoints||[];pointNotes=saved.pointNotes||[];pointButtons();
    for(const id of saved.photos){attached.add(id);if($(id))$(id).checked=true;}
  }
  populate();
}
let chatConnected=false;
async function checkChat(){
 let timer;
 try{
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("ChatGPT check timed out.")),13000);});
   const data=await Promise.race([api("lab-status"),timeout]);
   return data.connected===true;
 }finally{clearTimeout(timer);}
}
function connectAtLaunch(){
 const gate=$("startup"),actions=$("connectActions"),status=$("startupStatus");
 return new Promise(resolve=>{
   const finish=()=>{gate.close();showAccount(chatConnected);resolve();};
   const check=async()=>{
     actions.hidden=true;$("connectProgress").hidden=false;
     status.textContent="Checking ChatGPT…";
     try{
       chatConnected=await checkChat();
       if(chatConnected)return finish();
       status.textContent="Sign in with ChatGPT, then try again. You can also continue with local tools.";
     }catch{
       status.textContent="Could not reach ChatGPT. Check your connection and try again, or continue with local tools.";
     }
     $("connectProgress").hidden=true;actions.hidden=false;$("connectRetry").focus();
   };
   $("connectRetry").onclick=check;
   $("connectSkip").onclick=finish;
   $("connectLogin").onclick=async()=>{
     $("connectLogin").disabled=true;
     try{
       await api("lab-login");
       if(gate.open&& !actions.hidden)status.textContent="Finish signing in in your browser, then try again.";
     }catch{if(gate.open&&!actions.hidden)status.textContent="Could not start sign-in. Try again or continue with local tools.";}
     finally{$("connectLogin").disabled=false;}
   };
   check();
 });
}
function showAccount(online){
 chatConnected=online;
 const button=$("accountMenu");
 button.hidden=false;
 button.dataset.online=String(online);
 button.textContent=online?"•••":"Connect ChatGPT";
 button.title=online?"More options":"Connect ChatGPT";
 button.setAttribute("aria-label",button.title);
 if(!online&&$("sessionMenu").matches(":popover-open"))$("sessionMenu").hidePopover();
}
$("accountMenu").onclick=()=>{
 if(!chatConnected){
   $("startup").showModal();
   connectAtLaunch();
   return;
 }
 $("sessionError").textContent="";
 $("sessionMenu").togglePopover();
};
$("disconnect").onclick=async()=>{
 if(pendingTurn||reviewing||!$("modelWait").hidden){
   $("sessionError").textContent="Wait for the current operation.";
   return;
 }
 $("disconnect").disabled=true;
 try{
   await api("lab-logout");
   showAccount(false);
 }catch{
   $("sessionError").textContent="Could not disconnect. Try again.";
 }finally{$("disconnect").disabled=false;}
};
function elapsedLabel(started){
 const elapsed=Math.floor((Date.now()-started)/1000);
 return Math.floor(elapsed/60)+":"+String(elapsed%60).padStart(2,"0");
}
const jobPhases={connecting:"Connecting to ChatGPT…",preparing:"Preparing request…",
 waiting:"Waiting for Codex…",receiving:"Checking Codex response…",saving:"Saving response…",
 cancelled:"Cancelling request…"};
// The POST remains open until the server confirms the final outcome.
// Network errors during status polling do not imply that the request failed.
function trackedCall(route,payload,onPhase){
 const requestId=payload.requestId||crypto.randomUUID();
 let done=false,polling=false,cancelling=false,lastPhase="";
 const update=phase=>{if(!done&&phase!==lastPhase){lastPhase=phase;onPhase(phase);}};
 async function poll(){
   if(done||polling)return;
   polling=true;
   try{const state=await api("lab-job",{requestId});if(state?.active)update(state.phase);}
   catch{}finally{polling=false;}
 }
 const timer=setInterval(poll,700);
 const promise=api(route,{...payload,requestId}).finally(()=>{done=true;clearInterval(timer);});
 return {promise,async cancel(){
   if(done||cancelling)return;
   cancelling=true;
   try{
     const state=await api("lab-cancel",{requestId});
     if(state?.cancelled)update("cancelled");
     else if(state?.phase==="saving")update("saving");
     else if(!done){lastPhase="";onPhase("retryCancel");}
   }catch{if(!done){lastPhase="";onPhase("retryCancel");}}
   finally{cancelling=false;}
 }};
}
let modelTimer,waitingForPreview=false,previewRequest=null,modelJob=null;
function beginModelWait(label){
 clearInterval(modelTimer);waitingForPreview=false;
 const started=Date.now();
 const tick=()=>$("modelClock").textContent=elapsedLabel(started);
 tick();modelTimer=setInterval(tick,1000);
 $("modelPhase").textContent=label;$("modelWait").hidden=false;
 $("modelHint").textContent="The model stays unchanged until a response is saved.";
 $("cancelModel").hidden=true;
}
function modelPhase(phase){
 const button=$("cancelModel");
 button.hidden=false;
 button.disabled=phase==="saving"||phase==="cancelled";
 $("modelPhase").textContent=jobPhases[phase]||"Waiting for Codex…";
 $("modelHint").textContent=phase==="retryCancel"?"Could not confirm cancellation. Try again.":
   phase==="cancelled"?"Waiting for cancellation confirmation…":
   phase==="saving"?"Finishing the response. Cancellation is no longer available.":
   "The model stays unchanged until a response is saved.";
}
function modelCall(route,payload){
 $("cancelModel").hidden=false;$("cancelModel").disabled=false;
 modelJob=trackedCall(route,payload,modelPhase);
 return modelJob.promise.finally(()=>{modelJob=null;$("cancelModel").hidden=true;});
}
$("cancelModel").onclick=()=>{if(modelJob){$("cancelModel").disabled=true;modelJob.cancel();}};
function endModelWait(){
 clearInterval(modelTimer);waitingForPreview=false;$("modelWait").hidden=true;$("cancelModel").hidden=true;
}
function revisionPayload(message,demo=false,fromReview=false){
  return {photos:demo?[]:[...attached],message:fromReview?Locale.translate(message):message,workflow:demo?undefined:contextData(),code:project.code,params:snapshot(),points:fromReview?[]:currentPoints().map((xyz,i)=>({number:i+1,xyz_mm:xyz,...(pointNotes[i]?.trim()?{note:pointNotes[i].trim()}:{})})),parent:selectedRev};
}
$("closeRequest").onclick=()=>$("requestPreview").close();
$("inspectSend").onclick=async()=>{
  const dialog=$("requestPreview"),root=$("requestContents");
  const data=revisionPayload(changeMessage()),w=data.workflow;
  root.replaceChildren();
  const section=(title,value,fold=false)=>{
    if(!value)return;
    const target=fold?add(root,"details"):root;
    add(target,fold?"summary":"h3",title);
    add(target,"pre",typeof value==="string"?value:JSON.stringify(value,null,2)).dataset.verbatim="";
  };
  if(labRows.some(row=>row.thread))add(root,"p","Codex can also use earlier messages in this project thread.");
  if(!data.message)add(root,"p","Describe a change before sending.");
  section("Your message",data.message);
  section("Base version",data.parent?"V"+data.parent:Locale.translate("Original"));
  section("Brief",w.brief);section("Project notes",w.notes);section("Reference measurements",w.measurements?.length?w.measurements:undefined);section("Summary",w.summary);
  if(w.details?.length)section("Dimensions and assumptions",w.details);
  if(w.answers?.length)section("Checklist",w.answers);
  section("Marked points (mm)",data.points.length?data.points:"—");
  section("Parameters",data.params,true);section("OpenSCAD",data.code,true);
  add(root,"h3","Checked photos");
  if(!data.photos.length)add(root,"p","—");
  dialog.showModal();dialog.scrollTop=0;
  for(const id of data.photos){
    const block=add(root,"div");
    try{
      const photo=await api("lab-photo",{id});
      if(!block.isConnected)return;
      const image=add(block,"img");image.src=photo.marked||photo.thumb;
      add(block,"p",photo.note||"").dataset.verbatim="";
      if(photo.marks?.length)add(block,"pre",JSON.stringify(photo.marks)).dataset.verbatim="";
    }catch{add(block,"p","Photo preview unavailable.");}
  }
};
const stateNames={blocked:"Not sent",pending:"Request in progress",cancelled:"Request cancelled",error:"Request failed",unchanged:"No new version",done:"Version saved",preview:"Preview failed",unknown:"Check Version History"};
function updateAttachments(){
 $("attachmentCount").textContent=Locale.translate("Photos")+" "+attached.size+" · "+Locale.translate("Points")+" "+currentPoints().length;
}
new MutationObserver(updateAttachments).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
function renderAttempts(){
 const feed=$("messages");
 feed.querySelector(".requestLog")?.remove();
 if(!flow.attempts?.length)return;
 const log=add(feed,"details");log.className="requestLog";
 add(log,"summary","Unsuccessful requests");
 log.open=["error","preview","unchanged","cancelled"].includes(flow.lastRequest?.state);
 for(const item of flow.attempts||[]){
   const card=add(log,"div");card.className="attempt";
   add(card,"b",stateNames[item.state]);
   add(card,"small",new Date(item.time).toLocaleString()+" · "+(item.parent?"V"+item.parent:Locale.translate("Original")));
   add(card,"p",item.message).dataset.verbatim="";
   add(card,"p",item.reason);
   if(item.fromReview)continue;
   const reuse=add(card,"button","Reuse message");
   reuse.onclick=()=>{
     const field=$("promptText");
     if(pendingTurn||field.value.trim()&&field.value!==item.message&&!confirm(Locale.translate("Replace your current draft?")))return;
     field.value=item.message;field.focus();
   };
 }
}
function restoreRequests(){
 $("requestState").hidden=true;$("viewReply").hidden=true;$("retryRequest").hidden=true;
 const item=flow.lastRequest;
 if(item){
   if(item.state==="pending"){
     const found=labRows.find(r=>r.request?.requestId===item.id);
     item.state=found?"done":"unknown";
     item.reason=found?"V"+found.index+" saved locally":"No confirmed result. Check Version History before sending again.";
   }
   sendStatus(item.state,item.reason,item.time);
   if(item.fromReview&&item.state!=="done")$("reviewStatus").textContent=item.reason;
   if(!item.fromReview&&item.state!=="done"&&!$("promptText").value)$("promptText").value=item.message;
 }
 renderAttempts();
}
function recordRequest(request,state,reason){
 const item={id:request.requestId,parent:request.parent,message:request.message,fromReview:!!request.fromReview,time:Date.now(),state,reason:reason.slice(0,1500)};
 flow.lastRequest=item;
 if(state==="done"){
   const log=$("messages").querySelector(".requestLog");
   if(log)log.open=false;
   $("messages").scrollTop=$("messages").scrollHeight;
 }
 if(["unchanged","error","preview","cancelled"].includes(state)){
   flow.attempts=[...(flow.attempts||[]),item].slice(-4);
   renderAttempts();
   $("messages").scrollTop=$("messages").scrollHeight;
 }
 persistFlow();
}
function sendStatus(state,message,time=Date.now()){
 if(state!=="done")$("resultSummary").hidden=true;
 const panel=$("requestState");
 panel.hidden=false;panel.dataset.state=state;
 $("stateLabel").textContent=stateNames[state];
 $("stateTime").textContent=new Date(time).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
 $("viewReply").hidden=true;
 $("retryRequest").hidden=!["error","cancelled","unknown","unchanged","preview"].includes(state);
 const box=$("connection");
 box.dataset.state=state;
 box.textContent=message;
 box.scrollTop=0;
 if(stageIndex===2){
   if(state!=="pending")document.body.classList.remove("params","focus");
   $("submitTurn").scrollIntoView({block:"nearest"});
 }
}
$("retryRequest").onclick=async()=>{
 const item=flow.lastRequest;
 if(!item||busy||pendingTurn||reviewing)return;
 const owner=project,button=$("retryRequest");button.disabled=true;
 try{
   const rows=await api("lab-history");
   if(owner!==project||busy||pendingTurn||reviewing||!Array.isArray(rows))return;
   const found=rows.find(r=>r.request?.requestId===item.id);
   if(found){
     labRows=rows;activate(rows.indexOf(found)+1);
     item.state="done";item.reason="V"+found.index+" saved locally";await persistFlow();
     sendStatus("done",item.reason);return;
   }
   if(item.fromReview){setStage(1);$("reviewStatus").textContent="No saved response found. Review the request before sending again.";}
   else {
     const field=$("promptText");
     if(field.value.trim()&&field.value!==item.message&&!confirm(Locale.translate("Replace your current draft?")))return;
     field.value=item.message;field.focus();
     $("connection").textContent="No saved response found. Review the request before sending again.";
   }
 }catch(e){if(owner===project)$("connection").textContent=e.message;}
 finally{button.disabled=false;}
};
async function requestRevision(demo,fromReview=false){
  if(pendingTurn)return;
  const blocked=reason=>sendStatus("blocked",reason);
  if(busy)return blocked("Wait for rendering to finish, then send again.");
  if(difference)return blocked("Turn off Diff, then send again.");
  const message=fromReview?(project.code===blankSource?"Create the first parametric model from the approved brief and checklist.":"Revise the current model using the approved brief and checklist."):demo?"Raise the tray to 50 mm.":changeMessage();
  if(!message){$("promptText").focus();return blocked("Describe a change before sending.");}
  if(!demo && $("code").value!==project.code.replace(/\r\n?/g,"\n")) return blocked("Apply or discard your code edits first.");
  closePin();const request=revisionPayload(message,demo,fromReview);
  const design=!demo&&!fromReview;
  if(!demo){request.requestId=crypto.randomUUID();request.fromReview=fromReview;}
  const report=(state,reason)=>{
    sendStatus(state,reason);
    if(!demo)recordRequest(request,state,reason);
  };
  pendingTurn=true;
  beginModelWait(demo?"Preparing local example…":request.code===blankSource?"Generating model with Codex…":"Revising model with Codex…");
  const keys=["newProject","submitTurn","demoRun","apply","promptText","inspectSend","pair"];
  keys.forEach(id=>$(id).disabled=true);
  $("submitTurn").textContent=demo?"Preparing local example…":"Sending…";
  report("pending",demo?"Preparing local example…":"Waiting for Codex…");
  let saved=false;
  try{
    if(!demo)await persistFlow();
    const row=demo?await api("lab-demo",request):await modelCall("lab-send",request);
    if(row?.unchanged||(!demo&&row?.code&&row.code.replace(/\r\n?/g,"\n").trim()===request.code.replace(/\r\n?/g,"\n").trim())){
      showAccount(true);
      report("unchanged",Locale.translate("Codex returned identical code. Edit your request and try again.")+(row.note?"\n"+row.note:""));
      return;
    }
    if(!row?.code||!row.request)throw Error(Locale.translate("No model returned. Your draft is still here."));
    saved=true;
    if(!demo)showAccount(true);
    $("modelPhase").textContent="Saving model…";
    labRows.push(row);
    if(request.code===blankSource){
      try{revision=await api("first-source",{code:row.code});originalSource=row.code;}
      catch(e){msg("Draft saved in Version History · "+e.message);}
    }
    if(!fromReview)for(const id of request.photos){attached.delete(id);const box=$(id);if(box){box.checked=false;box.parentElement.classList.remove("included");}}
    updateAttachments();
    if(design&&$("promptText").value.trim()===message)$("promptText").value="";
    if(JSON.stringify(request.params)===JSON.stringify(snapshot()) && $("code").value===project.code.replace(/\r\n?/g,"\n") && !busy){
      activate(labRows.length);
      if(busy){waitingForPreview=true;$("modelPhase").textContent="Rendering 3D preview…";$("modelHint").textContent="Version saved. OpenSCAD is building the preview."; }
      report("done","V"+row.index+" saved locally");
      showVersionResult(row);
      if(!demo&&busy)previewRequest=request;
    } else {
      populate();
      report("done","V"+row.index+" ready · Select to preview");
      showVersionResult(row);
      if(design){
        const index=labRows.length;
        $("viewReply").hidden=false;
        $("viewReply").onclick=()=>{if(!busy&&!pendingTurn){activate(index);$("viewReply").hidden=true;}};
      }
    }
  } catch(e){
    const cancelled=e.message==="Request cancelled. Your draft is unchanged.";
    report(saved?"preview":cancelled?"cancelled":"error",Locale.translate(e.message||"Request failed"));
  }
  finally {$("submitTurn").textContent="Send to Codex ↗";if(!waitingForPreview)endModelWait();pendingTurn=false;keys.forEach(id=>$(id).disabled=false);}
}
$("demoRun").onclick=()=>requestRevision(true);
$("submitTurn").onclick=()=>requestRevision(false).catch(e=>sendStatus("error",e.message));
$("chatTab").onclick=()=>$("promptText").focus();

function guide(host,kind,title,body,target){
 const el=$(host),scope=el.closest("dialog,section");
 const paths={
 camera:"M3 7h4l2-3h6l2 3h4v13H3Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
 phone:"M6 2h12v20H6Z M11 18h2 M9 5h6",
 film:"M2 5h20v14H2Z M6 5v14 M18 5v14 M10 9l5 3-5 3Z",
 mic:"M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3",
 check:"M21 12a9 9 0 1 1-9-9 M8 11l4 4 9-10",
 inspect:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
 notes:"M5 3h14v18H5Z M9 8h6 M9 12h6 M9 16h3"
 };
 const tint=({camera:"#ff957d",mic:"#c7acff",film:"#91c9ff",phone:"#91c9ff",notes:"#ffcf82"})[kind]||"#89dfc2";
 scope?.querySelectorAll(".guided").forEach(n=>{if(n!==target)n.classList.remove("guided")});
 if(target){target.classList.add("guided");target.style.setProperty("--signal",tint);}
 if(host==="clipGuide"){
   const jump=$("clipJump");
   jump.hidden=!target; 
   jump.onclick=target?()=>{
     const details=target.closest("details");if(details)details.open=true;
     target.scrollIntoView({block:"center"});target.focus({preventScroll:true});
   }:null;
 }
 const key=[kind,title,body].join("|");if(el.dataset.key===key)return;
 el.dataset.key=key;el.style.setProperty("--signal",tint);
 el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[kind]+'"/></svg>';
 const copy=add(el,"div","");add(copy,"strong",title);add(copy,"span",body);
}
function containsCaptureNote(notes,note){
 return !!note&&("\n"+notes+"\n").includes("\n"+note+"\n");
}
function mergeCaptureNote(notes,previous,revised){
 if(containsCaptureNote(notes,revised))return notes;
 if(containsCaptureNote(notes,previous)){
   const block="\n"+notes+"\n",search="\n"+previous+"\n";
   // Only replace an unambiguous exact note block; preserve manual edits.
   if(block.indexOf(search)===block.lastIndexOf(search))
     return block.replace(search,()=>"\n"+revised+"\n").slice(1,-1);
 }
 return [notes,revised].filter(Boolean).join("\n");
}
const attached=new Set(), seenPhotos=new Set();
let photoEpoch=0, pairTimer, pairUntil=0, readingEpoch;
function resetPhotos(){
  stopDirect();
  ++photoEpoch;
  clearInterval(pairTimer);
  pairUntil=0;
  attached.clear();seenPhotos.clear();
  $("photos").replaceChildren();
  $("pairBox").close();$("editBox").close();$("videoReview").close();
  if(!project.welcome)refreshPhotos().catch(e=>msg(e.message));
}
async function refreshPhotos(){
  const epoch=photoEpoch;
  if(readingEpoch===epoch)return;
  readingEpoch=epoch;
  try{
    for(const id of await api("lab-photos")){
      if(epoch!==photoEpoch)return;
      if(seenPhotos.has(id))continue;
      const photo=await api("lab-photo",{id});
      if(epoch!==photoEpoch)return;
      seenPhotos.add(id);
      $("pairBox").close();
      const cell=add($("photos"),"div","");
      cell.style.cssText="display:flex;align-items:center;gap:3px";
      if(photo.frames){
        const video=add(cell,"button","");video.className="clipCard";video.dataset.clip=id;
        const thumb=add(video,"img","");thumb.src=photo.frames[0].thumb;thumb.alt="";
        const label=add(video,"span","Review video");
        add(label,"small",photo.frames.length+ux(" frames"," bilder")+" · "+(photo.silent?ux("Silent","Tyst"):ux("Audio","Ljud")));
        const state=add(label,"small","Needs review");state.className="clipState";
        video.onclick=()=>reviewVideo(id,photo).catch(e=>msg(e.message));
        $("photos").prepend(cell);
        if(Date.now()<pairUntil){
          video.dataset.fresh="yes";
          if(stageIndex===1&&!document.querySelector("dialog[open]"))video.scrollIntoView({block:"nearest"});
        }
        continue;
      }
      const box=add(cell,"input","");
      box.type="checkbox"; box.id=id;box.checked=attached.has(id);box.title="Include in the next request";cell.classList.toggle("included",box.checked);
      box.style.cssText="width:16px;height:16px;accent-color:#ed5446";
      box.onchange=()=>{
        if(box.checked&&attached.size>=6){box.checked=false;msg("Select up to six photos");}
        if(box.checked)attached.add(id);else attached.delete(id);
        cell.classList.toggle("included",box.checked);updateAttachments();
      };
      const img=add(cell,"img","");
      img.src=photo.thumb; img.alt="Edit photo";img.title=photo.note||"Edit photo";
      img.style.cssText="width:62px;height:50px;object-fit:cover;cursor:pointer;border-radius:4px";
      img.onclick=async()=>{
        const data=await api("lab-photo",{id});
        if(epoch!==photoEpoch)return;
        const frame=$("editorPhoto");
        frame.onload=()=>frame.contentWindow.postMessage(data,location.origin);
        frame.src="/capture.html";$("editBox").showModal();
      };
    }
  }finally{if(readingEpoch===epoch)readingEpoch=null;}
}
const languages="sv en da no fi de fr es it nl pt pl ar bg ca cs cy el et fa he hi hr hu id ja ko lt lv ms ro ru sk sl sr th tr uk vi zh".split(" ");
const labels=new Intl.DisplayNames([Locale.language],{type:"language"});
for(const lang of languages)$("language").add(new Option(labels.of(lang),lang));
let cancelPeer, pairGeneration=0,localMode=false;
function stopDirect(){
 pairGeneration++;
 cancelPeer?.();cancelPeer=null;
 clearInterval(pairTimer);pairUntil=0;
}
async function startPair(local){
 stopDirect();
 const current=pairGeneration;
 localMode=local;
 const base="https://kranium6000.github.io/CADAVER-Labs/";
 const live=()=>current===pairGeneration&&Date.now()<pairUntil;
 const info=s=>{
   if(current!==pairGeneration)return;
   $("pairInfo").textContent=s;
   const connected=s.startsWith("Phone connected");
   $("pairTitle").textContent=connected?ux("Phone connected","Mobilen är ansluten"):"Scan with your phone";
   $("qr").hidden=connected;
   guide("pairGuide",connected?"check":"phone",connected?ux("Record on your phone","Filma på mobilen"):ux("Open your camera","Öppna mobilkameran"),
     connected?ux("Rotate the object slowly, then show or describe measurements. Tap Send and return here.","Rotera föremålet långsamt. Visa eller läs upp måtten. Tryck på Skicka och återvänd hit."):
     ux("Scan the code. Record or choose a video, then tap Send. Leave this window open.","Skanna koden. Filma eller välj en video och tryck på Skicka. Låt det här fönstret vara öppet."));
 };
 const show=(url,description)=>{
   if(!live())return;
   const qr=qrcode(0,"M");qr.addData(url+Locale.suffix);qr.make();
   $("qr").innerHTML=qr.createImgTag(5,20);
   $("qr").style.cssText="background:white;text-align:center";
   $("qr").firstChild.style.cssText="display:block;width:100%;height:auto";
   info(description);
 };
 $("qr").replaceChildren();
 $("switchPair").textContent=local?"Use HTTPS":"Use local HTTP";
 $("switchPair").disabled=true;
 if(!$("pairBox").open)$("pairBox").showModal();
 info(local?"Starting local HTTP…":"Checking HTTPS…");
 try{
   await api("lab-stop");
   if(current!==pairGeneration)return;
   pairUntil=Date.now()+600000;
   pairTimer=setInterval(()=>{
     if(!live()){stopDirect();$("pairBox").close();return;}
     refreshPhotos().catch(e=>msg(e.message));
   },1600);
   if(local){
     const {url}=await api("lab-pair");
     show(url,"Local HTTP is unencrypted. Only use trusted Wi-Fi.");
     return;
   }
   const r=await fetch(base+"protocol.txt",{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(6000)});
   if(!r.ok||(await r.text()).trim()!=="1")throw Error();
   if(!live())return;
   info("Opening direct session…");
   const timer=setTimeout(()=>info("Pairing timed out. Restart Capture or use local HTTP."),16000);
   const cancel=Direct.host(fragment=>{
     clearTimeout(timer);
     show(base+"#"+fragment,"Scan for HTTPS · PeerJS handles pairing. Files go directly to this PC.");
   },info,async(type,body)=>{
     if(!live())return false;
     const r=await fetch(type?"/lab-direct-clip":"/lab-save-photo",{method:"POST",headers,body});
     return r.ok;
   },live);
   cancelPeer=()=>{clearTimeout(timer);cancel();};
 }catch(e){info(local?e.message:"HTTPS unavailable. Retry with Stop → Capture, or choose local HTTP.");}
 finally{if(current===pairGeneration)$("switchPair").disabled=false;}
}
$("pair").onclick=()=>Date.now()<pairUntil?$("pairBox").showModal():startPair(false);
$("switchPair").onclick=()=>startPair(!localMode);
$("stopPair").onclick=async()=>{stopDirect();$("pairBox").close();await api("lab-stop");await refreshPhotos();};
$("hidePair").onclick=()=>$("pairBox").close();
$("closeEdit").onclick=()=>$("editBox").close();
window.addEventListener("message",async e=>{
  if(e.origin!==location.origin||e.source!==$("editorPhoto").contentWindow||!$("editBox").open)return;
  try{await api("lab-save-photo",e.data);$("editBox").close();await refreshPhotos();}
  catch(err){msg(err.message);}
});

async function prepareAudio(id,live){
 const transfer=async body=>{
   const r=await fetch("/lab-audio",{method:"POST",headers,body});
   if(!r.ok)throw Error(await r.text());
   return r.arrayBuffer();
 };
 const audio=await transfer(id);
 if(!audio.byteLength||!live())return;
 const ctx=new OfflineAudioContext(1,1,16000);
 const decoded=await ctx.decodeAudioData(audio).catch(()=>{throw Error("Windows could not decode this audio. Try an AAC clip or type the measurements below.")});
 if(!live())return;
 if(decoded.duration>301)throw Error("Audio exceeds 5 minutes.");
 const samples=new Int16Array(decoded.length);
 const channels=Array.from({length:decoded.numberOfChannels},(_,c)=>decoded.getChannelData(c));
 for(let i=0;i<samples.length;i++){
   let sample=0;
   for(const c of channels)sample+=c[i];
   samples[i]=Math.round(32767*Math.max(-1,Math.min(1,sample/channels.length)));
 }
 await transfer(new Blob([id,samples]));
}
let videoSession=0;
async function reviewVideo(id,data){
 const epoch=++videoSession,dialog=$("videoReview"),status=$("speechStatus"),text=$("speechText"),brief=$("briefText");
 const live=()=>epoch===videoSession&&dialog.open;
 const projectEpoch=photoEpoch;
 $("useBrief").textContent=stageIndex===1?"Add to notes":"Add to message";
 const stored=await api("lab-review",{id});
 const card=[...$("photos").querySelectorAll(".clipCard")].find(b=>b.dataset.clip===id);
 if(epoch!==videoSession||projectEpoch!==photoEpoch)return;
 let activity="",job=0,timer,draftJob=null;
 const wait=$("speechWait");
 wait.hidden=true;
 dialog.onclose=()=>{clearInterval(timer);job++;draftJob?.cancel();if(stageIndex===1)nextReference();};
 const recommended=await CaptureViews.recommendFrames(data.frames);
 if(epoch!==videoSession||projectEpoch!==photoEpoch)return;
 const selected=new Set((stored.frames??recommended).filter(i=>Number.isInteger(i)&&i>=0&&i<data.frames.length));
 $("transcriptPanel").open=!data.silent||!!stored.text;

 let saving=Promise.resolve();
 function save(){
   const data={text:text.value,brief:brief.value,frames:[...selected]};
   saving=saving.then(()=>projectEpoch===photoEpoch&&api("lab-review",{id,data})).catch(e=>status.textContent=e.message);
 }
 text.value=stored.text||"";brief.value=stored.brief||"";
 let measurementField=text;
 text.onfocus=()=>{measurementField=text;};brief.onfocus=()=>{measurementField=brief;};
 text.oninput=brief.oninput=()=>{save();update();};
 const frameLabel=f=>f.time.toFixed(1)+" s"+
   (f.crop?(Locale.language==="sv"?" · Utsnitt":" · Crop"):"")+
   (f.displayHint?(Locale.language==="sv"?" · Möjlig display":" · Possible display"):"");
 let currentFrame=0;
 const preview=i=>{const f=data.frames[i];if(!f)return;
   buttons.children[currentFrame]?.classList.remove("currentStill");buttons.children[currentFrame]?.removeAttribute("aria-current");currentFrame=i;
   buttons.children[i]?.classList.add("currentStill");buttons.children[i]?.setAttribute("aria-current","true");
   $("toggleStill").textContent=selected.has(i)?ux("✓ Included · Remove","✓ Vald · Ta bort"):ux("+ Include frame","+ Välj bild");$("videoStill").src=f.image;$("viewTime").textContent=frameLabel(f);};
 const buttons=$("videoFrames");buttons.replaceChildren();
 let showAll=false;
 function filterViews(){
   Array.from(buttons.children).forEach((b,i)=>b.hidden=!showAll&&!recommended.includes(i)&&!selected.has(i));
   if(buttons.children[currentFrame]?.hidden)preview(recommended[0]??0);
   $("recommendedOnly").setAttribute("aria-pressed",String(!showAll));
   $("allViews").setAttribute("aria-pressed",String(showAll));
 }
 $("prevStill").onclick=()=>move(-1);$("nextStill").onclick=()=>move(1);
 function move(delta){
   const visible=[...buttons.children].map((b,i)=>b.hidden?-1:i).filter(i=>i>=0);
   if(!visible.length)return;
   const i=visible[(visible.indexOf(currentFrame)+delta+visible.length)%visible.length];
   preview(i);buttons.children[i].scrollIntoView({block:"nearest",inline:"nearest"});
 }
 $("toggleStill").onclick=()=>buttons.children[currentFrame]?.click();
 dialog.onkeydown=e=>{
   if(e.target.closest("textarea,input,select")||activity==="draft")return;
   if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();move(e.key==="ArrowLeft"?-1:1)}
 };
 const steps=[...$("clipSteps").children];
 steps.forEach(b=>b.onclick=()=>{
   steps.forEach(n=>n.setAttribute("aria-current",n===b?"step":"false"));
   const dest=$(b.dataset.step);
   if(dest.tagName==="DETAILS")dest.open=true;
   if(dest.id==="keyStart")$("clipContent").scrollTop=0;else dest.scrollIntoView({block:"start"});
 });
 $("recommendedOnly").onclick=()=>{showAll=false;filterViews();};
 $("allViews").onclick=()=>{showAll=true;filterViews();};
 function update(){
   filterViews();preview(currentFrame);
   $("viewSummary").textContent=selected.size+" / "+data.frames.length+" views selected";
   status.textContent=activity||brief.value.trim()?"":selected.size||text.value.trim()?"Ready to inspect":"Select a view or add notes.";
   const drafting=activity==="draft";
   text.disabled=$("language").disabled=$("speechRetry").disabled=!!activity;
   brief.disabled=buttons.inert=drafting;
   $("recommendedViews").disabled=$("recommendedOnly").disabled=$("allViews").disabled=drafting;
   $("draftBrief").disabled=!!activity||selected.size>24||(!selected.size&&!text.value.trim());
   $("copyTranscript").disabled=!!activity||!text.value.trim();
   $("videoMeasurement").disabled=!!activity;
   $("useBrief").disabled=drafting||!brief.value.trim();
   $("useBrief").classList.toggle("primary",!!brief.value.trim());
   $("draftBrief").classList.toggle("primary",!brief.value.trim());
   for(const id of ["prevStill","toggleStill","nextStill"])$(id).disabled=drafting;
   const ready=!!brief.value.trim(),speech=activity==="speech",invalid=selected.size>24||(!selected.size&&!text.value.trim());
   const step=drafting?2:speech?1:ready?3:0;
   steps.forEach((b,i)=>b.setAttribute("aria-current",i===step?"step":"false"));
   guide("clipGuide",drafting?"inspect":speech?"mic":ready?"check":"film",
     drafting?ux("Inspecting selected frames","Granskar valda bilder"):speech?ux("Transcribing automatically on this PC","Transkriberar automatiskt på datorn"):
     ready?ux("Review the findings","Kontrollera resultatet"):ux("Choose the views that tell the story","Välj bilder som visar föremålet"),
     drafting?ux("You can cancel below.","Du kan avbryta nedan."):speech?ux("Choose keyframes while you wait. Check numbers in Transcript.","Välj nyckelbilder under tiden. Kontrollera siffrorna under Transkribering."):
     ready?ux("Edit the text under Findings, then add it to your project.","Redigera texten under Resultat och lägg till den i projektet."):
     invalid?ux("Choose up to 24 frames or enter notes.","Välj upp till 24 bilder eller skriv en anteckning."):
     data.silent?ux("No audio. Review the checked frames, then choose Inspect.","Utan ljud. Granska de markerade bilderna och välj sedan Granska."):
     ux("Check keyframes and transcript, then choose Inspect. Audio stays here.","Kontrollera nyckelbilder och transkribering. Välj sedan Granska. Ljudet stannar här."),
     activity?null:ready?$("useBrief"):invalid?$("allViews"):$("draftBrief"));
   if(selected.size>24)status.textContent+=" · Deselect frames to continue.";
 }
 data.frames.forEach((f,i)=>{
  const b=add(buttons,"button","");add(b,"img","").src=f.thumb;add(b,"span",f.time.toFixed(1)+" s"+(f.crop?" ⊕":"")+(f.displayHint?" LCD?":""));
  b.setAttribute("aria-pressed",selected.has(i));
  if(recommended.includes(i))b.title="Recommended view";
  b.onmouseenter=b.onfocus=()=>preview(i);
  b.onclick=()=>{
   preview(i);if(selected.has(i))selected.delete(i);else selected.add(i);
   b.setAttribute("aria-pressed",selected.has(i));update();save();
  };
 });
 $("recommendedViews").onclick=()=>{
  selected.clear();recommended.forEach(i=>selected.add(i));showAll=false;
  [...buttons.children].forEach((b,i)=>b.setAttribute("aria-pressed",selected.has(i)));
  if(recommended.length)preview(recommended[0]);update();save();
 };
 text.onclick=()=>{
  const match=text.value.slice(0,text.selectionStart).split("\n").pop().match(/\[([\d.]+)s\]/);
  if(!match)return;
  const t=+match[1];
  const link=CaptureViews.links(data.frames,match[0]+" _")[0];
  const i=link&&link.index>=0?link.index:data.frames.reduce((best,f,i)=>Math.abs(f.time-t)<Math.abs(data.frames[best].time-t)?i:best,0);
  if(buttons.children[i].hidden){showAll=true;filterViews();}
  preview(i);buttons.children[i].scrollIntoView({block:"nearest",inline:"center"});
 };
 $("exitVideo").onclick=()=>dialog.close();
 $("videoMeasurement").onclick=()=>{
   const field=measurementField;
   const selectedText=field.value.slice(field.selectionStart,field.selectionEnd).trim();
   if(!selectedText){status.textContent="Select a measurement in the transcript or instructions first.";return;}
   const lineStart=field.value.lastIndexOf("\n",field.selectionStart-1)+1;
   const time=field.value.slice(lineStart,field.selectionStart).match(/\[([\d.]+)s\]/)||selectedText.match(/\[([\d.]+)s\]/);
   openMeasurementLibrary("reference",{value:selectedText.slice(0,160),origin:Locale.translate("Video transcript / instructions")+(time?" · "+time[1]+" s":""),kind:"estimated",include:false});
 };
 $("copyTranscript").onclick=()=>{
   if(!text.value.trim()){status.textContent="Enter a transcript first.";text.focus();return;}
   if(brief.value.trim()&&!confirm(Locale.translate("Replace the current instructions with the transcript?")))return;
   brief.value=text.value;save();update();brief.focus();
 };
 $("useBrief").onclick=()=>{
  if(!brief.value.trim())return;
  const msg=$(stageIndex===1?"refNotes":"promptText");
  const previous=stageIndex===1?flow.clipNotes?.[id]:null;
  const next=mergeCaptureNote(msg.value,previous,brief.value);
  if(next.length>msg.maxLength){status.textContent="Shorten the instructions first.";return;}
  msg.value=next;if(stageIndex===1){
    flow.clipNotes={...flow.clipNotes,[id]:brief.value};dirtyReview();$("reviewStatus").textContent="Video instructions added. Analyze references when ready.";}dialog.close();msg.focus();if(stageIndex===1)$("analyze").scrollIntoView({block:"nearest"});
 };
 async function run(local){
  if(!local&&!selected.size&&!text.value.trim()){status.textContent="Select a view or add notes.";return;}
  if(local&&text.value&&!confirm(Locale.translate("Replace your edited transcript?")))return;
  if(activity)return;
  const token=++job,active=()=>live()&&token===job;
  activity=local?"speech":"draft";update();
  $("speechPhase").textContent=local?"Preparing audio on this PC…":"Inspecting selected views with Codex…";
  $("speechHint").textContent=local?
   "You can select views while speech is processed, or skip transcription to inspect the object now.":
   "Editing is paused while Codex studies the selected views and optional notes.";
  $("manualSpeech").hidden=false;$("manualSpeech").disabled=false;
  $("manualSpeech").textContent=local?"Skip transcription":"Cancel request";
  wait.hidden=false;
  const started=Date.now();
  function tick(){
    $("speechClock").textContent=elapsedLabel(started);
  }
  tick();timer=setInterval(tick,1000);
  function finish(){clearInterval(timer);activity="";wait.hidden=true;update();}
  $("manualSpeech").onclick=()=>{
    if(!active())return;
    if(!local){$("manualSpeech").disabled=true;draftJob?.cancel();return;}
    job++;finish();$("draftBrief").focus();
    status.textContent="Transcription skipped · Ready for visual inspection.";
  };
  let feedback="";
  try{
   if(local){
     await prepareAudio(id,active);if(!active())return;
     $("speechPhase").textContent="Transcribing locally…";
   }
   const ordered=[...selected].sort((a,b)=>a-b);
   const nearby=CaptureViews.links(ordered.map(i=>data.frames[i]),text.value)
     .map(({time,index})=>({speechSeconds:time,frameIndex:index<0?null:ordered[index]}));
   if(!local)draftJob=trackedCall("lab-brief",{id,transcript:text.value,frames:ordered,nearby},phase=>{
     if(!active())return;
     $("speechPhase").textContent=jobPhases[phase]||"Could not confirm cancellation. Try again.";
     $("manualSpeech").disabled=phase==="saving"||phase==="cancelled";
   });
   const result=local?await api("lab-speech",{id,language:$("language").value}):await draftJob.promise;
   if(!active())return;
   if(local){text.value=result.text||"";Locale.sample(text.value);}else brief.value=result.note;
   save();
   if(local&&!text.value.trim())feedback="No speech found. Inspect the selected views without narration.";
  }catch(e){feedback=e.message;}
  finally{
    if(active()){
      draftJob=null;finish();
      if(feedback)status.textContent=feedback;
      else if(!local){brief.focus();$("useBrief").scrollIntoView({block:"nearest"});}
    }
  }
 }
 $("speechRetry").onclick=()=>run(true);$("draftBrief").onclick=()=>run(false);
 preview(recommended[0]??0);update();dialog.showModal();$("clipContent").scrollTop=0;
 if(card)delete card.dataset.fresh;
 $("languageLabel").hidden=$("speechRetry").hidden=!!data.silent;
 if(data.silent)status.textContent="No narration · Ready for visual inspection.";
 else if(!text.value)run(true);
}

// Workbench: history snapshots, geometry inspection and print records.
// These views never modify the source STL or exported coordinates.
let versionImages={},railSelected=0,railSaving=false,railPreviewing=false,printRecords=[],printOutcome="success",printPhoto=null,printLogWriting=false;
const tr=s=>Locale.translate(s);
function versionDefaults(source){
 const data={};let hidden=false;
 for(const line of source.split("\n")){
   const group=line.match(/^\s*\/\*\s*\[([^\]]+)\]/);
   if(group){hidden=group[1]==="Hidden";continue;}
   if(/^\s*(module|function)\b|\{/.test(line))break;
   const m=line.match(/^([A-Za-z_]\w*)\s*=\s*(.+?)\s*;\s*(?:\/\/\s*\[(.*?)\])?/);
   if(!m||hidden||m[1]==="__proto__")continue;
   try{const x=JSON.parse(m[2]);if(x!==null&&typeof x!=="object")data[m[1]]=x;}catch{}
 }
 return data;
}
function revisionEntry(i){
 const row=i?labRows[i-1]:null,code=row?.code??originalSource;
 return {code,params:row?.state?.params??versionDefaults(code),parts:row?.state?.parts??null,row};
}
function atVersion(entry){
 return project?.code.replace(/\r\n?/g,"\n")===entry.code.replace(/\r\n?/g,"\n")&&JSON.stringify(entry.params)===JSON.stringify(snapshot())&&
   (entry.parts?JSON.stringify(entry.parts)===JSON.stringify(parts.filter(p=>p.checked).map(p=>p.value)):parts.every(p=>p.checked));
}
const versionLabel=i=>i?"V"+i:tr("Original");
function renderVersionRail(){
 const root=$("versionCards");if(!root)return;
 if(railSelected>labRows.length)railSelected=selectedRev;
 const scroll=root.scrollLeft;root.replaceChildren();
 for(let i=0;i<=labRows.length;i++){
   const entry=revisionEntry(i),b=add(root,"button");
   b.classList.toggle("selected",i===railSelected);b.setAttribute("aria-pressed",String(i===railSelected));
   if(versionImages[i]){const image=add(b,"img");image.src=versionImages[i];image.alt="";}
   else add(b,"span",tr("Not previewed")).className="wb-preview-placeholder";
   const title=add(b,"b",versionLabel(i)+(i===selectedRev?" · "+tr("Active"):""));title.dataset.verbatim="";
   const sub=add(b,"small",entry.row?.kind==="local"?entry.row.note:entry.row?.request?.message||tr("Imported source"));
   sub.dataset.verbatim="";b.title=sub.textContent;
   b.onclick=()=>{railSelected=i;renderVersionRail();};
 }
 root.scrollLeft=scroll;
 const entry=revisionEntry(railSelected);
 const pair=$("versionPair");pair.replaceChildren();pair.hidden=railSelected===selectedRev;
 if(!pair.hidden)for(const [i,label] of [[railSelected,"Reference"],[selectedRev,"Active"]]){
   const f=add(pair,"figure");
   if(versionImages[i]){const image=add(f,"img");image.src=versionImages[i];image.alt="";}
   else add(f,"span","—");
   add(f,"figcaption",tr(label)+" · "+versionLabel(i));
 }
 $("versionContext").textContent=labRows.length+" "+tr("saved versions");
 $("versionDetails").textContent=versionLabel(railSelected)+" · "+(entry.row?.note||tr("Original source"))+
   (entry.row?.time?"\n"+new Date(entry.row.time).toLocaleString():"");
 $("versionRestore").disabled=busy||pendingTurn||railSaving||railPreviewing||railSelected===selectedRev&&atVersion(entry);
 $("versionCompare").disabled=busy||pendingTurn||railSaving||railPreviewing||!previousFull||!!difference||railSelected===selectedRev&&atVersion(entry);
 $("saveCheckpoint").disabled=busy||pendingTurn||railSaving||railPreviewing||!previousFull||!!difference;
 $("versionExitDiff").hidden=!versionReference;
 $("versionPreview").hidden=!!versionImages[railSelected]&&!railPreviewing;
 $("versionPreview").disabled=busy||pendingTurn||railSaving||railPreviewing||!!difference;
 $("versionPreview").textContent=railPreviewing?"Rendering preview…":"Render preview";
}
function openVersionRail(){
 if(!project||welcome||stageIndex<2)return;
 closeInspection();clearMeasure();$("versionRail").hidden=false;
 railSelected=selectedRev;renderVersionRail();
 $("versionCards").querySelector(".selected")?.scrollIntoView({block:"nearest",inline:"nearest"});
}
$("versionsQuick").onclick=()=>{$("versionRail").hidden?openVersionRail():$("versionRail").hidden=true;};
$("closeVersions").onclick=()=>{$("versionRail").hidden=true;};
$("versionRestore").onclick=()=>{
 if(busy||pendingTurn||railSaving||railPreviewing)return;
 const i=railSelected;
 if($( "code").value!==project.code.replace(/\r\n?/g,"\n")&&!confirm(tr("Discard unapplied code edits?")))return;
 if(!confirm(tr("Restore this version to the workspace? Save a version first to keep your current edits.")))return;
 activate(i);railSelected=i;renderVersionRail();
};
$("saveCheckpoint").onclick=async()=>{
 if(!project||welcome||busy||pendingTurn||railSaving||railPreviewing||!previousFull||difference)return;
 if($("code").value!==project.code.replace(/\r\n?/g,"\n"))return $("versionDetails").textContent=tr("Apply your code edits first.");
 const name=$("checkpointName").value.trim()||tr("Local iteration");
 const owner=project;
 railSaving=true;renderVersionRail();let error="";
 try{
   const row=await api("lab-local-version",{code:project.code,name,parent:selectedRev,count:labRows.length,time:Date.now(),state:{params:snapshot(),parts:parts.filter(p=>p.checked).map(p=>p.value)}});
   if(owner!==project)return;
   if(!row.code||row.index!==labRows.length+1)throw Error(tr("Version was not saved."));
   labRows.push(row);selectedRev=railSelected=labRows.length;
   $("checkpointName").value="";
   populate();
   if(previousFull)onWorkbenchPreview(project,previousFull);
   await saveSessionNow();
   $("versionDetails").textContent=tr("Version saved locally.")+" · "+versionLabel(selectedRev);
 }catch(e){error=e.message;}
 finally{railSaving=false;renderVersionRail();if(error)$("versionDetails").textContent=error;}
};
$("versionCompare").onclick=()=>{
 if(busy||pendingTurn||railSaving||railPreviewing||difference||!previousFull)return;
 if(parts.some(p=>!p.checked))return $("versionDetails").textContent=tr("Select all parts before comparing versions.");
 const ref=revisionEntry(railSelected);
 if(/\b(use|include|import|surface|rands|import_stl|import_dxf|dxf_dim|dxf_cross)\b/.test(project.code+"\n"+ref.code))
   return $("versionDetails").textContent=tr("Diff requires a deterministic standalone model");
 versionReference={index:railSelected,code:ref.code,params:ref.params};
 difference="version";$("legend").hidden=false;$("export").title="Exit Diff to export";
 buttons();preview();renderVersionRail();
 $("versionDetails").textContent=versionLabel(selectedRev)+" ↔ "+versionLabel(railSelected)+" · "+tr("+ Added · − Removed");
};
$("versionExitDiff").onclick=()=>{if(busy)return;difference="";versionReference=null;$("legend").hidden=true;$("export").title="";buttons();preview();renderVersionRail();};
$("versionPreview").onclick=async()=>{
 if(busy||pendingTurn||railPreviewing||railSaving||difference)return;
 const owner=project,i=railSelected,entry=revisionEntry(i);
 railPreviewing=true;renderVersionRail();let error="";
 try{
   const hasParts=/\/\/\s*cadaver-parts:\s*(.+)/.test(entry.code);
   const names=hasParts?entry.code.match(/\/\/\s*cadaver-parts:\s*(.+)/)[1].split(",").map(x=>x.trim()):[];
   const selected=entry.parts??names;
   const targets=hasParts&&selected.length!==names.length?selected:[hasParts?"All":null];
   if(!targets.length)throw Error(tr("Select a part"));
   const buffers=[];
   for(const part of targets){
     const data=await api("render",{code:entry.code,params:{...entry.params,...(part?{part}:{})},ticket:crypto.randomUUID()});
     if(project!==owner)return;
     const view=new DataView(data),n=view.getUint32(80,true);
     if(!n||84+n*50!==data.byteLength)throw Error("Invalid STL");
     const pos=new Float32Array(n*9);
     for(let j=0;j<n;j++)for(let k=0;k<9;k++)pos[j*9+k]=view.getFloat32(96+50*j+4*k,true);
     buffers.push(pos);
   }
   const pos=new Float32Array(buffers.reduce((n,b)=>n+b.length,0));let offset=0;
   for(const b of buffers){pos.set(b,offset);offset+=b.length;}
   const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(pos,3));g.computeVertexNormals();g.computeBoundingBox();
   try{const img=projectImage(g);if(!img)throw Error("Could not make preview");versionImages[i]=img;await api("lab-version-previews",{index:i,image:img});}
   finally{g.dispose();}
 }catch(e){error=e.message;}
 finally{railPreviewing=false;if(project===owner){renderVersionRail();if(error)$("versionDetails").textContent=error;}}
};
function onWorkbenchPreview(owner,g){
 if(!g||owner!==project||difference||versionImages[selectedRev])return;
 const i=selectedRev;
 const entry=revisionEntry(i);
 if(!atVersion(entry))return;
 try{
   const image=projectImage(g);if(!image)return;
   versionImages[i]=image;renderVersionRail();
   api("lab-version-previews",{index:i,image}).catch(e=>console.warn("Version thumbnail not saved",e));
 }catch(e){console.warn("Version image unavailable",e);}
}
function showVersionResult(row){
 const box=$("resultSummary");box.hidden=false;
 const before=String(row.request?.code||"").split(/\r?\n/),after=String(row.code||"").split(/\r?\n/);
 box.textContent=versionLabel(row.index)+" · "+tr("Source changed")+" ("+before.length+" → "+after.length+" "+tr("lines")+")\n"+(row.note||"");
 box.dataset.verbatim="";
}
function refreshWorkbench(){if(!project)return;renderVersionRail();if(workbenchInspection==="quality")renderMeshAudit();}
async function startWorkbench(){
 versionImages={};printRecords=[];railSelected=selectedRev;sectionFlipped=false;
 $("versionRail").hidden=true;closeInspection();
 $("resultSummary").hidden=true;$("printLogDialog").close();
 if(welcome)return;
 const owner=project;
 try{
   const previews=await api("lab-version-previews");
   if(owner===project&&previews&&typeof previews==="object"&&!Array.isArray(previews)){
     for(const [k,v] of Object.entries(previews))if(/^\d+$/.test(k)&&typeof v==="string"&&v.startsWith("data:image/jpeg;base64,/9j/"))versionImages[k]=v;
   }
 }catch(e){console.warn(e);}
 if(owner===project)renderVersionRail();
}

// Section plane: exact triangle-plane intersection on the preview.
function isExploded(){return !!explodeGroup;}
function releaseSectionContour(){
 if(sectionContour){scene.remove(sectionContour);sectionContour.geometry.dispose();sectionContour.material.dispose();sectionContour=null;}
}
function updateSectionContour(){
 releaseSectionContour();
 if(workbenchInspection!=="section"||!mesh?.visible||!box||!$("axis").selectedIndex)return;
 const axis=$("axis").selectedIndex-1,z=box.min.getComponent(axis)+box.getSize(new V()).getComponent(axis)*Number($("slice").value)/100;
 $("sectionPosition").textContent=z.toFixed(2)+" mm";
 const pos=mesh.geometry.attributes.position.array;
 if(pos.length>motionLimit*3)return;
 const vertices=[];
 for(let i=0;i<pos.length;i+=9){
   const points=[];
   for(let j=0;j<3;j++){
     const a=i+3*j,b=i+3*((j+1)%3),u=pos[a+axis]-z,v=pos[b+axis]-z;
     if((u<0&&v>=0)||(v<0&&u>=0)){
       const t=u/(u-v);points.push([0,1,2].map(k=>pos[a+k]+(pos[b+k]-pos[a+k])*t));
     }
   }
   if(points.length===2)vertices.push(...points[0],...points[1]);
 }
 if(!vertices.length)return;
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
 sectionContour=new T.LineSegments(g,new T.LineBasicMaterial({color:0xff9871,depthTest:true}));
 sectionContour.position.setComponent(axis,sectionFlipped?-.003:.003);
 sectionContour.renderOrder=10;scene.add(sectionContour);
}
function removeExplode(){
 if(!explodeGroup)return;
 scene.remove(explodeGroup);
 for(const child of explodeGroup.children){child.geometry.dispose();child.material.dispose();}
 explodeGroup=null;if(mesh)mesh.visible=true;
}
function closeInspection(){
 if(!workbenchInspection&&!explodeGroup&&!sectionContour)return;
 workbenchInspection="";$("inspectionPanel").hidden=true;
 releaseSectionContour();removeExplode();sectionFlipped=false;
 $("axis").selectedIndex=0;
 if(mesh)style();
}
function showInspection(mode){
 if(!previousFull||busy||difference||!mesh?.visible&&!explodeGroup)return msg(tr("Wait for a complete preview."));
 stopMotion?.();clearMeasure();resetMark();$("versionRail").hidden=true;
 closeInspection();workbenchInspection=mode;
 $("inspectionPanel").hidden=false;
 for(const b of document.querySelectorAll("[data-inspect]"))b.classList.toggle("selected",b.dataset.inspect===mode);
 for(const name of ["section","explode","quality"])$(name+"View").hidden=name!==mode;
 if(mode==="section"){sectionFlipped=false;chooseSection(3);}
 if(mode==="explode")buildExplode();
 if(mode==="quality")renderMeshAudit();
}
$("inspectQuick").onclick=()=>{if($("inspectionPanel").hidden)showInspection("section");else closeInspection();};
$("closeInspect").onclick=closeInspection;
for(const b of document.querySelectorAll("[data-inspect]"))b.onclick=()=>showInspection(b.dataset.inspect);
function chooseSection(axis){
 $("axis").selectedIndex=axis;$("slice").value=$("sectionRange").value;
 for(const b of document.querySelectorAll("[data-section]"))b.classList.toggle("selected",+b.dataset.section===axis);
 style();
}
for(const b of document.querySelectorAll("[data-section]"))b.onclick=()=>chooseSection(+b.dataset.section);
$("sectionRange").oninput=()=>{$("slice").value=$("sectionRange").value;style();};
$("flipSection").onclick=()=>{sectionFlipped=!sectionFlipped;style();};
function buildExplode(){
 const g=previousFull,pos=g.attributes.position.array;
 if(pos.length>motionLimit*3){$("explodeInfo").textContent=tr("Mesh too large for interactive separation.");return;}
 const shells=solids(g);
 $("explodeInfo").textContent=shells.length+" "+tr("connected shells");
 if(shells.length<2){$("explodeInfo").textContent=tr("Only one connected shell. No separate parts to explode.");return;}
 if(shells.length>200){$("explodeInfo").textContent=tr("Too many disconnected shells.");return;}
 const center=g.boundingBox.getCenter(new V()),span=g.boundingBox.getSize(new V()).length();
 explodeGroup=new T.Group();
 for(let i=0;i<shells.length;i++){
   const shell=shells[i],pts=new Float32Array(shell.ids.length*9);
   shell.ids.forEach((offset,j)=>pts.set(pos.subarray(offset,offset+9),j*9));
   const part=new T.BufferGeometry();part.setAttribute("position",new T.BufferAttribute(pts,3));part.computeVertexNormals();
   const clone=new T.Mesh(part,new T.MeshStandardMaterial({color:$("color").value,roughness:.65,side:T.DoubleSide}));
   const dir=shell.mid.clone().sub(center);
   if(dir.lengthSq()<1e-10)dir.set(Math.cos(i*2.399),Math.sin(i*2.399),i%2?.5:-.5);
   clone.userData.offset=dir.normalize().multiplyScalar(span*.6);
   clone.castShadow=clone.receiveShadow=true;explodeGroup.add(clone);
 }
 scene.add(explodeGroup);mesh.visible=false;
 updateExplosion();
}
function updateExplosion(){
 if(!explodeGroup)return;
 for(const m of explodeGroup.children)m.position.copy(m.userData.offset).multiplyScalar(+$("explodeRange").value/100);
 draw();
}
$("explodeRange").oninput=updateExplosion;
function auditGeometry(g){
 const p=g.attributes.position.array;
 if(p.length>motionLimit*3)return null;
 const vertices=new Map(),edges=new Map();let degenerate=0;
 const a=new V(),b=new V(),c=new V(),n=new V();
 for(let i=0;i<p.length;i+=9){
   a.fromArray(p,i);b.fromArray(p,i+3);c.fromArray(p,i+6);
   if(n.crossVectors(b.sub(a),c.sub(a)).lengthSq()<1e-18)degenerate++;
   const ids=[0,3,6].map(j=>{const key=p[i+j]+","+p[i+j+1]+","+p[i+j+2];if(!vertices.has(key))vertices.set(key,vertices.size);return vertices.get(key);});
   for(let j=0;j<3;j++){
     const u=ids[j],v=ids[(j+1)%3],key=Math.min(u,v)+":"+Math.max(u,v);
     edges.set(key,(edges.get(key)||0)+1);
   }
 }
 let open=0,nonmanifold=0;
 for(const n of edges.values()){if(n===1)open++;if(n>2)nonmanifold++;}
 return {triangles:p.length/9,open,nonmanifold,degenerate,shells:solids(g).length};
}
function renderMeshAudit(){
 $("wallAudit").textContent="";
 if(!previousFull){$("meshAudit").textContent=tr("No complete preview.");return;}
 const r=auditGeometry(previousFull);
 $("meshAudit").textContent=r?[r.triangles.toLocaleString()+" "+tr("triangles"),r.shells+" "+tr("connected shells"),r.open+" "+tr("open edges"),r.nonmanifold+" "+tr("non-manifold edges"),r.degenerate+" "+tr("degenerate triangles"),$("analysis").textContent].join("\n"):tr("Mesh too large for topology inspection.");
}
$("auditWalls").onclick=async()=>{
 if(!previousFull||busy||difference)return;
 const g=previousFull,pos=g.attributes.position;
 if(pos.count>motionLimit)return $("wallAudit").textContent=tr("Mesh too large for wall sampling.");
 $("auditWalls").disabled=true;$("wallAudit").textContent=tr("Sampling walls…");
 await new Promise(r=>setTimeout(r,25));
 try{
   if(g!==previousFull)return;
   const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})),ray=new T.Raycaster(),a=new V(),b=new V(),c=new V(),normal=new V(),origin=new V();
   let best=Infinity,found=0;const faces=pos.count/3,count=Math.min(48,faces),epsilon=Math.max(.0001,g.boundingBox.getSize(new V()).length()*1e-6);
   try{
     for(let i=0;i<count;i++){
       const j=Math.floor((i+.5)*faces/count)*3;
       a.fromBufferAttribute(pos,j);b.fromBufferAttribute(pos,j+1);c.fromBufferAttribute(pos,j+2);
       normal.crossVectors(b.clone().sub(a),c.clone().sub(a)).normalize();
       if(!normal.lengthSq())continue;
       origin.copy(a).add(b).add(c).multiplyScalar(1/3).addScaledVector(normal,-epsilon);
       ray.set(origin,normal.clone().negate());ray.near=epsilon;
       const hit=ray.intersectObject(m,false)[0];
       if(hit){found++;best=Math.min(best,hit.distance+epsilon);}
     }
   }finally{m.material.dispose();}
   $("wallAudit").textContent=found?tr("Smallest sampled wall")+" ≈ "+best.toFixed(2)+" mm · "+found+"/"+count+" "+tr("samples with a hit"):tr("No opposite surface found in the samples.");
 }catch(e){$("wallAudit").textContent=e.message;}finally{$("auditWalls").disabled=false;}
};

// Portable project export, and a keyboard-first command palette.
async function exportProjectPackage(){
 if(welcome||!project?.id||busy||pendingTurn||reviewing)return msg(tr("Open a project and finish the current operation."));
 await fileAction(async()=>{
   await persistFlow();
   if(!await saveSessionNow(true))throw Error(tr("Workspace not saved"));
   const result=await api("pack-export");
   msg(tr("Project package saved")+" · "+result.saved);
 });
}
let paletteIndex=0,paletteVisible=[];
function commands(){
 const loaded=project&&!welcome&&!projectLoad;
 const ready=loaded&&!busy&&!pendingTurn&&!reviewing&&!!previousFull;
 return [
 ["Projects","",()=>openProjectHub(),true],
 ["Import project package","",()=>fileAction(()=>load("pack-import")),!busy&&!pendingTurn&&!reviewing],
 ["Export project package","",exportProjectPackage,loaded&&!busy&&!pendingTurn&&!reviewing],
 ["Save workspace","Ctrl+S",async()=>{await persistFlow();await saveSessionNow(true);},loaded],
 ["Version history","",()=>{setStage(2);openVersionRail();},ready],
 ["Inspect model","",()=>{setStage(2);showInspection("section");},ready],
 ["Exploded view","",()=>{setStage(2);showInspection("explode");},ready&&!difference],
 ["Print analysis","",()=>{setStage(2);showInspection("quality");},ready&&!difference],
 ["Measurement library","",()=>$( "designMeasurements").click(),loaded],
 ["Final Form","",()=>setStage(3),ready&&!difference],
 ["Print history","",()=>openPrintLog(false),loaded],
 ["Settings","",()=>$( "settingsButton").click(),true]
 ].filter(c=>c[3]);
}
function paintPalette(){
 const query=$("commandSearch").value.trim().toLocaleLowerCase();
 paletteVisible=commands().filter(c=>(tr(c[0])+" "+c[0]).toLocaleLowerCase().includes(query));
 paletteIndex=Math.min(paletteIndex,Math.max(0,paletteVisible.length-1));
 $("commandResults").replaceChildren();
 for(let i=0;i<paletteVisible.length;i++){
   const c=paletteVisible[i],b=add($("commandResults"),"button",tr(c[0]));
   b.classList.toggle("selected",i===paletteIndex);if(c[1])add(b,"small",c[1]);
   b.onclick=()=>runPalette(i);
 }
 if(!paletteVisible.length)add($("commandResults"),"p",tr("No matching action."));
}
function runPalette(i){
 const action=paletteVisible[i];if(!action)return;
 $("commandPalette").close();Promise.resolve().then(action[2]).catch(e=>msg(e.message));
}
function openPalette(){
 if(document.querySelector("dialog[open]"))return;
 $("commandSearch").value="";paletteIndex=0;paintPalette();$("commandPalette").showModal();$("commandSearch").focus();
}
$("commandQuick").onclick=openPalette;
$("closePalette").onclick=()=>$("commandPalette").close();
$("commandSearch").oninput=()=>{paletteIndex=0;paintPalette();};
$("commandPalette").addEventListener("keydown",e=>{
 if(["ArrowDown","ArrowUp"].includes(e.key)){e.preventDefault();paletteIndex=Math.max(0,Math.min(paletteVisible.length-1,paletteIndex+(e.key==="ArrowDown"?1:-1)));paintPalette();$("commandResults").querySelector(".selected")?.scrollIntoView({block:"nearest"});}
 if(e.key==="Enter"&&e.target===$("commandSearch")){e.preventDefault();runPalette(paletteIndex);}
});
document.addEventListener("keydown",e=>{
 if(e.ctrlKey&&!e.altKey&&e.key.toLowerCase()==="k"){e.preventDefault();openPalette();}
 if(e.ctrlKey&&!e.altKey&&e.key.toLowerCase()==="s"&&project&&!welcome&&!document.querySelector("dialog[open]")){
   e.preventDefault();persistFlow().then(()=>saveSessionNow(true)).catch(x=>msg(x.message));
 }
});
// Print journal: explicitly recorded physical outcomes, not assumed from STL export.
function paintPrintLog(){
 const root=$("printLogList");root.replaceChildren();
 if(!printRecords.length)add(root,"p",tr("No prints recorded yet."));
 for(const record of [...printRecords].reverse()){
   const row=add(root,"article");row.className="print-log-row";
   add(row,"b",tr({success:"Successful",failed:"Failed",testing:"Test print"}[record.result]||"Test print"));
   const meta=add(row,"small",new Date(record.time).toLocaleString()+" · "+versionLabel(record.version||0)+" · "+record.printer+" · "+record.material);meta.dataset.verbatim="";
   const notes=add(row,"p",record.notes);notes.dataset.verbatim="";
   if(record.image?.startsWith("data:image/jpeg;base64,/9j/")){const image=add(row,"img");image.src=record.image;image.alt=tr("Print photo");}
 }
}
function selectPrintOutcome(result){
 printOutcome=result;for(const b of document.querySelectorAll("[data-result]"))b.classList.toggle("selected",b.dataset.result===result);
}
function printLogMode(create){
 $("printRecordForm").hidden=!create;$("printLogList").hidden=create;
 $("newPrintLog").classList.toggle("selected",create);$("listPrintLog").classList.toggle("selected",!create);
 if(create){$("printLogModel").textContent=project.name+" · "+versionLabel(selectedRev)+" · "+$("printer").selectedOptions[0].textContent;}
 else paintPrintLog();
}
async function openPrintLog(create){
 if(!project||welcome||pendingTurn||reviewing)return;
 const owner=project;$("printLogStatus").textContent=tr("Loading…");
 $("printLogDialog").showModal();
 $("printLogNotes").value="";$("printLogPhoto").value="";printPhoto=null;$("printLogPreview").hidden=true;selectPrintOutcome("success");
 printLogMode(create);
 try{const rows=await api("lab-print-log");if(owner===project){printRecords=Array.isArray(rows)?rows:[];paintPrintLog();$("printLogStatus").textContent="";}}
 catch(e){$("printLogStatus").textContent=e.message;}
}
$("printLogButton").onclick=()=>openPrintLog(true);$("printHistoryButton").onclick=()=>openPrintLog(false);
$("closePrintLog").onclick=()=>{if(!printLogWriting)$("printLogDialog").close();};
$("printLogDialog").oncancel=e=>{if(printLogWriting)e.preventDefault();};
$("newPrintLog").onclick=()=>printLogMode(true);$("listPrintLog").onclick=()=>printLogMode(false);
for(const b of document.querySelectorAll("[data-result]"))b.onclick=()=>selectPrintOutcome(b.dataset.result);
$("printLogPhoto").onchange=async()=>{
 const file=$("printLogPhoto").files[0];printPhoto=null;$("printLogPreview").hidden=true;
 if(!file)return;
 if(file.size>15e6)return $("printLogStatus").textContent=tr("Choose a photo under 15 MB.");
 try{
   const bmp=await createImageBitmap(file);
   const cv=document.createElement("canvas"),ratio=Math.min(1,640/Math.max(bmp.width,bmp.height));
   cv.width=Math.max(1,Math.round(bmp.width*ratio));cv.height=Math.max(1,Math.round(bmp.height*ratio));
   cv.getContext("2d").drawImage(bmp,0,0,cv.width,cv.height);bmp.close();
   if($("printLogPhoto").files[0]!==file)return;
   for(const q of [.8,.65,.45,.25]){const data=cv.toDataURL("image/jpeg",q);if(data.length<=80000){printPhoto=data;break;}}
   if(!printPhoto)throw Error(tr("Photo is too detailed. Choose a smaller image."));
   $("printLogPreview").src=printPhoto;$("printLogPreview").hidden=false;$("printLogStatus").textContent="";
 }catch(e){$("printLogStatus").textContent=e.message;}
};
$("savePrintLog").onclick=async()=>{
 if(printLogWriting||!project||welcome)return;
 const button=$("savePrintLog");button.disabled=true;printLogWriting=true;
 const record={time:Date.now(),version:selectedRev,params:snapshot(),parts:parts.filter(p=>p.checked).map(p=>p.value),printer:$("printer").selectedOptions[0].textContent,material:$("material").value,layer:$("layer").value,result:printOutcome,notes:$("printLogNotes").value.trim(),image:printPhoto};
 try{
   const rows=await api("lab-print-log",{entry:record});
   if(!Array.isArray(rows))throw Error(tr("Print record was not saved."));
   printRecords=rows;printLogMode(false);$("printLogStatus").textContent=tr("Print record saved.");
 }catch(e){$("printLogStatus").textContent=e.message;}
 finally{button.disabled=false;printLogWriting=false;}
};
