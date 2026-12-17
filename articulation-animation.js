/* All 71 lessons: independent educational geometry, not measured anatomy.
 * Each frame starts a phase; geometry interpolates toward the next frame.
 * Separate closure and release phases keep airflow out of closed passages.
 */
'use strict';
const ArticulationAnimation = (() => {
  const xs = [96, 105, 130, 155, 180, 205, 225];
  const roofX = [88, 105, 130, 155, 180, 205, 225];
  const roofY = [98, 80, 69, 65, 69, 81, 99];
  const smooth = t => t * t * (3 - 2 * t);
  const mix = (a,b,t) => a+(b-a)*t;
  function ceiling(x) {
    const i = Math.max(0, Math.min(5, roofX.findIndex((v,j)=>j<6&&x>=v&&x<=roofX[j+1])));
    return mix(roofY[i],roofY[i+1],(x-roofX[i])/(roofX[i+1]-roofX[i]));
  }
  function surface(a) {return xs.map((x,i)=>Math.max(a[i],ceiling(x)+1.5));}
  function tongue(a) {
    const y=surface(a);
    let d=`M${xs[0]} ${y[0]}`;
    for(let i=1;i<xs.length;i++) {
      const dx=(xs[i]-xs[i-1])/3, x1=xs[i-1]+dx, x2=xs[i]-dx;
      // Every cubic's control polygon stays below its linear palate segment.
      d+=` C${x1} ${Math.max(y[i-1],ceiling(x1)+1.5)} ${x2} ${Math.max(y[i],ceiling(x2)+1.5)} ${xs[i]} ${y[i]}`;
    }
    return d+' C235 169 229 184 216 187 C170 197 123 183 96 161 Q91 149 96 '+y[0]+' Z';
  }
  const mouthV={あ:[57,0],い:[65,0],う:[42,0],え:[61,0],お:[38,1]};
  const cueV={あ:'口を自然に大きく開く',い:'口を小さく開き、口角を軽く横へ',う:'唇を軽く狭める。強く突き出さない',え:'「い」より下あごを下げる',お:'唇を軽く丸める'};
  function frames(x, vowels, rest, targets) {
    const k=x.key.trim(), v=vowels[x.vowel]||vowels.あ;
    const mouth=mouthV[x.vowel]||mouthV.あ;
    const make=(a,label,desc,options={})=>({a:[...a],label,desc,air:'none',voice:false,dot:-1,nasal:0,mouth:[...mouth],cue:cueV[x.vowel]||'',duration:1.2,...options});
    const R=()=>make(rest,'準備','力を抜いて自然に構える。',{mouth:[49,0],cue:'力を抜いて自然に構える'});
    const finish=a=>[make(a,'声を止める','声と息を止め、口と舌の力を抜く。',{ending:true}),{...R(),label:'終了',desc:'自然な構えに戻る。',ending:true}];
    const V=make(v,'母音「'+x.vowel+'」を保つ',x.lip+' '+x.tongue,{air:'oral',voice:true});
    if(k==='v')return [R(),make(v,'形を作る',x.act),{...V,label:'声を出して保つ',desc:'口の前で息を、喉にそっと触れて振動を確認。'},...finish(v)];
    if(k==='N') {
      const a=[...rest.slice(0,7),0],m=[47,0];
      return [R(),make(a,'唇を軽く閉じる','「ん」は後続音で形が変わります。ここは唇を閉じる練習例。',{mouth:m,nasal:1,cue:'唇を軽く閉じる（練習用の一例）'}),make(a,'鼻へ息を流す','唇を閉じたまま、鼻の下で息、喉で振動を確認。',{mouth:m,nasal:1,air:'nasal',voice:true,dot:0,cue:'唇を閉じたまま鼻へ息を通す'}),make(a,'声を止める','声と息を止めてから、力を抜く。',{mouth:m,nasal:1,ending:true}),{...R(),label:'終了',ending:true}];
    }
    const nasal=['m','n','ny'].includes(k), stop=['k','ki','g','gi','t','d','b','p','ch','ts','r'].includes(k);
    const affricate=['ch','ts'].includes(k), voiced=!x.voice.includes('声なし');
    let a=targets[k]?[...targets[k],Math.min(v[7],16)]:[...v];
    let dot=({k:4,ki:3,g:4,gi:3,s:1,sh:2,t:1,ts:1,ch:2,n:1,ny:2,hy:3,r:2,z:1,j:2,d:1})[k]??-1;
    let cm=[...mouth],cue='唇は閉じず、舌の動きは横の図で確認';
    if(['m','b','p'].includes(k)){a=[...rest.slice(0,7),0];dot=0;cm=[47,0];cue='上下の唇を軽く合わせる';}
    if(k==='f'){a=[...vowels.う.slice(0,7),5];dot=0;cm=[42,0];cue='上下の唇のすき間から息を出す';}
    if(k==='y'){a=[...vowels.い];cm=[65,0];cue='「い」に近い形からつなぐ';}
    if(k==='w'){a=[...vowels.う];cm=[42,0];cue='唇を軽く狭めた形からつなぐ';}
    if(['s','sh','z','j','ch','ts'].includes(k)){a[7]=Math.min(a[7],10);cm=[Math.max(48,mouth[0]),0];cue='歯を近づけ、唇は閉じない';}
    // A short tap slightly behind the dental/alveolar stop. Individual
    // variation and vowel-dependent /r/ place are not measured here.
    if(k==='r'){a=[111,96,69,103,130,143,151,Math.min(v[7],16)];}
    const C=make(a,nasal?'閉じて鼻へ息':stop?(k==='r'?'舌先を一瞬当てる':'息を一瞬止める'):'すき間から息',x.act,{air:nasal?'nasal':stop?'none':'oral',voice:voiced,dot,nasal:nasal?1:0,mouth:cm,cue,duration:k==='r'?.22:1.2});
    const T=make(a,'母音へつなぐ',x.lip+' '+x.tongue+' 子音から切らずにつなぐ。',{air:nasal?'nasal':'oral',voice:voiced||stop,dot,nasal:nasal?1:0,mouth:cm,cue:'閉じた場所・狭めた場所をゆっくり開く',release:stop,nasalRelease:nasal,voiceLate:!voiced&&!stop,priorVoice:voiced});
    if(affricate){
      const b=[...a];b[0]+=9;b[1]+=7;b[2]+=7;
      const release={...T,label:'少し離して細い息',desc:'閉じた舌を少し離す。まだ声は出さない。',voice:false};
      const friction=make(b,'細い息から母音へ','すき間から息を流し、終わりで母音の声を出す。',{air:'oral',voice:false,voiceLate:true,dot,mouth:cm,cue});
      return [R(),C,release,friction,V,...finish(v)];
    }
    return [R(),C,T,V,...finish(v)];
  }
  function sample(frames,p) {
    const last=frames.length-1,i=Math.min(last,Math.floor(p)),f=frames[i],g=frames[Math.min(last,i+1)],q=smooth(p-i);
    const a=f.a.map((n,k)=>mix(n,g.a[k],q));
    const nasal=mix(f.nasal,g.nasal,q), mouth=f.mouth.map((n,k)=>mix(n,g.mouth[k],q));
    let oral=f.air==='oral'?1:0, nose=f.air==='nasal'?1:0,voice=f.voice;
    if(f.nasalRelease){oral=q;nose=1-q;}
    if(f.release){oral*=Math.min(1,q*5);if(!f.priorVoice)voice=voice&&q>.01;}
    if(f.voiceLate)voice=q>=.75;
    const time=frames.slice(0,i).reduce((n,v)=>n+v.duration,0)+(p-i)*f.duration;
    const previousVoice=i>0&&(frames[i-1].voice||frames[i-1].voiceLate);
    return {a,q,mouth,nasal,oral,nose,voice,time,phase:i,frame:f,next:g,p,previousVoice};
  }
  function advance(frames,p,seconds) {
    const last=frames.length-1;
    while(seconds>0&&p<last){const i=Math.floor(p),remain=(i+1-p)*frames[i].duration;if(seconds<remain){p+=seconds/frames[i].duration;break;}p=i+1;seconds-=remain;}
    return Math.min(last,p);
  }
  function render(x,s) {
    const el=id=>document.getElementById(id),set=(id,key,value)=>el(id).setAttribute(key,value);
    const {a,q,mouth,nasal,oral,nose,voice,time,frame:f,next:g}=s,gap=a[7];
    set('animTongue','d',tongue(a));
    set('jaw','d','M53 111 Q75 150 134 175 Q192 195 228 171');
    set('lowerTeeth','d','M76 110 L88 110 L88 124 L76 124 Z');
    // Lip seal is independent of teeth/jaw: no teeth clenching is required.
    const lipBase=100+Math.min(5,gap);
    set('lowerLip','d',`M52 ${lipBase} Q64 ${lipBase+5} 75 ${lipBase}`);
    for(const id of ['jaw','lowerTeeth','lowerLip'])set(id,'transform',`rotate(${-gap*.19} 228 115)`);
    set('upperLip','d',`M${52-mouth[1]*4} 100 Q64 91 75 98`);
    set('softPalate','d',`M225 99 Q${mix(234,227,nasal)} ${mix(94,109,nasal)} ${mix(244,228,nasal)} ${mix(91,120,nasal)}`);
    const w=mouth[0],h=gap*.75,L=160-w,R=160+w,top=109,bottom=top+h*1.6,c=.48+mouth[1]*.25;
    const opening=`M${L} ${top+h*.45} C${L} ${top} ${160-w*c} ${top} 160 ${top} C${160+w*c} ${top} ${R} ${top} ${R} ${top+h*.45} C${R} ${bottom} ${L} ${bottom} ${L} ${top+h*.45} Z`;
    for(const id of ['frontOpening','frontClipPath'])set(id,'d',opening);
    const lips=`M${L-4} ${top+h*.45} C${L-5} ${top-5} ${160-w*.5} ${top-10} 148 ${top-7} Q160 ${top-3} 172 ${top-7} C${160+w*.5} ${top-10} ${R+5} ${top-5} ${R+4} ${top+h*.45} C${R+4} ${bottom+10} ${L-4} ${bottom+10} ${L-4} ${top+h*.45} Z`;
    set('frontLips','d',lips);set('frontLips','stroke-width',1.5);
    set('frontUpperTeeth','d','M90 100 H230 V118 Q160 123 90 118 Z');
    set('frontLowerTeeth','d',`M90 ${bottom-6} Q160 ${bottom-2} 230 ${bottom-6} V${bottom+10} H90 Z`);
    set('frontTongue','d',`M110 ${bottom+4} Q160 ${bottom-15} 210 ${bottom+4} Z`);
    set('frontTongue','visibility',gap>20?'visible':'hidden');
    set('frontClosed','d',`M${L} ${top} Q160 ${top+1} ${R} ${top}`);
    set('frontClosed','visibility',gap<.1?'visible':'hidden');
    el('frontCue').textContent=f.ending?'声と息を止め、力を抜いて戻す':q>.85?g.cue:f.cue;
    const y=surface(a),dot=f.dot;
    set('animDot','visibility',dot<0?'hidden':'visible');set('animDot','cx',dot<=0?62:xs[dot]);set('animDot','cy',dot<=0?100+gap*.3:y[dot]);
    set('animDot','opacity',f.release||f.nasalRelease?1-q:1);
    const ys=y.map((v,i)=>(v+ceiling(xs[i]))/2);
    const path=el('animAir');
    let corridor=`M240 169 Q241 115 225 ${ys[6]}`;
    for(let i=6;i>0;i--){const dx=(xs[i]-xs[i-1])/3,c1=xs[i]-dx,c2=xs[i-1]+dx;
      corridor+=` C${c1} ${(Math.max(y[i],ceiling(c1)+1.5)+ceiling(c1))/2} ${c2} ${(Math.max(y[i-1],ceiling(c2)+1.5)+ceiling(c2))/2} ${xs[i-1]} ${ys[i-1]}`;
    }
    // Route around, rather than through, the fixed upper incisors.
    const theta=-gap*.19*Math.PI/180,lipCenter=(100+115-176*Math.sin(theta)+(lipBase-115)*Math.cos(theta))/2;
    path.setAttribute('d',corridor+` L92 ${109+gap*.25} L74 ${109+gap*.25} L68 ${lipCenter} L32 ${lipCenter}`);
    path.setAttribute('visibility','hidden');
    let nasalPath=el('nasalAir');
    if(!nasalPath){nasalPath=document.createElementNS(path.namespaceURI,'path');nasalPath.id='nasalAir';nasalPath.setAttribute('visibility','hidden');path.after(nasalPath);}
    nasalPath.setAttribute('d','M240 169 Q246 119 241 91 Q235 60 197 53 Q121 39 65 62 L34 65');
    function particles(id,route,weight){
      let group=el(id);
      if(!group){group=document.createElementNS(path.namespaceURI,'g');group.id=id;group.setAttribute('fill','#087c78');group.setAttribute('aria-hidden','true');for(let i=0;i<9;i++){const dot=document.createElementNS(path.namespaceURI,'circle');dot.setAttribute('r','2');group.appendChild(dot);}path.after(group);}
      group.setAttribute('visibility',weight>.001?'visible':'hidden');group.setAttribute('opacity',weight);
      if(weight>.001){const length=route.getTotalLength();[...group.children].forEach((dot,i)=>{const point=route.getPointAtLength(((time*.7+i/9)%1)*length);dot.setAttribute('cx',point.x);dot.setAttribute('cy',point.y);});}
    }
    particles('airParticles',path,oral);particles('nasalParticles',nasalPath,nose);
    set('voiceMark','visibility',voice?'visible':'hidden');set('voiceMark','opacity',voice?.55+.45*Math.sin(time*12)**2:0);
    el('voiceNow').classList.toggle('on',voice);
    el('voiceLabel').textContent=voice?(s.previousVoice?'声を続ける':'声を出す'):'声を出さない';
    el('voiceAction').textContent=f.ending?'声と息を止め、口と舌の力を抜いて自然に戻す。':voice?'喉にそっと触れて振動を確認。押さえない。':oral>0?'息だけを出す。まだ喉を振動させない。':'力まず口と舌の形を作る。';
    el('animStep').textContent=`${s.phase+1} / ${s.total}　${f.label}`;
    el('animDesc').textContent=f.desc;
    const routeCue=nose>.001?(oral>.001?'鼻から口へ息の通り道を切り替える':'軟口蓋を下げ、鼻へ息を通す'):oral>.001?'口から息を出す':'息の粒子なし';
    el('sideCue').textContent=routeCue;
  }
  return {smooth,ceiling,surface,tongue,frames,sample,advance,render,xs};
})();
