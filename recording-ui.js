(function(){
'use strict';const el=id=>document.getElementById(id),buttons=[...document.querySelectorAll('[data-screen]')];
let analysisLocked=false,normalStop=false;
for(const id of ['autoSave','autoAnalyze']){
 const option=el(id),key='c6-test-hatsuon.'+id;
 try{option.checked=localStorage.getItem(key)!=='off';}catch{}
 option.onchange=()=>{try{localStorage.setItem(key,option.checked?'on':'off');}catch{message('設定はこの画面でのみ有効です。');}};
}
let state='idle',capture=null,draft=null,draftURL=null,historyURL=null,token=0,raf=0,createdAt,target;
const busy=()=>analysisLocked||!['idle','preview'].includes(state),format=n=>(n/1024/1024).toFixed(2)+' MB';
function message(text){el('recordStatus').textContent=text;}
function updateCue(){
 const ready=state==='idle';
 el('voiceCue').hidden=state==='preview'||state==='processing';
 if(ready||state==='permission')PracticeGuide.paint(el('recordVowel').value,state);
}
el('recordVowel').addEventListener('change',updateCue);
function controls(){updateCue();el('recordScreen').dataset.state=state;const locked=busy();el('autoSave').disabled=locked;el('autoAnalyze').disabled=locked;el('recordStart').disabled=locked;el('recordStop').disabled=!['permission','countdown','recording'].includes(state);el('recordStop').textContent=state==='recording'?'■ 録音停止':'キャンセル';el('recordVowel').disabled=locked||!!draft;el('audioFile').disabled=locked;el('recordSave').disabled=!draft||locked;el('saveAndAnalyze').disabled=!draft||locked;el('recordAgain').disabled=!draft||locked;el('draftDownload').hidden=!draft;buttons.forEach(b=>b.disabled=locked);el('recordStart').disabled=locked||!!draft;}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function filename(r){return '発音_'+r.target+'_'+new Date(r.createdAt).toISOString().replace(/[:.]/g,'-')+'.wav';}
function clearDraft(){el('recordTime').textContent='0.0 秒';draft=null;if(draftURL)URL.revokeObjectURL(draftURL);draftURL=null;el('recordPreview').pause();el('recordPreview').removeAttribute('src');el('recordPreview').load();el('draftInfo').textContent='';el('previewBox').hidden=true;state='idle';controls();}
function preview(audio,normal=false){normalStop=normal;draft={...audio,id:crypto.randomUUID(),createdAt,target,size:audio.blob.size};draftURL=URL.createObjectURL(audio.blob);el('recordPreview').src=draftURL;el('previewBox').hidden=false;el('draftInfo').textContent=`「${target}」 ${audio.duration.toFixed(2)} 秒 ／ ${audio.sampleRate} Hz ／ ${format(audio.blob.size)} ／ 未保存`;state='preview';controls();message('録音内容を確認し「端末に保存」を押してください。');}
function errorText(e){return ({NotAllowedError:'マイクが許可されていません。ブラウザ・端末のマイク設定で許可してから再試行してください。',NotFoundError:'マイクが見つかりません。接続を確認してください。',NotReadableError:'マイクを開始できません。他のアプリの使用状況を確認してください。',QuotaExceededError:'保存容量が不足しています。WAVをダウンロードして保管し、不要な履歴を個別に削除してください。',SecurityError:'ブラウザのセキュリティ設定で利用できません。'}[e.name]||e.message||'処理に失敗しました。再試行してください。');}
function draw(){if(state!=='recording')return;PracticeGuide.paint(target,state,capture.frames/capture.context.sampleRate);const samples=new Float32Array(capture.analyser.fftSize);capture.analyser.getFloatTimeDomainData(samples);const canvas=el('recordWave'),ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='#087c78';ctx.lineWidth=2;ctx.beginPath();samples.forEach((n,i)=>{const x=i/(samples.length-1)*canvas.width,y=(1-n)*canvas.height/2;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();el('recordTime').textContent=(capture.frames/capture.context.sampleRate).toFixed(1)+' 秒';if(capture.frames/capture.context.sampleRate>=300){stop('5分に達したため停止しました。');return;}raf=requestAnimationFrame(draw);}
async function stop(reason){if(state==='permission'||state==='countdown'){token++;state='idle';const old=capture;capture=null;await old?.close();message('録音をキャンセルしました。');controls();return;}if(state!=='recording')return;state='processing';controls();cancelAnimationFrame(raf);if(target==='い')window.LiveUI?.detach();const old=capture;
 let audio;
 try{audio=await old.stop();}
 catch(e){state='idle';message(errorText(e));}
 finally{await old.close();capture=null;controls();}
 if(!audio)return;
 preview(audio,!reason);
 if(reason)message(reason+' 内容を確認して保存してください。');
 else if(el('autoSave').checked)await saveDraft();
}
el('recordStart').onclick=async()=>{const mine=++token;state='permission';el('recordTime').textContent='0.0 秒';target=el('recordVowel').value;controls();el('capturePanel').scrollIntoView({block:'center'});message('マイクの利用許可を確認しています…');const session=new LocalAudio.Capture();capture=session;try{await session.prepare(()=>stop('マイクまたは音声処理が中断されました。'));if(mine!==token){await session.close();return;}state='countdown';controls();el('capturePanel').scrollIntoView({block:'center'});for(let n=3;n>0;n--){PracticeGuide.paint(target,state,0,n);message(`録音開始まで ${n}`);await new Promise(r=>setTimeout(r,1000));if(mine!==token)return;}createdAt=new Date().toISOString();session.start();state='recording';message('● 録音中');controls();if(target==='い')window.LiveUI?.attach(session);draw();}catch(e){window.LiveUI?.detach();await session.close();if(mine!==token)return;capture=null;state='idle';message(errorText(e));controls();}};
el('recordStop').onclick=()=>stop();
el('recordAgain').onclick=()=>{if(!confirm('未保存の音声を破棄して、録音または取り込みをやり直しますか？'))return;clearDraft();message('準備できました。録音開始またはファイル取り込みを選んでください。');};
el('audioFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;if(draft&&!confirm('未保存の音声を破棄して取り込みますか？'))return;clearDraft();state='processing';target=el('recordVowel').value;createdAt=new Date().toISOString();controls();message('音声を端末内でWAVに変換しています…');try{preview(await LocalAudio.importAudio(file));}catch(err){state='idle';message(errorText(err));controls();}};
async function saveDraft(forceAnalyze=false){
 if(!draft||busy())return;
 const id=draft.id,analyze=forceAnalyze||normalStop&&el('autoAnalyze').checked;
 state='saving';controls();message('録音を端末に保存しています…');
 try{await RecordingStore.save(draft);}
 catch(e){state='preview';message(errorText(e)+' 録音は未保存です。「端末に保存」で再試行できます。');controls();return;}
 clearDraft();message('端末に保存しました。「練習履歴」で確認できます。');
 if(analyze)await window.AnalysisUI.open(id,true);
 refresh();
}
el('recordSave').onclick=()=>saveDraft();el('saveAndAnalyze').onclick=()=>saveDraft(true);
function startPractice(value){
 if(busy()||draft||!value)return;
 document.querySelector('[data-screen=record]').click();
 el('recordVowel').value=value;
 el('recordVowel').dispatchEvent(new Event('change'));
 el('recordStart').click();
}
el('draftDownload').onclick=()=>download(draft.blob,filename(draft));
async function refresh(){try{const rows=await RecordingStore.list(),filter=el('historyVowel').value,list=el('recordList');list.replaceChildren();const shown=rows.filter(r=>!filter||r.target===filter);el('historyStatus').textContent=shown.length?`${shown.length} 件（新しい順）`:'録音履歴はありません。';for(const r of shown){const article=document.createElement('article');article.className='tile recordingItem';const heading=document.createElement('h3');heading.textContent=`「${r.target}」 ${new Date(r.createdAt).toLocaleString('ja-JP')}`;const meta=document.createElement('p');meta.textContent=`${r.duration.toFixed(2)} 秒 ／ ${r.sampleRate} Hz ／ ${format(r.size)} ／ ${r.source==='import'?'取り込み':'録音'}`;const actions=document.createElement('div');actions.className='tools';for(const [label,action] of [['再生',async()=>{const record=await RecordingStore.get(r.id);if(!record)throw Error('録音が見つかりません。履歴を更新してください。');const player=el('historyPlayer');player.pause();if(historyURL)URL.revokeObjectURL(historyURL);historyURL=URL.createObjectURL(record.blob);player.src=historyURL;el('historyPlaying').textContent=`選択中：「${r.target}」 ${new Date(r.createdAt).toLocaleString('ja-JP')}`;try{await player.play();}catch{el('historyStatus').textContent='再生ボタンを押してください。';}}],['WAV出力',async()=>{const record=await RecordingStore.get(r.id);if(!record)throw Error('録音が見つかりません。');download(record.blob,filename(r));}],['削除',async()=>{if(!confirm(`「${r.target}」 ${new Date(r.createdAt).toLocaleString('ja-JP')} の音声と関連する分析結果をすべて削除しますか？元に戻せません。`))return;await RecordingStore.remove(r.id);window.AnalysisUI?.forget(r.id);el('historyPlayer').pause();el('historyPlayer').removeAttribute('src');el('historyPlayer').load();el('historyPlaying').textContent='';if(historyURL)URL.revokeObjectURL(historyURL);historyURL=null;await refresh();}]]){const b=document.createElement('button');b.textContent=label;b.onclick=async()=>{b.disabled=true;try{await action();}catch(e){el('historyStatus').textContent=errorText(e);}finally{b.disabled=false;}};actions.append(b);}const analyzeButton=document.createElement('button');analyzeButton.textContent='分析';analyzeButton.dataset.analyze=r.id;analyzeButton.onclick=()=>window.AnalysisUI.open(r.id);actions.append(analyzeButton);article.append(heading,meta,actions);list.append(article);}const bytes=rows.reduce((n,r)=>n+r.size,0);el('storageSize').textContent=`保存音声：${rows.length} 件 ／ ${format(bytes)}`;try{const estimate=await navigator.storage?.estimate?.();if(estimate?.quota)el('storageSize').textContent+=` ｜ サイト全体の使用量（概算）：${format(estimate.usage||0)} / ${format(estimate.quota)}`;}catch{} }catch(e){el('historyStatus').textContent='履歴を読み込めません：'+errorText(e);}}
buttons.forEach(b=>b.onclick=()=>{if(busy())return;const screen=b.dataset.screen;for(const name of ['home','learn','record','analysis','history'])el(name+'Screen').hidden=name!==screen;buttons.forEach(x=>{x.setAttribute('aria-current',x===b?'page':'false');x.classList.toggle('active',x===b);});document.querySelectorAll('audio').forEach(a=>a.pause());if(screen!=='learn'&&el('animPlay')?.textContent.includes('一時停止'))el('animPlay').click();if(screen==='history')refresh();if(screen==='analysis')window.UIShell?.refreshAnalysis();window.scrollTo(0,0);});
document.querySelectorAll('.quickLinks a').forEach(a=>a.addEventListener('click',e=>{if(busy()){e.preventDefault();return;}buttons[0].click();}));
el('historyVowel').onchange=refresh;el('refreshHistory').onclick=refresh;
el('persistAudio').onclick=async()=>{try{message('');const granted=await navigator.storage?.persist?.();el('historyStatus').textContent=granted?'永続保存が許可されました。':'永続保存は許可されなかったか、ブラウザが未対応です。必要な音声はWAV出力で保管してください。';}catch(e){el('historyStatus').textContent=errorText(e);}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('画面が非表示になったため停止しました。');});
window.addEventListener('beforeunload',e=>{if(draft||busy()){e.preventDefault();e.returnValue='';}});
window.addEventListener('pagehide',()=>{token++;capture?.close();});window.RecordingUI={startPractice,isBusy:busy,setAnalysisBusy:value=>{analysisLocked=value;controls();},showRecord:()=>document.querySelector('[data-screen=record]').click(),showAnalysis:()=>document.querySelector('[data-screen=analysis]').click()};controls();refresh();
})();
