// Present existing measurements first; keep detailed charts and settings available.
(function(){
'use strict';
const $=id=>document.getElementById(id),panel=$('analysisPanel'),results=$('analysisResults');
const overview=document.createElement('section');overview.id='analysisOverview';
overview.innerHTML='<h3>今回の分析で分かったこと</h3><dl><div><dt>練習した文字</dt><dd id="overviewTarget"></dd></div><div><dt>響きが近い候補</dt><dd id="overviewCandidate"></dd></div><div><dt>発音の評価</dt><dd>未対応。正誤や聞き取りやすさは判定していません。</dd></div><div><dt>主な問題点</dt><dd id="overviewIssue"></dd></div><div><dt>次に試すこと</dt><dd id="overviewTip"></dd></div></dl>';
const graph=document.createElement('section');graph.id='analysisMainGraph';
graph.innerHTML='<h3>主なグラフ</h3><p id="analysisGraphEmpty" hidden>5音の区間を確認すると母音マップを表示します。</p>';
const map=$('vowelMap');graph.append(map);
const mapMore=document.createElement('details');mapMore.className='analysisMore';mapMore.innerHTML='<summary>過去との比較・母音同士の比較</summary>';
mapMore.append($('previousComparison'),$('pairPanel'));map.append(mapMore);
const simple=$('simpleReport'),practice=$('nextPractice'),sequence=$('sequencePanel');
results.prepend(overview);$('quickResult').after($('analysisModes'),sequence,graph,practice,simple);
panel.querySelector('#analysisTitle').after(results);
const details=document.createElement('details');details.id='analysisDetails';details.className='analysisMore';
details.innerHTML='<summary>音響データの詳細（波形・スペクトログラム・F0・F1〜F3）</summary>';
details.append(...results.querySelectorAll(':scope > .detailOnly'));results.append(details);
details.open=panel.dataset.mode==='detail';
details.addEventListener('toggle',()=>{if(details.open)requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));});
for(const button of $('analysisModes').children)button.addEventListener('click',()=>{details.open=button.dataset.mode==='detail';});
const setup=document.createElement('details');setup.id='analysisSetup';setup.className='analysisMore';
setup.innerHTML='<summary>分析設定・保存済みの結果</summary>';
const savedLabel=panel.querySelector('label[for="savedAnalyses"]'),savedTools=$('savedAnalyses').closest('.tools');
setup.append(savedLabel,savedTools,panel.querySelector(':scope > .detailOnly'));$('analysisProgress').after(setup);
const actions=document.createElement('div');actions.id='analysisActions';actions.className='tools';
actions.innerHTML='<button type="button" id="analysisRepeat">もう一度練習する</button><button type="button" id="analysisLearn">発音方法を確認する</button><button type="button" id="analysisHistory">練習履歴を見る</button>';
results.append(actions);
let current=null;
$('analysisRepeat').onclick=()=>{if(current)RecordingUI.startPractice(current.target);};
$('analysisLearn').onclick=()=>{if(!current)return;const letter=data.some(item=>item.ch===current.target)?current.target:'あ';choose(letter,false);document.querySelector('[data-screen=learn]').click();};
$('analysisHistory').onclick=()=>document.querySelector('[data-screen=history]').click();
function update(item,result){
 current=item;
 $('overviewTarget').textContent='「'+item.target+'」';
 const candidate=$('simpleSounds').querySelector('span');
 $('overviewCandidate').textContent=item.target.length>1?'各音の参考候補は下の一覧で確認できます。':candidate?.textContent||$('simpleSounds').textContent||'判定不能';
 $('overviewIssue').textContent=result.clipped?'録音レベルが大きすぎる部分があります。':'判定不能。音声だけでは問題点を特定できません。';
 $('overviewTip').textContent=$('nextPracticeText').textContent||'測定可能な声を録音し、教材の動きも確認してください。';
 $('analysisGraphEmpty').hidden=!map.hidden;
}
window.UIAnalysis={update,clear:()=>{current=null;}};
})();
