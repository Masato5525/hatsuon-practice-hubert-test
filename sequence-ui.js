(function(){
'use strict';
const $=id=>document.getElementById(id);
const {target,vowels,build}=SequenceCore;
let data,record,index=0,changed,editing=false;
function prompt(){
 const on=$('recordVowel').value===target;
 $('seqPrompt').hidden=!on;
}
$('recordVowel').addEventListener('change',prompt);
prompt();
function draw(){
 const canvas=$('seqWave'),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const x=t=>w*(t-data.start)/data.duration;
 ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
 data.sequence.parts.forEach((p,i)=>{
  ctx.fillStyle=i===index?'#ade2d8':i%2?'#e5ebf6':'#f2f5f6';
  ctx.fillRect(x(p.start),0,x(p.end)-x(p.start),h);
  ctx.fillStyle='#153740';ctx.font='bold 30px system-ui';ctx.textAlign='center';
  ctx.fillText(p.target,x((p.start+p.end)/2),31);
 });
 const scale=59/Math.max(.01,data.peak);
 ctx.fillStyle='#145b61';
 for(let j=0;j<data.waveColumns;j++){
  ctx.fillRect(j*w/data.waveColumns,102-scale*data.waveMax[j],Math.ceil(w/data.waveColumns),Math.max(1,(data.waveMax[j]-data.waveMin[j])*scale));
 }
 const p=data.sequence.parts[index];
 ctx.strokeStyle='#0c4b45';ctx.lineWidth=5;ctx.strokeRect(x(p.start),3,x(p.end)-x(p.start),h-6);
 ctx.fillStyle='#bf4500';ctx.fillRect(x(data.times[Number($('analysisSeek').value)]),0,4,h);
}
function render(){
 editing=false;
 const seq=data.sequence;PracticeGuide.summary(record,data);
 $('seqGuide').textContent=({gaps:'音の切れ目から分割しました。',changes:'響きの変化や休止から分割しました。',equal:'切れ目が不明なため仮に5等分しました。各区間を調整してください。',manual:'手動で調整した区間です。'})[seq.mode]+'「あいうえお」の順と仮定しています。文字は認識結果ではありません。';
 $('seqChoices').replaceChildren();$('seqSummary').replaceChildren();
 seq.parts.forEach((p,i)=>{
  const s=p.stable,ref=s&&(s.reference||s.sparseHarmonics||s.end-s.start<.1-1e-8);
  const hz=s?'F1 '+Math.round(s.values[0])+' Hz　F2 '+Math.round(s.values[1])+' Hz'+(ref?' ※参考値':''):'測定不能';
  for(const id of ['seqChoices','seqSummary']){
   const b=document.createElement('button');
   b.type='button';b.setAttribute('aria-pressed',String(i===index));
   b.textContent=id==='seqChoices'?p.target:p.target+'　'+p.start.toFixed(3)+'〜'+p.end.toFixed(3)+' 秒　'+hz;
   b.onclick=()=>{
    if(editing&&!confirm('未反映の入力を取り消して区間を選びますか？'))return;
    index=i;render();
   };
   $(id).append(b);
  }
 });
 const p=seq.parts[index];
 $('seqStart').value=p.start.toFixed(3);$('seqEnd').value=p.end.toFixed(3);
 $('seqLegend').textContent='「'+p.target+'」の区間';
 $('seqConfirm').disabled=!!seq.confirmed;
 $('seqMessage').textContent=seq.confirmed?'確認済み。母音マップで5音を確認できます。':'区間は仮の設定です。確認後に母音マップを表示します。';
 $('vowelMap').hidden=!seq.confirmed;
 $('formantMedian').textContent='選択中　'+$('seqSummary').children[index].textContent;
 draw();
 if(seq.confirmed)VowelMap.show(record,data,index);
 window.UIAnalysis?.update(record,data);
}
function update(seq){
 data.sequence=seq;
 changed();
 render();
}
function open(item,r,onChange){
 data=r;record=item;index=0;changed=onChange;editing=false;
 const active=item.target===target;
 $('sequencePanel').hidden=!active;$('vowelMap').hidden=active;
 if(!active){VowelMap.show(item,r);return;}
 if(!r.sequence)r.sequence=build(r);
 if(!r.sequence){
  $('sequencePanel').hidden=true;
  $('formantMedian').textContent='5音に分けるには区間が短すぎます。全体を選ぶか、各音を長めに発音してください。';
  return;
 }
 render();
}
function cursor(){
 if(!data?.sequence||$('sequencePanel').hidden)return;
 const time=data.times[Number($('analysisSeek').value)];
 $('seqCursor').textContent='選択時刻 '+time.toFixed(3)+' 秒';
 draw();
}
$('seqWave').onclick=e=>{
 const rect=e.currentTarget.getBoundingClientRect();
 const t=data.start+data.duration*(e.clientX-rect.left)/rect.width;
 const seek=$('analysisSeek');
 seek.value=Math.round((t-data.start)*data.info.sampleRate/data.parameters.hopSamples);
 seek.dispatchEvent(new Event('input'));
};
$('analysisSeek').addEventListener('input',cursor);
$('seqFrom').onclick=()=>{$('seqStart').value=data.times[Number($('analysisSeek').value)].toFixed(3);pending();};
$('seqTo').onclick=()=>{$('seqEnd').value=data.times[Number($('analysisSeek').value)].toFixed(3);pending();};
function pending(){
 editing=true;
 $('seqMessage').textContent='未反映です。「区間を反映」を押してください。';
 $('seqConfirm').disabled=true;
}
$('seqStart').oninput=$('seqEnd').oninput=pending;
$('seqApply').onclick=()=>{
 const ranges=data.sequence.parts.map(({start,end})=>({start,end}));
 const p=ranges[index];
 p.start=$('seqStart').valueAsNumber;p.end=$('seqEnd').valueAsNumber;
 if(Math.abs(p.start-data.start)<.00051)p.start=data.start;
 if(Math.abs(p.end-data.end)<.00051)p.end=data.end;
 if(index>0)ranges[index-1].end=Math.min(ranges[index-1].end,p.start);
 if(index<4)ranges[index+1].start=Math.max(ranges[index+1].start,p.end);
 const next=build(data,{mode:'manual',ranges});
 if(!next){$('seqMessage').textContent='全5音が分析範囲に収まり、それぞれ0.06秒以上になるように入力してください。';return;}
 update(next);
};
$('seqReset').onclick=()=>{
 if((editing||data.sequence.mode==='manual')&&!confirm('入力や修正を取り消して自動案に戻しますか？'))return;
 update(build(data));
};
$('seqConfirm').onclick=()=>{
 update({...data.sequence,confirmed:true});
 if($('quickResult').hidden&&$('analysisPanel').dataset.mode==='simple')$('simpleReport').scrollIntoView({block:'start'});
};
window.SequenceUI={open,cursor,editing:()=>editing,clear(){
 data=null;record=null;changed=null;editing=false;$('sequencePanel').hidden=true;
}};
})();
