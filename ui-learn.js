// Arrange the existing lesson without changing its teaching data or animation logic.
(function(){
'use strict';
const lesson=document.getElementById('lesson'),learn=document.getElementById('learnScreen');
const resources=document.createElement('details');resources.className='learnResources';
resources.innerHTML='<summary>使い方・日常語・参考資料</summary>';
for(const item of [...learn.children])if(item!==lesson)resources.append(item);
learn.append(resources);
function arrange(){
 if(lesson.querySelector('.learnKey'))return;
 const hero=lesson.querySelector('.hero'),animation=lesson.querySelector('.animTile'),explanation=animation?.parentElement;
 if(!hero||!animation||!explanation)return;
 const item=data.find(row=>row.ch===selected);if(!item)return;
 const key=document.createElement('section');key.className='learnKey';
 const heading=document.createElement('h3');heading.textContent='発音のポイント';key.append(heading);
 const points=[['舌',item.tongue],['唇',item.lip],['息',item.air],['声のタイミング',item.voice]];
 for(const [label,value] of points){const box=document.createElement('div');box.className='learnKeyItem';const name=document.createElement('strong');name.textContent=label;const text=document.createElement('span');text.textContent=value;box.append(name,text);key.append(box);}
 const action=document.createElement('div');action.className='learnAction';
 const button=document.createElement('button');button.type='button';button.textContent='発音練習・録音へ →';
 button.onclick=()=>{
  if('あいうえお'.includes(selected)){const target=document.getElementById('recordVowel');target.value=selected;target.dispatchEvent(new Event('change'));}
  document.querySelector('[data-screen=record]').click();
 };
 action.append(button);
 if(!'あいうえお'.includes(selected)){const note=document.createElement('small');note.textContent='録音できる対象は現在、母音5音です。';action.append(note);}
 const more=document.createElement('details');more.className='learnMore';more.innerHTML='<summary>詳しい発音の説明と練習手順</summary>';
 more.append(lesson.querySelector('.rowPicker'),explanation,lesson.querySelector('.practice'));
 const children=[...lesson.children];const first=children.findIndex(el=>el.tagName==='H3'&&el.textContent.includes('練習記録'));
 const last=children.findIndex(el=>el.classList.contains('nav'));
 const notes=document.createElement('details');notes.className='learnMore';notes.innerHTML='<summary>練習メモ・確認記録</summary>';
 if(first>=0&&last>first)notes.append(...children.slice(first,last));
 hero.after(key,animation,action,more,notes);
}
new MutationObserver(arrange).observe(lesson,{childList:true});
arrange();
})();
