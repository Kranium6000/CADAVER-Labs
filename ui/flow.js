"use strict";
const blankSource="// CADAVER LABS blank project";
let stageIndex=2,flow={},welcome=false,reviewing=false,flowSaveTimer,writes=Promise.resolve();
const phaseButtons=["Brief","References","Design","Final Form"].map((name,i)=>{
 const b=add($("steps"),"button");add(b,"b","0"+(i+1));b.append(name);
 b.onclick=()=>i===1&&stageIndex===0?$("continueBrief").click():setStage(i);
 return b;
});
const machines={
 kobra:["Anycubic Kobra S1",250,250,250],
 mini:["Bambu Lab A1 mini",180,180,180],
 p1s:["Bambu Lab P1S",256,256,256],
 mk4:["Original Prusa MK4S",250,210,220],
 custom:["Custom printer"]
};
const slicers={any:"Anycubic Slicer Next",orca:"OrcaSlicer",bambu:"Bambu Studio",prusa:"PrusaSlicer",cura:"UltiMaker Cura",custom:"Other slicer"};
const coords=["bedX","bedY","bedZ"];
const prefIds=["quality","defaultPrinter","defaultSlicer","color","light","finish","grid","grain","poreDepth","fibreStrength","scattering","bevel","patina","carving","studioAngle","contactAO","progressive","softShadows",...coords];
let tourSeen=false,printBounds=null;
for(const id of ["defaultPrinter","printer"])for(const [k,[name]] of Object.entries(machines))option($(id),name,k);
for(const id of ["defaultSlicer","sliceApp"])for(const [k,name] of Object.entries(slicers))option($(id),name,k);
for(const id of ["grid","color","light","finish"])$("appearance").append($(id).closest(".row"));
$("motionSlot").append($("fxPanel"));
$("fxPanel").open=true;
$("languageSlot").append($("uiLanguage"));
$("updateLink").hidden=!bridge;
$("openUpdates").onclick=()=>panel.showModal();
function preferences(){
 return {tourSeen,...Object.fromEntries(prefIds.map(id=>[id,$(id).type==="checkbox"?$(id).checked:$(id).value]))};
}
function loadPreferences(p={}){
 for(const id of prefIds){
   const el=$(id);
   if(el.type==="checkbox"){if(typeof p[id]==="boolean")el.checked=p[id];}
   else if(typeof p[id]==="string" && (!el.options||Array.from(el.options).some(o=>o.value===p[id])))el.value=p[id];
 }
 tourSeen=!!p.tourSeen;
 $("printer").value=$("defaultPrinter").value;
 $("sliceApp").value=$("defaultSlicer").value;
 $("customVolume").hidden=$("defaultPrinter").value!=="custom";
 $("welcomeTour").hidden=tourSeen;
 applyView();updateFit();
}
const levels=[
 ["ASCII","Live character raster. Move right to restore the solid."],
 ["Minimum","Basic lighting and solid geometry."],
 ["Low","Adds basic shadows and material gloss."],
 ["Medium","Adds surface detail, bevels, studio reflections and soft shadows."],
 ["Balanced","Adds contact shadows and four refinement samples."],
 ["High","Adds light scattering, fragments and six refinement samples."],
 ["Ultra","All effects available, including dust, fine fibres and eight refinement samples."]
];
function applyQuality(){
 const tier=+$("quality").value;
 if(tier!==renderTier){
   cancelTests();stopMotion?.();stopRefining();
   if(tier<4)releaseTargets();
   if(tier!==0&&rasterPass){rasterPass.dispose();rasterPass=null;}
   renderTier=tier;
 }
 const [name,description]=levels[tier];
 $("qualityStops").style.setProperty("--fill",(100*tier/(levels.length-1))+"%");
 Array.from($("qualityStops").children).forEach((stop,i)=>{
   stop.classList.toggle("active",i===tier);
   stop.classList.toggle("passed",i<tier);
 });
 $("qualityValue").textContent=tier?name:"%#@!/[?]$";
 $("quality").setAttribute("aria-valuetext",Locale.translate(name));
 $("qualityNote").textContent=description;
 $("qualityPanel").classList.toggle("corrupt",!tier);
 const finish=$("finish").selectedIndex;
 for(const [id,minimum] of Object.entries({
   grid:1,finish:2,softShadows:2,bevel:3,carving:3,patina:3,
   grain:3,poreDepth:3,fibreStrength:3,scattering:5,contactAO:4,progressive:4,
   hair:6,dust:6,chips:5,"fx-hair":6,"fx-grains":6,"fx-density":6,"fx-size":6,"fx-turb":6,"fx-chips":5
 })){
   const control=$(id);
   if(control)control.disabled=tier<minimum||(["grain","poreDepth","fibreStrength","scattering"].includes(id)&&finish<3);
 }
}
function applyView(){
 applyQuality();
 const soft=renderTier>=2&&$("softShadows").checked;
 const shadowHook=renderTier>=3?softenShadow:nativeShadows;
 if(floor.material.onBeforeCompile!==shadowHook){
   floor.material.onBeforeCompile=shadowHook;floor.material.needsUpdate=true;
 }
 key.shadow.radius=soft?1.65:1;
 key.castShadow=soft;
 floor.visible=soft&&$("grid").checked;
 $("patinaRow").hidden=$("finish").selectedIndex<4;
 $("carvingRow").hidden=$("finish").selectedIndex!==5;
 $("bevelValue").textContent=(+$("bevel").value).toFixed(2)+" mm";
 if(mesh)style();else studioAngle();
}
function volume(){
 const profile=machines[$("printer").value];
 return profile.length===4?profile.slice(1):coords.map(id=>+$(id).value);
}
function updateFit(){
 const size=volume(),fit=$("bedFit");
 $("bedSize").textContent=size.join(" × ")+" mm";
 fit.hidden=!printBounds||!!difference;
 if(fit.hidden)return;
 const over=printBounds.map((n,i)=>n>size[i]+.001?"XYZ"[i]:"").filter(Boolean);
 fit.classList.toggle("warn",!!over.length);
 fit.textContent=(over.length?Locale.translate("Too large on")+" "+over.join(", "):Locale.translate("Within build volume"))+" · "+printBounds.map(n=>+n.toFixed(2)).join(" × ")+" mm";
}
// Keep a single modal focus scope. Dock the actual viewport next to the
// existing sheet so its canvas receives orbit, wheel and studio gestures.
const viewHome=document.createComment("viewport home");
let dockMotion;
function dockPreview(active){
 const dialog=$("settings");
 dialog.dataset.preview=String(active);
 if(active&&view.parentNode!==dialog){
   view.before(viewHome);dialog.append(view);
 }else if(!active&&viewHome.parentNode)viewHome.replaceWith(view);
}
function choosePage(index,animate=true){
 const sheet=$("prefSheet"),before=sheet.getBoundingClientRect();
 const preview=index>=2&&stageIndex>=2&&!!mesh?.visible;
 const moved=preview!==($("settings").dataset.preview==="true");
 dockMotion?.cancel();
 dockPreview(preview);
 Array.from($("prefPages").children).forEach((el,i)=>el.hidden=i!==index);
 Array.from($("prefNav").children).forEach((el,i)=>el.setAttribute("aria-current",String(i===index)));
 $("prefPages").scrollTop=0;
 $("customVolume").hidden=$("defaultPrinter").value!=="custom"&&$("printer").value!=="custom";
 if(index===1)readSlicer(false);
 if(moved&&animate&&!still.matches&&before.width){
   const after=sheet.getBoundingClientRect();
   const transform="translate("+(before.left-after.left)+"px,"+(before.top-after.top)+"px) scale("+
      before.width/after.width+","+before.height/after.height+")";
   dockMotion=sheet.animate([{transform},{transform:"none"}],{duration:285,easing:"cubic-bezier(.22,.75,.22,1)"});
 }
 if(moved)draw();
}
Array.from($("prefPages").children).forEach((el,i)=>{
 const b=add($("prefNav"),"button",el.querySelector("h3").textContent);
 b.onclick=()=>choosePage(i);
});
function openPrefs(index){
 $("settings").showModal();choosePage(index,false);
}
$("settingsButton").onclick=()=>openPrefs(0);
$("printSetup").onclick=()=>openPrefs(1);
$("prefsClose").onclick=()=>$("settings").close();
$("settings").onclose=()=>{
 dockMotion?.cancel();dockPreview(false);cancelTests();saveEffectsNow();draw();
};
const lastPrefInput=new WeakMap();
$("settings").oninput=e=>{
 const id=e.target.id;
 if(!prefIds.includes(id))return;
 lastPrefInput.set(e.target,e.target.type==="checkbox"?e.target.checked:e.target.value);
 if(coords.includes(id)&&(!e.target.value||!e.target.checkValidity()))return;
 if(id==="defaultPrinter"){$("printer").value=e.target.value;$("customVolume").hidden=e.target.value!=="custom";}
 if(id==="defaultSlicer"){$("sliceApp").value=e.target.value;readSlicer(false);}
 applyView();updateFit();if(stageIndex===3)printState();storeEffects();
};
$("settings").addEventListener("change",e=>{
 const el=e.target;
 if(prefIds.includes(el.id)&&lastPrefInput.get(el)!==(el.type==="checkbox"?el.checked:el.value))$("settings").oninput(e);
 lastPrefInput.delete(el);
 if(coords.includes(e.target.id)){
   const el=e.target;
   if(!el.value||!el.checkValidity()){el.value=250;$("configStatus").textContent="Enter a build size from 1 to 10000 mm. Reset to 250 mm.";updateFit();storeEffects();}
 }
});
$("resetView").onclick=()=>{
 $("quality").value=6;$("studioAngle").value=0;$("contactAO").value=64;$("progressive").checked=true;
 $("light").value=2.1;$("color").value="#ebd9c2";$("grid").checked=$("softShadows").checked=true;
 $("finish").selectedIndex=3;$("carving").value=50;$("patina").value=58;$("grain").value=65;$("poreDepth").value=58;$("fibreStrength").value=52;$("scattering").value=55;$("bevel").value=".12";applyView();storeEffects();
};
let selectionEpoch=0;
async function readSlicer(change){
 const epoch=++selectionEpoch;
 $("configStatus").textContent="";$("appPath").textContent="";
 try{
   const r=await api("slicer",{app:$("defaultSlicer").value,inspect:!change,configure:change,change});
   if(epoch===selectionEpoch)$("appPath").textContent=r.path||Locale.translate("Choose an application now or at first launch.");
 }catch(e){if(epoch===selectionEpoch)$("configStatus").textContent=e.message;}
}
$("chooseApp").onclick=()=>readSlicer(true);
$("printer").onchange=$("sliceApp").onchange=()=>{
 $("printSaved").textContent=$("launchStatus").textContent="";updateFit();printState();
 if($("printer").value==="custom"&&$("defaultPrinter").value!=="custom"){
   $("customVolume").hidden=false;
 }
};
$("makeDefault").onclick=async()=>{
 $("defaultPrinter").value=$("printer").value;$("defaultSlicer").value=$("sliceApp").value;
 $("customVolume").hidden=$("defaultPrinter").value!=="custom";
 $("printSaved").textContent=await saveEffectsNow()?"Defaults saved":"Could not save settings.";
};
new MutationObserver(updateFit).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});

