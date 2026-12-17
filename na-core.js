/* Exploratory /na/ interval candidates. Acoustic contrast is not a phoneme judgment. */
(function(root){
'use strict';
const VERSION='na-transition-2';
const median=values=>{const a=values.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:null;};
async function analyze(blob,options={},progress=()=>{}){
 const features=await root.ConsonantFeatures.analyze(blob,options,p=>progress(Math.round(p*.9)));
 const {times,rmsDb,lowDb,midDb,f0,activity}=features;
 const unavailable=reason=>({version:VERSION,target:'な',features,earlyInterval:null,transition:null,vowel:null,quality:{status:'unmeasurable',reason,validated:false}});
 const first=activity[0];
 if(!first)return unavailable('音の活動区間を確認できません。');
 if(features.quality.clippedSamples)return unavailable('音割れがあるため区間を推定できません。');
 if(features.info.sampleRate<16000)return unavailable('サンプリング周波数が低く、周波数帯域を十分に比較できません。');
 const indices=[];
 for(let i=0;i<times.length;i++)if(times[i]>=first.start-.01&&times[i]<Math.min(first.end,first.start+.4)&&Number.isFinite(f0[i])&&rmsDb[i]>-55)indices.push(i);
 if(indices.length<9)return unavailable('周期的な音が短く、鼻音と母音の変化を比較できません。');
 // Compare adjacent sustained portions within the first activity region.
 // These engineering thresholds only reject weak contrasts; they are not calibrated labels.
 const candidates=[];
 for(let cut=3;cut<=indices.length-4;cut++){
  const boundary=times[indices[cut]];
  const left=indices.slice(0,cut).filter(i=>times[i]>=boundary-.06),right=indices.slice(cut).filter(i=>times[i]<boundary+.06);
  if(left.length<3||right.length<4)continue;
  if(times[left.at(-1)]-times[left[0]]<.02||times[right.at(-1)]-times[right[0]]<.03)continue;
  if(times[right[0]]-times[left.at(-1)]>.025)continue;
  const dominance=part=>median(part.map(i=>lowDb[i]-midDb[i]));
  const leftDominance=dominance(left),rightDominance=dominance(right);
  const levelBefore=median(left.map(i=>rmsDb[i])),levelAfter=median(right.map(i=>rmsDb[i]));
  if([leftDominance,rightDominance,levelBefore,levelAfter].some(x=>x===null))continue;
  const lowBandContrastDb=leftDominance-rightDominance,levelContrastDb=levelAfter-levelBefore;
  if(lowBandContrastDb<3||levelContrastDb<3)continue;
  candidates.push({cut,score:Math.min(lowBandContrastDb,30)+Math.min(levelContrastDb,20),lowBandContrastDb,levelContrastDb});
 }
 progress(100);
 if(!candidates.length)return unavailable('発話前半と後半の低域・音量の変化を十分に分けられません。');
 candidates.sort((a,b)=>b.score-a.score);
 const best=candidates[0],start=times[indices[0]],boundary=times[indices[best.cut]],end=Math.min(first.end,times[indices.at(-1)]+.01);
 const periodicFrames=Array.from(times).reduce((n,t,i)=>n+(t>=start&&t<boundary&&Number.isFinite(f0[i])?1:0),0);
 const totalFrames=Array.from(times).filter(t=>t>=start&&t<boundary).length;
 return {version:VERSION,target:'な',features,earlyInterval:{start,end:boundary,durationMs:(boundary-start)*1000,lowBandContrastDb:best.lowBandContrastDb,levelContrastDb:best.levelContrastDb,periodicFraction:totalFrames?periodicFrames/totalFrames:null},transition:{time:boundary,certainty:'candidate'},vowel:{start:boundary,end,certainty:'candidate'},quality:{status:'acoustic-transition-only',reason:'低域と音量の変化位置の候補です。「た」「か」などでも起こるため、鼻音や「な」の根拠にはできません。',validated:false}};
}
root.NaAnalysis={VERSION,analyze};
})(globalThis);
