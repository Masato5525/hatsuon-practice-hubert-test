// Change VERSION when publishing a new release.
const VERSION='hatsuon-c6-hubert-test-v1';
const PREFIX='hatsuon-'+self.registration.scope+'-';
const CACHE=PREFIX+VERSION;
const MODEL_CACHE=PREFIX+'hubert-model-v1';
const ASSETS=['./hubert-ui.css?v=c6-1','./hubert-ui.js?v=c6-1','./hubert-worker.js','./vendor/transformers.web.js','./models/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX/config.json','./models/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX/preprocessor_config.json','./models/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX/vocab.json','./','./index.html','./ui-shell.css?v=32','./ui-shell.js?v=29','./ui-learn.css?v=30','./ui-learn.js?v=30','./ui-record.css?v=31','./ui-record.js?v=31','./ui-analysis.css?v=32','./ui-analysis.js?v=32','./ui-history.css?v=34','./ui-history.js?v=34','./articulation-animation.js','./recording-audio.js?v=31','./recording-store.js','./practice-guide.css?v=21','./practice-guide.js?v=28','./recording-ui.js?v=31','./recording-worklet.js','./analysis-core.js','./analysis-worker.js','./consonant-core.js','./ka-core.js','./na-core.js','./pitch-core.js','./formant-core.js','./formant-core.js?v=23','./live-ui.css?v=27','./live-stability.js?v=26','./live-feedback.js?v=25','./live-ui.js?v=31','./live-worker.js?v=23','./vowel-map.css?v=22','./vowel-data.js','./vowel-compare.js?v=19','./sequence-core.js','./sequence-ui.js?v=32','./vowel-pairs.js?v=18','./vowel-map.js?v=22','./analysis-ui.js?v=32','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(a=>new Request(new URL(a,self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE&&k!==MODEL_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const req=e.request;if(req.method!=='GET')return;
 if(req.url.startsWith(self.registration.scope)&&/\/(?:onnx\/model_q4\.onnx|vendor\/ort-wasm-simd-threaded(?:\.asyncify)?\.(?:mjs|wasm))$/.test(new URL(req.url).pathname)){
  e.respondWith(caches.open(MODEL_CACHE).then(async c=>{const hit=await c.match(req);if(hit)return hit;const response=await fetch(req);if(response.ok){try{await c.put(req,response.clone());}catch{}}return response;}));return;
 }
 const urls=ASSETS.map(a=>new URL(a,self.registration.scope).href);
 if(req.mode==='navigate'&&req.url.startsWith(self.registration.scope)){
  e.respondWith(fetch(req).then(r=>{if(!r.ok)throw Error('Navigation failed');const copy=r.clone();return caches.open(CACHE).then(c=>c.put(req,copy)).then(()=>r);}).catch(()=>caches.open(CACHE).then(async c=>(await c.match(req))||(await c.match('./index.html'))||Response.error())));return;
 }
 if(!urls.includes(req.url))return;
 e.respondWith(caches.open(CACHE).then(async c=>(await c.match(req))||fetch(req)));
});
