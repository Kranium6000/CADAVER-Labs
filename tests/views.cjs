const assert=require("node:assert/strict"),V=require("../ui/views.js");
function image(face,blur=false){
  const w=96,h=96,data=new Uint8ClampedArray(w*h*4);
  function color(x,y){
    // Six distinguishable views of an ordinary coloured storage block,
    // a dark background, and visual details placed at different positions.
    if(x<18||x>=78||y<18||y>=78)return 37;
    const px=25+(face%3)*16,py=28+Math.floor(face/3)*28;
    if(x>px&&x<px+12&&y>py&&y<py+15)return 46;
    return 125+face*16+((x%11===0||y%17===0)?-30:0);
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let l=color(x,y);
    if(blur){
      l=0;for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++)l+=color(x+i,y+j)/81;
    }
    const i=4*(y*w+x);data[i]=l;data[i+1]=Math.min(255,l+(face%2)*18);data[i+2]=Math.max(0,l-12);data[i+3]=255;
  }
  return V.describe({data,width:w,height:h});
}
const features=Array.from({length:6},(_,f)=>image(f));
assert(features.every(f=>f.quality>0));
for(let f=0;f<6;f++)assert(features[f].quality>image(f,true).quality,"Sharp view must outscore blurred view");
const rows=Array.from({length:6},(_,f)=>[0,1,2,3].map((j)=>({time:f*4+j,face:f,feature:j===1||j===2?features[f]:image(f,true),sharp:j===1||j===2}))).flat();
const selected=V.pick(rows,18);
assert.equal(new Set(selected.map(i=>rows[i].face)).size,6,"All six distinct views must be represented");
for(let f=0;f<6;f++)assert(selected.some(i=>rows[i].face===f&&rows[i].sharp),"Each distinct view should have a sharp representative");
assert(selected.length<=18);
const staticRows=Array.from({length:100},(_,i)=>({time:i,feature:features[0]}));
assert.equal(V.pick(staticRows,18).length,4,"Nearly identical frames must not fill the selection");
const retained=V.pick(rows,12,true);assert.equal(retained.length,12);assert.equal(new Set(retained.map(i=>rows[i].face)).size,6);
assert.deepEqual(V.pick([],18),[]);
console.log("Smart capture: six distinct views, sharpness preference, duplicate suppression and bounded selection verified.");

const repeated=staticRows.map(r=>({...r}));
const distinct={time:1,feature:{quality:.001,vector:Float32Array.from(features[0].vector,v=>v+.028)}};
repeated.splice(1,0,distinct);
assert(V.pick(repeated).includes(1),"A distant duplicate cannot end selection before a distinct detail");
