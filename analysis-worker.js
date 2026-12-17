'use strict';
importScripts('./analysis-core.js','./pitch-core.js','./formant-core.js','./consonant-core.js','./ka-core.js','./na-core.js');
self.onmessage=async({data})=>{
 const progress=(base,scale)=>value=>self.postMessage({type:'progress',value:base+Math.round(value*scale)});
 try{
  if(data.type==='consonant-features'){
   const result=await ConsonantFeatures.analyze(data.blob,data.options,value=>self.postMessage({type:'progress',value}));
   const arrays=[result.times,result.rmsDb,result.peak,result.lowDb,result.midDb,result.highDb,result.centroidHz,result.spectralFlux,result.f0,result.periodicity,result.voicingState];
   self.postMessage({type:'consonant-features',result},arrays.map(a=>a.buffer));return;
  }
  if(data.type==='ka-analysis'){
   const result=await KaAnalysis.analyze(data.blob,data.options,value=>self.postMessage({type:'progress',value}));
   const f=result.features,arrays=[f.times,f.rmsDb,f.peak,f.lowDb,f.midDb,f.highDb,f.centroidHz,f.spectralFlux,f.f0,f.periodicity,f.voicingState];
   self.postMessage({type:'ka-analysis',result},arrays.map(a=>a.buffer));return;
  }
  if(data.type==='na-analysis'){
   const result=await NaAnalysis.analyze(data.blob,data.options,value=>self.postMessage({type:'progress',value}));
   const f=result.features,arrays=[f.times,f.rmsDb,f.peak,f.lowDb,f.midDb,f.highDb,f.centroidHz,f.spectralFlux,f.f0,f.periodicity,f.voicingState];
   self.postMessage({type:'na-analysis',result},arrays.map(a=>a.buffer));return;
  }
  const result=await BasicAnalysis.analyze(data.blob,data.options,progress(0,.4));
  result.pitch=await PitchAnalysis.analyze(data.blob,data.options,progress(40,.35));
  result.formants=await FormantAnalysis.analyze(data.blob,result,progress(75,.25));
  const arrays=[result.waveMin,result.waveMax,result.spectrum,result.rms,result.peaks,result.times,
   result.pitch.f0,result.pitch.strength,result.pitch.states,result.pitch.times,...result.formants.tracks,result.formants.states];
  self.postMessage({type:'result',result},arrays.map(a=>a.buffer));
 }catch(error){self.postMessage({type:'error',message:error.message||'分析できませんでした。'});}
};
