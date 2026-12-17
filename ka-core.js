/* Exploratory /ka/ burst measurements. Candidates are not pronunciation judgments. */
(function(root){
'use strict';
const VERSION='ka-burst-2';
const db=x=>x>0?20*Math.log10(x):-Infinity;
function median(values){const a=values.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:null;}
async function analyze(blob,options={},progress=()=>{}){
 const features=await root.ConsonantFeatures.analyze(blob,options,p=>progress(Math.round(p*.8)));
 const {info,channel,times,rmsDb,f0,activity}=features,rate=info.sampleRate;
 const voicedIndex=f0.findIndex(Number.isFinite),voicingOnset=voicedIndex<0?null:times[voicedIndex];
 const first=activity[0];
 const unavailable=reason=>({version:VERSION,target:'か',features,burst:null,voicingOnset,votMs:null,vowelLevelDb:null,quality:{status:'unmeasurable',reason,validated:false}});
 if(!first)return unavailable('音の活動区間を確認できません。');
 if(features.quality.clippedSamples)return unavailable('音割れがあるため破裂の候補を選べません。');
 if(rate<16000)return unavailable('サンプリング周波数が低く、破裂の高い周波数成分を十分に見られません。');
 // A brief release can precede the generic activity region's 30 ms minimum.
 const from=Math.max(features.start,first.start-.1),until=Math.min(features.end,first.start+.35,voicingOnset===null?first.end:voicingOnset-.003);
 if(until-from<.015)return unavailable('破裂を探す区間が短すぎます。');
 const readFirst=Math.max(0,Math.floor(from*rate)),readLast=Math.min(info.frames,Math.ceil(until*rate)+Math.ceil(.005*rate));
 const raw=new DataView(await blob.slice(info.offset+readFirst*info.align,info.offset+readLast*info.align).arrayBuffer());
 const sample=i=>raw.getInt16((i-readFirst)*info.align+channel*2,true)/32768;
 const hop=Math.max(1,Math.round(rate*.002)),win=Math.max(2,Math.round(rate*.005)),fftSize=2**Math.ceil(Math.log2(win));
 const re=new Float64Array(fftSize),im=new Float64Array(fftSize),window=Float64Array.from({length:win},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(win-1)));
 const candidates=[];
 for(let pos=readFirst+Math.ceil(.02*rate);pos+win<=readLast;pos+=hop){
  const time=(pos+win/2)/rate;if(time>until)break;
  let energy=0,peak=0,prior=0,priorCount=0;
  re.fill(0);im.fill(0);
  for(let i=0;i<win;i++){const x=sample(pos+i);energy+=x*x;peak=Math.max(peak,Math.abs(x));re[i]=x*window[i];}
  const lookback=Math.round(rate*.02);
  for(let i=Math.max(readFirst,pos-lookback);i<pos;i++){prior+=sample(i)**2;priorCount++;}
  const levelDb=db(Math.sqrt(energy/win)),beforeDb=priorCount?db(Math.sqrt(prior/priorCount)):-Infinity;
  const jumpDb=levelDb-Math.max(-80,beforeDb);
  if(levelDb<-45||peak<.03||jumpDb<10)continue;
  root.BasicAnalysis.fft(re,im);
  const bands=[0,0,0];for(let k=1;k<=fftSize/2;k++){
   const hz=k*rate/fftSize,power=re[k]**2+im[k]**2;
   if(hz<1000)bands[0]+=power;else if(hz<3000)bands[1]+=power;else if(hz<=8000)bands[2]+=power;
  }
  const total=bands.reduce((a,b)=>a+b,0),highFraction=total?(bands[1]+bands[2])/total:0;
  if(highFraction<.15)continue;
  const score=Math.min(40,jumpDb)+20*highFraction;
  candidates.push({time,levelDb,peak,jumpDb,highFraction,score,bands:bands.map(x=>total?x/total:0)});
 }
 progress(100);
 if(!candidates.length)return unavailable('破裂らしい短い広帯域の変化を確認できません。');
 candidates.sort((a,b)=>b.score-a.score);
 const best=candidates[0],other=candidates.find(c=>Math.abs(c.time-best.time)>.015&&c.score>=best.score*.9);
 if(other)return unavailable('破裂の候補が複数あり、位置を一つに絞れません。');
 // Near the first periodic frame, a vowel's own onset can look like a release.
 // Require several distinct 10 ms feature frames before treating it as a separate event.
 if(voicingOnset!==null&&voicingOnset-best.time<.035)return unavailable('声の開始と変化点が近く、破裂音と母音の立ち上がりを区別できません。');
 const vowelLevelDb=voicingOnset===null?null:median(Array.from(rmsDb).filter((value,i)=>times[i]>=voicingOnset+.03&&times[i]<=voicingOnset+.13));
 const votMs=voicingOnset!==null&&voicingOnset>best.time?(voicingOnset-best.time)*1000:null;
 const {time,levelDb,jumpDb,highFraction,bands}=best;
 return {version:VERSION,target:'か',features,burst:{time,levelDb,jumpDb,highFraction,bandFractions:{low0to1k:bands[0],mid1to3k:bands[1],high3to8k:bands[2]},relativeToVowelDb:vowelLevelDb===null?null:levelDb-vowelLevelDb},voicingOnset,votMs,vowelLevelDb,quality:{status:votMs===null?'burst-candidate-only':'timing-candidate',reason:votMs===null?'周期的な声の開始を確認できず、VOTは測定不能です。':'破裂と声の開始時刻はいずれも候補値です。',validated:false}};
}
root.KaAnalysis={VERSION,analyze};
})(globalThis);