const tourPages=[
 ["Brief","Start with one sentence. Say what the part should do and where it needs to fit. Save the project to continue.","Example · A shallow tray with two compartments for my desk."],
 ["References","Add notes or capture photos and video. Review the transcript and copy useful instructions into Notes. Analyze sends the brief, notes and checked photos to Codex.","Check dimensions and assumptions, then answer the open questions before generating."],
 ["Design","Adjust parameters locally, or mark a point and describe a change. Preview request shows what will go to Codex.","Check the new version in the viewport. Version History lets you return to an earlier design."],
 ["Final Form","Choose your printer and check the size and overhangs. Export the selected parts as STL files, then open the last file in your slicer.","Confirm the printer, orientation, supports and layer preview before printing."]
];
const trayShape='<path fill="#392f2a" d="M92 76l94 43 112-53v35l-112 54-94-44z"/><path fill="#ebd5b6" fill-rule="evenodd" d="M92 76l112-52 94 42-112 53z M108 76l96-44 78 34-96 45z"/><path fill="#564338" d="M108 76l96-44 78 34-96 45z"/><path d="M204 32v26l-67 31m67-31 50 22M186 119v36"/><path fill="#ffc9a1" d="M155 54l77 36 7-4-77-35z"/>';
const tourImages=[
 '<g transform="translate(-18 6)"><path stroke-dasharray="4 5" d="M92 76l112-52 94 42-112 53z M92 76v35l94 44 112-54V66M186 119v36M155 48l84 38"/><g stroke="#ff735e"><path d="M81 63l110-51M78 56l7 14m102-64 8 14M270 114l53-71 12 9-54 70-18 10z"/><path fill="#ff735e" d="M323 43l9-12 12 9-9 12zM263 132l7-18 11 8z"/></g></g>',
 '<g transform="translate(20 30) scale(.8)">'+trayShape+'</g><g stroke="#ff735e"><path d="M74 51V30h24m149 0h24v21M74 131v20h24m149 0h24v-20M111 104l66 31m-69-24 6-14m60 45 6-14"/><rect x="288" y="23" width="62" height="128" rx="10"/><path d="M308 33h20m-16 108h14M300 91h5l4-16 6 33 6-53 5 41 4-13 4 8h5"/></g>',
 '<g transform="translate(-34 0)">'+trayShape+'</g><g stroke="#ff735e"><circle cx="158" cy="68" r="10"/><circle cx="158" cy="68" r="3" fill="#ff735e"/><path d="M168 68l51-43h63M289 53h65m-65 33h65m-65 33h65"/><g fill="#291e1a"><circle cx="307" cy="53" r="6"/><circle cx="337" cy="86" r="6"/><circle cx="319" cy="119" r="6"/></g></g>',
 '<path stroke="#ff735e" d="M46 96l158-75 140 63-158 82z"/><g transform="translate(30 6) scale(.84)">'+trayShape+'</g><path stroke="#ff735e" d="M108 78l78 36 94-45M108 84l78 36 94-45M108 90l78 36 94-45"/><circle cx="314" cy="46" r="24" fill="#252a25" stroke="#abd2b5"/><path stroke="#abd2b5" stroke-width="4" d="M302 46l8 9 16-18"/>'
];
let tourPage=0;
function tourAt(i){
 tourPage=i;
 const [title,body,tip]=tourPages[i];
 $("tourArt").innerHTML='<svg viewBox="0 0 390 180" fill="none" stroke="#f4ddbc" stroke-width="1.8" stroke-linejoin="round"><defs><pattern id="dotsLab" patternUnits="userSpaceOnUse" width="14" height="14"><circle cx="7" cy="7" r=".75" fill="#604640" stroke="none"/></pattern></defs><rect stroke="none" width="390" height="180" fill="url(#dotsLab)"/>'+tourImages[i]+'</svg>';
 $("tourTrack").replaceChildren();
 tourPages.forEach((_,n)=>add($("tourTrack"),"i").classList.toggle("lit",n<=i));
 $("tourTitle").replaceChildren("0"+(i+1)+" · ",add(document.createDocumentFragment(),"span",title));
 $("tourBody").textContent=body;$("tourTip").textContent=tip;
 $("tourBack").disabled=i===0;$("tourNext").textContent=i===3?"Done":"Next";
 $("tour").scrollTop=0;
}
function dismissTour(){tourSeen=true;$("welcomeTour").hidden=true;storeEffects();}
$("startTour").onclick=$("replayTour").onclick=()=>{tourAt(0);$("tour").showModal();};
$("tourBack").onclick=()=>tourAt(tourPage-1);
$("tourNext").onclick=()=>tourPage===3?$("tour").close():tourAt(tourPage+1);
$("tourClose").onclick=()=>$("tour").close();
$("tour").onclose=$("skipTour").onclick=dismissTour;

