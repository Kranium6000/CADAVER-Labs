// Local image quality + diversity ranking. No network, recognition, or inferred camera pose.
const CaptureViews=(()=>{
 const clamp=x=>Math.min(1,Math.max(0,x));
 function describe({data,width:w,height:h}){
   const lum=new Float32Array(w*h),chromA=new Float32Array(w*h),chromB=new Float32Array(w*h);
   let exposure=0,avg=0,weight=0;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const i=y*w+x,j=i*4, r=data[j]/255,g=data[j+1]/255,b=data[j+2]/255;
     lum[i]=.2126*r+.7152*g+.0722*b;chromA[i]=r-g;chromB[i]=b-g;
     const a=1+2*(1-Math.abs(x/w-.5)*2)*(1-Math.abs(y/h-.5)*2);
     exposure+=a*(lum[i]<.035||lum[i]>.975);avg+=a*lum[i];weight+=a;
   }
   avg/=weight;exposure/=weight;
   const tiles=6,vector=new Float32Array(tiles*tiles*5),counts=new Float32Array(tiles*tiles);
   let energy=0,lap=0,total=0;
   for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
     const i=y*w+x,l=lum[i],gx=Math.abs(lum[i+1]-lum[i-1]),gy=Math.abs(lum[i+w]-lum[i-w]);
     const edge=gx+gy,sharp=Math.abs(4*l-lum[i-1]-lum[i+1]-lum[i-w]-lum[i+w]);
     const a=1+3*(1-Math.abs(x/w-.5)*2)*(1-Math.abs(y/h-.5)*2);
     energy+=a*edge;lap+=a*Math.min(.6,sharp);total+=a;
     const j=Math.min(tiles-1,Math.floor(y/h*tiles))*tiles+Math.min(tiles-1,Math.floor(x/w*tiles));
     counts[j]++;vector[j*5]+=(l-avg)*.85;vector[j*5+1]+=chromA[i]*.7;vector[j*5+2]+=chromB[i]*.7;
     vector[j*5+3]+=Math.min(.5,gx)*1.5;vector[j*5+4]+=Math.min(.5,gy)*1.5;
   }
   for(let j=0;j<counts.length;j++)for(let k=0;k<5;k++)vector[j*5+k]/=Math.max(1,counts[j]);
   const detail=energy/Math.max(1,total),focus=lap/Math.max(.0001,energy);
   // Edge concentration + usable contrast, softly penalize clipping (never discard a unique view).
   const quality=clamp(Math.sqrt(detail)*1.75)*clamp(focus*.95)*(.35+.65*(1-exposure))*clamp(1.3-Math.abs(avg-.5));
   return {quality,vector};
 }
 function from(source){
   const canvas=document.createElement("canvas");canvas.width=canvas.height=96;
   const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(source,0,0,96,96);
   return describe(ctx.getImageData(0,0,96,96));
 }
 function distance(a,b){
   if(!a?.vector||!b?.vector)return 0;
   let sum=0,w=0;
   for(let i=0;i<a.vector.length;i++){
     const tile=Math.floor(i/5),x=tile%6,y=Math.floor(tile/6);
     const weight=1+(x>=1&&x<=4&&y>=1&&y<=4?1.4:0);
     sum+=weight*(a.vector[i]-b.vector[i])**2;w+=weight;
   }
   return Math.sqrt(sum/w);
 }
 function pick(rows,limit=18,force=false){
   if(!rows.length||limit<=0)return [];
   limit=Math.min(limit,rows.length);
   const times=rows.map((r,i)=>Number.isFinite(r.time)?r.time:i),span=Math.max(.15,Math.max(...times)-Math.min(...times));
   const q=rows.map(r=>r.feature?.quality||0),max=Math.max(.001,...q),norm=q.map(x=>Math.sqrt(x/max));
   const chosen=[],remain=new Set(rows.map((_,i)=>i));
   // Update each minimum once per new selection.
   const nearest=new Float64Array(rows.length).fill(Infinity);
   const gap=new Float64Array(rows.length).fill(Infinity);
   // Anchor on a clean frame, then favour genuinely different views over adjacent frames.
   for(let j=0;j<limit;j++){
     let best=-1,score=-Infinity;
     for(const i of remain){
       if(j){
         const k=chosen[j-1];
         nearest[i]=Math.min(nearest[i],distance(rows[i].feature,rows[k].feature));
         gap[i]=Math.min(gap[i],Math.abs(times[i]-times[k])/span);
       }
       const visual=j?nearest[i]:0,temporal=j?gap[i]:0;
       // A high-ranked duplicate must not hide a distinct, lower-ranked view.
       if(!force&&j>=4&&visual<.022)continue;
       const rank=chosen.length?(Math.min(1,visual*8)*(.45+.55*norm[i])+.22*norm[i]+.23*Math.sqrt(temporal)):norm[i];
       if(rank>score){best=i;score=rank;}
     }
     if(best<0)break;
     chosen.push(best);remain.delete(best);
   }
   return chosen.sort((a,b)=>a-b);
 }
 function encode(source,size,quality){
   const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
   const k=Math.min(1,size/Math.max(w,h)),canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(w*k));canvas.height=Math.max(1,Math.round(h*k));
   canvas.getContext("2d").drawImage(source,0,0,canvas.width,canvas.height);
   return canvas.toDataURL("image/jpeg",quality);
 }
 function pool(){
   let rows=[];
   return {
     add(source,time){
       const feature=from(source);
       const previous=rows[rows.length-1];
       if(previous&&time-previous.time<.9&&distance(feature,previous.feature)<.008&&feature.quality<=previous.feature.quality*1.12)return;
       let image=encode(source,1280,.82);
       if(image.length>260000)image=encode(source,1024,.75);
       if(image.length>260000)image=encode(source,800,.66);
       if(image.length>260000)image=encode(source,640,.60);
       rows.push({feature,time:+time.toFixed(2),image,thumb:encode(source,180,.76)});
       // Bound memory during long recordings; keep diverse views and alternatives.
       if(rows.length>64)rows=pick(rows,48,true).map(i=>rows[i]);
     },
     finish(){
       if(rows.length>48)rows=pick(rows,48,true).map(i=>rows[i]);
       const recommended=new Set(pick(rows,18));
       return rows.map(({feature,...r},i)=>({...r,recommended:recommended.has(i)}));
     }
   };
 }
 async function recommendFrames(frames){
   const explicit=frames.flatMap((f,i)=>f.recommended===true?[i]:[]);
   if(explicit.length&&explicit.length<=24)return explicit;
   const rows=await Promise.all(frames.map(async f=>{
     try{const img=new Image();img.src=f.thumb||f.image;await img.decode();return {time:f.time,feature:from(img)};}
     catch{return {time:f.time,feature:null};}
   }));
   return pick(rows,18);
 }
 return {describe,distance,pick,pool,recommendFrames};
})();
if(typeof module!=="undefined")module.exports=CaptureViews;

