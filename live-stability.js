// Screen-only smoothing. No recording data is stored.
(function(root){
'use strict';
function median(values){const a=values.slice().sort((x,y)=>x-y),i=a.length>>1;return a.length%2?a[i]:(a[i-1]+a[i])/2;}
function create(){
 let smooth=null,frames=[],trail=[],last=0;
 return {
  update(point,time){
   if(!point||!Number.isFinite(point.f1)||!Number.isFinite(point.f2)){smooth=null;trail=[];return null;}
   if(point.f1<100||point.f1>1350||point.f2<500||point.f2>3500){smooth=null;return null;}
   smooth=smooth?{f1:smooth.f1*.6+point.f1*.4,f2:smooth.f2*.6+point.f2*.4}:{f1:point.f1,f2:point.f2};
   frames.push({f1:point.f1,f2:point.f2,time});while(frames.length&&time-frames[0].time>10000)frames.shift();last=time;
   trail.push({...smooth,time});trail=trail.filter(p=>time-p.time<=1000);
   return smooth;
  },
  trail:()=>trail.slice(),
  finish(){
   const recent=frames.filter(p=>last-p.time<=10000);
   return recent.length>=5?{f1:median(recent.map(p=>p.f1)),f2:median(recent.map(p=>p.f2)),frames:recent.length}:null;
  },
  reset(){smooth=null;frames=[];trail=[];last=0;}
 };
}
root.LiveStability={create};
})(globalThis);
