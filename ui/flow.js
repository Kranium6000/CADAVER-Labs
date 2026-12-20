"use strict";
const blankSource="// CADAVER LABS blank project";
let stageIndex=2,flow={},welcome=false,reviewing=false,flowSaveTimer,writes=Promise.resolve();
const phaseButtons=["Brief","References","Design","Final Form"].map((name,i)=>{
 const b=add($("steps"),"button");add(b,"b","0"+(i+1));b.append(name);
 b.onclick=()=>i===1&&stageIndex===0?$("continueBrief").click():setStage(i);
 return b;
});
$("steps").append($("uiLanguage"));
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
 $("briefProject").dataset.saved=String(!welcome);
 $("briefProject").textContent=welcome?"New project":project.name;
 $("briefHint").classList.remove("warn");
 $("briefHint").textContent=welcome?"Choose where to save your project next. The filename becomes the project name.":"Your brief and notes are stored locally for this file.";
 $("continueBrief").textContent=welcome?"Save & continue →":"Continue to References →";
 $("emptyBrief").disabled=welcome;
 for(const id of ["projectTitle","titleLabel"])$(id).hidden=!welcome;
}
function referenceState(){
 const count=$("photos").querySelectorAll('input[type="checkbox"]').length;
 const videos=$("photos").querySelectorAll("button").length;
 const selected=attached.size;
 $("refCount").textContent=[
   count?selected+" of "+count+" photos included. Check up to 6. Click an image to edit.":"",
   videos?"Open Review video and add the instructions to Notes. Videos are not included automatically.":"",
   !count&&!videos?"Optional. Scan a QR code to add references, or continue with just your brief.":""
 ].filter(Boolean).join(" ");
 $("analysisHint").textContent=flow.questions?
   "Check the summary and answer each question. You can type a value or choose an option.":
   "Analyze sends your brief, notes and "+selected+" selected photo"+(selected===1?"":"s")+" to Codex. You’ll review the questions before a model is created.";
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
 const qs=flow.questions;
 const unchecked=flow.details?.length&&!flow.confirmed;
 const left=qs?.filter(q=>!q.answer?.trim()).length;
 $("questionCount").textContent=!qs?"":left?left+" of "+qs.length+" still to answer":unchecked?"Check the details before generating":"Ready to generate · No open questions";
 $("checkSummary").textContent=[flow.note||"No review yet.",...(flow.details||[]).map(d=>d.label+" · "+d.value+" · "+Locale.translate(kinds[d.kind])),...(qs||[]).map(q=>q.label+" · "+(q.answer||"Open"))].join("\n");
}
function printState(){
 const exported=!$("slicer").hidden;
 const count=parts.length?parts.filter(p=>p.checked).length:1;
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
$("openExisting").onclick=()=>$("open").click();
$("printParts").addEventListener("change",printState);
new MutationObserver(printState).observe($("slicer"),{attributes:true,attributeFilter:["hidden"]});
new MutationObserver(referenceState).observe($("photos"),{childList:true,subtree:true});
new MutationObserver(()=>{if(project)stepState()}).observe($("submitTurn"),{attributes:true,attributeFilter:["disabled"]});

function persistFlow(){
 clearTimeout(flowSaveTimer);
 if(welcome||!project)return writes;
 const data=JSON.parse(JSON.stringify({...flow,brief:$("briefInput").value,notes:$("refNotes").value,
   material:$("material").value,layer:$("layer").value,photos:[...attached]}));
 writes=writes.then(()=>api("lab-flow",{data})).catch(e=>msg("Could not save project notes · "+e.message));
 return writes;
}
function later(){clearTimeout(flowSaveTimer);flowSaveTimer=setTimeout(persistFlow,280);}
function reviewData(){return {brief:$("briefInput").value.trim(),notes:$("refNotes").value.trim(),photos:[...attached]};}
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

 if(i===1)$("photoSlot").append($("photos"));else $("composer").before($("photos"));
 if(i===3){
   $("printParts").append($("parts"));$("launchSlot").append($("slicer"));
   $("printStats").textContent=$("analysis").textContent;
 }else{
   $("params").before($("parts"));$("dims").before($("slicer"));
 }
 if(i!==2){$("tools").hidden=$("source").hidden=true;pickMode=false;pointButtons();}
 renderQuestions();briefState();printState();
 $("refTitle").textContent="References · "+project.name;
 $("guide").textContent="Edit dimensions locally in Parameters. For a design change, describe it below and send it to Codex. Check the result before Final Form.";
 requestAnimationFrame(draw);
}
new MutationObserver(()=>{$("printStats").textContent=$("analysis").textContent;}).observe($("analysis"),{childList:true});
function renderProjects(){
 const list=$("projectList"),scroll=list.scrollTop;
 list.replaceChildren();
 const items=[...(project?.projects||[])].sort((a,b)=>(b.edited||0)-(a.edited||0));
 $("noProjects").hidden=!!items.length;
 const format=new Intl.DateTimeFormat(Locale.language==="sv"?"sv-SE":"en-GB",{dateStyle:"medium",timeStyle:"short"});
 for(const item of items){
   const b=add(list,"button");b.title=item.id;
   if(item.id===project.id)b.setAttribute("aria-current","true");
   const icon=add(b,"span","◇");
   if(item.image?.startsWith("data:image/jpeg;base64,")){
     const img=new Image();img.alt="";img.loading="lazy";
     img.onerror=()=>icon.textContent="◇";img.src=item.image;icon.replaceChildren(img);
   }
   const details=add(b,"div");
   add(details,"strong",item.name);
   if(item.edited){
     const time=add(details,"time",format.format(item.edited));
     time.dateTime=new Date(item.edited).toISOString();
     time.title=(Locale.language==="sv"?"Senast ändrad":"Last edited")+" · "+time.textContent;
   }
   b.onclick=()=>fileAction(()=>load("recent",{id:item.id}));
 }
 list.scrollTop=scroll;
}
new MutationObserver(renderProjects).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
async function openFlow(route){
 welcome=!!project.welcome;
 flow=welcome?{}:await api("lab-flow");
 customTitle=false;
 $("projectTitle").value="";
 renderProjects();
 $("briefInput").value=welcome?"":flow.brief||"";
 $("refNotes").value=flow.notes||"";$("reviewStatus").textContent="";
 $("material").value=flow.material||"PLA";$("layer").value=flow.layer||"0.20 mm";
 $("slicer").hidden=true;
 for(const id of flow.photos||[]){attached.add(id);if($(id)){$(id).checked=true;$(id).parentElement.classList.add("included");}}
 if((project.code===blankSource||route==="recent")&&labRows.length&&!project.resume)activate(labRows.length);
 setStage(welcome?0:project.code===blankSource?(flow.brief?1:0):2);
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
 if(!data.brief&&!data.notes&&!data.photos.length)return $("reviewStatus").textContent="Add a brief, notes or a checked photo first.";
 beginModelWait("Reviewing references…");
 reviewing=true;stepState();$("open").disabled=$("newProject").disabled=true;
 $("reviewStatus").textContent="Reviewing references…";
 try{
   const priorEdits=flow.details?.filter(d=>d.edited)||flow.priorEdits;
   const result=await api("lab-analyze",{...data,priorEdits});
   if(JSON.stringify(data)!==JSON.stringify(reviewData()))throw Error("References changed. Analyze again.");
   const old=flow.questions||flow.previous||[];
   for(const q of result.questions)q.answer=old.find(x=>x.label===q.label)?.answer||"";
   flow.details=result.details||[];flow.confirmed=false;
   for(const d of flow.details)if(priorEdits?.some(x=>x.label===d.label&&x.value===d.value&&x.kind===d.kind))d.edited=true;
   delete flow.priorEdits;
   flow.note=result.note;flow.questions=result.questions;delete flow.previous;
   renderQuestions();await persistFlow();$("reviewStatus").textContent="";$("reviewTitle").scrollIntoView({block:"nearest"});
 }catch(e){$("reviewStatus").textContent=e.message;}
 finally{endModelWait();reviewing=false;stepState();$("open").disabled=$("newProject").disabled=false;}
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
 $("connection").textContent="";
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
load("init").catch(e=>{$("startup").close();msg(e.message);});
