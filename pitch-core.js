/* STEP 2B: conservative periodicity estimate, not speech recognition or diagnosis.
   Normalized autocorrelation via zero-padded FFT; first strong local peak.
   All thresholds are engineering defaults, not calibrated probabilities. */
(function(root){
'use strict';
const VERSION='periodicity-ac-3';
const STATUS={UNKNOWN:0,MEASURED:1,LOW:2,QUIET:3,EDGE:4};
const LABELS=['測定不能：周期性を確認できません','測定できた：周期性あり','信頼性が低い：F0は表示しません','測定不能：音量・変動が小さい','測定不能：区間端・長さ不足'];
function estimator(rate,floor,ceiling,size){
 const fftSize=2**Math.ceil(Math.log2(size*2)),re=new Float64Array(fftSize),im=new Float64Array(fftSize),energy=new Float64Array(size+1),corr=new Float64Array(Math.ceil(rate/floor)+2);
 const minLag=Math.max(2,Math.floor(rate/ceiling)),maxLag=Math.min(size-2,Math.ceil(rate/floor));
 return samples=>{
  let mean=0;for(const x of samples)mean+=x;mean/=size;re.fill(0);im.fill(0);energy[0]=0;
  for(let i=0;i<size;i++){const x=samples[i]-mean;re[i]=x;energy[i+1]=energy[i]+x*x;}
  const rms=Math.sqrt(energy[size]/size);if(rms<10**(-60/20))return {status:STATUS.QUIET,f0:NaN,strength:0};
  BasicAnalysis.fft(re,im);for(let i=0;i<fftSize;i++){re[i]=re[i]*re[i]+im[i]*im[i];im[i]=0;}BasicAnalysis.fft(re,im);
  for(let lag=0;lag<=maxLag+1;lag++){const denom=Math.sqrt(energy[size-lag]*(energy[size]-energy[lag]));corr[lag]=denom?Math.max(-1,Math.min(1,re[lag]/fftSize/denom)):0;}
  const candidates=[];for(let lag=2;lag<=maxLag;lag++)if(corr[lag]>corr[lag-1]&&corr[lag]>=corr[lag+1])candidates.push(lag);
  if(!candidates.length)return {status:STATUS.UNKNOWN,f0:NaN,strength:0};
  const best=Math.max(...candidates.map(lag=>corr[lag])),chosen=candidates.find(lag=>corr[lag]>=Math.max(.55,best*.95));
  if(chosen===undefined)return {status:best>=.45?STATUS.LOW:STATUS.UNKNOWN,f0:NaN,strength:Math.max(0,best)};
  const a=corr[chosen-1],b=corr[chosen],c=corr[chosen+1],denom=a-2*b+c,delta=denom?Math.max(-.5,Math.min(.5,.5*(a-c)/denom)):0,f0=rate/(chosen+delta);
  if(f0<floor*.995||f0>ceiling*1.005)return {status:STATUS.LOW,f0:NaN,strength:b};
  return {status:STATUS.MEASURED,f0:Math.max(floor,Math.min(ceiling,f0)),strength:b};
 };
}
// Check short periods on the original PCM grid. A half-sample lag after
// decimation can hide a strong peak and favour a multiple of the period.
function checkPeriod(value,raw,offset,length,stride,rate,ceiling){
 if(value.status!==STATUS.MEASURED||value.strength<.85||value.f0*1.98>ceiling)return;
 const sample=i=>raw.getInt16(offset+i*stride,true);
 const period=rate/value.f0;
 for(let multiple=Math.floor(ceiling/value.f0+.02);multiple>=2;multiple--){
  const lag=Math.round(period/multiple);
  if(rate/lag>ceiling||lag<2)continue;
  let sum=0,sq=0,other=0,otherSq=0,cross=0;
  const n=length-lag;
  for(let i=0;i<n;i++){
   const x=sample(i),y=sample(i+lag);
   sum+=x;other+=y;sq+=x*x;otherSq+=y*y;cross+=x*y;
  }
  const denom=Math.sqrt((sq-sum*sum/n)*(otherSq-other*other/n));
  const correlation=(cross-sum*other/n)/denom;
  if(correlation>=.985){
   value.f0=rate/lag;value.strength=Math.min(1,correlation);return;
  }
 }
}
function summarize(status,times,end,hop){
 const segments=[];for(let i=0;i<status.length;i++){const finish=Math.min(end,times[i]+hop),previous=segments.at(-1);if(previous&&previous.status===status[i])previous.end=finish;else segments.push({status:status[i],start:times[i],end:finish});}
 const voiced=segments.filter(s=>s.status===STATUS.MEASURED),duration=voiced.reduce((n,s)=>n+s.end-s.start,0);
 return {segments,onset:voiced.length?voiced[0].start:null,offset:voiced.length?voiced.at(-1).end:null,span:voiced.length?voiced.at(-1).end-voiced[0].start:null,voicedDuration:voiced.length?duration:null};
}
async function analyze(blob,options={},progress=()=>{}){
 const info=await BasicAnalysis.inspect(blob),rate=info.sampleRate,channel=options.channel??0,floor=options.pitchFloor??60,ceiling=options.pitchCeiling??600;
 if(!Number.isFinite(floor)||!Number.isFinite(ceiling)||floor<40||floor>500||ceiling>1000||ceiling<100||ceiling<floor*2)throw Error('F0範囲は下限40〜500 Hz、上限100〜1000 Hz、上限は下限の2倍以上にしてください。');
 if(!Number.isInteger(channel)||channel<0||channel>=info.channels)throw Error('チャンネルが不正です。');
 const start=options.start??0,end=options.end??info.duration;if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>info.duration+1e-8||end<=start)throw Error('分析区間が不正です。');
 const first=Math.round(start*rate),last=Math.min(info.frames,Math.round(end*rate));if(last<=first)throw Error('分析区間が短すぎます。');
 const step=Math.max(1,Math.ceil(rate/8000)),dsRate=rate/step,hopDown=Math.round(dsRate*.01),hopSamples=hopDown*step,hop=hopSamples/rate,size=Math.ceil(dsRate*3/floor),half=Math.floor(size/2),radius=8*step,frameCount=Math.ceil((last-first)/hopSamples);
 const f0=new Float32Array(frameCount).fill(NaN),strength=new Float32Array(frameCount),states=new Uint8Array(frameCount),times=new Float64Array(frameCount),frame=new Float64Array(size),estimate=estimator(dsRate,floor,ceiling,size);
 // Windowed-sinc antialiasing before decimation. Preserve stored WAV unchanged.
 const kernel=new Float64Array(radius*2+1),cutoff=.4/step;let norm=0;for(let j=-radius;j<=radius;j++){const value=(j===0?2*cutoff:Math.sin(2*Math.PI*cutoff*j)/(Math.PI*j))*(.5+.5*Math.cos(Math.PI*j/radius));kernel[j+radius]=value;norm+=value;}for(let j=0;j<kernel.length;j++)kernel[j]/=norm;
 const perBlock=Math.max(1,Math.floor(1/hop));
 for(let base=0;base<frameCount;base+=perBlock){
  const stop=Math.min(frameCount,base+perBlock),downFirst=base*hopDown-half,downLast=(stop-1)*hopDown-half+size,readFirst=Math.max(first,first+downFirst*step-radius),readLast=Math.min(last,first+(downLast-1)*step+radius+1),raw=new DataView(await blob.slice(info.offset+readFirst*info.align,info.offset+readLast*info.align).arrayBuffer()),down=new Float64Array(downLast-downFirst);
  for(let i=0;i<down.length;i++){const position=first+(downFirst+i)*step;let sum=0;for(let j=-radius;j<=radius;j++){const source=position+j;if(source>=readFirst&&source<readLast)sum+=raw.getInt16((source-readFirst)*info.align+channel*2,true)/32768*kernel[j+radius];}down[i]=sum;}
  for(let i=base;i<stop;i++){const center=first+i*hopSamples;times[i]=center/rate;if(center-half*step-radius<first||center+(size-half)*step+radius>last){states[i]=STATUS.EDGE;continue;}const offset=(i-base)*hopDown;frame.set(down.subarray(offset,offset+size));const value=estimate(frame);checkPeriod(value,raw,(center-half*step-readFirst)*info.align+channel*2,2*half*step,info.align,rate,ceiling);states[i]=value.status;f0[i]=value.f0;strength[i]=value.strength;}
  progress(Math.round(stop/frameCount*100));
 }
 // Require a consistent local contour for weaker periodic candidates.
 const initial=f0.slice();
 for(let i=0;i<frameCount;i++){
  if(!Number.isFinite(initial[i])||strength[i]>=.85)continue;
  let support=0;
  for(let j=Math.max(0,i-2);j<=Math.min(frameCount-1,i+2);j++){
   if(j!==i&&Math.abs(initial[j]-initial[i])<=.08*initial[i])support++;
  }
  // A marginal peak can only bridge two independently strong neighbours.
  const anchored=j=>strength[j]>=.60&&Math.abs(initial[j]-initial[i])<=.05*initial[i];
  if(support<2||(strength[i]<.60&&!(anchored(i-1)&&anchored(i+1)))){states[i]=STATUS.LOW;f0[i]=NaN;}
 }
 // Isolated periodic detections (<30 ms) are not treated as confirmed voice.
 for(let i=0;i<frameCount;){if(states[i]!==STATUS.MEASURED){i++;continue;}const begin=i;while(i<frameCount&&states[i]===STATUS.MEASURED)i++;if((i-begin)*hop<.03-1e-9)for(let j=begin;j<i;j++){states[j]=STATUS.LOW;f0[j]=NaN;}}
 const summary=summarize(states,times,last/rate,hop);
 return {engineVersion:VERSION,f0,strength,states,times,labels:LABELS,parameters:{floor,ceiling,windowSeconds:size/dsRate,hopSeconds:hop,analysisRate:dsRate,method:'normalized autocorrelation; peak >= max(0.60,0.95*best), 0.55 with bilateral support; parabolic lag; original PCM subperiod check',quietDb:-60,minimumRunSeconds:.03,antiAliasTaps:kernel.length},...summary,warnings:['周期性がある環境音でもF0が表示される場合があります。人の声であることや発音の正しさは判定しません。','推定発声時間は周期性を確認できた区間の合計です。無声音・不規則な声・測定不能部分を含む実際の発声時間とは異なる場合があります。','開始・終了は窓幅と刻みに依存する目安です。測定不能部分を休止と断定せず、F0の途切れを誤発音と扱いません。']};
}
root.PitchAnalysis={VERSION,STATUS,LABELS,estimator,summarize,analyze};
})(globalThis);
