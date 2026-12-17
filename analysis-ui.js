/* Analysis controller for manual review and post-recording analysis. */
(function(){
'use strict';const $=id=>document.getElementById(id);
let record=null,info=null,result=null,worker=null,epoch=0,working=false,specImage=null;
const status=text=>$('analysisStatus').textContent=text;
const dbText=x=>Number.isFinite(x)?x.toFixed(1)+' dBFS':'無音（−∞ dBFS）';
let automatic=false;
function quickStatus(text,retry=false){
 $('quickStatus').textContent=text;
 $('retryResult').hidden=!retry;
}
function quickActions(){
 const target=record.target,order='あいうえお',i=order.indexOf(target);
 const next=i>=0?order[i+1]:null;
 $('quickResult').hidden=false;
 $('repeatSound').textContent=i>=0?'「'+target+'」をもう一度':'5音をもう一度';
 $('nextSound').hidden=!next;
 $('nextSound').textContent=next?'次は「'+next+'」':'';
 $('repeatSound').onclick=()=>RecordingUI.startPractice(target);
 $('nextSound').onclick=()=>RecordingUI.startPractice(next);
 if(target===SequenceCore.target){
  quickStatus('録音を保存しました。5音の区間を確認してください。');
  const panel=$('sequencePanel');
  if(panel.hidden)quickStatus('録音を保存しました。5音に分けられません。各音を長めに録音してください。結果は未保存です。');
  (panel.hidden?$('analysisOverview'):panel).scrollIntoView({block:'start'});
 }else saveAutomatic();
}
function saveAutomatic(){
 $('analysisOverview').scrollIntoView({block:'start'});
 saveResult();
}
function controls(){
 for(const id of ['repeatSound','nextSound','retryResult'])$(id).disabled=working||saving;
$("seqEditor").disabled=saving||working;$('saveAnalysis').disabled=saved||saving||working||!result;$('loadAnalysis').disabled=working||saving||!record;for(const id of ['analysisStart','analysisRange','analysisReset','analysisChannel','analysisFrom','analysisTo','pitchFloor','pitchCeiling'])$(id).disabled=working||saving||!record;for(const id of ['analysisSeek','analysisPrev','analysisNext'])$(id).disabled=working||!result;if(result){$('analysisPrev').disabled=working||Number($('analysisSeek').value)===0;$('analysisNext').disabled=working||Number($('analysisSeek').value)===result.times.length-1;}$('analysisCancel').disabled=!working;window.RecordingUI?.setAnalysisBusy(working||saving);}
function clearResult(){automatic=false;$('quickResult').hidden=true;SequenceUI.clear();VowelMap.clear();window.UIAnalysis?.clear();saved=false;$('snapshotStatus').textContent='';result=null;specImage=null;$('analysisResults').hidden=true;controls();}
function cancel(){epoch++;worker?.terminate();worker=null;if(working){working=false;status('分析をキャンセルしました。保存音声は変更していません。');}controls();}
async function open(id,auto=false){if(window.RecordingUI.isBusy())return;cancel();const mine=epoch;clearResult();record=null;info=null;$('savedAnalyses').replaceChildren();$('analysisPanel').hidden=false;window.RecordingUI.showAnalysis();window.UIShell?.refreshAnalysis();$('analysisPanel').scrollIntoView({block:'start'});status('保存音声を確認しています…');working=true;controls();try{const item=await RecordingStore.get(id);if(!item)throw Error('録音が見つかりません。履歴を更新してください。');const metadata=await BasicAnalysis.inspect(item.blob);if(mine!==epoch)return;record=item;info=metadata;$('analysisTitle').textContent=`「${item.target}」 ${new Date(item.createdAt).toLocaleString('ja-JP')} ／ ${metadata.duration.toFixed(3)} 秒 ／ ${metadata.sampleRate} Hz`;$('analysisChannel').replaceChildren();for(let i=0;i<info.channels;i++){const option=document.createElement('option');option.value=i;option.textContent=`チャンネル ${i+1}`;$('analysisChannel').append(option);}$('analysisFrom').value='0';$('analysisTo').value=String(info.duration);$('analysisFrom').max=$('analysisTo').max=String(info.duration);working=false;controls();
 if(auto){
  for(const id of ['pitchFloor','pitchCeiling'])$(id).value=$(id).defaultValue;
  return run(true,true);
 }
 status('「分析する」を押すと、選んだ表示方法で結果を確認できます。');listSaved(id).catch(()=>{if(record?.id===id)status('保存結果の一覧を取得できません。再分析は可能です。');});}catch(e){if(mine===epoch){working=false;record=null;$('analysisTitle').textContent='音声を開けません';status(e.message);}}finally{if(mine===epoch)controls();}}
async function run(full=false,auto=false){if(working||!record||window.RecordingUI.isBusy())return;if(full){$('analysisFrom').value=0;$('analysisTo').value=String(info.duration);}const start=Number($('analysisFrom').value),end=Number($('analysisTo').value),channel=Number($('analysisChannel').value);if(!$('analysisFrom').value||!$('analysisTo').value||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>info.duration||end<=start){status('開始・終了を音声の範囲内で指定してください（開始 < 終了）。');return;}
 const pitchFloor=Number($('pitchFloor').value),pitchCeiling=Number($('pitchCeiling').value);if(!Number.isFinite(pitchFloor)||!Number.isFinite(pitchCeiling)||pitchFloor<40||pitchFloor>500||pitchCeiling<100||pitchCeiling>1000||pitchCeiling<pitchFloor*2){status('F0範囲は下限40〜500 Hz、上限100〜1000 Hz、上限は下限の2倍以上にしてください。');return;}
 clearResult();working=true;controls();const mine=++epoch;$('analysisProgress').value=0;status('準備中…');
 try{const current=await RecordingStore.get(record.id);if(mine!==epoch)return;if(!current)throw Error('この音声は削除されています。履歴を更新してください。');if(!window.Worker)throw Error('このブラウザでは分析用Workerを利用できません。');worker=new Worker('./analysis-worker.js');worker.onmessage=({data})=>{if(mine!==epoch)return;if(data.type==='progress'){$('analysisProgress').value=data.value;status(`分析中 ${data.value}% — 端末内で処理しています`);}else if(data.type==='result'){result=data.result;worker.terminate();worker=null;working=false;$('analysisProgress').value=100;status('分析完了。発音の正否を判定するものではありません。');automatic=auto;showResult();controls();if(auto)quickActions();}else if(data.type==='error')fail(data.message,mine);};worker.onerror=e=>{e.preventDefault();fail('分析処理を実行できません。ページを開き直すか、短い区間で再試行してください。',mine);};worker.postMessage({blob:current.blob,options:{recordingId:record.id,start,end,channel,pitchFloor,pitchCeiling}});
 }catch(e){fail(e.message,mine);}}
function fail(message,mine){if(mine!==epoch)return;worker?.terminate();worker=null;working=false;status(message);controls();}
function showResult(){const r=result;$('analysisResults').hidden=false;$('analysisSeek').max=r.times.length-1;$('analysisSeek').value=0;$('analysisSummary').textContent=`区間の長さ：${r.duration.toFixed(3)} 秒 ／ 区間RMS：${dbText(r.rmsDb)} ／ 最大振幅：${r.peak.toFixed(5)}（0〜1）`;$('analysisWarnings').textContent=r.warnings.join(' ')||'波形・録音レベル・周波数成分を表示しています。母音や発音の正しさを識別した結果ではありません。';$('analysisMethod').textContent=`方式：${r.engineVersion} ／ チャンネル${r.channel+1} ／ Hann窓25 ms・間隔10 ms ／ FFT ${r.parameters.fftSize}点（周波数間隔 ${(r.info.sampleRate/r.parameters.fftSize).toFixed(1)} Hz）。区間末尾の25 ms未満の窓は周波数の信頼性が低くなります。ゼロ詰めで実際の周波数分解能は向上しません。音量は録音の相対レベル（dBFS）で、音圧dB SPLではありません。`;specImage=document.createElement('canvas');specImage.width=r.columns;specImage.height=r.freqBins;const context=specImage.getContext('2d'),pixels=context.createImageData(r.columns,r.freqBins);for(let x=0;x<r.columns;x++)for(let y=0;y<r.freqBins;y++){const value=r.spectrum[x*r.freqBins+y],t=Math.max(0,Math.min(1,(value+100)/100)),p=((r.freqBins-1-y)*r.columns+x)*4;const c=t<.5?[12+30*t,24+250*t,50+200*t]:[27+440*(t-.5),149+150*(t-.5),150-240*(t-.5)];pixels.data.set([...c.map(n=>Math.round(n)),255],p);}context.putImageData(pixels,0,0);showPitch();showFormants();render();SequenceUI.open(record,r,()=>{
 saved=false;
 if(automatic){
  controls();
  quickStatus('区間を確認すると結果を保存します。');
  if(r.sequence?.confirmed)queueMicrotask(()=>{if(result===r&&automatic&&r.sequence.confirmed)saveAutomatic();});
  return;
 }
controls();$("snapshotStatus").textContent="区間の変更を保存するには「分析結果を保存」を押してください。";});SequenceUI.cursor();PracticeGuide.summary(record,r);window.UIAnalysis?.update(record,r);}
function chart(id,top,bottom){const canvas=$(id),w=Math.max(240,canvas.getBoundingClientRect().width),h=220,dpr=window.devicePixelRatio||1;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);const area={x:48,y:20,w:w-60,h:160};ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.font='11px system-ui';ctx.fillStyle='#38505d';ctx.textAlign='right';ctx.fillText(top,43,25);ctx.fillText(bottom,43,182);ctx.strokeStyle='#d2dfe3';ctx.strokeRect(area.x,area.y,area.w,area.h);ctx.textAlign='left';ctx.fillText(result.start.toFixed(2)+'秒',area.x,203);ctx.textAlign='center';ctx.fillText(((result.start+result.end)/2).toFixed(2),area.x+area.w/2,203);ctx.textAlign='right';ctx.fillText(result.end.toFixed(2)+'秒',area.x+area.w,203);return {ctx,...area};}
function cursor(c,time){const x=c.x+(time-result.start)/result.duration*c.w;c.ctx.strokeStyle='#c54b16';c.ctx.lineWidth=1.5;c.ctx.setLineDash([4,3]);c.ctx.beginPath();c.ctx.moveTo(x,c.y);c.ctx.lineTo(x,c.y+c.h);c.ctx.stroke();c.ctx.setLineDash([]);}
function render(){if(!result||$('analysisPanel').hidden||$('analysisScreen').hidden)return;const r=result,index=Number($('analysisSeek').value),time=r.times[index];let c=chart('analysisWave','+1','−1');c.ctx.strokeStyle='#087c78';c.ctx.beginPath();for(let i=0;i<r.waveColumns;i++){const x=c.x+(i+.5)*c.w/r.waveColumns;c.ctx.moveTo(x,c.y+(1-r.waveMax[i])*c.h/2);c.ctx.lineTo(x,c.y+(1-r.waveMin[i])*c.h/2);if(r.waveMin[i]===r.waveMax[i]){c.ctx.moveTo(x-c.w/r.waveColumns/2,c.y+(1-r.waveMin[i])*c.h/2);c.ctx.lineTo(x+c.w/r.waveColumns/2,c.y+(1-r.waveMin[i])*c.h/2);}}c.ctx.stroke();cursor(c,time);
 c=chart('analysisLevel','0 dBFS','−100');c.ctx.strokeStyle='#086e99';c.ctx.lineWidth=1.5;c.ctx.beginPath();for(let i=0;i<r.rms.length;i++){const x=c.x+(r.times[i]-r.start)/r.duration*c.w,y=c.y+Math.max(0,Math.min(100,-r.rms[i]))/100*c.h;i?c.ctx.lineTo(x,y):c.ctx.moveTo(x,y);}c.ctx.stroke();cursor(c,time);
 c=chart('analysisSpectrum',r.parameters.frequencyMax+' Hz','0');c.ctx.imageSmoothingEnabled=false;c.ctx.drawImage(specImage,c.x,c.y,c.w,c.h);cursor(c,time);
 const column=Math.min(r.columns-1,Math.floor(index*r.columns/r.times.length));let strongest=-Infinity,band=0;for(let y=0;y<r.freqBins;y++){const value=r.spectrum[column*r.freqBins+y];if(value>strongest){strongest=value;band=y;}}const low=band*r.parameters.frequencyMax/r.freqBins,high=(band+1)*r.parameters.frequencyMax/r.freqBins;
 $('analysisValues').textContent=`時刻 ${time.toFixed(3)} 秒から最大25 ms：RMS ${dbText(r.rms[index])} ／ ピーク振幅 ${r.peaks[index].toFixed(5)}。表示時間列の最大スペクトル：${Number.isFinite(strongest)?`${low.toFixed(0)}〜${high.toFixed(0)} Hz ／ ${strongest.toFixed(1)} dBFS`:'測定値なし（無音または短すぎる窓）'}。周波数帯と時間列を集約した値で、F0・フォルマントではありません。`;
 renderPitch(time);drawFormants(time);SequenceUI.cursor();
 $('analysisSeek').setAttribute('aria-valuetext',time.toFixed(3)+'秒');$('analysisPrev').disabled=working||index===0;$('analysisNext').disabled=working||index===r.times.length-1;
}

function showPitch(){const p=result.pitch;if(!p)return;const time=value=>value===null?'推定不能':value.toFixed(3)+' 秒';$('pitchSummary').textContent='推定開始：'+time(p.onset)+' ／ 推定終了：'+time(p.offset)+' ／ 開始から終了まで：'+time(p.span)+' ／ 推定発声時間（周期性を確認できた区間の合計）：'+time(p.voicedDuration);$('pitchWarnings').textContent=p.warnings.join(' ');$('pitchMethod').textContent='方式：'+p.engineVersion+' ／ 探索 '+p.parameters.floor+'〜'+p.parameters.ceiling+' Hz ／ 窓 '+(p.parameters.windowSeconds*1000).toFixed(1)+' ms・刻み '+(p.parameters.hopSeconds*1000).toFixed(2)+' ms。測定できない区間は線をつなぎません。範囲外の声は推定できない場合があります。';const list=$('pitchSegments');list.replaceChildren();for(const segment of p.segments.slice(0,100)){const row=document.createElement('li');row.textContent=segment.start.toFixed(3)+'〜'+segment.end.toFixed(3)+' 秒：'+p.labels[segment.status];list.append(row);}$('pitchSegmentCount').textContent=p.segments.length>100?'区間一覧は先頭100件を表示（全'+p.segments.length+'件）。全体はグラフと時刻操作で確認できます。':'区間一覧（'+p.segments.length+'件）';}
function renderPitch(time){const p=result.pitch;if(!p)return;const index=Math.max(0,Math.min(p.times.length-1,Math.round((time-result.start)/p.parameters.hopSeconds))),value=p.f0[index];$('pitchSelected').textContent='F0の窓中心 '+p.times[index].toFixed(3)+' 秒：'+(Number.isFinite(value)?value.toFixed(1)+' Hz ／ ':'F0：— ／ ')+p.labels[p.states[index]];let c=chart('analysisPitch',p.parameters.ceiling+' Hz',p.parameters.floor+' Hz');c.ctx.strokeStyle='#087c78';c.ctx.lineWidth=2;c.ctx.beginPath();let connected=false;for(let i=0;i<p.f0.length;i++){if(!Number.isFinite(p.f0[i])){connected=false;continue;}const x=c.x+(p.times[i]-result.start)/result.duration*c.w,y=c.y+(p.parameters.ceiling-p.f0[i])/(p.parameters.ceiling-p.parameters.floor)*c.h;connected?c.ctx.lineTo(x,y):c.ctx.moveTo(x,y);connected=true;}c.ctx.stroke();cursor(c,time);c=chart('analysisVoicing','区間','');const colors=['#d6dee4','#087c78','#e8b24a','#eef1f4','#b6bfd0'];for(const segment of p.segments){const x=c.x+(segment.start-result.start)/result.duration*c.w,width=(segment.end-segment.start)/result.duration*c.w;c.ctx.fillStyle=colors[segment.status];c.ctx.fillRect(x,c.y+40,Math.max(.5,width),60);}cursor(c,time);}


let saved=false,saving=false;
function formatFormants(values){
 return values.map((v,k)=>'F'+(k+1)+' '+(Number.isFinite(v)?Math.round(v)+' Hz':'—')).join(' ／ ');
}
function showFormants(){
 const f=result.formants,s=f.stable;
 $('formantMedian').textContent=s?(s.end-s.start<.1-1e-8?'短い区間の参考値（100ミリ秒未満） ':'安定区間 ')+s.start.toFixed(3)+'〜'+s.end.toFixed(3)+' 秒の中央値　'+formatFormants(s.values)+(s.values[2]===null?'（F3は信頼性不足）':''):
 '代表値は測定不能です。F1とF2が約'+Math.round((f.parameters.minimumStableSeconds??.1)*1000)+'ミリ秒以上安定した区間を確認できません。';
 if(s?.reference)$('formantMedian').textContent='F2の候補が複数あるため参考値です。'+$('formantMedian').textContent;
 if(s?.sparseHarmonics)$('formantMedian').textContent+='　声が高く、F1がずれる可能性があります。F1は参考値です。';
 $('formantVersion').textContent='分析方式 '+f.version+' ／ 分析用サンプリング周波数 '+f.parameters.rate+' Hz'+(f.states.includes(4)?' ／ 参考値は '+f.parameters.referenceRate+' Hz でも照合。グラフの薄い帯は参考値の区間です。':'');
}
function drawFormants(time){
 const f=result.formants,p=result.pitch,c=chart('formantGraph','4500 Hz','0');
 const index=Math.min(p.times.length-1,Math.max(0,Math.round((time-result.start)/p.parameters.hopSeconds)));
 const reasons=['測定不能（周期性を確認できない区間）','測定不能（区間端）','信頼性が低いため非表示','推定値','参考値（F2の候補が複数あり、F3は非表示）'];
 $('formantSelected').textContent=p.times[index].toFixed(3)+' 秒　'+reasons[f.states[index]]+'　'+formatFormants(f.tracks.map(t=>t[index]))+(f.states[index]===3&&!Number.isFinite(f.tracks[2][index])?'　F3は測定不能':'');
 const ctx=c.ctx;
 for(let hz=1000;hz<=4000;hz+=1000){
  const y=c.y+(1-hz/4500)*c.h;
  ctx.fillText(String(hz),43,y+4);ctx.fillStyle='#e0e8ed';ctx.fillRect(c.x,y,c.w,1);ctx.fillStyle='#38505d';
 }
 ctx.fillStyle='rgba(175,110,0,.16)';
 f.states.forEach((state,i)=>{
  if(state!==4)return;
  const t=p.times[i]-result.start;
  ctx.fillRect(c.x+t*c.w/result.duration,c.y,Math.min(p.parameters.hopSeconds,result.duration-t)*c.w/result.duration,c.h);
 });
 f.tracks.forEach((track,k)=>{
  ctx.strokeStyle=['#087c78','#984512','#634398'][k];ctx.lineWidth=2;
  ctx.setLineDash([[],[7,4],[2,3]][k]);ctx.beginPath();
  let connected=false;
  for(let i=0;i<track.length;i++){
   if(!Number.isFinite(track[i])){connected=false;continue;}
   const x=c.x+(p.times[i]-result.start)*c.w/result.duration,y=c.y+(1-track[i]/4500)*c.h;
   if(connected)ctx.lineTo(x,y);else ctx.moveTo(x,y);
   connected=true;
  }
  ctx.stroke();
 });
 cursor(c,time);
}
async function listSaved(id){
 const rows=await RecordingStore.snapshots(id);
 if(record?.id!==id)return;
 const select=$('savedAnalyses');
 select.replaceChildren(new Option('保存した結果（'+rows.length+'件）',''));
 for(const row of rows)select.add(new Option(new Date(row.savedAt).toLocaleString('ja-JP')+' ／ '+row.start.toFixed(2)+'〜'+row.end.toFixed(2)+'秒 ／ ch'+(row.channel+1)+' ／ '+row.version,row.id));
 select.disabled=!rows.length;
}
$('retryResult').onclick=$('saveAnalysis').onclick=saveResult;
async function saveResult(){
 if(!result||saving||saved)return;
 if(record.target===SequenceCore.target&&(SequenceUI.editing()||!result.sequence?.confirmed)){
  $('snapshotStatus').textContent='5音の区間を反映し、確認してから保存してください。';return;
 }
 const current=result;
 saving=true;controls();
 if(automatic)quickStatus('録音を保存しました。分析結果を保存中…');
 try{
  await RecordingStore.saveAnalysis(current);
  if(current!==result)return;
  saved=true;if(automatic)quickStatus('録音と分析結果を端末に保存しました。');$('snapshotStatus').textContent='この分析結果を端末に保存しました。';
  try{await listSaved(current.recordingId);}catch{$('snapshotStatus').textContent+='一覧は履歴から開き直してください。';}
 }catch(e){if(result===current&&automatic)quickStatus('録音は保存済みです。分析結果は未保存です。'+(e.name==='QuotaExceededError'?'空き容量を確認してください。':''),true);if(result===current)$('snapshotStatus').textContent='分析結果を保存できません。'+(e.name==='QuotaExceededError'?'端末の空き容量を確認してください。':e.message);}
 finally{saving=false;controls();}
};
$('loadAnalysis').onclick=async()=>{
 const id=$('savedAnalyses').value;
 if(!id||working||saving||window.RecordingUI.isBusy()){status('保存した結果を選んでください。');return;}
 const mine=++epoch;
 try{
  const row=await RecordingStore.snapshot(id);
  if(mine!==epoch)return;
  if(!row||row.recordingId!==record.id)throw Error('保存した結果が見つかりません。');
  automatic=false;$('quickResult').hidden=true;result=row.result;saved=true;
  $('analysisFrom').value=result.start;$('analysisTo').value=result.end;
  $('analysisChannel').value=result.channel;
  $('pitchFloor').value=result.pitch.parameters.floor;$('pitchCeiling').value=result.pitch.parameters.ceiling;
  $('analysisProgress').value=100;
  showResult();controls();status('保存した結果を表示中です。');
  $('snapshotStatus').textContent='保存日時 '+new Date(row.savedAt).toLocaleString('ja-JP');
 }catch(e){if(mine===epoch)status(e.message);}
};
function forget(id){
 if(record?.id!==id){VowelMap.forget(id);return;}
 cancel();record=null;info=null;clearResult();$('analysisPanel').hidden=true;window.UIShell?.refreshAnalysis();
}

$('analysisStart').onclick=()=>run();$('analysisRange').onclick=()=>run();$('analysisReset').onclick=()=>run(true);$('analysisCancel').onclick=cancel;$('analysisBack').onclick=()=>{cancel();document.querySelector('[data-screen="history"]').click();};$('analysisChannel').onchange=()=>{clearResult();status('チャンネルを変更しました。「分析する」を押してください。');};for(const id of ['analysisFrom','analysisTo','pitchFloor','pitchCeiling'])$(id).oninput=()=>{clearResult();status('設定を変更しました。「区間を表示」を押してください。');};$('analysisSeek').oninput=render;$('analysisPrev').onclick=()=>{$('analysisSeek').value=Math.max(0,Number($('analysisSeek').value)-1);render();};$('analysisNext').onclick=()=>{$('analysisSeek').value=Math.min(result.times.length-1,Number($('analysisSeek').value)+1);render();};window.addEventListener('resize',render);document.querySelector('[data-screen="analysis"]').addEventListener('click',()=>requestAnimationFrame(render));window.addEventListener('pagehide',cancel);window.AnalysisUI={open,cancel,forget};controls();
})();
