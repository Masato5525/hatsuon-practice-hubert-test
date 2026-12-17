import { AutoFeatureExtractor, AutoModelForCTC, env } from './vendor/transformers.web.js';

const modelId='air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX';
const base=new URL('./',self.location.href);
env.allowRemoteModels=false;
env.allowLocalModels=true;
env.localModelPath=new URL('models/',base).pathname;
env.backends.onnx.wasm.numThreads=1;
const iosVersion=Number(/OS (\d+)_/.exec(navigator.userAgent)?.[1]||0);
const wasmName=iosVersion&&iosVersion<26?'ort-wasm-simd-threaded':'ort-wasm-simd-threaded.asyncify';
env.backends.onnx.wasm.wasmPaths={mjs:new URL(`vendor/${wasmName}.mjs`,base).href,wasm:new URL(`vendor/${wasmName}.wasm`,base).href};

async function audioSamples(blob){
 const buffer=await blob.arrayBuffer(),v=new DataView(buffer);
 const tag=(p,n)=>String.fromCharCode(...new Uint8Array(buffer,p,n));
 if(tag(0,4)!=='RIFF'||tag(8,4)!=='WAVE')throw Error('保存音声をWAVとして読めません。');
 let rate,channels,bits,format,offset,length;
 for(let p=12;p+8<=v.byteLength;){const name=tag(p,4),size=v.getUint32(p+4,true),begin=p+8;
  if(name==='fmt '){format=v.getUint16(begin,true);channels=v.getUint16(begin+2,true);rate=v.getUint32(begin+4,true);bits=v.getUint16(begin+14,true);}
  if(name==='data'){offset=begin;length=size;}
  p=begin+size+(size&1);
 }
 if(format!==1||bits!==16||!channels||channels>2||!rate||offset==null)throw Error('16-bit PCM WAVに対応します。');
 const frames=Math.floor(length/(channels*2));
 if(!frames||frames/rate>15)throw Error('単音の15秒以内の録音を選んでください。');
 const pcm=new Float32Array(frames);
 for(let i=0;i<frames;i++){let sum=0;for(let c=0;c<channels;c++)sum+=v.getInt16(offset+(i*channels+c)*2,true)/32768;pcm[i]=sum/channels;}
 const converted=new Float32Array(Math.round(frames*16000/rate));
 for(let i=0;i<converted.length;i++){const at=i*rate/16000,lo=Math.floor(at),hi=Math.min(frames-1,lo+1),f=at-lo;converted[i]=pcm[lo]*(1-f)+pcm[hi]*f;}
 const padded=new Float32Array(converted.length+4800);padded.set(converted,2400);return padded;
}
function decode(logits,vocab){
 const labels=Object.fromEntries(Object.entries(vocab).map(([name,id])=>[id,name]));
 const [batch,frames,classes]=logits.dims;
 if(batch!==1||classes!==48)throw Error('モデル出力の形式が想定と異なります。');
 const runs=[];
 for(let t=0;t<frames;){const first=t,at=t*classes;let best=0;
  for(let c=1;c<classes;c++)if(logits.data[at+c]>logits.data[at+best])best=c;
  while(t<frames){const off=t*classes;let next=0;for(let c=1;c<classes;c++)if(logits.data[off+c]>logits.data[off+next])next=c;if(next!==best)break;t++;}
  if(best===0)continue;
  const scores=Array.from({length:classes},(_,c)=>{let sum=0;for(let j=first;j<t;j++)sum+=logits.data[j*classes+c];return {token:labels[c],meanLogit:sum/(t-first)};});
  scores.sort((a,b)=>b.meanLogit-a.meanLogit);
  runs.push({token:labels[best],candidates:scores.slice(0,3).map(x=>({token:x.token,meanLogit:+x.meanLogit.toFixed(2)}))});
 }
 return runs;
}
self.onmessage=async({data})=>{
 if(data?.type!=='analyze')return;
 let model;
 try{
  self.postMessage({type:'progress',text:'保存音声を準備しています'});
  const samples=await audioSamples(data.blob);
  self.postMessage({type:'progress',text:'モデルを端末に読み込んでいます。初回は約63 MBを取得します'});
  const extractor=await AutoFeatureExtractor.from_pretrained(modelId);
  model=await AutoModelForCTC.from_pretrained(modelId,{dtype:'q4',device:'wasm'});
  const vocab=await (await fetch(new URL(`models/${modelId}/vocab.json`,base))).json();
  self.postMessage({type:'progress',text:'端末内で音素を確認しています'});
  const started=performance.now(),{logits}=await model(await extractor(samples));
  const runs=decode(logits,vocab);
  self.postMessage({type:'result',result:{modelId,modelVersion:'v4-q4',preprocessVersion:'16k-mono-pad150-v1',
   status:runs.length?'recognized':'unrecognized',tokens:runs.map(x=>x.token),runs,analysisMs:Math.round(performance.now()-started),wasmName}});
 }catch(error){self.postMessage({type:'error',message:error?.message||String(error)});}
 finally{try{await model?.dispose();}catch{}}
};
