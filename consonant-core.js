/* Shared acoustic features for future consonant models. No phoneme labels or scores. */
(function(root){
'use strict';
const VERSION='consonant-features-1';
const db=x=>x>0?20*Math.log10(x):-Infinity;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function activity(rms,times,end,hop){
 const finite=Array.from(rms).filter(Number.isFinite).sort((a,b)=>a-b);
 if(!finite.length)return {regions:[],thresholdDb:null};
 const floor=finite[Math.floor((finite.length-1)*.2)],peak=finite.at(-1);
 if(peak<-55)return {regions:[],thresholdDb:null};
 // Adaptive engineering threshold for sound activity, not a speech detector.
 const threshold=Math.max(-55,Math.min(-25,floor+12),peak-30);
 const regions=[];let first=-1,last=-1;
 for(let i=0;i<rms.length;i++){
  if(rms[i]>=threshold){if(first<0)first=i;last=i;}
  else if(first>=0&&i-last>2){if((last-first+1)*hop>=.03)regions.push({start:times[first],end:Math.min(end,times[last]+hop)});first=last=-1;}
 }
 if(first>=0&&(last-first+1)*hop>=.03)regions.push({start:times[first],end:Math.min(end,times[last]+hop)});
 return {regions,thresholdDb:threshold};
}
function changes(flux,times,regions){
 const candidates=[];
 for(let i=2;i<flux.length-2;i++){
  if(!regions.some(r=>times[i]>=r.start&&times[i]<r.end))continue;
  const value=flux[i];
  if(value<.4||value<flux[i-1]||value<flux[i+1])continue;
  if(candidates.length&&times[i]-candidates.at(-1).time<.025){
   if(value>candidates.at(-1).strength)candidates[candidates.length-1]={time:times[i],strength:value};
  }else candidates.push({time:times[i],strength:value});
 }
 return candidates;
}
async function analyze(blob,options={},progress=()=>{}){
 const info=await root.BasicAnalysis.inspect(blob),rate=info.sampleRate,channel=options.channel??0;
 if(!Number.isInteger(channel)||channel<0||channel>=info.channels)throw Error('チャンネルが不正です。');
 const start=options.start??0,end=options.end??info.duration;
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>info.duration+1e-8||end<=start)throw Error('分析区間が不正です。');
 const first=Math.round(start*rate),last=Math.min(info.frames,Math.round(end*rate)),count=last-first;
 if(count<1)throw Error('分析区間が短すぎます。');
 const hop=Math.max(1,Math.round(rate*.01)),windowSamples=Math.max(2,Math.round(rate*.005));
 const fftSize=2**Math.ceil(Math.log2(windowSamples)),frames=Math.ceil(count/hop);
 const times=new Float64Array(frames),rmsDb=new Float32Array(frames),peak=new Float32Array(frames);
 const lowDb=new Float32Array(frames),midDb=new Float32Array(frames),highDb=new Float32Array(frames);
 const centroidHz=new Float32Array(frames),spectralFlux=new Float32Array(frames);
 const f0=new Float32Array(frames).fill(NaN),periodicity=new Float32Array(frames),voicingState=new Uint8Array(frames);
 const re=new Float64Array(fftSize),im=new Float64Array(fftSize),previous=new Float64Array(fftSize/2+1);
 const hann=Float64Array.from({length:windowSamples},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(windowSamples-1)));
 let clipped=0,previousTotal=0;
 const blockFrames=Math.max(1,Math.floor(rate/hop));
 for(let base=0;base<frames;base+=blockFrames){
  const stop=Math.min(frames,base+blockFrames),sampleStart=first+base*hop;
  const sampleEnd=Math.min(last,first+(stop-1)*hop+Math.max(hop,windowSamples));
  const raw=new DataView(await blob.slice(info.offset+sampleStart*info.align,info.offset+sampleEnd*info.align).arrayBuffer());
  const sample=i=>raw.getInt16((i-sampleStart)*info.align+channel*2,true)/32768;
  for(let frame=base;frame<stop;frame++){
   const pos=first+frame*hop,n=Math.min(hop,last-pos),w=Math.min(windowSamples,last-pos);
   times[frame]=pos/rate;
   let energy=0,max=0;for(let i=0;i<n;i++){const x=sample(pos+i);energy+=x*x;max=Math.max(max,Math.abs(x));if(Math.abs(x)>=32767/32768)clipped++;}
   rmsDb[frame]=db(Math.sqrt(energy/n));peak[frame]=max;
   re.fill(0);im.fill(0);for(let i=0;i<w;i++)re[i]=sample(pos+i)*hann[i];
   root.BasicAnalysis.fft(re,im);
   let low=0,mid=0,high=0,total=0,weighted=0,flux=0;
   for(let k=1;k<previous.length;k++){
    const hz=k*rate/fftSize,a=Math.hypot(re[k],im[k]),power=a*a;
    if(hz<500)low+=power;else if(hz<2000)mid+=power;else if(hz<Math.min(8000,rate/2))high+=power;
    total+=a;weighted+=a*hz;flux+=Math.max(0,a-previous[k]);previous[k]=a;
   }
   lowDb[frame]=db(Math.sqrt(low)/windowSamples);midDb[frame]=db(Math.sqrt(mid)/windowSamples);highDb[frame]=db(Math.sqrt(high)/windowSamples);
   centroidHz[frame]=total?weighted/total:NaN;
   spectralFlux[frame]=previousTotal?flux/previousTotal:0;previousTotal=total;
  }
  progress(Math.round(stop/frames*70));
 }
 const pitch=await root.PitchAnalysis.analyze(blob,{...options,start:first/rate,end:last/rate},p=>progress(70+Math.round(p*.3)));
 for(let i=0,j=0;i<frames;i++){
  while(j+1<pitch.times.length&&pitch.times[j+1]<=times[i])j++;
  if(Math.abs(pitch.times[j]-times[i])<=Math.max(hop/rate,pitch.parameters.hopSeconds)){
   f0[i]=pitch.f0[j];periodicity[i]=pitch.strength[j];voicingState[i]=pitch.states[j];
  }
 }
 const sound=activity(rmsDb,times,last/rate,hop/rate),boundaryCandidates=changes(spectralFlux,times,sound.regions);
 const warnings=[];
 if(clipped)warnings.push('音割れの可能性があります。');
 if(count/rate<.05)warnings.push('短いため区間境界の信頼性が低い音声です。');
 if(!sound.regions.length)warnings.push('音の活動区間を測定できません。');
 const voiced=pitch.segments.some(s=>s.status===root.PitchAnalysis.STATUS.MEASURED);
 if(!voiced)warnings.push('周期的な声を確認できません。');
 if(rate<16000)warnings.push('高い周波数帯域を十分に測定できないサンプリング周波数です。');
 return {version:VERSION,info,channel,start:first/rate,end:last/rate,parameters:{windowMs:5,hopMs:hop/rate*1000,fftSize,bandsHz:[[0,500],[500,2000],[2000,Math.min(8000,rate/2)]],activityThresholdDb:sound.thresholdDb},times,rmsDb,peak,lowDb,midDb,highDb,centroidHz,spectralFlux,f0,periodicity,voicingState,activity:sound.regions,boundaryCandidates,segments:{consonant:null,transition:null,vowel:null,reason:'子音・母音の区間は対象音ごとの検証が必要です。'},quality:{activity:sound.regions.length?'candidate':'unavailable',spectrum:count/rate<.05||rate<16000?'limited':'measured',periodicity:voiced?'measured':'unavailable',segmentBoundaries:'unverified',clippedSamples:clipped,warnings,calibrated:false}};
}
root.ConsonantFeatures={VERSION,analyze,activity,changes};
})(globalThis);
