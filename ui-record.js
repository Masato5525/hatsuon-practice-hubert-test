// Keep the existing recorder and live map, with one clear recording flow.
(function(){
'use strict';
const $=id=>document.getElementById(id),screen=$('recordScreen'),panel=$('recordHeading').parentElement;
$('recordHeading').textContent='発音練習・録音';
const shortIntro=document.createElement('p');shortIntro.className='recordIntro';shortIntro.textContent='声とグラフを見ながら録音します。';panel.querySelector('#recordHeading').after(shortIntro);
const target=$('recordVowel'),targetBox=document.createElement('div');targetBox.className='recordTarget';
targetBox.innerHTML='<strong id="recordTargetTitle"></strong><p id="recordTip"></p>';
target.after(targetBox);
const capture=$('capturePanel'),live=$('livePanel'),buttons=$('recButtons');
const metrics=document.createElement('div');metrics.className='recordMetrics';metrics.append($('recordStatus'),$('elapsed'));$('voiceCue').after(metrics);
buttons.after(live);capture.append($('previewBox'));
const analyze=document.createElement('button');analyze.type='button';analyze.id='saveAndAnalyze';analyze.textContent='保存して分析する';
$('recordSave').before(analyze);
const settings=document.createElement('details');settings.className='recordSettings';
settings.innerHTML='<summary>録音と保存の設定・音声ファイルの取り込み</summary>';
const options=panel.querySelector('.autoOptions'),file=$('audioFile'),fileLabel=panel.querySelector('label[for="audioFile"]');
const fileBox=file.parentElement,fileHelp=fileBox.nextElementSibling;
const introductions=[...panel.querySelectorAll(':scope > p')].filter(p=>p!==shortIntro).slice(0,2);
settings.append(...introductions,options,fileLabel,fileBox,fileHelp);panel.querySelector('hr')?.remove();panel.append(settings);
function update(){
 const value=target.value,item=data.find(row=>row.ch===value),vowel=value==='い';
 $('recordTargetTitle').textContent='「'+value+'」を発音';
 $('recordTip').textContent=vowel?'「いー」と伸ばし、唇を軽く横へ。':item?item.act.split('。')[0]+'。':'あー → いー → うー → えー → おーの順に発音します。';
 screen.classList.toggle('recordI',vowel);
 live.hidden=!vowel;$('recordWave').hidden=vowel;
}
target.addEventListener('change',update);update();
})();
