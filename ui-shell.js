// Five-screen navigation. Existing content is moved, so its event handlers and saved data remain intact.
(function(){
'use strict';
const $=id=>document.getElementById(id);
const home=$('practiceScreen'),record=$('recordScreen'),history=$('historyScreen');
home.id='homeScreen';
const learn=document.createElement('main');learn.id='learnScreen';learn.hidden=true;
const lesson=$('lesson');learn.append(lesson);home.after(learn);
const selector=$('kanaSelector');
for(const child of [...home.children])if(!child.contains(selector))learn.append(child);
const oldLayout=selector.parentElement;home.append(selector);oldLayout.remove();
const focus=document.createElement('section');focus.className='panel homeFocus';
focus.innerHTML='<h2>今の練習文字</h2><p class="homeFocusLetter" id="homeFocusLetter">あ</p><p id="homeFocusNote">五十音から文字を選んでください。</p><button type="button" class="homeStart" id="homeStart">練習を始める →</button><p class="homeLast" id="homeLast">前回の録音を確認しています…</p>';
home.prepend(focus);
const extra=document.createElement('details');extra.className='homeExtra';extra.innerHTML='<summary>練習記録の管理</summary>';
extra.append($('export'),$('storage'));selector.append(extra);
const analysis=document.createElement('main');analysis.id='analysisScreen';analysis.hidden=true;
const panel=$('analysisPanel');analysis.append(panel);
const empty=document.createElement('section');empty.className='panel';empty.id='analysisEmpty';
empty.innerHTML='<h2>音声分析</h2><p>分析する録音を選んでください。</p><div class="tools"><button type="button" data-go="record">録音へ</button><button type="button" data-go="history">履歴へ</button></div>';
analysis.prepend(empty);record.after(analysis);
const nav=document.querySelector('.screenNav');
const icons={
 home:'<path d="m3 10 9-7 9 7v11h-7v-7h-4v7H3Z"/>',
 learn:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15"/>',
 record:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"/>',
 analysis:'<path d="M3 21h18M6 17v-5m4 5V8m4 9v-3m4 3V5M4 10l5-4 5 5 6-8"/>',
 history:'<path d="M3 11a9 9 0 1 1 1 6M3 4v7h7m2-4v5l4 2"/>'
};
nav.innerHTML=[['home','ホーム'],['learn','学習'],['record','録音'],['analysis','分析'],['history','履歴']].map(([id,label])=>`<button type="button" data-screen="${id}" aria-controls="${id}Screen" aria-label="${label}" aria-current="${id==='home'?'page':'false'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg><span>${label}</span></button>`).join('');
nav.querySelector('[data-screen=home]').classList.add('active');
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>nav.querySelector(`[data-screen=${b.dataset.go}]`).click());
const updateFocus=()=>{$('homeFocusLetter').textContent=selected;$('homeFocusNote').textContent='選択中：「'+selected+'」';};
const refreshLast=async()=>{try{const [last]=await RecordingStore.list();$('homeLast').textContent=last?'前回の録音：「'+last.target+'」 '+new Date(last.createdAt).toLocaleString('ja-JP'):'前回の録音：まだありません';}catch{$('homeLast').textContent='前回の録音を読み込めませんでした。';}};
$('homeStart').onclick=()=>nav.querySelector('[data-screen=learn]').click();
home.addEventListener('click',e=>{if(e.target.closest('#grid button,#basic,#extra'))queueMicrotask(updateFocus);},true);
nav.querySelector('[data-screen=home]').addEventListener('click',()=>{updateFocus();refreshLast();});
learn.addEventListener('click',e=>{if(e.target.closest('.backToGrid')){e.preventDefault();nav.querySelector('[data-screen=home]').click();}});
document.addEventListener('DOMContentLoaded',()=>{updateFocus();refreshLast();});
window.UIShell={refreshAnalysis:()=>{empty.hidden=!panel.hidden;}};
const quick=document.querySelector('.quickLinks a[href="#lesson"]');
quick?.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();nav.querySelector('[data-screen=learn]').click();},true);
})();
