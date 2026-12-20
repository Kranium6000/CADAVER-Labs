"use strict";
const blankSource="// CADAVER LABS blank project";
let stageIndex=2,flow={},welcome=false,reviewing=false,flowSaveTimer,writes=Promise.resolve();
const phaseButtons=["Brief","References","Design","Final Form"].map((name,i)=>{
 const b=add($("steps"),"button");add(b,"b","0"+(i+1));b.append(name);
 b.onclick=()=>i===1&&stageIndex===0?$("continueBrief").click():setStage(i);
 return b;
});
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
function contextData(){return {...reviewData(),summary:flow.note,answers:flow.questions?.map(q=>({question:q.label,answer:q.answer}))};}
function dirtyReview(){
 if(flow.questions){delete flow.questions;delete flow.note;renderQuestions();}
 later();
}
for(const id of ["briefInput","refNotes"])$(id).oninput=dirtyReview;
$("photos").addEventListener("change",dirtyReview);
$("material").onchange=$("layer").onchange=later;
function renderQuestions(){
 const root=$("questions");root.replaceChildren();
 $("generate").hidden=!flow.questions;
 $("analyze").textContent=flow.questions?"Analyze again":"Analyze references →";
 $("generate").textContent=project.code===blankSource?"Generate first draft →":"Revise design →";
 $("checkSummary").textContent=flow.note||"No review yet.";
 if(!flow.questions)return;
 add(root,"p",flow.note);
 for(const q of flow.questions){
   $("checkSummary").textContent+="\n"+q.label+" · "+(q.answer||"Open");
   const row=add(root,"fieldset");add(row,"legend",q.label);
   const answer=document.createElement("input");answer.value=q.answer||"";answer.placeholder="Your answer";
   answer.maxLength=500;answer.oninput=()=>{q.answer=answer.value;later();};
   for(const choice of [...q.options,"Let AI decide"]){
     add(row,"button",choice).onclick=()=>{answer.value=choice;answer.oninput();answer.focus();};
   }
   row.append(answer);
 }
 add(root,"p","Generate shares your answers, references, current code and parameters with Codex.");
}
function setStage(i){
 if(pendingTurn||reviewing)return;
 if(welcome&&i>0)return msg("Start a project or open a SCAD file.");
 if(i>=2&&project.code===blankSource)return msg("Generate a first draft in References.");
 if(i===3&&(difference||busy||$("code").value!==project.code.replace(/\r\n?/g,"\n")))return msg("Finish preview and apply code changes before Final Form.");
 stageIndex=i;
 phaseButtons.forEach((b,j)=>b.classList.toggle("active",i===j));
 const c=document.body.classList;
 c.toggle("intake",i<2);c.toggle("final",i===3);c.remove("params","focus");
 $("workflow").hidden=i>=2;$("start").hidden=i!==0;$("refs").hidden=i!==1;
 $("sample").hidden=!welcome;$("approve").hidden=i!==2;
 $("finishPanel").hidden=i!==3;$("description").textContent=$("briefInput").value;
 $("workflow").scrollTop=0;
 $(i===1?"accountSlot":"accountHome").append($("accountBar"));
 if(i===1)$("photoSlot").append($("photos"));else $("composer").before($("photos"));
 if(i===3){
   $("printParts").append($("parts"));$("launchSlot").append($("slicer"));
   $("printStats").textContent=$("analysis").textContent;
 }else{
   $("params").before($("parts"));$("dims").before($("slicer"));
 }
 if(i!==2){$("tools").hidden=$("source").hidden=true;pickMode=false;pointButtons();}
 renderQuestions();
 requestAnimationFrame(draw);
}
new MutationObserver(()=>{$("printStats").textContent=$("analysis").textContent;}).observe($("analysis"),{childList:true});
async function openFlow(route){
 flow=await api("lab-flow");
 welcome=route==="init"&&!!project.welcome&&!project.resume&&!window.labStarted;window.labStarted=true;
 $("briefInput").value=welcome?"":flow.brief||"";
 $("refNotes").value=flow.notes||"";$("reviewStatus").textContent="";
 $("material").value=flow.material||"PLA";$("layer").value=flow.layer||"0.20 mm";
 $("slicer").hidden=true;
 for(const id of flow.photos||[]){attached.add(id);if($(id))$(id).checked=true;}
 if(project.code===blankSource&&labRows.length)activate(labRows.length);
 setStage(welcome?0:project.code===blankSource?(flow.brief?1:0):2);
}
$("sample").onclick=()=>{welcome=false;$("briefInput").value=flow.brief||"";setStage(2);};
$("newProject").onclick=()=>fileAction(()=>load("new"));
$("continueBrief").onclick=async()=>{
 const brief=$("briefInput").value.trim();
 if(!brief)return $("briefInput").focus();
 if(welcome){
   await fileAction(()=>load("new"));
   if(welcome)return;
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
 reviewing=true;$("open").disabled=$("newProject").disabled=true;
 $("reviewStatus").textContent="Reviewing references…";
 try{
   const result=await api("lab-analyze",data);
   if(JSON.stringify(data)!==JSON.stringify(reviewData()))throw Error("References changed. Analyze again.");
   flow.note=result.note;flow.questions=result.questions;
   renderQuestions();await persistFlow();$("reviewStatus").textContent="";
 }catch(e){$("reviewStatus").textContent=e.message;}
 finally{reviewing=false;$("open").disabled=$("newProject").disabled=false;}
};
$("generate").onclick=async()=>{
 if(project.code!==blankSource&&$("code").value!==project.code.replace(/\r\n?/g,"\n"))return $("reviewStatus").textContent="Apply your code changes in Design first.";
 if(reviewing||pendingTurn||busy)return msg("Wait for the current operation.");
 const missing=flow.questions.findIndex(q=>!q.answer?.trim());
 if(missing>=0){$("questions").querySelectorAll("input")[missing].focus();return;}
 await persistFlow();
 $("reviewStatus").textContent="Generating model…";
 const n=labRows.length;
 await requestRevision(false,true);
 if(labRows.length>n){
   $("reviewStatus").textContent="";setStage(2);persistFlow();
 }else $("reviewStatus").textContent=$("connection").textContent;
};
$("layout").onclick=()=>document.body.classList.add("params");
$("backChat").onclick=()=>document.body.classList.remove("params");
$("hidePanel").onclick=$("chatToggle").onclick=()=>document.body.classList.toggle("focus");
window.addEventListener("keydown",e=>{
 if(e.key==="Tab"&&!e.shiftKey&&!e.ctrlKey&&!e.altKey&&stageIndex===2&&!document.querySelector("dialog[open]")&&
 (e.target===document.body||e.target===canvas||e.target===$("chatToggle"))){
 e.preventDefault();$("chatToggle").click();}
});
$("resizePanel").onpointerdown=e=>e.target.setPointerCapture(e.pointerId);
$("resizePanel").onpointermove=e=>{
 if(e.target.hasPointerCapture(e.pointerId))document.body.style.setProperty("--panel",innerWidth-e.clientX+"px");
};
load("init").catch(e=>msg(e.message));
