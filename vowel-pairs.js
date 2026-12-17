// Compare a learner's recordings, independently of the research samples.
(function(root){
'use strict';
const vowels=[...'あいうえお'];
function median(numbers){
 const sorted=numbers.slice().sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
 return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
}
const minimum=3,margin=.02; // Provisional display rules, not pronunciation thresholds.
function centers(sets,session){
 return sets.map((rows,i)=>({
  target:vowels[i],count:rows.length,current:rows.some(p=>session.includes(p)),
  f1:rows.length?median(rows.map(p=>p.f1)):null,f2:rows.length?median(rows.map(p=>p.f2)):null
 }));
}
function rank(groups){
 const usable=groups.filter(g=>g.count);
 const pairs=[];
 for(const [i,a] of usable.entries())for(const b of usable.slice(i+1)){
  const distance=Math.hypot(Math.log(a.f1/b.f1),Math.log(a.f2/b.f2));
  pairs.push({label:a.target+'・'+b.target,distance,similarity:Math.exp(-distance)});
 }
 return pairs.sort((a,b)=>a.distance-b.distance);
}
function assess(sets,pairs){
 const result={state:'few',minimum,margin,checks:0,choice:null};
 if(pairs.length<3)return result;
 const clear=ranked=>ranked[0].similarity-ranked[1].similarity>=margin;
 if(!clear(pairs))return {...result,state:'close'};
 if(sets.some(rows=>rows.length&&rows.length<minimum))return {...result,state:'short'};
 // One ID can contribute all five vowels. Omit the entire recording together.
 const ids=new Set(sets.flat().map(p=>p.id));
 for(const id of ids){
  const subset=sets.map(rows=>rows.filter(p=>p.id!==id));
  const other=rank(centers(subset,[]));
  result.checks++;
  if(other[0].label!==pairs[0].label||!clear(other))return {...result,state:'variable'};
 }
 return {...result,state:'stable',choice:pairs[0].label};
}
function summarize(session,history,version){
 const sets=vowels.map(target=>{
  const rows=[],seen=new Set();
  // Current selection first, then history (newest first), once per recording.
  for(const p of [...session,...history]){
   if(!p||p.target!==target||!version||p.version!==version||p.flags.length||
      !Number.isFinite(p.f1)||!Number.isFinite(p.f2)||p.f1<=0||p.f2<=p.f1||seen.has(p.id))continue;
   rows.push(p);seen.add(p.id);
   if(rows.length===5)break;
  }
  return rows;
 });
 const groups=centers(sets,session),pairs=rank(groups);
 return {groups,pairs,stability:assess(sets,pairs)};
}
root.VowelPairs={summarize};
})(globalThis);
