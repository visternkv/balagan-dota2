'use strict';
// Multi-scale template matching. Search on an 8-pixel pyramid, then
// recheck promising locations at 24 pixels before merging duplicates.
function matchIcons(source,templates) {
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 function draw(img,w,h){
   canvas.width=w; canvas.height=h;
   ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,w,h);
   return ctx.getImageData(0,0,w,h).data;
 }
 const original=document.createElement('canvas');
 original.width=source.width;original.height=source.height;
 original.getContext('2d',{willReadFrequently:true}).drawImage(source,0,0);source=original;
 const sourceData=original.getContext('2d').getImageData(0,0,source.width,source.height).data;
 const layers=[];
 const hits=[];
 for(const square of [true,false]){
  const a=square?1:88/64;
  const W=square?8:11;
  const probes=[[3,4],[5,2],[2,2],[5,5],[2,5],[4,3],[4,6],[1,4],[6,4],[4,1],[3,2],[2,3],[4,5],[5,3],[3,5],[5,4]].map(([x,y])=>[Math.round((x+.5)*a-.5),y]);
  const pool=templates.filter(t=>t.square===square).map(t=>{
    const d=draw(t.img,W,8);
    const sm=new Int32Array(48);let peak=0,pi=0;
    for(let j=0;j<16;j++){
      const [x,y]=probes[j],k=(y*W+x)*4,v=d[k]+d[k+1]+d[k+2];
      sm[3*j]=d[k];sm[3*j+1]=d[k+1];sm[3*j+2]=d[k+2];
      if(v>peak){peak=v;pi=j}
    }
    return {n:t.n,sm,pi,peak,lg:draw(t.img,W*3,24),queue:[],cutoff:0}
  });
  if(!pool.length)continue;
  const short=Math.min(source.width,source.height);
  const end=short*.195;
  let index=0;
  for(let size=Math.max(18,short*.026);size<end;size*=1.138){
    const ratio=8/size,w=Math.round(source.width*ratio),h=Math.round(source.height*ratio);
    const pixels=layers[index]||=draw(source,w,h);index++;
    const coords=probes.map(([x,y])=>4*(y*w+x));
    // The bottom HUD is not an offer. A tight crop can also be imported.
    const crop=source.width/source.height>1.3&&short>=480;
    const x0=crop?Math.floor(w*.08):0,y0=crop?Math.floor(h*.085):0;
    const x1=w-x0-W,y1=(crop?Math.floor(h*.827):h)-8;
    // Compare only textured patches. Index by a three-channel mean to
    // avoid iterating every template at every screen position.
    const buckets=Array.from({length:512},()=>[]);
    for(const t of pool){
      let r=0,g=0,b=0;
      for(let k=0;k<48;k+=3){r+=t.sm[k];g+=t.sm[k+1];b+=t.sm[k+2]}
      const rr=r>>9,gg=g>>9,bb=b>>9;
      for(let i=Math.max(0,rr-1);i<=Math.min(7,rr+1);i++)
       for(let j=Math.max(0,gg-1);j<=Math.min(7,gg+1);j++)
        for(let k=Math.max(0,bb-1);k<=Math.min(7,bb+1);k++)buckets[(i<<6)+(j<<3)+k].push(t);
      t.cutoff=t.queue.length>=6?t.queue[5].cost:16*3*43*43;
    }
    for(let y=y0;y<=y1;y++)for(let x=x0,base=(x0+y*w)*4;x<=x1;x++,base+=4){
      let sumR=0,sumG=0,sumB=0,light=0,dark=765;
      for(let i=0;i<16;i++){
        const j=base+coords[i],r=pixels[j],g=pixels[j+1],b=pixels[j+2];
        const v=r+g+b;
        light=Math.max(light,v);dark=Math.min(dark,v);
        sumR+=r;sumG+=g;sumB+=b
      }
      if(light-dark<97 || light<150)continue;
      const candidates=buckets[((sumR>>9)<<6)+((sumG>>9)<<3)+(sumB>>9)];
      for(let z=0;z<candidates.length;z++){
        const t=candidates[z],colors=t.sm;
        if(light+136<t.peak)continue;
        const ax=base+coords[t.pi],ai=t.pi*3;
        const dr=pixels[ax]-colors[ai],dg=pixels[ax+1]-colors[ai+1],db=pixels[ax+2]-colors[ai+2];
        if(dr*dr+dg*dg+db*db>19600)continue;
        let cost=0;
        for(let i=0;i<16;i++){
          const j=base+coords[i],c=3*i;
          const r=pixels[j]-colors[c],g=pixels[j+1]-colors[c+1],b=pixels[j+2]-colors[c+2];
          cost+=r*r+g*g+b*b;
          if(cost>=t.cutoff)break;
        }
        if(cost>=t.cutoff)continue;
        t.queue.push({cost,x:(x+W*.5)*source.width/w,y:(y+4)*source.height/h,size});
        if(t.queue.length>6){t.queue.sort((a,b)=>a.cost-b.cost);t.queue.length=6;t.cutoff=t.queue[5].cost}
      }
    }
  }
  const fw=W*3;
  function refine(q,t,dx,dy,scale,step){
   const size=q.size*scale, x=q.x+dx*size*a, y=q.y+dy*size;
   const stride=source.width, inc=size/24;
   let err=0,aa=0,bb=0,ab=0,count=0,m=0,n=0;
   for(let row=3;row<21;row+=step){
     const cy=Math.floor(y+(row-11.5)*inc);
     for(let col=3;col<fw-3;col+=step){
       if(square&&(col-11.5)**2+(row-11.5)**2>87)continue;
       const cx=Math.floor(x+(col+.5-fw/2)*inc);
       const pixel=4*(cy*stride+cx), p=4*(row*fw+col);
       for(let c=0;c<3;c++){
         const u=sourceData[pixel+c],v=t.lg[p+c];
         err+=(u-v)**2;aa+=u*u;bb+=v*v;ab+=u*v;m+=u;n+=v;count++;
       }
     }
   }
   const corr=(ab-m*n/count)/Math.sqrt(Math.max(1,(aa-m*m/count)*(bb-n*n/count)));
   const rms=Math.sqrt(err/count);
   return {x,y,size,fit:corr-rms*.0035,rms,corr,n:t.n,square};
  }
  for(const t of pool){
    let best=null;
    for(const q of t.queue.sort((a,b)=>a.cost-b.cost).slice(0,4)){
     const approx=refine(q,t,0,0,1,2);
     if(approx.corr<.4||approx.rms>75)continue;
     let coarse=approx;
     for(const dy of [-.045,0,.045])for(const dx of [-.045,0,.045])for(const scale of [1,.94,1.06]){
       const v=refine(q,t,dx,dy,scale,2);
       if(v.fit>coarse.fit)coarse=v;
     }
     if(coarse.fit<.55)continue;
     let v=refine(coarse,t,0,0,1,1);
     if(v.fit<.84&&v.fit>.58){
       for(const dx of [-.02,0,.02])for(const dy of [-.02,0,.02]){
         const cand=refine(coarse,t,dx,dy,1,1);if(cand.fit>v.fit)v=cand
       }
     }
     if(v.fit>.743&&v.corr>.83&&v.rms<37&&(!best||v.fit>best.fit))best=v;
    }
    if(best)hits.push(best);
  }
 }
 const distinct=[];
 for(const hit of hits.sort((a,b)=>b.fit-a.fit)){
  if(!distinct.some(o=>Math.hypot(o.x-hit.x,o.y-hit.y)<Math.max(o.size,hit.size)*.72))distinct.push(hit);
 }
 return distinct;
}
const imageCache=new Map();
async function loadPic(url){
 if(!imageCache.has(url))imageCache.set(url,new Promise((resolve,reject)=>{
   const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Ошибка чтения изображения'));img.src=url;
 }));
 return imageCache.get(url);
}
async function detect(url,rank){
 const source=await loadPic(url);
 imageCache.delete(url);
 const pool=await Promise.all(Object.keys(rank).map(async n=>{
   const it=DB.items[n];
   const img=await loadPic(iconSrc(it.i));
   return {n,img,square:!!it.s}
 }));
 const hits=matchIcons(source,pool);
 // Prefer the product row to the first recipe row on a manual shop scan.
 const scales=[source.height/1152];
 if(source.width/source.height>1.785&&source.width/source.height<1.93)scales.push(source.width/2048);
 for(const f of scales){
  for(const [sq,center,spacing,y,count] of [[true,1195,338,382,3],[false,1022.25,322.5,226.5,4],[false,861,322.5,226.5,4],[false,861,241.875,226.5,4]]){
   const row=Array.from({length:count},(_,i)=>hits.find(hit=>hit.square===sq&&
      Math.abs(hit.y-y*f)<11*f&&Math.abs(hit.x-source.width/2-(center-1024+(i-(count-1)/2)*spacing)*f)<11*f)).filter(Boolean);
   if(row.length>=2)return row;
  }
 }
 return hits;
}