function stepState(){
 const locked=reviewing||pendingTurn;
 phaseButtons.forEach((b,j)=>{
   const unavailable=(welcome||project.code===blankSource)&&j>=2;
   b.disabled=locked||unavailable;
   b.title=unavailable?"Generate your first draft in References to unlock this step.":"";
   b.classList.toggle("done",j<stageIndex&&(!j?!!$("briefInput").value.trim():j===1?!!flow.questions:true));
   b.setAttribute("aria-current",j===stageIndex?"step":"false");
   b.firstChild.textContent=b.classList.contains("done")?"✓":"0"+(j+1);
 });
 $("analyze").disabled=$("generate").disabled=locked;
 $("approve").disabled=locked;
 $("analyze").textContent=reviewing?"Reviewing…":flow.questions?"Analyze again":"Analyze references →";
 $("generate").textContent=pendingTurn?"Creating model…":project.code===blankSource?"Generate first draft →":"Revise design →";
 $("chatToggle").textContent=document.body.classList.contains("focus")?"Show panel":"Hide panel";
}
function briefState(){
 $("welcomeTour").hidden=tourSeen||!welcome;
 $("briefProject").dataset.saved=String(!welcome);
 $("briefProject").textContent=welcome?"New project":project.name;
 $("briefHint").classList.remove("warn");
 $("briefHint").textContent=welcome?"Choose where to save your project next. The filename becomes the project name.":"Your brief and notes are stored locally for this file.";
 $("continueBrief").textContent=welcome?"Save & continue →":"Continue to References →";
 $("emptyBrief").disabled=welcome;
 for(const id of ["projectTitle","titleLabel"])$(id).hidden=!welcome;
}
function nextReference(){
 const cards=[...$("photos").querySelectorAll(".clipCard")];
 const notes=$("refNotes").value;
 const pending=cards.filter(b=>{
   const note=flow.clipNotes?.[b.dataset.clip];
   const used=containsCaptureNote(notes,note);
   b.classList.toggle("used",used);
   const state=b.querySelector(".clipState");
   const label=used?ux("✓ Added to notes","✓ Tillagd i anteckningar"):ux("Needs review","Behöver granskas");
   if(state&&state.textContent!==label)state.textContent=label;
   return !used;
 });
 const fresh=pending.find(b=>b.dataset.fresh);
 const action=(icon,title,body,target)=>guide("captureGuide",icon,title,body,target);
 if(reviewing)return action("inspect",ux("Reviewing references","Granskar underlag"),ux("Questions will appear here.","Frågorna visas här."));
 if(flow.questions&&!fresh){
   const done=!flow.questions.some(q=>!q.answer?.trim())&&(!flow.details?.length||flow.confirmed);
   return action(done?"check":"notes",done?ux("Ready for a first draft","Redo för ett första utkast"):ux("Check the details","Kontrollera uppgifterna"),
    done?ux("Generate when the answers look right.","Skapa utkastet när svaren stämmer."):ux("Confirm measurements and answer the remaining questions.","Bekräfta måtten och besvara frågorna."),done?$("generate"):null);
 }
 if(fresh||pending.length&&!flow.questions)return action("film",
   fresh?ux("Video received","Video mottagen"):ux("Review your video","Granska din video"),
   ux("Open Review video, check the keyframes and transcript, then add findings to Notes. You can also analyze without this video.","Öppna Granska video, kontrollera nyckelbilder och transkribering och lägg till resultatet i anteckningarna. Du kan även analysera utan videon."),fresh||pending[0]);
 if(notes.trim()||attached.size||referenceMeasurements().length)return action("check",ux("Ready to analyze","Redo för analys"),
   ux("Analyze references to find missing details before generating.","Analysera underlaget för att hitta uppgifter som saknas före modelleringen."),$("analyze"));
 const box=$("photos").querySelector("input");
 if(box)return action("notes",ux("Select photos","Välj foton"),ux("Tick a box to include a photo. Click the image to mark details.","Kryssa i fotot för att ta med det. Klicka på bilden för att markera detaljer."));
 action("camera",ux("Start with Capture","Börja med Capture"),ux("Scan with your phone, record and send. You can also type notes or analyze just the brief.","Skanna med mobilen, filma och skicka. Du kan också skriva anteckningar eller analysera enbart beskrivningen."),$("captureNow"));
}
function referenceState(){
 nextReference();
 const count=$("photos").querySelectorAll('input[type="checkbox"]').length;
 const videos=$("photos").querySelectorAll(".clipCard").length;
 const pending=$("photos").querySelectorAll(".clipCard:not(.used)").length;
 const selected=attached.size;
 $("refCount").textContent=[
   count?ux(selected+" of "+count+" photos included. Check up to 6. Click an image to edit.",selected+" av "+count+" foton valda. Välj högst 6. Klicka på en bild för att redigera."):"",
   videos?ux(videos+" videos · "+pending+" not added to notes.",videos+" videor · "+pending+" ej tillagda i anteckningar."):"",
 ].filter(Boolean).join(" ");
 $("analysisHint").textContent=flow.questions?
   "Check the summary and answer each question. You can type a value or choose an option.":
   "Analyze sends your brief, notes, included reference measurements and selected photos to Codex. You’ll review the questions before a model is created.";
 $("reviewTitle").textContent=flow.questions?"Checklist":"Ready for questions?";
 $("reviewStep").textContent=flow.questions?"03 · Confirm details":"02 · Review";
 $("analyze").classList.toggle("primary",!flow.questions);
}
const kinds={measured:"Measured",target:"Target",estimated:"Estimated",assumption:"Assumption"};
function renderDetails(){
 const root=$("detailsReview");
 root.replaceChildren();
 if(!flow.details?.length)return;
 add(root,"h3","Dimensions and assumptions");
 const check=document.createElement("input");
 check.type="checkbox";check.checked=!!flow.confirmed;
 check.onchange=()=>{$("reviewStatus").textContent="";flow.confirmed=check.checked;answersState();later();};
 for(const item of flow.details){
   const section=add(root,"section");
   add(section,"strong",item.label).dataset.verbatim="";
   const origin=add(section,"small",item.source);origin.dataset.verbatim="";
   const revised=add(section,"small","Edited by you");revised.hidden=!item.edited;
   const controls=add(section,"div");
   const kind=add(controls,"select");
   for(const [key,name] of Object.entries(kinds))option(kind,name,key);
   section.dataset.kind=kind.value=item.kind;
   const field=add(controls,"input");
   field.type="text";field.value=item.value;field.maxLength=500;
   field.placeholder="Enter a value including units";
   for(const el of [kind,field])el.setAttribute("aria-label",item.label);
   kind.onchange=field.oninput=()=>{
     section.dataset.kind=item.kind=kind.value;item.value=field.value;
     $("reviewStatus").textContent="";revised.hidden=false;item.edited=true;flow.confirmed=check.checked=false;
     answersState();later();
   };
 }
 const label=add(root,"label");label.append(check,"I have checked the values and assumptions");
}
function answersState(){
 nextReference();
 const qs=flow.questions;
 const unchecked=flow.details?.length&&!flow.confirmed;
 const left=qs?.filter(q=>!q.answer?.trim()).length;
 $("generate").classList.toggle("primary",!!qs&&!unchecked&&!left);
 $("questionCount").textContent=!qs?"":left?left+" of "+qs.length+" still to answer":unchecked?"Check the details before generating":"Ready to generate · No open questions";
 $("checkSummary").textContent=[flow.note||"No review yet.",...(flow.details||[]).map(d=>d.label+" · "+d.value+" · "+Locale.translate(kinds[d.kind])),...(qs||[]).map(q=>q.label+" · "+(q.answer||"Open"))].join("\n");
}
function printState(){
 const exported=!$("slicer").hidden;
 const count=parts.length?parts.filter(p=>p.checked).length:1;
 $("slicer").replaceChildren("Open in slicer"," · ",$("sliceApp").selectedOptions[0].textContent);
 $("printStep").textContent=exported?"03 · Slice & print":"02 · Export";
 $("printNext").textContent=exported?
   "Saved. Open the last exported STL in your slicer, check the layer preview and start the print there.":
   count===0?"Select at least one part above.":count===1?"Choose where to save your STL. You can open it in the slicer after export.":"Choose a filename for each part. The slicer shortcut opens only the last exported STL.";
 if(busy||!previousFull)$("printNext").textContent=busy?"Updating print checks…":"No printable preview. Check the selected parts or return to Design.";
 $("savePrint").disabled=!count||busy||!previousFull;
 $("savePrint").classList.toggle("primary",!exported);
 $("savePrint").textContent=exported?"Export again":count>1?"Export "+count+" STL files":"Save STL…";
}
$("editBrief").onclick=()=>setStage(0);

