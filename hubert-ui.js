(function(){
'use strict';
const targets={'あ':['a'],'か':['k','a'],'た':['t','a'],'な':['n','a'],'ま':['m','a']};
const card=document.createElement('section');card.className='hubertCard panel';card.id='hubertCard';
card.innerHTML='<h3>音素の確認（検証版）</h3><p>録音後、必要なときだけ端末内でモデルを動かします。初回は約63 MBを取得します。</p><div class="tools"><button type="button" id="hubertRun">音素を確認</button><button type="button" id="hubertCancel" hidden>中止</button></div><p id="hubertStatus" role="status" aria-live="polite"></p><div id="hubertOutput" hidden><p id="hubertTokens"></p><p id="hubertParts"></p><p id="hubertNote"></p><details><summary>音素ごとの上位候補</summary><div id="hubertCandidates"></div><p>PADは音素がないフレームを表します。数値はモデル内部の出力で、発音の正解率や聞き取り確率ではありません。</p></details></div><p id="hubertCache"></p>';
document.getElementById('analysisPanel').append(card);
const attribution=document.createElement('p');attribution.className='muted';
attribution.innerHTML='モデル：<a href="https://huggingface.co/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX" target="_blank" rel="noopener">Japanese HuBERT v4 ONNX</a>。<a href="./licenses/MODEL-APACHE-2.0.txt">モデルのライセンス</a>。リンクを開かなくても分析音声は送信されません。';
card.append(attribution);
const $=id=>document.getElementById(id),run=$('hubertRun'),stop=$('hubertCancel');
let selected=null,worker=null,serial=0;
for(const letter of ['か','た','な','ま']){
 const option=new Option(letter,letter),record=$('recordVowel');record.add(option);
 const history=$('historyVowel');if(history)history.add(new Option(letter,letter));
}
function cancel(){serial++;worker?.terminate();worker=null;stop.hidden=true;run.disabled=!selected||!(selected.target in targets);}
function render(entry){
 $('hubertOutput').hidden=false;
 const tokens=entry.tokens||[];
 $('hubertTokens').textContent=tokens.length?'モデルが出した音素列：'+tokens.join(' '):'モデルが出した音素列：認識不能';
 const vowels=['a','i','u','e','o','I','U'];
 const vowel=tokens.find(t=>vowels.includes(t));
 const consonant=tokens[0]&&!vowels.includes(tokens[0])&&!['PAD','sil','pau','cl'].includes(tokens[0])?tokens[0]:null;
 $('hubertParts').textContent='子音：'+(selected.target==='あ'?'対象なし':consonant||'認識なし')+' ／ 母音：'+(vowel||'認識なし');
 $('hubertNote').textContent=!tokens.length?'認識不能です。発音が誤っているという意味ではありません。':
  tokens.join(' ')===targets[selected.target].join(' ')?'練習文字と同じ音素列が出ました。発音の正しさは判定できません。':
  'モデルの出力が練習文字の音素列と異なります。発音の誤りとは限りません。';
 const container=$('hubertCandidates');container.replaceChildren();
 for(const [i,row] of (entry.runs||[]).entries()){
  const p=document.createElement('p');p.textContent=`${i+1}. ${row.token}：`+row.candidates.map(x=>`${x.token} ${x.meanLogit.toFixed(2)}`).join(' ／ ');container.append(p);
 }
}
async function cacheStatus(){
 try{const base=new URL('./',location.href),model=new URL('models/air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX/onnx/model_q4.onnx',base);
  const isIos=/iPhone|iPad/.test(navigator.userAgent),version=Number(/OS (\d+)_/.exec(navigator.userAgent)?.[1]||0);
  const name=isIos&&version<26?'ort-wasm-simd-threaded':'ort-wasm-simd-threaded.asyncify';
  const wasm=new URL(`vendor/${name}.wasm`,base);
  const ready=await caches.match(model.href)&&await caches.match(wasm.href);
  $('hubertCache').textContent=ready?'モデルと実行ファイルは端末に保存済みです。オフライン分析を試せます。':'モデルのオフライン準備は未完了です。初回は通信が必要です。';
 }catch{$('hubertCache').textContent='キャッシュ状態を確認できません。';}
}
async function select(id){
 cancel();selected=null;card.hidden=false;$('hubertOutput').hidden=true;$('hubertStatus').textContent='録音を確認しています…';run.disabled=true;
 const mine=serial;
 try{const record=await RecordingStore.get(id);if(mine!==serial)return;
  if(!record){$('hubertStatus').textContent='録音が見つかりません。';return;}
  selected={id,target:record.target};
  if(!(record.target in targets)){$('hubertStatus').textContent='初期検証では「あ・か・た・な・ま」の単音録音だけに対応します。';return;}
  $('hubertStatus').textContent='「'+record.target+'」の保存音声を確認できます。';run.disabled=false;
  const [saved]=await RecordingStore.phonemeResults(id);if(mine!==serial)return;
  if(saved){render(saved);$('hubertStatus').textContent='保存済みの音素結果を表示しています。再分析もできます。';}
  cacheStatus();
 }catch(e){if(mine===serial)$('hubertStatus').textContent='録音を開けません：'+e.message;}
}
run.onclick=async()=>{
 if(!selected||worker)return;
 const id=selected.id,mine=++serial;run.disabled=true;stop.hidden=false;$('hubertOutput').hidden=true;
 $('hubertStatus').textContent='保存音声を確認しています…';
 try{const record=await RecordingStore.get(id);if(mine!==serial)return;
  if(!record)throw Error('録音が削除されています。');
  if(!window.Worker)throw Error('このブラウザはWorkerに対応していません。');
  worker=new Worker('./hubert-worker.js',{type:'module'});
  worker.onmessage=async({data})=>{
   if(mine!==serial)return;
   if(data.type==='progress'){$('hubertStatus').textContent=data.text;return;}
   if(data.type==='error'){$('hubertStatus').textContent='音素を確認できません：'+data.message;cancel();return;}
   if(data.type==='result'){
    const entry={recordingId:id,target:selected.target,...data.result};
    render(entry);$('hubertStatus').textContent='端末内での分析が終わりました。結果を保存しています…';
    worker?.terminate();worker=null;stop.hidden=true;run.disabled=false;
    try{await RecordingStore.savePhonemes(entry);if(mine===serial)$('hubertStatus').textContent='音素結果を端末に保存しました。';}
    catch(e){if(mine===serial)$('hubertStatus').textContent='結果は表示中ですが保存できません：'+e.message;}
    cacheStatus();
   }
  };
  worker.onerror=e=>{e.preventDefault();if(mine===serial){$('hubertStatus').textContent='モデルを実行できませんでした。';cancel();}};
  worker.postMessage({type:'analyze',blob:record.blob});
 }catch(e){if(mine===serial){$('hubertStatus').textContent='音素を確認できません：'+e.message;cancel();}}
};
stop.onclick=()=>{cancel();$('hubertStatus').textContent='中止しました。録音と既存の音響分析は残ります。';};
const oldOpen=window.AnalysisUI.open,oldForget=window.AnalysisUI.forget;
window.AnalysisUI.open=(id,auto)=>{select(id);return oldOpen(id,auto);};
window.AnalysisUI.forget=id=>{if(selected?.id===id){cancel();selected=null;card.hidden=true;}return oldForget(id);};
document.querySelectorAll('[data-screen]').forEach(button=>button.addEventListener('click',()=>{if(button.dataset.screen!=='analysis'&&worker){cancel();$('hubertStatus').textContent='画面を移動したため音素分析を中止しました。';}}));
window.addEventListener('pagehide',cancel);
})();
