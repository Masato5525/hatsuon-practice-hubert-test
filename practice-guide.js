// Visual cues follow captured PCM time. No audio playback or network access.
(function(root){
'use strict';
const vowels=[...'あいうえお'];
function cue(target,seconds){
 const sequence=target===vowels.join('ー')+'ー';
 const index=sequence?Math.min(4,Math.floor(seconds/2.5)):0;
 const t=seconds-index*2.5,letter=sequence?vowels[index]:target;
 const phase=t<2?'speak':sequence&&index<4?'rest':'done';
 return {index,letter,phase,next:sequence?vowels[index+1]:null,progress:phase==='rest'?(t-2)*2:Math.min(1,t/2)};
}
function sound(stable){
 if(!stable)return '響きを測れませんでした。少し長めに声を出してみましょう。';
 if(stable.end-stable.start<.1-1e-8)return '測れた時間が短く、比較できません。少し長めに伸ばしてみましょう。';
 if(stable.reference||stable.sparseHarmonics)return '響きの測定に幅があります。声が高くF1を確かめにくい場合があります。長めに録音しても測れないときは、無理に声の高さを変えず、結果を保留してください。';
 const [f1,f2]=stable.values;
 return root.VowelCompare.compare({f1,f2,flags:[]});
}
function pitchText(p){
 const values=Array.from(p.f0).filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);
 if(values.length*p.parameters.hopSeconds<.3)return '声の高さを十分に測れませんでした。';
 const ratio=values[Math.floor(.9*(values.length-1))]/values[Math.floor(.1*(values.length-1))];
 return ratio<=1.10?'測れた部分では、声の高さの変化は小さめでした。':'測れた部分で声の高さが変化しました。';
}
root.PracticeGuide={cue,sound,pitchText};
if(!root.document)return;
const $=id=>document.getElementById(id);
let last='';
function paint(target,state,seconds=0,count=0){
 const box=$('voiceCue'),live=state==='recording',seq=target.length>1;
 const {letter,index,next,phase,progress}=cue(target,seconds);
 const mode=live?phase:state;
 const key=[target,mode,index,count].join('/');
 $('cueProgress').hidden=!live;
 $('cueProgress').value=progress;
 if(last===key)return;
 last=key;
 box.dataset.phase=mode;
 $('cueLetter').textContent=mode==='rest'?'休憩':letter;
 const action=mode==='speak'?'「'+letter+'ー」と伸ばしてください':mode==='rest'?'0.5秒休みましょう':mode==='done'?'録音停止を押してください':mode==='countdown'?'あと '+count+' 秒で「'+letter+'ー」から開始':mode==='permission'?'マイクを準備しています':seq?'「あー」から順番に発音します':'「'+letter+'ー」と伸ばします';
 $('cueAction').textContent=action;
 $('cueNext').textContent=live&&next?'次は「'+next+'」です':live?(phase==='done'?'まだ録音中です':'最後まで伸ばしましょう'):seq?'1音2秒ずつ、間は0.5秒休みます':'録音開始後、約2秒が目安です';
 for(const [i,item] of [...$('seqPrompt').children].entries()){
  item.setAttribute('aria-current',String(i===index&&mode!=='done'&&mode!=='rest'));
 }
}
function practice(item,r){
 const panel=$('nextPractice'),text=$('nextPracticeText'),actions=$('nextPracticeActions');
 actions.replaceChildren();
 const sequence=item.target.length>1,parts=sequence?r.sequence?.parts:[{target:item.target,stable:r.formants.stable}];
 if(sequence&&!r.sequence?.confirmed){panel.hidden=true;return;}
 panel.hidden=false;
 const usable=parts||[],short=usable.some(p=>!p.stable||p.stable.end-p.stable.start<.1-1e-8);
 const uncertain=usable.some(p=>p.stable?.reference||p.stable?.sparseHarmonics);
 text.textContent=short?'測れる時間が短い音があります。表示された母音を、少し長めに伸ばして録音してみましょう。':
  uncertain?'測定に幅がある音があります。周囲の音とマイクの距離を確認し、同じ母音をもう一度録音して比べてみましょう。':
  '教材の口・唇・舌の動きを見てから、同じ母音をもう一度録音し、前回の結果と比べてみましょう。';
 const letters=[...new Set(usable.map(p=>p.target).filter(v=>'あいうえお'.includes(v)))];
 for(const letter of letters){
  const button=document.createElement('button');
  button.type='button';button.textContent='「'+letter+'」の動きを見る';
  button.onclick=()=>{
   document.querySelector('[data-screen="learn"]').click();
   document.querySelector('[data-ch="'+letter+'"]')?.click();
   $('lesson').scrollIntoView({block:'start'});
  };
  actions.append(button);
 }
 const again=document.createElement('button');
 again.type='button';again.textContent='もう一度録音する';
 again.onclick=()=>{
  $('recordVowel').value=item.target;
  $('recordVowel').dispatchEvent(new Event('change'));
  $('capturePanel').scrollIntoView({block:'start'});
 };
 actions.append(again);
}
function summary(item,r){
 const sequence=item.target.length>1;
 const intro=$('simpleIntro'),list=$('simpleSounds'),hint=$('shortHint');
 const details=[];
 hint.hidden=true;hint.textContent='';
 list.replaceChildren();
 intro.textContent=sequence?'今回の練習　あ・い・う・え・お':'今回の練習　「'+item.target+'」';
 const parts=sequence?r.sequence?.parts:[{target:item.target,stable:r.formants.stable}];
 if(!parts)list.textContent='録音が短く5音に分けられません。全体を分析するか、各音を長めに録音してください。';
 else if(sequence&&!r.sequence.confirmed)list.textContent='下の波形で5音の区間を確認すると、各音の響きを表示します。';
 else for(const p of parts){
  const row=document.createElement('div'),v=document.createElement('b'),description=document.createElement('span');
  const candidate=root.VowelCompare.shortCandidate(p.stable,r);
  v.textContent=p.target;
  if(candidate){
   description.textContent='短い区間の参考候補は「'+candidate.name+'」です。長めに録音して確認してください。';
   details.push('「'+p.target+'」は'+Math.round((p.stable.end-p.stable.start)*1000)+'ミリ秒の'+candidate.count+'時点で「'+candidate.name+'」が共通の参考候補です。');
  }else description.textContent=sound(p.stable);row.append(v,description);list.append(row);
 }
 if(details.length){
  hint.textContent=details.join(' ')+' 短い区間のため、通常の候補と練習候補の集計には使いません。';
  hint.hidden=false;
 }
 practice(item,r);
 const t=r.pitch.voicedDuration;
 $('simpleTime').textContent=t>0?'約 '+t.toFixed(2)+' 秒':'測定できません';
 $('simpleHeight').textContent=pitchText(r.pitch);
 const range=r.start>0||r.end<r.info.duration-.001?'選択した '+r.start.toFixed(2)+'〜'+r.end.toFixed(2)+' 秒の範囲':'録音全体';
 $('simpleNote').textContent=(r.clipped?'録音の音が大きすぎる部分があります。マイクから少し離してみましょう。 ':'')+'長さと高さは'+range+'から推定しました。周囲の音も拾うことがあります。';
}
function mode(value){
 $('analysisPanel').dataset.mode=value;
 for(const b of $('analysisModes').children)b.setAttribute('aria-pressed',String(b.dataset.mode===value));
}
let initial='simple';
try{if(localStorage.getItem('c6-test-practiceAnalysisMode')==='detail')initial='detail';}catch{}
mode(initial);
for(const b of $('analysisModes').children)b.onclick=()=>{
 mode(b.dataset.mode);
 try{localStorage.setItem('c6-test-practiceAnalysisMode',b.dataset.mode);}catch{}
 requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
};
Object.assign(root.PracticeGuide,{paint,summary});
})(globalThis);