$("printParts").addEventListener("change",printState);
new MutationObserver(printState).observe($("slicer"),{attributes:true,attributeFilter:["hidden"]});
new MutationObserver(referenceState).observe($("photos"),{childList:true,subtree:true});
new MutationObserver(()=>{if(project)stepState()}).observe($("submitTurn"),{attributes:true,attributeFilter:["disabled"]});

function persistFlow(){
 clearTimeout(flowSaveTimer);
 if(welcome||!project)return writes;
 const data=JSON.parse(JSON.stringify({...flow,brief:$("briefInput").value,notes:$("refNotes").value,
   material:$("material").value,layer:$("layer").value,photos:[...attached]}));
 writes=writes.catch(()=>{}).then(()=>api("lab-flow",{data}));
 writes.catch(e=>msg("Could not save project notes · "+e.message));
 return writes;
}
function later(){clearTimeout(flowSaveTimer);flowSaveTimer=setTimeout(persistFlow,280);}
const measurementLimit=48;
let measurementTab="reference",editingMeasurement=null,modelMeasurementDraft=null,measurementWriteEpoch=0;
function measurementRows(){return Array.isArray(flow.measurements)?flow.measurements.filter(m=>m&&typeof m.id==="string"&&typeof m.label==="string"&&typeof m.value==="string"&&["reference","model"].includes(m.source)):[];}
function referenceMeasurements(){return measurementRows().filter(m=>m.source!=="model"&&m.include===true).map(({label,value,kind,origin})=>({label,value,kind,source:origin||"User reference"}));}
function measurementCounts(){
 const rows=measurementRows(),refs=rows.filter(m=>m.source!=="model");
 $("referenceMeasurementCount").textContent=refs.length?refs.length+" · "+Locale.translate("Included")+" "+referenceMeasurements().length:"";
 $("designMeasurements").textContent=Locale.translate("Measurement library")+(rows.length?" · "+rows.length:"");
}
async function measurementChange(referencesChanged=false,success="Measurement saved."){
 const epoch=++measurementWriteEpoch,owner=project;
 measurementCounts();
 if(referencesChanged)dirtyReview();
 renderMeasurementLibrary();$("measurementStatus").textContent="Saving measurements…";
 try{await persistFlow();if(owner===project&&epoch===measurementWriteEpoch)$("measurementStatus").textContent=success;}
 catch(e){if(owner===project&&epoch===measurementWriteEpoch)$("measurementStatus").textContent=Locale.translate("Measurements not saved")+" · "+e.message;}
}
function renderMeasurementLibrary(){
 const root=$("measurementRows");root.replaceChildren();
 const refs=measurementTab==="reference",rows=measurementRows().filter(m=>(m.source!=="model")===refs);
 $("referenceTab").setAttribute("aria-pressed",String(refs));$("modelTab").setAttribute("aria-pressed",String(!refs));
 $("addMeasurement").hidden=$("importMeasurements").hidden=!refs;
 $("addMeasurement").disabled=measurementRows().length>=measurementLimit;
 $("importMeasurements").disabled=!flow.confirmed||!flow.details?.length||measurementRows().length>=measurementLimit;
 if(!rows.length)add(root,"p",refs?"No reference measurements yet.":"No saved model measurements yet. Measure in the viewport to add one.");
 for(const row of rows){
   const card=add(root,"div");card.className="measurement-row";
   const body=add(card,"div");add(body,"strong",row.label).dataset.verbatim="";
   add(body,"output",row.value).dataset.verbatim="";
   const origin=refs?Locale.translate(kinds[row.kind]||"Estimated")+(row.origin?" · "+row.origin:""):
     (row.version?"V"+row.version:Locale.translate("Original"))+" · "+Locale.translate("Model snapshot")+(row.variant?" · "+row.variant:"");
   add(body,"small",origin).dataset.verbatim="";
   if(!refs&&row.parts?.length)add(body,"small",row.parts.join(", ")).dataset.verbatim="";
   if(!refs&&row.mode==="circle")add(body,"small","Three-point estimate · not automatic feature recognition.");
   if(!refs&&row.parameters){const d=add(body,"details");add(d,"summary","Snapshot parameters");add(d,"small",row.parameters).dataset.verbatim="";}
   if(refs){
     const lab=add(body,"label"),check=add(lab,"input");check.type="checkbox";check.checked=!!row.include;check.setAttribute("aria-label",Locale.translate("Include in Codex requests")+" · "+row.label);lab.append("Include in Codex requests");
     check.onchange=()=>{row.include=check.checked;measurementChange(true);};
   }
   const actions=add(card,"div");actions.className="measure-actions";
   const editButton=add(actions,"button","Edit");editButton.onclick=()=>beginMeasurementEdit(row);
   const remove=add(actions,"button","Remove");remove.onclick=()=>{
     if(!confirm(Locale.translate("Remove this saved measurement?")))return;
     flow.measurements=measurementRows().filter(m=>m.id!==row.id);measurementChange(refs&&row.include,"Measurement removed.");
   };
 }
}
function beginMeasurementEdit(row=null,prefill={}){
 const model=row?.source==="model"||!!prefill.model;
 editingMeasurement=row?.id||null;modelMeasurementDraft=model?(row||prefill.model):null;
 $("measurementForm").hidden=false;
 $("measurementFormTitle").textContent=row?"Edit measurement":model?"Save model snapshot":"Add reference";
 $("measurementLabel").value=row?.label||prefill.label||(model?Locale.translate(measureLabels[modelMeasurementDraft.mode]):"");
 $("measurementValue").value=row?.value||prefill.value||modelMeasurementDraft?.value||"";
 $("measurementValue").readOnly=model;$("measurementKind").disabled=model;$("measurementKindField").hidden=model;
 $("measurementKind").value=row?.kind||prefill.kind||"measured";
 $("measurementOrigin").value=row?.origin||prefill.origin||"";$("measurementOrigin").disabled=model;$("measurementOriginField").hidden=model;
 $("measurementIncludeLabel").hidden=model;$("measurementInclude").checked=row?!!row.include:prefill.include!==false;
 $("measurementStatus").textContent="";$("measurementLabel").focus();
}
function closeMeasurementEdit(){
 $("measurementForm").hidden=true;editingMeasurement=modelMeasurementDraft=null;
}
function openMeasurementLibrary(tab="reference",prefill=null){
 if(!project||welcome||projectLoad||pendingTurn||reviewing)return;
 measurementTab=tab;
 $("measurementProject").textContent=project.name;
 closeMeasurementEdit();$("measurementStatus").textContent="";
 renderMeasurementLibrary();
 if(!$("measurementLibrary").open)$("measurementLibrary").showModal();
 if(prefill){if(measurementRows().length<measurementLimit)beginMeasurementEdit(null,prefill);else $("measurementStatus").textContent="Measurement library is full. Remove an entry first.";}
}
for(const [id,tab] of [["referenceTab","reference"],["modelTab","model"]])$(id).onclick=()=>{measurementTab=tab;closeMeasurementEdit();renderMeasurementLibrary();};
$("referenceMeasurements").onclick=()=>openMeasurementLibrary("reference");
$("designMeasurements").onclick=()=>openMeasurementLibrary("reference");
$("measurementClose").onclick=()=>$("measurementLibrary").close();
$("measurementLibrary").onclose=closeMeasurementEdit;
$("addMeasurement").onclick=()=>beginMeasurementEdit();
$("measurementCancel").onclick=closeMeasurementEdit;
$("measurementForm").onsubmit=e=>{
 e.preventDefault();
 const label=$("measurementLabel").value.trim(),value=$("measurementValue").value.trim();
 if(!label||!value)return $("measurementStatus").textContent="Enter a name and a value with units.";
 const old=measurementRows().find(m=>m.id===editingMeasurement);
 if(!old&&measurementRows().length>=measurementLimit)return $("measurementStatus").textContent="Measurement library is full. Remove an entry first.";
 const row=modelMeasurementDraft?{...modelMeasurementDraft,label,source:"model",include:false,id:old?.id||crypto.randomUUID()}:
   {id:old?.id||crypto.randomUUID(),source:"reference",label,value,kind:$("measurementKind").value,origin:$("measurementOrigin").value.trim(),include:$("measurementInclude").checked};
 flow.measurements=old?measurementRows().map(m=>m.id===old.id?row:m):[...measurementRows(),row];
 const changed=row.source!=="model"&&(row.include||old?.include);
 closeMeasurementEdit();measurementChange(changed);
};
$("importMeasurements").onclick=()=>{
 if(!flow.confirmed||!flow.details?.length)return;
 const rows=[...measurementRows()];let added=0;
 for(const d of flow.details){
   const label=d.label.trim().slice(0,100),value=d.value.trim().slice(0,160);
   if(rows.length>=measurementLimit||!label||!value||rows.some(r=>r.source!=="model"&&r.label===label&&r.value===value&&r.kind===d.kind))continue;
   rows.push({id:crypto.randomUUID(),source:"reference",label,value,kind:d.kind,origin:(d.source||Locale.translate("Confirmed checklist")).slice(0,240),include:true});added++;
 }
 flow.measurements=rows;measurementChange(false,added?Locale.translate("Measurements added")+" · "+added:"No new measurements to add.");
};
function reviewData(){return {brief:$("briefInput").value.trim(),notes:$("refNotes").value.trim(),photos:[...attached],measurements:referenceMeasurements()};}
function contextData(){return {...reviewData(),summary:flow.note,details:flow.confirmed?flow.details:undefined,answers:flow.questions?.map(q=>({question:q.label,answer:q.answer}))};}
function dirtyReview(){
 if(stageIndex===0 && $("briefInput").value.trim())briefState();
 if(flow.questions){
   flow.previous=flow.questions.filter(q=>q.answer?.trim());
   flow.priorEdits=flow.details?.filter(d=>d.edited);
   delete flow.details;delete flow.confirmed;
   delete flow.questions;delete flow.note;renderQuestions();
   $("reviewStatus").textContent="References changed. Analyze again to refresh the checklist. Matching answers will be restored.";
 }
 referenceState();
 later();
}
for(const id of ["briefInput","refNotes"])$(id).oninput=dirtyReview;
$("photos").addEventListener("change",dirtyReview);
$("material").onchange=$("layer").onchange=later;
function renderQuestions(){
 const root=$("questions");root.replaceChildren();renderDetails();referenceState();answersState();stepState();
 $("generate").hidden=!flow.questions;
 $("analyze").textContent=flow.questions?"Analyze again":"Analyze references →";
 $("generate").textContent=project.code===blankSource?"Generate first draft →":"Revise design →";

 if(!flow.questions)return;
 add(root,"p",flow.note);
 for(const q of flow.questions){

   const row=add(root,"fieldset");add(row,"legend",q.label);
   const answer=document.createElement("input");answer.value=q.answer||"";answer.placeholder="Your answer";
   answer.maxLength=500;answer.setAttribute("aria-label",q.label);
   const highlight=()=>row.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.choice===answer.value?"true":"false"));
   answer.oninput=()=>{q.answer=answer.value;$("reviewStatus").textContent="";highlight();answersState();later();};
   for(const choice of [...q.options,"Let AI decide"]){
     const option=add(row,"button",choice);option.dataset.choice=choice;
     if(choice!=="Let AI decide")option.dataset.verbatim="";
     option.onclick=()=>{answer.value=choice;answer.oninput();answer.focus();};
   }
   row.append(answer);highlight();
 }
 add(root,"p","Generate shares your answers, references, current code and parameters with Codex.");
}
function setStage(i){
 if(pendingTurn||reviewing)return;
 if(welcome&&i>0)return msg("Start a project or open a SCAD file.");
 if(i>=2&&project.code===blankSource)return msg("Generate a first draft in References.");
 if(i===3&&!previousFull&&!busy&&!difference)return msg("Render a valid model first. Check Code or return to an earlier version.");
 if(i===3&&(difference||busy||$("code").value!==project.code.replace(/\r\n?/g,"\n")))return msg("Finish preview and apply code changes before Final Form.");
 closeInspection();$("versionRail").hidden=true;
 const changedStage=stageIndex!==i;
 stageIndex=i;
 if(i<2)msg(welcome?"New project":project.name+" · "+(i?"References":"Brief"));
 else if(!busy)msg(project.name+(i===3?" · Final Form":" · Design"));
 phaseButtons.forEach((b,j)=>b.classList.toggle("active",i===j));
 const c=document.body.classList;
 c.toggle("intake",i<2);c.toggle("final",i===3);c.remove("params","focus");
 $("workflow").hidden=i>=2;$("start").hidden=i!==0;$("refs").hidden=i!==1;
 $("approve").hidden=i!==2;
 $("finishPanel").hidden=i!==3;$("description").textContent=$("briefInput").value;
 $("workflow").scrollTop=0;
 if(changedStage&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
   const panel=i===0?$("start"):i===1?$("refs"):i===3?$("finishPanel"):null;
   panel?.animate([{opacity:.55,transform:"translateY(5px)"},{opacity:1,transform:"translateY(0)"}],{duration:180,easing:"cubic-bezier(.2,.8,.2,1)"});
 }
 if(i===1)$("photoSlot").append($("photos"));else $("inspectSend").before($("photos"));
 if(i===3){
   updateFit();
   $("printParts").append($("parts"));$("launchSlot").append($("slicer"));
   $("printStats").textContent=$("analysis").textContent;
 }else{
   $("params").before($("parts"));$("dims").before($("slicer"));
 }
 if(i!==2){$("tools").hidden=$("source").hidden=true;pickMode=false;pointButtons();if(i<2)clearMeasure();}
 renderQuestions();briefState();printState();
 $("refTitle").textContent="References · "+project.name;
 $("guide").textContent="Use Parameters for local edits. When the preview looks right, choose Final Form.";
 requestAnimationFrame(draw);
}
new MutationObserver(()=>{$("printStats").textContent=$("analysis").textContent;}).observe($("analysis"),{childList:true});
function catalogItems(){return Array.isArray(project?.projects)?project.projects:[];}
function projectLabels(item){return Array.isArray(item?.labels)?item.labels.filter(t=>typeof t==="string"):[];}
function projectDate(item,style="medium"){
 const date=new Date(item.edited||0);
 return item.edited&&Number.isFinite(date.getTime())?new Intl.DateTimeFormat(Locale.language==="sv"?"sv-SE":"en-GB",{dateStyle:style,timeStyle:"short"}).format(date):"";
}
function projectOrder(a,b,mode="recent",pinned=true){
 return (pinned?Number(!!b.favorite)-Number(!!a.favorite):0)||
   (mode==="name"?a.name.localeCompare(b.name,Locale.language,{sensitivity:"base"}):(b.edited||0)-(a.edited||0))||
   a.name.localeCompare(b.name,Locale.language,{sensitivity:"base"});
}
function projectMatch(item,query){return [item.name,item.id,...projectLabels(item)].join(" ").toLocaleLowerCase().includes(query);}
function paintProjectThumbnail(container,item){
 container.replaceChildren();
 if(item.image?.startsWith("data:image/jpeg;base64,")){
   const img=new Image();img.alt="";img.loading="lazy";
   img.onerror=()=>container.textContent="◇";img.src=item.image;container.append(img);
 }else container.textContent="◇";
}
function renderProjects(){
 const list=$("projectList"),scroll=list.scrollTop;
 list.replaceChildren();
 const all=catalogItems();
 const query=$("projectSearch").value.trim().toLocaleLowerCase();
 const items=all.filter(p=>!!p.archived===$("showArchived").checked&&projectMatch(p,query)).sort((a,b)=>projectOrder(a,b));
 $("manageProjects").disabled=false;
 $("noProjects").hidden=!!items.length;
 $("noProjects").textContent=all.length?"No matching projects.":"Your projects will appear here.";
 for(const item of items){
   const b=add(list,"button");b.title=item.id;
   if(item.id===project.id)b.setAttribute("aria-current","true");
   const icon=add(b,"span");paintProjectThumbnail(icon,item);
   const details=add(b,"div");
   add(details,"strong",item.name);
   const edited=projectDate(item);
   if(edited){const time=add(details,"time",edited);time.dateTime=new Date(item.edited).toISOString();}
   b.onclick=()=>fileAction(()=>load("recent",{id:item.id}));
   if(item.available===false){b.title=Locale.translate("Project file is missing");b.disabled=true;}
   b.oncontextmenu=e=>{e.preventDefault();openProjectHub(item.id);};
 }
 list.scrollTop=scroll;
 if($("projectHub").open)renderProjectHub();
}
new MutationObserver(renderProjects).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
$("projectSearch").oninput=renderProjects;
$("showArchived").onchange=renderProjects;

