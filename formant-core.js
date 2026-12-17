/* Estimate resonances only in periodic frames. No vowel labels or scores. */
(function(root){
'use strict';
const VERSION='burg-poles-3', order=10;
const median=values=>{
 const sorted=values.slice().sort((a,b)=>a-b), m=sorted.length>>1;
 return sorted.length%2?sorted[m]:(sorted[m-1]+sorted[m])/2;
};

// Burg recursion on forward and backward prediction errors.
function resonances(x,rate,order){
 const f=x.slice(), b=x.slice(), a=new Float64Array(order+1);
 a[0]=1;
 for(let m=1;m<=order;m++){
  let numerator=0,denominator=0;
  for(let i=m;i<x.length;i++){
   numerator+=f[i]*b[i-1];denominator+=f[i]**2+b[i-1]**2;
  }
  if(denominator<1e-12)return [];
  const k=-2*numerator/denominator;
  // A near-perfect second-order predictor suggests a single sinusoid.
  if(m===2&&Math.abs(k)>.999) return [];
  if(Math.abs(k)>=.999999)return [];
  const prev=a.slice(0,m);
  for(let i=1;i<m;i++)a[i]+=k*prev[m-i];
  a[m]=k;
  for(let i=x.length-1;i>=m;i--){
   const old=f[i];f[i]+=k*b[i-1];b[i]=b[i-1]+k*old;
  }
 }
 // Aberth iteration solves the LPC denominator for all poles together.
 // Keep weak resonances in frequency order, even when two peaks merge.
 const re=new Float64Array(order),im=new Float64Array(order);
 for(let i=0;i<order;i++){
  const angle=2*Math.PI*(i+.37)/order;
  re[i]=.96*Math.cos(angle); im[i]=.96*Math.sin(angle);
 }
 for(let pass=0;pass<32;pass++){
  let maxStep=0;
  for(let i=0;i<order;i++){
   const x=re[i],y=im[i];
   let u=1,v=0,du=0,dv=0;
   for(let j=1;j<=order;j++){
    const next=du*x-dv*y+u;dv=dv*x+du*y+v;du=next;
    const value=u*x-v*y+a[j];v=v*x+u*y;u=value;
   }
   let sr=0,si=0;
   for(let j=0;j<order;j++)if(j!==i){
    const dx=x-re[j],dy=y-im[j],d=dx*dx+dy*dy;
    if(d<1e-20)return [];
    sr+=dx/d;si-=dy/d;
   }
   du-=u*sr-v*si;dv-=u*si+v*sr;
   const d=du*du+dv*dv;
   if(d<1e-24)return [];
   const dx=(u*du+v*dv)/d,dy=(v*du-u*dv)/d;
   re[i]-=dx;im[i]-=dy;
   maxStep=Math.max(maxStep,dx*dx+dy*dy);
  }
  if(maxStep<1e-16)break;
  if(pass===31)return [];
 }
 const poles=[];
 for(let i=0;i<order;i++){
  const hz=Math.atan2(im[i],re[i])*rate/(2*Math.PI);
  if(hz<50||hz>rate/2-50)continue;
  const width=-Math.log(Math.hypot(re[i],im[i]))*rate/Math.PI;
  poles.push({hz,width});
 }
 poles.sort((a,b)=>a.hz-b.hz);
 // A broad pole cannot simply be skipped: that would renumber later resonances.
 // Resolve only the final displayed band. Removing a lower pole could
 // silently shift F2 or F3 by an entire resonance.
 if(poles[2]?.width>1500&&poles[3]?.width<350&&poles[3].hz-poles[2].hz<150){
  poles[2]=poles[3];
 }
 return poles;
}
function stable(tracks,times,hop){
 // Limit the spread across the entire candidate run, including slow drift.
 let best=null, left=0;
 const queues=tracks.slice(0,2).map(()=>({min:[],max:[]}));
 for(let i=0;i<times.length;i++){
  if(!Number.isFinite(tracks[1][i])){
   left=i+1;for(const q of queues){q.min=[];q.max=[];}continue;
  }
  for(let k=0;k<2;k++){
   const q=queues[k],v=tracks[k];
   for(const [list,sign] of [[q.min,1],[q.max,-1]]){
    while(list.length&&sign*v[list.at(-1)]>=sign*v[i])list.pop();
    list.push(i);
   }
  }
  while(queues.some((q,k)=>tracks[k][q.max[0]]-tracks[k][q.min[0]]>Math.max(k?150:90,tracks[k][q.min[0]]*.12))){
   left++;for(const q of queues)for(const list of [q.min,q.max])if(list[0]<left)list.shift();
  }
  if((i-left+1)*hop>=.06-1e-8&&(!best||i-left>best.last-best.first))best={first:left,last:i};
 }
 if(!best)return null;
 const {first,last}=best;
 const values=tracks.map((track,k)=>{
  const finite=Array.from(track.slice(first,last+1)).filter(Number.isFinite);
  if(finite.length<.8*(last-first+1))return null;
  if(k===2&&Math.max(...finite)-Math.min(...finite)>350)return null;
  return median(finite);
 });
 return {start:times[first],end:times[last]+hop,values};
}
async function analyze(blob,r,progress){
 const target=Math.min(r.info.sampleRate,10000),times=r.pitch.times,hop=r.pitch.parameters.hopSeconds;
 const candidates=new Map();
 const {tracks,states}=await scan(blob,r,target,candidates,p=>progress(Math.round(p*.75)));
 const primary=stable(tracks,times,hop);
 if(candidates.size){
  await scan(blob,r,12000,candidates,p=>progress(75+Math.round(p*.25)),true);
  // A single accidental agreement does not qualify as a reference track.
  for(const [i,pair] of candidates){
   if(!pair.confirmed)continue;
   const near=j=>candidates.get(j)?.confirmed&&Math.abs(candidates.get(j).f2-pair.f2)<150;
   if(!(near(i-1)&&near(i+1)||near(i-2)&&near(i-1)||near(i+1)&&near(i+2)))continue;
   tracks[0][i]=pair.f1;tracks[1][i]=pair.f2;states[i]=4;
  }
 }
 progress(100);
 const segment=primary||stable(tracks,times,hop);
 if(segment){
  const inRange=t=>t>=segment.start&&t<segment.end-1e-8;
  segment.reference=times.some((t,i)=>inRange(t)&&states[i]===4);
  const f0=median(r.pitch.f0.filter((v,i)=>inRange(times[i])&&Number.isFinite(v)));
  // Conservative warning only. Never move a resonance toward a vowel target.
  segment.sparseHarmonics=f0>=220&&segment.values[0]<2.5*f0;
 }
 return {version:VERSION,tracks,states,stable:segment,parameters:{rate:target,order,windowMs:50,preEmphasisHz:50,hop,minimumStableSeconds:.06,referenceRate:12000,referenceOrder:8}};
}
async function scan(blob,r,target,candidates,progress,confirm=false){
 const {info,channel,pitch}=r, rate=info.sampleRate;
 const times=pitch.times,hop=pitch.parameters.hopSeconds;
 const tracks=confirm?null:Array.from({length:3},()=>new Float32Array(times.length).fill(NaN));
 const states=confirm?null:new Uint8Array(times.length);
 const first=Math.round(r.start*rate),last=Math.round(r.end*rate);
 const half=Math.round(.025*target), step=rate/target, radius=Math.ceil(12*step);
 const pre=Math.exp(-2*Math.PI*50/target), window=Float64Array.from({length:2*half},(_,j)=>Math.exp(-12*((j-half)/half)**2));
 // Cache fractional-delay low-pass filters for the sample-rate conversion.
 const kernels=new Map();
 function kernel(phase){
  if(kernels.has(phase))return kernels.get(phase);
  const weights=new Float64Array(2*radius+1),cut=.5/step;
  let sum=0;
  for(let i=-radius;i<=radius;i++){
   const t=i-phase/1024;
   const w=(t===0?2*cut:Math.sin(2*Math.PI*cut*t)/(Math.PI*t))*(.5+.5*Math.cos(Math.PI*t/(radius+1)));
   weights[i+radius]=w;sum+=w;
  }
  for(let i=0;i<weights.length;i++)weights[i]/=sum;
  kernels.set(phase,weights);return weights;
 }
 const pad=Math.ceil((half+2)*step)+radius;
 for(let base=0;base<times.length;base+=100){
  const stop=Math.min(base+100,times.length);
  const lo=Math.max(first,Math.round(times[base]*rate)-pad),hi=Math.min(last,Math.round(times[stop-1]*rate)+pad+1);
  if(pitch.f0.subarray(base,stop).some((v,i)=>Number.isFinite(v)&&(!confirm||candidates.has(base+i)))){
   const raw=new DataView(await blob.slice(info.offset+lo*info.align,info.offset+hi*info.align).arrayBuffer());
   const pcm=Float64Array.from({length:hi-lo},(_,i)=>raw.getInt16(i*info.align+channel*2,true)/32768);
   for(let i=base;i<stop;i++){
   if(!Number.isFinite(pitch.f0[i])||(confirm&&!candidates.has(i)))continue;
    const center=Math.round(times[i]*rate);
    if(center-pad<first||center+pad>=last){if(!confirm)states[i]=1;continue;}
    if(!confirm)states[i]=2;
    const x=new Float64Array(2*half);
    let prev=0;
    for(let j=-1;j<x.length;j++){
     const pos=center-lo+(j-half)*step,index=Math.floor(pos),weights=kernel(Math.round((pos-index)*1024));
     let y=0;for(let l=0;l<weights.length;l++)y+=weights[l]*pcm[index-radius+l];
     if(j>=0)x[j]=(y-pre*prev)*window[j];prev=y;
    }
    const poles=resonances(x,target,order);
    const peaks=poles.map(({hz,width},k)=>width>0&&width<[500,850,1100][k]?hz:NaN);
    // A wide intervening pole can make the resonance number ambiguous.
    // Require two alternative fits to support the same narrow peak.
    if(confirm){
     const pair=candidates.get(i);
     pair.confirmed=Math.abs(peaks[0]-pair.f1)<100&&Math.abs(peaks[1]-pair.f2)<150&&poles[1].width<400;
     continue;
    }
    if(target===10000&&rate>=12000&&peaks[0]>=150&&peaks[0]<=1300&&poles[1]?.width>=850&&
       poles[2]?.width<400&&peaks[2]>peaks[0]+180&&peaks[2]>=500&&peaks[2]<=3500){
     const reduced=resonances(x,target,8);
     if(reduced[0]?.width<500&&reduced[1]?.width<400&&Math.abs(reduced[0].hz-peaks[0])<100&&Math.abs(reduced[1].hz-peaks[2])<150)
      candidates.set(i,{f1:peaks[0],f2:peaks[2]});
    }
    if(!Number.isFinite(peaks[0]+peaks[1])||peaks.length<2||peaks[0]<150||peaks[0]>1300||peaks[1]<500||peaks[1]>3500||peaks[1]-peaks[0]<180)continue;
    tracks[0][i]=peaks[0];tracks[1][i]=peaks[1];states[i]=3;
    if(peaks[2]>1500&&peaks[2]-peaks[1]>200&&peaks[2]<Math.min(4500,target*.45))tracks[2][i]=peaks[2];
   }
  }
  progress(Math.round(stop/times.length*100));
 }
 return {tracks,states};
}
function liveFrame(pcm,rate){
 if(!pcm?.length||rate<12000)return null;
 const n=pcm.length;
 let energy=0,peak=0;
 for(const v of pcm){energy+=v*v;peak=Math.max(peak,Math.abs(v));}
 if(Math.sqrt(energy/n)<.015||peak>=.99)return null;
 const minLag=Math.floor(rate/500),maxLag=Math.min(Math.floor(rate/70),n>>1);
 let best=0,bestLag=0;
 for(let lag=minLag;lag<=maxLag;lag++){
  let dot=0,a=0,b=0;
  for(let i=0;i<n-lag;i++){const x=pcm[i],y=pcm[i+lag];dot+=x*y;a+=x*x;b+=y*y;}
  const score=dot/Math.sqrt(a*b||1);
  if(score>best){best=score;bestLag=lag;}
 }
 if(best<.65||!bestLag)return null;
 const f0=rate/bestLag,target=Math.min(rate,10000),length=Math.round(target*.05),step=rate/target;
 const x=new Float64Array(length),pre=Math.exp(-2*Math.PI*50/target);
 const radius=Math.ceil(12*step),cut=.5/step,kernels=new Map();
 function kernel(phase){
  if(kernels.has(phase))return kernels.get(phase);
  const weights=new Float64Array(2*radius+1);let sum=0;
  for(let i=-radius;i<=radius;i++){
   const t=i-phase/1024;
   const w=(t===0?2*cut:Math.sin(2*Math.PI*cut*t)/(Math.PI*t))*(.5+.5*Math.cos(Math.PI*i/radius));
   weights[i+radius]=w;sum+=w;
  }
  for(let i=0;i<weights.length;i++)weights[i]/=sum;
  kernels.set(phase,weights);return weights;
 }
 let prev=0;
 for(let j=-1;j<length;j++){
  const pos=(n-radius-1)-(length-1-j)*step,i=Math.floor(pos);
  const weights=kernel(Math.round((pos-i)*1024));
  if(i-radius<0||i+radius>=n)return null;
  let y=0;for(let k=0;k<weights.length;k++)y+=weights[k]*pcm[i-radius+k];
  if(j>=0)x[j]=(y-pre*prev)*Math.exp(-12*((j-length/2)/(length/2))**2);
  prev=y;
 }
 const poles=resonances(x,target,order);
 const peaks=poles.map(({hz,width},k)=>width>0&&width<[500,850,1100][k]?hz:NaN);
 const [f1,f2]=peaks;
 if(!Number.isFinite(f1+f2)||f1<150||f1>1300||f2<500||f2>3500||f2-f1<180||f1<2.5*f0&&f0>=220)return null;
 return {f1,f2,f0,strength:best};
}
root.FormantAnalysis={analyze,stable,liveFrame,VERSION};
})(globalThis);
