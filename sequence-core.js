// Ordered five-vowel task. Boundaries are suggestions, not phoneme labels.
(function(root){
'use strict';
const target='あーいーうーえーおー',vowels=[...'あいうえお'];
const median=xs=>xs.sort((a,b)=>a-b)[xs.length>>1];
function suggest(r){
 const {times,rms,start,end,pitch,formants}=r;
 const hop=r.parameters.hopSamples/r.info.sampleRate;
 const limit=Math.max(-55,rms.reduce((a,b)=>Math.max(a,b),-Infinity)-25);
 const runs=[];
 for(let i=0;i<times.length;i++){
  if(rms[i]<limit)continue;
  const t=times[i],last=runs.at(-1);
  if(last&&t-last.end<.07)last.end=Math.min(t+hop,end);
  else runs.push({start:t,end:Math.min(t+hop,end)});
 }
 const active=runs.filter(a=>a.end-a.start>=.09);
 if(active.length===5)return {mode:'gaps',ranges:active};
 const left=active[0]?.start??start,right=active.at(-1)?.end??end;
 const span=right-left;
 const candidates=active.slice(1).map((a,i)=>({t:(active[i].end+a.start)/2,score:2}));
 // Breath noise can bridge a pause in the energy contour. Prefer gaps
 // between sustained periodic runs over small changes within one vowel.
 const voiced=[];
 for(const part of pitch.segments){
  if(part.status!==1)continue;
  const previous=voiced.at(-1);
  if(previous&&part.start-previous.end<.025)previous.end=part.end;
  else voiced.push({start:part.start,end:part.end});
 }
 for(let i=1;i<voiced.length;i++){
  const a=voiced[i-1],b=voiced[i],gap=b.start-a.end;
  if(a.end-a.start<.08||b.end-b.start<.08||gap<.025)continue;
  const t=(a.end+b.start)/2;
  if(t>left&&t<right)candidates.push({t,score:1+Math.min(.8,gap)});
 }
 // Compare medians on opposite sides of each possible boundary.
 function sample(i){
  const a=[],b=[];
  for(let j=i;j<i+7;j++){
   const x=formants.tracks[0][j],y=formants.tracks[1][j];
   if(x>0&&y>0){a.push(x);b.push(y);}
  }
  return a.length>=3?[median(a),median(b)]:null;
 }
 for(let i=9;i<pitch.times.length-9;i++){
  const t=pitch.times[i];
  if(t<=left||t>=right)continue;
  const a=sample(i-9),b=sample(i+2);
  if(!a||!b)continue;
  const score=Math.hypot(Math.log(a[0]/b[0]),Math.log(a[1]/b[1]));
  if(score>=.17)candidates.push({t,score});
 }
 const edges=[left,right],min=Math.max(.1,span*.075);
 for(const {t} of candidates.sort((a,b)=>b.score-a.score)){
  if(edges.every(e=>Math.abs(e-t)>=min))edges.push(t);
  if(edges.length===6)break;
 }
 const mode=edges.length===6?'changes':'equal';
 if(mode==='equal'){
  edges.length=0;
  for(let i=0;i<=5;i++)edges.push(left+span*i/5);
 }
 edges.sort((a,b)=>a-b);
 return {mode,ranges:vowels.map((_,i)=>({start:edges[i],end:Math.min(right,edges[i+1])}))};
}
function valid(r,ranges){
 return ranges.length===5&&ranges.every(({start,end},i)=>Number.isFinite(start)&&Number.isFinite(end)&&
  start>=(i?ranges[i-1].end:r.start)-1e-8&&end<=r.end+1e-8&&end-start>=.06-1e-8);
}
function measure(r,{start,end}){
 const {times,f0,parameters:{hopSeconds:hop}}=r.pitch;
 // Retain only analysis windows wholly inside the selected vowel.
 const lo=times.findIndex(t=>t>=start+.025-1e-8);
 if(lo<0)return null;
 let hi=lo;
 while(hi<times.length&&times[hi]<=end-.025+1e-8)hi++;
 if(hi<=lo)return null;
 const t=times.subarray(lo,hi),tracks=r.formants.tracks.map(a=>a.slice(lo,hi));
 const states=r.formants.states.subarray(lo,hi);
 const primary=tracks.map(a=>a.map((x,i)=>states[i]===4?NaN:x));
 const stable=FormantAnalysis.stable(primary,t,hop)||FormantAnalysis.stable(tracks,t,hop);
 if(!stable)return null;
 const values=[];
 stable.reference=false;
 for(let i=lo;i<hi;i++)if(times[i]>=stable.start&&times[i]<stable.end-1e-8){
  if(r.formants.states[i]===4)stable.reference=true;
  if(Number.isFinite(f0[i]))values.push(f0[i]);
 }
 const pitch=median(values);
 stable.sparseHarmonics=pitch>=220&&stable.values[0]<pitch*2.5;
 return stable;
}
function build(r,proposal=suggest(r)){
 if(!valid(r,proposal.ranges))return null;
 return {version:'sequence-1',mode:proposal.mode,parts:proposal.ranges.map((range,i)=>({
  target:vowels[i],start:range.start,end:range.end,stable:measure(r,range)
 }))};
}
root.SequenceCore={target,vowels,suggest,valid,build};
})(globalThis);