let hubSelected=null,hubFilter="all",hubSort="recent",hubLayout="grid",managing=false,hubUndo=null;
try{
 const prefs=JSON.parse(localStorage.getItem("cadaver.projectLibrary")||"{}");
 if(["recent","name"].includes(prefs.sort))hubSort=prefs.sort;
 if(["grid","list"].includes(prefs.layout))hubLayout=prefs.layout;
}catch{}
function saveHubPrefs(){try{localStorage.setItem("cadaver.projectLibrary",JSON.stringify({sort:hubSort,layout:hubLayout}));}catch{}}
function managerItem(){return catalogItems().find(p=>p.id===hubSelected);}
function hubStatus(text=""){
 $("managerStatus").textContent=text;
 $("hubUndo").hidden=!hubUndo;
}
function resetHubEditor(){ $("hubRenameForm").hidden=true;$("hubTag").value="";}
function hubControlState(){
 for(const id of ["hubClose","hubImport","hubPackImport","hubNew","hubSearch","hubAll","hubFavorites","hubArchived","hubRecent","hubAZ","hubGrid","hubList","hubUndo"])$(id).disabled=managing;
 $("hubCards").inert=managing;
 const item=managerItem(),locked=managing||!item;
 $("hubOpen").disabled=locked||item?.available===false;
 $("hubFavorite").disabled=locked;
 $("managerCopy").disabled=locked||item?.available===false;
 $("hubPackExport").disabled=locked||item?.available===false||busy;
 $("managerArchive").disabled=locked;
 $("hubRename").disabled=locked;
 $("managerRename").disabled=locked;
 $("managerName").disabled=locked;
 $("hubCancelRename").disabled=locked;
 $("hubTag").disabled=locked||projectLabels(item).length>=6;
 $("hubAddTag").disabled=$("hubTag").disabled;
 $("hubLabels").inert=managing;
 $("projectsButton").setAttribute("aria-expanded",String($("projectHub").open));
}
function renderHubInspector(){
 const item=managerItem();
 $("hubInspector").hidden=!item;
 $("hubPackExport").hidden=!item||item.id!==project.id||welcome;
 $("projectHub").dataset.empty=String(!item);
 if(!item){hubControlState();return;}
 paintProjectThumbnail($("hubPreview"),item);
 $("hubSelectedName").textContent=item.name;
 $("hubSelectedStatus").textContent=[
   item.id===project.id?Locale.translate("Current project"):null,
   item.available===false?Locale.translate("Project file is missing"):null,
   item.archived?Locale.translate("Archived"):null,
   item.favorite?Locale.translate("Favorite"):null
 ].filter(Boolean).join(" · ")||Locale.translate("Saved locally");
 $("hubFavorite").textContent=item.favorite?"★":"☆";
 $("hubFavorite").setAttribute("aria-pressed",String(!!item.favorite));
 $("hubFavorite").title=Locale.translate(item.favorite?"Remove from favorites":"Add to favorites");
 $("hubFavorite").setAttribute("aria-label",$("hubFavorite").title);
 $("hubOpen").textContent=item.id===project.id&&!welcome?"Return to project →":"Open project →";
 $("hubEdited").textContent=projectDate(item)||"—";
 $("hubFile").textContent=String(item.id||"");$("hubFile").title=String(item.id||"");
 $("managerArchive").textContent=item.archived?"Restore from archive":"Archive";
 const labels=$("hubLabels");labels.replaceChildren();
 for(const tag of projectLabels(item)){
   const b=add(labels,"button",tag+" ×");b.dataset.verbatim="";
   b.title=Locale.translate("Remove label")+" · "+tag;
   b.setAttribute("aria-label",b.title);
   b.onclick=()=>manage("labels",{labels:projectLabels(item).filter(t=>t!==tag)});
 }
 $("hubTag").placeholder=projectLabels(item).length>=6?"Six labels maximum":"Add label";
 hubControlState();
}
function selectHub(id){
 if(managing||!catalogItems().some(p=>p.id===id))return;
 if(hubSelected!==id){hubSelected=id;resetHubEditor();$("hubInspector").scrollTop=0;if(!hubUndo)hubStatus();}
 for(const card of $("hubCards").children)card.setAttribute("aria-pressed",String(card.dataset.projectId===id));
 renderHubInspector();
}
function renderProjectHub(){
 const all=catalogItems(),query=$("hubSearch").value.trim().toLocaleLowerCase();
 const active=all.filter(p=>!p.archived),favorites=active.filter(p=>p.favorite),archived=all.filter(p=>p.archived);
 const candidates=hubFilter==="archived"?archived:hubFilter==="favorites"?favorites:active;
 const items=candidates.filter(p=>projectMatch(p,query)).sort((a,b)=>projectOrder(a,b,hubSort,hubFilter!=="archived"));
 const label=(n,key)=>n+" "+Locale.translate(key);
 $("hubSummary").textContent=[label(active.length,"active"),label(favorites.length,"favorites"),label(archived.length,"archived")].join(" · ");
 $("hubResults").textContent=items.length+" / "+candidates.length+" "+Locale.translate("projects");
 for(const [id,value] of [["hubAll","all"],["hubFavorites","favorites"],["hubArchived","archived"]])$(id).setAttribute("aria-pressed",String(hubFilter===value));
 $("hubRecent").setAttribute("aria-pressed",String(hubSort==="recent"));$("hubAZ").setAttribute("aria-pressed",String(hubSort==="name"));
 $("hubGrid").setAttribute("aria-pressed",String(hubLayout==="grid"));$("hubList").setAttribute("aria-pressed",String(hubLayout==="list"));
 const root=$("hubCards"),scroll=$("hubLibrary").scrollTop;root.dataset.layout=hubLayout;root.replaceChildren();
 if(!items.some(p=>p.id===hubSelected)){hubSelected=items[0]?.id||null;resetHubEditor();$("hubInspector").scrollTop=0;if(!managing&&!hubUndo)hubStatus();}
 for(const item of items){
   const card=add(root,"button");card.className="hub-card";card.type="button";card.dataset.projectId=item.id;
   card.setAttribute("aria-pressed",String(item.id===hubSelected));card.title=item.id;
   const thumb=add(card,"span");thumb.className="hub-thumb";paintProjectThumbnail(thumb,item);
   if(item.favorite){const star=add(thumb,"span","★");star.className="hub-fav";star.setAttribute("aria-label",Locale.translate("Favorite"));}
   const body=add(card,"span");body.className="hub-card-body";
   const name=add(body,"strong",item.name);name.dataset.verbatim="";
   const date=projectDate(item);
   if(date){const time=add(body,"time",date);time.dataset.verbatim="";time.dateTime=new Date(item.edited).toISOString();}
   const status=item.available===false?"Project file is missing":item.id===project.id?"Current project":item.archived?"Archived":"";
   if(status){const st=add(body,"small",status);st.className="hub-state";}
   const tags=add(body,"span");tags.className="hub-tags";tags.dataset.verbatim="";
   for(const tag of projectLabels(item)){const chip=add(tags,"span",tag);chip.className="hub-tag";}
   if(!tags.children.length)tags.hidden=true;
   card.onclick=()=>selectHub(item.id);
   card.ondblclick=()=>{selectHub(item.id);openSelectedProject();};
 }
 $("hubEmpty").hidden=!!items.length;
 $("hubClearSearch").hidden=!query;
 $("hubEmptyTitle").textContent=query?"No matching projects.":hubFilter==="favorites"?"No favorite projects yet.":hubFilter==="archived"?"No archived projects.":"No projects yet";
 $("hubEmptyNote").textContent=query?"Try another name or label.":hubFilter==="favorites"?"Select a project and use the star to mark it as a favorite.":hubFilter==="archived"?"Archived projects stay on disk and can be restored here.":"Start a project or open an existing SCAD file.";
 $("hubLibrary").scrollTop=scroll;
 renderHubInspector();
}
function openProjectHub(id){
 if(!project||projectLoad||pendingTurn||reviewing||managing||updating||$("startup").open)return;
 const item=catalogItems().find(p=>p.id===(id||project.id||hubSelected));
 hubSelected=item?.id||null;hubFilter=item?.archived?"archived":"all";
 $("hubSearch").value="";resetHubEditor();hubUndo=null;hubStatus();
 if(!$("projectHub").open)$("projectHub").showModal();
 renderProjectHub();$("hubSearch").focus();
}
function closeProjectHub(){if(!managing&&$("projectHub").open)$("projectHub").close();}
function openSelectedProject(){
 const item=managerItem();if(!item||item.available===false||managing)return;
 closeProjectHub();
 if(item.id===project.id&&!welcome)return;
 fileAction(()=>load("recent",{id:item.id}));
}
$("projectsButton").setAttribute("aria-haspopup","dialog");
$("projectsButton").onclick=()=>openProjectHub();
$("manageProjects").onclick=()=>openProjectHub(project.id);
$("hubClose").onclick=closeProjectHub;
$("projectHub").oncancel=e=>{if(managing)e.preventDefault();};
$("projectHub").onclose=()=>{$("projectsButton").setAttribute("aria-expanded","false");resetHubEditor();};
$("hubSearch").oninput=()=>{if(!managing)renderProjectHub();};
$("hubClearSearch").onclick=()=>{$("hubSearch").value="";renderProjectHub();$("hubSearch").focus();};
for(const [id,filter] of [["hubAll","all"],["hubFavorites","favorites"],["hubArchived","archived"]])$(id).onclick=()=>{hubFilter=filter;resetHubEditor();renderProjectHub();};
$("hubRecent").onclick=()=>{hubSort="recent";saveHubPrefs();renderProjectHub();};
$("hubAZ").onclick=()=>{hubSort="name";saveHubPrefs();renderProjectHub();};
$("hubGrid").onclick=()=>{hubLayout="grid";saveHubPrefs();renderProjectHub();};
$("hubList").onclick=()=>{hubLayout="list";saveHubPrefs();renderProjectHub();};
$("hubOpen").onclick=openSelectedProject;
$("hubNew").onclick=()=>{closeProjectHub();if(welcome){$("briefInput").focus();return;}$("newProject").click();};
$("hubImport").onclick=()=>{if($("newProject").disabled)return;closeProjectHub();fileAction(()=>load("open"));};
$("hubPackImport").onclick=()=>{if(!managing){closeProjectHub();fileAction(()=>load("pack-import"));}};
$("hubPackExport").onclick=()=>{if(!managing){closeProjectHub();exportProjectPackage();}};
$("hubRename").onclick=()=>{
 const item=managerItem();if(!item)return;
 $("hubRenameForm").hidden=false;$("managerName").value=item.name;$("managerName").focus();$("managerName").select();
};
$("hubCancelRename").onclick=()=>{$("hubRenameForm").hidden=true;$("hubRename").focus();};
async function manage(action,payload={},target=null){
 const item=target||managerItem();if(!item||managing)return;
 const owner=project,previousIds=new Set(catalogItems().map(p=>p.id));
 managing=true;hubControlState();hubStatus("Saving project catalog…");
 try{
   await persistFlow();
   const r=await api("project-manage",{id:item.id,action,...payload});
   if(!Array.isArray(r.projects))throw Error(Locale.translate("Project catalog unavailable."));
   if(owner!==project)return;
   project.projects=r.projects;
   if(action==="duplicate"){const copy=r.projects.find(p=>!previousIds.has(p.id));if(copy){hubSelected=copy.id;hubFilter="all";$("hubSearch").value="";}}
   if(action==="rename"&&item.id===project.id){project.name=payload.name;$("projectName").textContent=payload.name;$("refTitle").textContent="References · "+payload.name;briefState();}
   if(action==="archive"&&!payload.archived)hubUndo=null;
   if(action==="archive"&&payload.archived)hubUndo={id:item.id,archived:false};
   resetHubEditor();renderProjects();
   hubStatus(action==="duplicate"?"Saved project copied.":action==="archive"?(payload.archived?"Project archived. Files are unchanged.":"Project restored."):action==="favorite"?(payload.favorite?"Added to favorites.":"Removed from favorites."):action==="labels"?"Labels saved.":"Display name saved.");
 }catch(e){hubStatus(e.message);}
 finally{managing=false;hubControlState();}
}
$("hubRenameForm").onsubmit=e=>{
 e.preventDefault();const name=$("managerName").value.trim();
 if(!name||name!==projectTitle(name,false))return hubStatus("Choose a valid project name.");
 manage("rename",{name});
};
$("managerCopy").onclick=()=>{
 if(!confirm(Locale.translate("Copy saved source, variants, history and references? Local workspace changes are not copied.")))return;
 manage("duplicate");
};
$("managerArchive").onclick=()=>{const item=managerItem();if(item)manage("archive",{archived:!item.archived});};
$("hubFavorite").onclick=()=>{const item=managerItem();if(item)manage("favorite",{favorite:!item.favorite});};
$("hubTagForm").onsubmit=e=>{
 e.preventDefault();const item=managerItem(),tag=$("hubTag").value.trim();
 if(!item||!tag)return;
 const labels=projectLabels(item);
 if(labels.some(t=>t.toLocaleLowerCase()===tag.toLocaleLowerCase()))return hubStatus("This label already exists.");
 if(labels.length>=6||[...tag].length>24||/[\x00-\x1f\x7f]/.test(tag))return hubStatus("Use up to six labels of 1–24 characters.");
 manage("labels",{labels:[...labels,tag]});
};
$("hubUndo").onclick=()=>{
 if(!hubUndo||managing)return;const item=catalogItems().find(p=>p.id===hubUndo.id);
 if(item)manage("archive",{archived:hubUndo.archived},item);
};
async function openFlow(route){
 welcome=!!project.welcome;
 flow=welcome?{}:await api("lab-flow");
 measurementCounts();
 customTitle=false;
 $("projectTitle").value="";
 renderProjects();
 $("briefInput").value=welcome?"":flow.brief||"";
 $("refNotes").value=flow.notes||"";$("reviewStatus").textContent="";
 $("material").value=flow.material||"PLA";$("layer").value=flow.layer||"0.20 mm";
 $("launchStatus").textContent="";$("slicer").hidden=true;
 for(const id of flow.photos||[]){attached.add(id);if($(id)){$(id).checked=true;$(id).parentElement.classList.add("included");}}
 updateAttachments();
 if((project.code===blankSource||route==="recent")&&labRows.length&&!project.resume)activate(labRows.length);
 setStage(welcome?0:project.code===blankSource?(flow.brief?1:0):2);
 restoreRequests();
}
let customTitle=false;
function projectTitle(text,suggest=true){
 const title=(suggest?text.trim().split(/[!?\n]|\.(?:\s|$)/)[0]
   .replace(/^(?:i (?:need|want|would like)|jag (?:behöver|vill ha))\s+(?:(?:a|an|en|ett)\s+)?/i,""):text.trim())
   .replace(/[<>:"/\\|?*\x00-\x1f]/g," ").replace(/\s+/g," ").trim().replace(/\.scad$/i,"")
   .slice(0,80).replace(/[. ]+$/,"");
 return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(title)?"_"+title:!suggest?title:title.charAt(0).toUpperCase()+title.slice(1);
}
$("projectTitle").oninput=()=>customTitle=!!$("projectTitle").value.trim();
$("briefInput").addEventListener("input",()=>{
 if(welcome&&!customTitle)$("projectTitle").value=projectTitle($("briefInput").value).slice(0,56).trim();
});
$("emptyBrief").onclick=$("newProject").onclick=()=>fileAction(()=>load("home"));
$("continueBrief").onclick=async()=>{
 const brief=$("briefInput").value.trim();
 if(!brief && (welcome||project.code===blankSource)){
   $("briefHint").textContent="Describe the part in one sentence to continue.";
   $("briefHint").classList.add("warn");return $("briefInput").focus();
 }
 if(welcome){
   const title=projectTitle($("projectTitle").value||brief, !customTitle);
   if(!title){$("briefHint").textContent="Enter a project name.";$("projectTitle").focus();return;}
   $("continueBrief").disabled=true;
   try{await fileAction(()=>load("new",{title}));}
   finally{$("continueBrief").disabled=false;}
   if(welcome){$("briefHint").textContent="Choose a new .scad filename to continue. Your description is still here.";return;}
   $("briefInput").value=brief;
 }
 await persistFlow();setStage(1);
};
$("captureNow").onclick=()=>$("pair").click();
$("reviewAgain").onclick=()=>setStage(1);
$("returnDesign").onclick=()=>setStage(2);
$("approve").onclick=()=>setStage(3);
$("savePrint").onclick=()=>$("export").click();
$("analyze").onclick=async()=>{
 if(reviewing||pendingTurn)return;
 const data=reviewData();
 if(!data.brief&&!data.notes&&!data.photos.length&&!data.measurements.length)return $("reviewStatus").textContent="Add a brief, notes, measurements or a checked photo first.";
 beginModelWait("Reviewing references…");
 reviewing=true;nextReference();stepState();$("newProject").disabled=true;
 $("reviewStatus").textContent="Reviewing references…";
 try{
   const priorEdits=flow.details?.filter(d=>d.edited)||flow.priorEdits;
   const result=await modelCall("lab-analyze",{...data,priorEdits});
   if(JSON.stringify(data)!==JSON.stringify(reviewData()))throw Error("References changed. Analyze again.");
   const old=flow.questions||flow.previous||[];
   for(const q of result.questions)q.answer=old.find(x=>x.label===q.label)?.answer||"";
   flow.details=result.details||[];flow.confirmed=false;
   for(const d of flow.details)if(priorEdits?.some(x=>x.label===d.label&&x.value===d.value&&x.kind===d.kind))d.edited=true;
   delete flow.priorEdits;
   flow.note=result.note;flow.questions=result.questions;delete flow.previous;
   renderQuestions();await persistFlow();$("reviewStatus").textContent="";$("reviewTitle").scrollIntoView({block:"nearest"});
 }catch(e){$("reviewStatus").textContent=e.message;}
 finally{endModelWait();reviewing=false;nextReference();stepState();$("newProject").disabled=false;}
};
$("generate").onclick=async()=>{
 if(project.code!==blankSource&&$("code").value!==project.code.replace(/\r\n?/g,"\n"))return $("reviewStatus").textContent="Apply your code changes in Design first.";
 if(reviewing||pendingTurn||busy)return msg("Wait for the current operation.");
 const empty=flow.details?.findIndex(d=>!d.value.trim());
 if(empty>=0){$("reviewStatus").textContent="Enter a value including units";return $("detailsReview").querySelectorAll('input[type=text]')[empty].focus();}
 if(flow.details?.length&&!flow.confirmed){$("reviewStatus").textContent="Check the details before generating";return $("detailsReview").querySelector("input[type=checkbox]").focus();}
 const missing=flow.questions.findIndex(q=>!q.answer?.trim());
 if(missing>=0){$("reviewStatus").textContent="Answer the highlighted question or choose Let AI decide.";$("questions").querySelectorAll("input")[missing].focus();return;}
 persistFlow();
 $("reviewStatus").textContent="Generating model…";
 const n=labRows.length;
 await requestRevision(false,true);
 if(labRows.length>n){
   $("reviewStatus").textContent="";setStage(2);persistFlow();
 }else $("reviewStatus").textContent=$("connection").textContent;
};
$("layout").onclick=()=>document.body.classList.add("params");
$("backChat").onclick=()=>document.body.classList.remove("params");
$("hidePanel").onclick=$("chatToggle").onclick=()=>{document.body.classList.toggle("focus");stepState();};
window.addEventListener("keydown",e=>{
 if(e.key==="Tab"&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&stageIndex===2&&!document.querySelector("dialog[open]")&&
 (e.target===document.body||e.target===canvas||e.target===$("chatToggle"))){
 e.preventDefault();$("chatToggle").click();}
});
$("resizePanel").onpointerdown=e=>e.target.setPointerCapture(e.pointerId);
$("resizePanel").onpointermove=e=>{
 if(e.target.hasPointerCapture(e.pointerId))document.body.style.setProperty("--panel",innerWidth-e.clientX+"px");
};
$("startup").oncancel=e=>e.preventDefault();
$("startup").showModal();
load("init").then(()=>{if(welcome)openProjectHub();}).catch(e=>{$("startup").close();msg(e.message);});
