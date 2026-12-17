// Experimental geometry in log-frequency space. No target label, score or diagnosis.
(function(root){
'use strict';
function decision(point,groups=root.VowelData){
 if(!point)return '比較する点を選んでください。';
 if(point.flags.length)return '参考値のため、近い母音は判定保留です。';
 const {f1,f2}=point;
 if(!(f1>0&&f2>f1))return '信頼できる測定値がありません。';
 const ranked=Object.entries(groups).map(([name,{points}])=>{
  const distances=points.map(([a,b])=>Math.hypot(Math.log(f1/a),Math.log(f2/b))).sort((a,b)=>a-b);
  return {name,d:distances[2]};
 }).sort((a,b)=>a.d-b.d);
 const [first,second]=ranked;
 // Require three nearby speakers. These are conservative display rules, not probabilities.
 if(first.d>.22)return '研究データから離れているため、近い母音は判定保留です。';
 if(second.d-first.d<.055){
  const close=ranked.filter(x=>x.d-first.d<.055).map(x=>'「'+x.name+'」').join('・');
  return close+'の候補が近く、1音に絞れません。';
 }
 return {name:first.name};
}
function compare(point,groups){
 const value=decision(point,groups);
 return typeof value==='string'?value:'響きが近い候補は「'+value.name+'」です。';
}
// A tentative display only. Never promote these intervals into the practice map.
function shortCandidate(s,r){
 const pitch=r?.pitch,f=r?.formants;
 if(!s||s.reference||s.sparseHarmonics||r?.clipped||!f?.states||!f.tracks?.[1]||
    !pitch?.times||!pitch.f0||!s.values||f.version!=='burg-poles-3')return null;
 const duration=s.end-s.start,hop=pitch.parameters?.hopSeconds;
 if(!(duration>=.08-1e-8&&duration<.1-1e-8&&hop>0))return null;
 const choose=(f1,f2)=>Number.isFinite(f1)&&Number.isFinite(f2)?
  decision({f1,f2,flags:[]}).name:null;
 const name=choose(s.values[0],s.values[1]);
 if(!name)return null;
 let count=0;
 for(let i=0;i<pitch.times.length;i++){
  const t=pitch.times[i];
  if(t<s.start)continue;
  if(t>=s.end-1e-8)break;
  if(!Number.isFinite(t)||Math.abs(t-s.start-count*hop)>1e-6||f.states[i]!==3||
     !Number.isFinite(pitch.f0[i])||pitch.f0[i]<=0||
     choose(f.tracks[0][i],f.tracks[1][i])!==name)return null;
  count++;
 }
 return count>=8&&Math.abs(count*hop-duration)<1e-6?{name,count}:null;
}
root.VowelCompare={compare,shortCandidate};
})(globalThis);
