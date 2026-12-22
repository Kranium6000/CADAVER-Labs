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
   // Locate a compact subject against the median border colour.
   const border=[];
   for(let x=0;x<w;x++)border.push(lum[x],lum[(h-1)*w+x]);
   for(let y=1;y<h-1;y++)border.push(lum[y*w],lum[y*w+w-1]);
   border.sort((a,b)=>a-b);
   const bg=border[border.length>>1],spread=border[border.length*3>>2]-border[border.length>>2];
   const mass=new Uint16Array(36);
   let count=0,x0=w,y0=h,x1=0,y1=0;
   for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
     if(Math.abs(lum[y*w+x]-bg)<Math.max(.09,spread*1.6))continue;
     mass[Math.floor(y*6/h)*6+Math.floor(x*6/w)]++;
     count++;x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
   }
   let subject=null;
   if(spread<.15&&count>w*h*.035&&count<w*h*.58&&x0>2&&y0>2&&x1<w-3&&y1<h-3){
     subject=[Math.max(0,x0/w-.08),Math.max(0,y0/h-.08),Math.min(1,(x1+1)/w+.08),Math.min(1,(y1+1)/h+.08)];
   }
   // Possible LCD: several aligned rows of repeated dark strokes on a pale strip.
   // This is a ranking hint, never a numeric reading.
   let panel=null,best=0;
   for(let y=2;y<h-8;y+=2)for(let x=2;x<w-25;x+=3){
     let hits=0,strength=0;
     for(let j=0;j<7;j++){
       let strokes=0,light=0;
       for(let i=0;i<24;i++){
         const k=(y+j)*w+x+i,d=lum[k]-lum[k+1];
         if(d>.22){strokes++;strength+=d}
         if(lum[k]>.46)light++;
       }
       if(strokes>=3&&strokes<=7&&light>=12)hits++;
     }
     if(hits>=5&&strength>best){
       best=strength; panel=[Math.max(0,(x-13)/w),Math.max(0,(y-12)/h),Math.min(1,(x+38)/w),Math.min(1,(y+19)/h)];
     }
   }
   return {quality,vector,subject,panel,mass:subject?mass:null};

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
     const focus=a.mass&&b.mass&&!a.mass[tile]&&!b.mass[tile] ? .25 : 1;
     const weight=focus*(1+(x>=1&&x<=4&&y>=1&&y<=4?1.4:0));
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
       const boost=rows[i].feature?.panel?.length ? .14*norm[i] : 0;
       const rank=boost+(chosen.length?(Math.min(1,visual*8)*(.45+.55*norm[i])+.22*norm[i]+.23*Math.sqrt(temporal)):norm[i]);
       if(rank>score){best=i;score=rank;}
     }
     if(best<0)break;
     chosen.push(best);remain.delete(best);
   }
   return chosen.sort((a,b)=>a-b);
 }
 function encode(source,size,quality,box=[0,0,1,1]){
   const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
   const sw=(box[2]-box[0])*w,sh=(box[3]-box[1])*h;
   const k=Math.min(1,size/Math.max(sw,sh)),canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(sw*k));canvas.height=Math.max(1,Math.round(sh*k));
   canvas.getContext("2d").drawImage(source,w*box[0],h*box[1],sw,sh,0,0,canvas.width,canvas.height);
   return canvas.toDataURL("image/jpeg",quality);
 }
 function interval(change){return change > .035 ? .2 : change > .012 ? .36 : .75}
 function pool(){
   let rows=[],last=null;
   return {
     add(source,time){
       const feature=from(source);
       const previous=rows[rows.length-1];
       const delay=interval(last?distance(feature,last):1);last=feature;
       if(previous&&time-previous.time<.9&&distance(feature,previous.feature)<.008&&feature.quality<=previous.feature.quality*1.12&&!feature.panel)return delay;
       let image=encode(source,1280,.82);
       if(image.length>260000)image=encode(source,1024,.75);
       if(image.length>260000)image=encode(source,800,.66);
       if(image.length>260000)image=encode(source,640,.60);
       const box=feature.panel||feature.subject;
       let detail=null;
       if(box&&(box[2]-box[0])*(box[3]-box[1])<.77){
         const jpeg=encode(source,1050,.86,box);
         if(jpeg.length<=240000)detail={image:jpeg,thumb:encode(source,180,.78,box),crop:true};
       }
       rows.push({feature,detail,displayHint:!!feature.panel,time:+time.toFixed(2),image,thumb:encode(source,180,.76)});
       // Bound memory during long recordings; keep diverse views and alternatives.
       if(rows.length>64)rows=pick(rows,48,true).map(i=>rows[i]);
       return delay;
     },
     finish(){
       const limit=rows.some(r=>r.detail)?45:48;
       if(rows.length>limit)rows=pick(rows,limit,true).map(i=>rows[i]);
       const selected=pick(rows,18);
       const details=selected.filter(i=>rows[i].detail).sort((a,b)=>
         Number(rows[b].displayHint)-Number(rows[a].displayHint)||rows[b].feature.quality-rows[a].feature.quality);
       const closeups=[];
       for(const i of details){
         if(closeups.length===3)break;
         if(closeups.every(k=>distance(rows[k].feature,rows[i].feature)>.022))closeups.push(i);
       }
       const recommended=new Set(pick(rows,18-closeups.length));
       return rows.flatMap(({feature,detail,...r},i)=>{
         const result=[{...r,recommended:recommended.has(i)}];
         if(detail&&closeups.includes(i)&&recommended.has(i))result.push({...detail,time:r.time,displayHint:r.displayHint,recommended:true});
         return result;
       });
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
 function links(frames,text){
   const links=[];
   for(const line of text.split("\n")){
     const m=line.match(/^\[(\d+(?:[.,]\d+)?)s\]\s*(.+)/);
     if(!m||!frames.length)continue;
     const time=Number(m[1].replace(",","."));
     if(!Number.isFinite(time)||time>300)continue;
     let index=-1,score=Infinity;
     frames.forEach((f,i)=>{
       const delta=Math.abs(f.time-time);
       const rank=delta-(f.displayHint ? .6 : 0)-(f.crop ? .1 : 0);
       if(delta<=2.5&&rank<score){score=rank;index=i}
     });
     links.push({time,index});
   }
   return links;
 }
 return {describe,distance,pick,pool,recommendFrames,interval,links};
})();
if(typeof module!=="undefined")module.exports=CaptureViews;

