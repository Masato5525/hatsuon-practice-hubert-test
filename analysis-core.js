/* STEP 2A: deterministic PCM/FFT analysis; no DOM, upload, or scoring. */
(function(root){
'use strict';
const VERSION='basic-spectrum-1';
const db=x=>x>0?20*Math.log10(x):-Infinity;
async function inspect(blob){
 if(!blob||blob.size<44)throw Error('WAVが空、またはヘッダーが不足しています。');
 const header=new DataView(await blob.slice(0,12).arrayBuffer());
 const tag=(v,p)=>String.fromCharCode(...Array.from({length:4},(_,i)=>v.getUint8(p+i)));
 if(tag(header,0)!=='RIFF'||tag(header,8)!=='WAVE')throw Error('分析は保存済みのPCM WAVに対応しています。');
 const end=header.getUint32(4,true)+8;if(end>blob.size||end<12)throw Error('WAVのファイルサイズが不正です。');
 let format,offset,bytes,chunks=0;
 for(let p=12;p+8<=end;){
  if(++chunks>4096)throw Error('WAVの構造が複雑すぎます。');
  const v=new DataView(await blob.slice(p,p+8).arrayBuffer()),type=tag(v,0),n=v.getUint32(4,true);
  if(p+8+n>end)throw Error('WAVの音声データが途中で切れています。');
  if(type==='fmt '){if(format||n<16)throw Error('WAVの形式情報が不正です。');const f=new DataView(await blob.slice(p+8,p+24).arrayBuffer());format={encoding:f.getUint16(0,true),channels:f.getUint16(2,true),sampleRate:f.getUint32(4,true),byteRate:f.getUint32(8,true),align:f.getUint16(12,true),bits:f.getUint16(14,true)};}
  if(type==='data'){if(offset!==undefined)throw Error('複数の音声領域を持つWAVは未対応です。');offset=p+8;bytes=n;}
  p+=8+n+(n%2);
 }
 if(!format||offset===undefined)throw Error('WAVの形式情報または音声領域がありません。');
 const {encoding,channels,sampleRate,align,bits,byteRate}=format;
 if(encoding!==1||bits!==16)throw Error('分析は16-bit PCM WAVに対応しています。アプリから取り込んで保存し直してください。');
 if(channels<1||channels>32||sampleRate<8000||sampleRate>192000||align!==channels*2||byteRate!==sampleRate*align||bytes%align)throw Error('WAVの周波数・チャンネル・サイズ情報が不正または未対応です。');
 const frames=bytes/align;if(!frames)throw Error('音声サンプルがありません。');if(frames/sampleRate>300.01)throw Error('分析できる音声は5分以内です。');
 return {...format,offset,bytes,frames,duration:frames/sampleRate};
}
function fft(re,im){
 const n=re.length;if(n<2||(n&(n-1))||im.length!==n)throw Error('FFT長が不正です。');
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
 for(let len=2;len<=n;len*=2){const angle=-2*Math.PI/len,cr=Math.cos(angle),ci=Math.sin(angle);for(let i=0;i<n;i+=len){let wr=1,wi=0;for(let j=0;j<len/2;j++){const a=i+j,b=a+len/2,tr=wr*re[b]-wi*im[b],ti=wr*im[b]+wi*re[b];re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti;const next=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=next;}}}
}
async function analyze(blob,options={},progress=()=>{}){
 const info=await inspect(blob),rate=info.sampleRate,channel=options.channel??0;
 if(!Number.isInteger(channel)||channel<0||channel>=info.channels)throw Error('チャンネルを選び直してください。');
 const start=options.start??0,end=options.end??info.duration;
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>info.duration+1e-8||end<=start)throw Error('開始・終了を音声の範囲内で指定してください。');
 const first=Math.round(start*rate),last=Math.min(info.frames,Math.round(end*rate)),count=last-first;
 if(count<1)throw Error('指定区間が短すぎます。');
 const win=Math.max(2,Math.round(rate*.025)),hop=Math.max(1,Math.round(rate*.01)),fftSize=2**Math.ceil(Math.log2(win)),frameCount=Math.ceil(count/hop),columns=Math.min(1200,frameCount),waveColumns=Math.min(1200,count),freqMax=Math.min(8000,rate/2),freqBins=Math.min(256,Math.floor(freqMax*fftSize/rate)+1);
 const waveMin=new Float32Array(waveColumns).fill(Infinity),waveMax=new Float32Array(waveColumns).fill(-Infinity),spectrum=new Float32Array(columns*freqBins).fill(-Infinity),rms=new Float32Array(frameCount),peaks=new Float32Array(frameCount),times=new Float64Array(frameCount);
 const window=new Float64Array(win);for(let i=0;i<win;i++)window[i]=.5-.5*Math.cos(2*Math.PI*i/(win-1));
 const re=new Float64Array(fftSize),im=new Float64Array(fftSize);let sum=0,peak=0,clipped=0;
 // Integral hop blocks retain only about one second of selected PCM plus overlap.
 const blockFrames=Math.max(hop,Math.floor(rate/hop)*hop);
 for(let base=0;base<count;base+=blockFrames){
  const length=Math.min(blockFrames,count-base),readLength=Math.min(length+win,count-base),raw=await blob.slice(info.offset+(first+base)*info.align,info.offset+(first+base+readLength)*info.align).arrayBuffer(),view=new DataView(raw),pcm=new Float32Array(readLength);
  for(let i=0;i<readLength;i++)pcm[i]=view.getInt16(i*info.align+channel*2,true)/32768;
  for(let i=0;i<length;i++){const sample=pcm[i],a=Math.abs(sample),column=Math.min(waveColumns-1,Math.floor((base+i)*waveColumns/count));waveMin[column]=Math.min(waveMin[column],sample);waveMax[column]=Math.max(waveMax[column],sample);sum+=sample*sample;peak=Math.max(peak,a);if(sample>=32767/32768||sample<=-1)clipped++;}
  for(let pos=0;pos<length;pos+=hop){
   const frame=(base+pos)/hop,n=Math.min(win,count-base-pos);let energy=0,framePeak=0,gain=0;
   re.fill(0);im.fill(0);
   for(let j=0;j<n;j++){const x=pcm[pos+j];energy+=x*x;framePeak=Math.max(framePeak,Math.abs(x));re[j]=x*window[j];gain+=window[j];}
   rms[frame]=db(Math.sqrt(energy/n));peaks[frame]=framePeak;times[frame]=(first+base+pos)/rate;
   fft(re,im);const col=Math.min(columns-1,Math.floor(frame*columns/frameCount));
   for(let k=0;k<=Math.floor(freqMax*fftSize/rate);k++){const amp=gain>0?Math.hypot(re[k],im[k])*(k===0||k===fftSize/2?1:2)/gain:0,band=Math.min(freqBins-1,Math.floor((k*rate/fftSize)/freqMax*freqBins)),value=db(amp);spectrum[col*freqBins+band]=Math.max(spectrum[col*freqBins+band],value);}
  }
  progress(Math.round(Math.min(count,base+length)/count*100));
 }
 const warnings=[];if(count<win)warnings.push('25 msより短いため、スペクトルの信頼性は低くなります。');if(clipped)warnings.push('振幅が上限に達したサンプルがあります。音割れの可能性があります。');if(peak===0)warnings.push('この区間はデジタル無音です。音量は −∞ dBFS として扱います。');
 return {recordingId:options.recordingId||null,engineVersion:VERSION,analyzedAt:new Date().toISOString(),status:'complete',info,channel,start:first/rate,end:last/rate,duration:count/rate,parameters:{windowMs:25,hopMs:10,window:'Hann',fftSize,windowSamples:win,hopSamples:hop,frequencyMax:freqMax,spectrum:'one-sided amplitude / actual Hann sum; max per display cell'},waveMin,waveMax,waveColumns,spectrum,columns,freqBins,rms,peaks,times,rmsDb:db(Math.sqrt(sum/count)),peak,clipped,warnings};
}
root.BasicAnalysis={VERSION,inspect,fft,analyze,db};
})(globalThis);
