/* WAV and associated snapshots share a transaction on deletion. */
(function(root){
'use strict';
let database;
function open(){
 if(database)return database;
 database=new Promise((resolve,reject)=>{
  const request=indexedDB.open('hatsuon-audio-c6-test-v1',3);
  let blocked=false;
  request.onupgradeneeded=e=>{
   const db=request.result;
   if(e.oldVersion<1)db.createObjectStore('recordings',{keyPath:'id'}).createIndex('createdAt','createdAt');
   if(e.oldVersion<2)db.createObjectStore('analyses',{keyPath:'id'}).createIndex('recordingId','recordingId');
   if(e.oldVersion<3)db.createObjectStore('phonemeAnalyses',{keyPath:'id'}).createIndex('recordingId','recordingId');
  };
  request.onsuccess=()=>{
   const db=request.result;
   if(blocked){db.close();return;}
   db.onversionchange=()=>{db.close();database=null;};resolve(db);
  };
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>{blocked=true;reject(Error('別のタブを閉じてからページを開き直してください。'));};
 }).catch(error=>{database=null;throw error;});
 return database;
}
async function transaction(names,mode,action){
 const db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(names,mode);
  let result,failure;
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(failure||tx.error||Error('保存処理が中断されました。'));
  action(name=>tx.objectStore(name),value=>{result=value;},error=>{failure=error;tx.abort();});
 });
}
function single(name,mode,action){
 return transaction([name],mode,(store,done)=>{
  action(store(name)).onsuccess=e=>done(e.target.result);
 });
}
function list(name,index,key){
 return transaction([name],'readonly',(store,done)=>{
  const rows=[];
  store(name).index(index).openCursor(key,'prev').onsuccess=e=>{
   const c=e.target.result;
   if(!c){done(rows);return;}
   const {blob,result,...meta}=c.value;rows.push(meta);c.continue();
  };
 });
}
// Keep just one small summary per recording, even for older snapshots
// that contain full spectrograms. Never load all analysis arrays together.
function vowelHistory(excludeId){
 return transaction(['recordings','analyses'],'readonly',(store,done)=>{
  const latest=new Map();
  store('analyses').openCursor().onsuccess=e=>{
   const c=e.target.result;
   if(c){
    const {recordingId,savedAt,result}=c.value;
    const stable=result?.formants?.stable;
    const parts=result?.sequence?.confirmed?result.sequence.parts:null;
    const hasPoint=s=>Number.isFinite(s?.values?.[0])&&Number.isFinite(s?.values?.[1]);
    if(recordingId!==excludeId&&(parts?parts.some(p=>hasPoint(p.stable)):!result?.sequence&&hasPoint(stable))&&
       (!latest.has(recordingId)||latest.get(recordingId).savedAt<savedAt)){
     latest.set(recordingId,{savedAt,stable,parts,version:result.formants.version,channel:result.channel});
    }
    c.continue();return;
   }
   const rows=[];
   store('recordings').index('createdAt').openCursor(null,'prev').onsuccess=event=>{
    const item=event.target.result;
    if(!item){done(rows);return;}
    if(latest.has(item.primaryKey)){
     const {id,target,createdAt}=item.value;
     const {parts,...summary}=latest.get(id);
     if(parts)for(const p of parts)rows.push({id,createdAt,...summary,target:p.target,stable:p.stable});
     else rows.push({id,target,createdAt,...summary});
    }
    item.continue();
   };
  };
 });
}
root.RecordingStore={
 vowelHistory,
 save:record=>single('recordings','readwrite',s=>s.add(record)),
 get:id=>single('recordings','readonly',s=>s.get(id)),
 list:()=>list('recordings','createdAt'),
 snapshots:id=>list('analyses','recordingId',id).then(rows=>rows.sort((a,b)=>b.savedAt.localeCompare(a.savedAt))),
 snapshot:id=>single('analyses','readonly',s=>s.get(id)),
 phonemeResults:id=>list('phonemeAnalyses','recordingId',id).then(rows=>rows.sort((a,b)=>b.savedAt.localeCompare(a.savedAt))),
 savePhonemes:entry=>transaction(['recordings','phonemeAnalyses'],'readwrite',(store,done,abort)=>{
  store('recordings').getKey(entry.recordingId).onsuccess=e=>{
   if(e.target.result===undefined){abort(Error('録音が削除されたため音素結果を保存できません。'));return;}
   const id=crypto.randomUUID();store('phonemeAnalyses').add({...entry,id,savedAt:new Date().toISOString()});done(id);
  };
 }),
 saveAnalysis:result=>transaction(['recordings','analyses'],'readwrite',(store,done,abort)=>{
  const recordingId=result.recordingId;
  store('recordings').getKey(recordingId).onsuccess=e=>{
   if(e.target.result===undefined){abort(Error('録音が削除されたため保存できません。'));return;}
   const id=crypto.randomUUID();
   store('analyses').add({id,recordingId,savedAt:new Date().toISOString(),version:result.formants.version,start:result.start,end:result.end,channel:result.channel,result});
   done(id);
  };
 }),
 remove:id=>transaction(['recordings','analyses','phonemeAnalyses'],'readwrite',store=>{
  store('recordings').delete(id);
  store('analyses').index('recordingId').openKeyCursor(id).onsuccess=e=>{
   const c=e.target.result;if(c){store('analyses').delete(c.primaryKey);c.continue();}
  };
  store('phonemeAnalyses').index('recordingId').openKeyCursor(id).onsuccess=e=>{
   const c=e.target.result;if(c){store('phonemeAnalyses').delete(c.primaryKey);c.continue();}
  };
 })
};
})(globalThis);
