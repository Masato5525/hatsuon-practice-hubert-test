(()=>{
'use strict';
const $=id=>document.getElementById(id);
const section=$('historyScreen'),list=$('recordList');
if(!section||!list)return;
const controls=$('historyVowel').parentElement;
const from=document.createElement('input'),to=document.createElement('input');
from.id='historyDateFrom';to.id='historyDateTo';from.type=to.type='date';
for(const [label,input] of [['開始日',from],['終了日',to]]){
 const wrapper=document.createElement('label');wrapper.className='historyDate';wrapper.textContent=label;wrapper.append(input);controls.append(wrapper);
}
const clear=document.createElement('button');clear.type='button';clear.id='clearHistoryFilters';clear.textContent='絞り込みを解除';controls.append(clear);
const overview=document.createElement('section');overview.id='historyOverview';overview.className='historyOverview';overview.setAttribute('aria-label','練習の概要');
section.querySelector('.panel').insertBefore(overview,controls);
const trend=document.createElement('section');trend.id='historyTrend';trend.className='historyTrend';trend.innerHTML='<h3>音響値の推移</h3><p class="muted">F1・F2の変化を表示します。値だけで発音の正誤や改善を判定するものではありません。</p><div id="historyTrendBody"></div>';
list.after(trend);
const storage=document.createElement('details');storage.className='historyStorage';storage.innerHTML='<summary>保存容量とデータ管理</summary>';
const panel=section.querySelector('.panel');
for(const node of [$('storageSize'),$('storageSize').nextElementSibling,$('persistAudio'),$('refreshHistory')])storage.append(node);
panel.append(storage);
function dateKey(value){const d=new Date(value);return Number.isNaN(d.getTime())?'':`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function textNode(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
let generation=0;
async function render(){
 const token=++generation;
 try{
  const rows=await RecordingStore.list();if(token!==generation)return;
  const target=$('historyVowel').value,start=from.value,end=to.value;
  const matching=rows.filter(r=>(!target||r.target===target)&&(!start||dateKey(r.createdAt)>=start)&&(!end||dateKey(r.createdAt)<=end));
  const visible=new Set(matching.map(r=>r.id));
  const original=rows.filter(r=>!target||r.target===target);
  [...list.querySelectorAll('.recordingItem')].forEach((item,i)=>{item.hidden=!visible.has(original[i]?.id);});
  const count=matching.length,seconds=matching.reduce((n,r)=>n+(Number(r.duration)||0),0);
  overview.replaceChildren();
  const totals=textNode('p',`表示中：${count} 件 ／ 練習時間 ${seconds.toFixed(1)} 秒`);totals.className='historyTotals';overview.append(totals);
  const counts=new Map();for(const r of matching)counts.set(r.target,(counts.get(r.target)||0)+1);
  const detail=textNode('p',counts.size?[...counts].map(([letter,n])=>`「${letter}」${n}回`).join('　'):'該当する録音はありません。');detail.className='historyCounts';overview.append(detail);
  $('historyStatus').textContent=count?`${count} 件（新しい順）`:'該当する録音はありません。';
  const summaries=await RecordingStore.vowelHistory();if(token!==generation)return;
  const byId=new Map(matching.map(r=>[r.id,r]));
  const comparable=summaries.filter(s=>byId.has(s.id)&&'あいうえお'.includes(s.target)&&s.target.length===1&&Number.isFinite(s.stable?.values?.[0])&&Number.isFinite(s.stable?.values?.[1]));
  const trendTarget='あいうえお'.includes(target)&&target.length===1?target:('あいうえお'.split('').find(v=>comparable.filter(s=>s.target===v).length>=2)||'あいうえお'.split('').find(v=>comparable.some(s=>s.target===v)));
  const trendRows=comparable.filter(s=>s.target===trendTarget).sort((a,b)=>new Date(a.createdAt)-new Date(b.createdAt)).slice(-10);
  const body=$('historyTrendBody');body.replaceChildren();
  if(!trendTarget||trendRows.length<2){body.append(textNode('p','比較できる同じ母音の分析結果が2件以上ありません。'));return;}
  body.append(textNode('p',`「${trendTarget}」の直近${trendRows.length}件（古い順）`));
  const table=document.createElement('table');table.className='historyTrendTable';
  const head=document.createElement('tr');for(const title of ['日付','F1 (Hz)','F2 (Hz)'])head.append(textNode('th',title));table.append(head);
  for(const r of trendRows){const tr=document.createElement('tr');for(const value of [dateKey(r.createdAt),Math.round(r.stable.values[0]),Math.round(r.stable.values[1])])tr.append(textNode('td',String(value)));table.append(tr);}body.append(table);
 }catch(e){$('historyStatus').textContent=`履歴の集計を表示できません：${e.message||e}`;}
}
let timer;const schedule=()=>{clearTimeout(timer);timer=setTimeout(render,0);};
new MutationObserver(schedule).observe(list,{childList:true});
for(const input of [from,to])input.addEventListener('change',schedule);
clear.onclick=()=>{$('historyVowel').value='';from.value='';to.value='';$('historyVowel').dispatchEvent(new Event('change'));};
$('historyVowel').addEventListener('change',schedule);
$('refreshHistory').addEventListener('click',schedule);
schedule();
})();
