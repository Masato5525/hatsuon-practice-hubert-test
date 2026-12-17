/* Local audio engine. No network upload, scoring, or normalization. */
(function(root){
'use strict';
function wav(channels,rate){
 const frames=channels[0].length,count=channels.length,buffer=new ArrayBuffer(44+frames*count*2),v=new DataView(buffer);
 const str=(p,s)=>{for(let i=0;i<s.length;i++)v.setUint8(p+i,s.charCodeAt(i));};
 str(0,'RIFF');v.setUint32(4,buffer.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,count,true);v.setUint32(24,rate,true);v.setUint32(28,rate*count*2,true);v.setUint16(32,count*2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,frames*count*2,true);
 for(let i=0;i<frames;i++)for(let c=0;c<count;c++){const n=Math.max(-1,Math.min(1,channels[c][i]));v.setInt16(44+(i*count+c)*2,Math.round(n*(n<0?32768:32767)),true);}return new Blob([buffer],{type:'audio/wav'});
}
function sourceRate(buffer){
 const v=new DataView(buffer),s=(p,n)=>String.fromCharCode(...new Uint8Array(buffer,p,n));
 if(buffer.byteLength>=28&&s(0,4)==='RIFF'&&s(8,4)==='WAVE'){
  for(let p=12;p+8<=buffer.byteLength;){const n=v.getUint32(p+4,true);if(s(p,4)==='fmt '&&n>=16&&p+24<=buffer.byteLength)return v.getUint32(p+12,true);p+=8+n+(n%2);}
 }
 // FLAC STREAMINFO and Ogg identification packets carry the source rate.
 if(buffer.byteLength>=22&&s(0,4)==='fLaC')return (v.getUint32(18)>>>12);
 if(buffer.byteLength>=40&&s(0,4)==='OggS'){
  const start=28+v.getUint8(26)-1;
  if(start+19<=buffer.byteLength&&s(start,8)==='OpusHead')return 48000;
  if(start+16<=buffer.byteLength&&v.getUint8(start)===1&&s(start+1,6)==='vorbis')return v.getUint32(start+12,true);
 }
 // MPEG audio frame header, after an optional ID3v2 tag.
 let mp=0;if(buffer.byteLength>=10&&s(0,3)==='ID3')mp=10+((v.getUint8(6)&127)*2097152+(v.getUint8(7)&127)*16384+(v.getUint8(8)&127)*128+(v.getUint8(9)&127))+((v.getUint8(5)&16)?10:0);
 if(mp+4<=buffer.byteLength){const a=v.getUint8(mp),b=v.getUint8(mp+1),c=v.getUint8(mp+2),version=(b>>3)&3,index=(c>>2)&3;if(a===255&&(b&224)===224&&version!==1&&(b&6)!==0&&index!==3&&(c>>4)>0&&(c>>4)<15)return [44100,48000,32000][index]/(version===3?1:version===2?2:4);}
 // ISO BMFF audio sample entry: sample rate is unsigned 16.16 fixed point.
 function boxes(start,end){for(let p=start;p+8<=end;){const n=v.getUint32(p),type=s(p+4,4);if(n<8||p+n>end)break;if(['moov','trak','mdia','minf','stbl'].includes(type)){const r=boxes(p+8,p+n);if(r)return r;}if(type==='stsd'&&n>=16){const r=boxes(p+16,p+n);if(r)return r;}if(type==='mp4a'&&n>=36)return v.getUint32(p+32)>>>16;p+=n;}}
 const rate=boxes(0,buffer.byteLength);if(rate)return rate;
 throw Error('元のサンプリング周波数を確認できません。このファイルは取り込めません。PCM WAV または標準的な AAC/M4A をお試しください。');
}
async function importAudio(file){
 if(file.size>50*1024*1024)throw Error('取り込みは50 MB以下の音声を選んでください。');
 const raw=await file.arrayBuffer(),rate=sourceRate(raw),Offline=root.OfflineAudioContext||root.webkitOfflineAudioContext;
 const ctx=new Offline(1,1,rate);let decoded;try{decoded=await ctx.decodeAudioData(raw);}catch{throw Error('音声を読み込めません。破損またはこのブラウザで未対応の形式です。');}
 if(decoded.duration>300)throw Error('取り込みは5分以内の音声を選んでください。');
 if(decoded.sampleRate!==rate)throw Error('元のサンプリング周波数を維持できないため取り込みを中止しました。');
 const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i));return {blob:wav(channels,rate),sampleRate:rate,duration:decoded.duration,channels:channels.length,source:'import'};
}
class Capture {
 async prepare(onInterrupted){
  if(!root.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('マイク録音にはHTTPSまたはlocalhostと対応ブラウザが必要です。');
  const Context=root.AudioContext||root.webkitAudioContext;
  this.context=new Context();const unlocking=this.context.resume();
  try{
   this.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}});await unlocking;
   const rate=this.stream.getAudioTracks()[0].getSettings().sampleRate;
   if(rate&&rate!==this.context.sampleRate){await this.context.close();this.context=new Context({sampleRate:rate});await this.context.resume();if(this.context.sampleRate!==rate)throw Error('録音周波数を維持できません。この端末の録音設定では利用できません。');}
   await this.context.audioWorklet.addModule('./recording-worklet.js');
   this.node=new AudioWorkletNode(this.context,'pcm-capture');this.analyser=this.context.createAnalyser();this.analyser.fftSize=4096;
   this.source=this.context.createMediaStreamSource(this.stream);this.source.connect(this.analyser);this.analyser.connect(this.node);this.node.connect(this.context.destination);
   this.chunks=[];this.frames=0;this.node.port.onmessage=({data})=>{if(data.pcm){this.chunks.push(data.pcm);this.frames+=data.pcm.length;}if(data.stopped)this.stopped?.();};
   this.stream.getTracks().forEach(t=>t.onended=onInterrupted);this.context.onstatechange=()=>{if(this.context&&['suspended','interrupted'].includes(this.context.state))onInterrupted();};
  }catch(e){await this.close();throw e;}
 }
 start(){this.node.port.postMessage('start');}
 async stop(){
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('録音処理が中断されました。再録音してください。')),2500);this.stopped=()=>{clearTimeout(timer);resolve();};this.node.port.postMessage('stop');});
  if(!this.frames)throw Error('音声が記録されていません。再録音してください。');
  const pcm=new Float32Array(this.frames);let offset=0;for(const chunk of this.chunks){pcm.set(chunk,offset);offset+=chunk.length;}
  const rate=this.context.sampleRate;return {blob:wav([pcm],rate),duration:pcm.length/rate,sampleRate:rate,channels:1,source:'microphone'};
 }
 async close(){if(this.stream)this.stream.getTracks().forEach(t=>{t.onended=null;t.stop();});if(this.context){this.context.onstatechange=null;await this.context.close().catch(()=>{});}this.context=null;this.stream=null;this.chunks=[];}
}
root.LocalAudio={wav,sourceRate,importAudio,Capture};
})(globalThis);
