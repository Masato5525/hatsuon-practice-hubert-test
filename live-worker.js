importScripts('./formant-core.js');
self.onmessage=({data})=>{
 try{self.postMessage({id:data.id,point:FormantAnalysis.liveFrame(data.pcm,data.rate)});}
 catch(e){self.postMessage({id:data.id,point:null,error:e.message});}
};