/* Kızım · BİLSEM alıştırma: kuralla soru üretici (görseller SVG, resim dosyası yok) */
/* ---------- yardımcılar ---------- */
const rnd=Math.random, ri=n=>Math.floor(rnd()*n), pick=a=>a[ri(a.length)];
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=ri(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const sample=(a,k)=>shuffle(a).slice(0,k);
const range=n=>[...Array(n).keys()];
const L=['A','B','C','D','E'];

const C=[{hex:'#e63946',ad:'kırmızı'},{hex:'#1e78d2',ad:'mavi'},{hex:'#2a9d4b',ad:'yeşil'},{hex:'#f2b705',ad:'sarı'},{hex:'#8e44ad',ad:'mor'},{hex:'#f77f00',ad:'turuncu'}];
const S=['daire','kare','ucgen','yildiz','baklava','altigen'];
const SAD={daire:'daire',kare:'kare',ucgen:'üçgen',yildiz:'yıldız',baklava:'baklava dilimi',altigen:'altıgen',ok:'ok'};
const DIR={0:'yukarı',45:'sağ üste',90:'sağa',135:'sağ alta',180:'aşağı',225:'sol alta',270:'sola',315:'sol üste'};
const otherColor=c=>(c+1+ri(5))%6;

function pts(n,R,r,cx,cy){const p=[];const k=r?2*n:n;for(let i=0;i<k;i++){const a=-Math.PI/2+i*2*Math.PI/k;const rr=r&&i%2?r:R;p.push((cx+rr*Math.cos(a)).toFixed(1)+','+(cy+rr*Math.sin(a)).toFixed(1))}return p.join(' ')}
function shapeEl(s,fill){
  const st=`fill="${fill}" stroke="#222" stroke-width="3" stroke-linejoin="round"`;
  switch(s){
    case 'daire':return `<circle cx="50" cy="50" r="38" ${st}/>`;
    case 'kare':return `<rect x="15" y="15" width="70" height="70" rx="4" ${st}/>`;
    case 'ucgen':return `<polygon points="50,12 89,82 11,82" ${st}/>`;
    case 'yildiz':return `<polygon points="${pts(5,43,18,50,54)}" ${st}/>`;
    case 'baklava':return `<polygon points="50,7 82,50 50,93 18,50" ${st}/>`;
    case 'altigen':return `<polygon points="${pts(6,40,0,50,50)}" ${st}/>`;
    case 'ok':return `<polygon points="50,8 86,46 64,46 64,92 36,92 36,46 14,46" ${st}/>`;
  }
}
const item=it=>`<g transform="rotate(${it.r||0} 50 50)">${shapeEl(it.s,C[it.c].hex)}</g>`;
const svg=(inner,vb='0 0 100 100')=>`<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const desc=it=>it.s==='ok'?`${DIR[((it.r||0)%360+360)%360]} bakan ${C[it.c].ad} ok`:`${C[it.c].ad} ${SAD[it.s]}`;
const ikey=it=>it.s+'|'+it.c+'|'+(((it.r||0)%360+360)%360);

/* doğru cevap + çeldiricilerden 4 şık */
function finish(cor,pool,kf,rf){
  const seen=new Set([kf(cor)]),ds=[];
  for(const p of pool){const k=kf(p);if(!seen.has(k)){seen.add(k);ds.push(p)}if(ds.length===3)break}
  const all=shuffle([cor,...ds]);
  return {opts:all.map(rf),ans:all.indexOf(cor)};
}

/* ---------- 1. ÖRÜNTÜ ---------- */
function genOruntu(lv){
  const cols=sample(range(6),3),shs=sample(S,3);
  let pS,pC,rot=0,shown=6+ri(2),note='';
  if(lv==='kolay'){shown=6;if(rnd()<.5){pS=[shs[0],shs[1]];pC=[cols[0]]}else{pS=[shs[0]];pC=[cols[0],cols[1]]}}
  else if(lv==='orta'){const v=ri(3);
    if(v===0){pS=shs;pC=[cols[0]]}
    else if(v===1){pS=pick([[shs[0],shs[0],shs[1]],[shs[0],shs[1],shs[1]]]);pC=[cols[0]]}
    else{pS=['ok'];pC=[cols[0]];rot=90}}
  else{const v=ri(3);
    if(v===0){pS=[shs[0],shs[1]];pC=cols;note="İki kural birlikte işliyor: şekiller 2'li, renkler 3'lü tekrar ediyor. İkisini ayrı ayrı takip et."}
    else if(v===1){pS=['ok'];pC=[cols[0],cols[1]];rot=45}
    else{pS=[shs[0],shs[1],shs[1]];pC=[cols[0],cols[1]];note="Şekiller 3'lü, renkler 2'li tekrar ediyor. İkisini ayrı ayrı takip et."}}
  const r0=rot?ri(360/rot)*rot:0;
  const at=i=>({s:pS[i%pS.length],c:pC[i%pC.length],r:(r0+rot*i)%360});
  const seq=range(shown).map(at),cor=at(shown);
  const rest=[at(shown+1)];
  if(pS[0]!=='ok')shs.forEach(s=>rest.push({...cor,s}));
  else [rot,-rot,180].forEach(d=>rest.push({...cor,r:(cor.r+d+360)%360}));
  cols.forEach(c=>rest.push({...cor,c}));
  const f=finish(cor,[at(shown-1),...shuffle(rest)],ikey,it=>svg(item(it)));
  const t=[];
  if(new Set(pS).size>1)t.push(`Şekiller <b>${pS.map(s=>SAD[s]).join(' → ')}</b> diye tekrar ediyor.`);
  if(new Set(pC).size>1)t.push(`Renkler <b>${pC.map(c=>C[c].ad).join(' → ')}</b> diye tekrar ediyor.`);
  if(rot)t.push(`Ok her adımda saat yönünde <b>${rot===90?'çeyrek tur (90°)':'sekizde bir tur (45°)'}</b> dönüyor.`);
  if(note)t.push(note);
  t.push(`Soru işaretinin yerine (${shown+1}. sıra) <b>${desc(cor)}</b> gelir.`);
  return {tip:'Örüntü',prompt:'Sıradaki şekil hangisi?',
    speak:'Şekiller bir kurala göre sıralanmış. Soru işaretinin yerine hangisi gelmeli?',
    stem:()=>`<div class="seq">${seq.map(it=>`<div class="cell">${svg(item(it))}</div>`).join('')}<div class="cell qm">?</div></div>`,
    ...f,sol:t.join(' ')};
}

/* ---------- 2. MATRİS ---------- */
function genMatris(lv){
  const n=lv==='kolay'?2:3,Ss=sample(S,n),Cs=sample(range(6),n),latin=lv==='zor';
  const cell=(i,j)=>latin?{s:Ss[(i+j)%n],c:Cs[(i+2*j)%n],r:0}:{s:Ss[i],c:Cs[j],r:0};
  const mi=ri(n),mj=ri(n),cor=cell(mi,mj);
  const pool=[];Ss.forEach(s=>Cs.forEach(c=>pool.push({s,c,r:0})));
  pool.push({s:pick(S.filter(x=>!Ss.includes(x))),c:cor.c,r:0},{s:cor.s,c:pick(range(6).filter(x=>!Cs.includes(x))),r:0});
  const f=finish(cor,shuffle(pool),ikey,it=>svg(item(it)));
  const sol=latin
    ?`Her satırda ve her sütunda <b>${Ss.map(s=>SAD[s]).join(', ')}</b> şekillerinin her biri bir kez var. Renkler (<b>${Cs.map(c=>C[c].ad).join(', ')}</b>) de her satırda ve sütunda birer kez kullanılıyor. Boş kutunun satırında eksik şekil <b>${SAD[cor.s]}</b>, eksik renk <b>${C[cor.c].ad}</b>. Cevap: <b>${desc(cor)}</b>.`
    :`Her satırdaki şekil aynı: ${mi+1}. satırda hepsi <b>${SAD[cor.s]}</b>. Her sütundaki renk aynı: ${mj+1}. sütunda hepsi <b>${C[cor.c].ad}</b>. Boş kutu ${mi+1}. satır ve ${mj+1}. sütunda olduğu için cevap <b>${desc(cor)}</b>.`;
  return {tip:'Matris',prompt:'Boş kutuya hangisi gelmeli?',
    speak:'Tablodaki şekiller bir kurala göre yerleşmiş. Soru işaretli kutuya hangisi gelmeli?',
    stem:()=>`<div class="mx" style="--n:${n}">${range(n*n).map(k=>{const i=Math.floor(k/n),j=k%n;return i===mi&&j===mj?'<div class="cell qm">?</div>':`<div class="cell">${svg(item(cell(i,j)))}</div>`}).join('')}</div>`,
    ...f,sol};
}

/* ---------- 3. FARKLI OLAN ---------- */
const POLY=[[[0,0],[1,0],[2,0],[2,1]],[[0,1],[0,2],[1,0],[1,1]],[[0,1],[0,2],[1,0],[1,1],[2,1]],[[0,0],[0,1],[1,0],[1,1],[2,0]],[[0,0],[1,0],[1,1],[1,2],[2,2]]];
const rotP=(cs,k)=>{for(let i=0;i<k;i++)cs=cs.map(([r,c])=>[c,2-r]);return cs};
const mirP=cs=>cs.map(([r,c])=>[r,2-c]);
function drawPoly(cs,col){
  const rs=cs.map(x=>x[0]),cc=cs.map(x=>x[1]);
  const r0=Math.min(...rs),r1=Math.max(...rs),c0=Math.min(...cc),c1=Math.max(...cc),u=24;
  const ox=50-(c1-c0+1)*u/2,oy=50-(r1-r0+1)*u/2;
  return cs.map(([r,c])=>`<rect x="${ox+(c-c0)*u}" y="${oy+(r-r0)*u}" width="${u}" height="${u}" fill="${C[col].hex}" stroke="#222" stroke-width="2.5"/>`).join('');
}
function genFarkli(lv){
  const base={tip:'Farklı Olan',prompt:'Diğerlerinden farklı olan hangisi?',
    speak:'Şıklara dikkatle bak. Diğerlerinden farklı olan hangisi?',stem:()=>''};
  if(lv==='kolay'){
    const s=pick(S),c=ri(6),b={s,c,r:0};let odd,sol;
    if(rnd()<.5){odd={...b,s:pick(S.filter(x=>x!==s))};sol=`Diğerlerinin hepsi <b>${SAD[s]}</b>, bu ise <b>${SAD[odd.s]}</b>.`}
    else{odd={...b,c:otherColor(c)};sol=`Diğerlerinin hepsi <b>${C[c].ad}</b>, bu ise <b>${C[odd.c].ad}</b>.`}
    const a=ri(4);
    return {...base,opts:range(4).map(i=>svg(item(i===a?odd:b))),ans:a,sol};
  }
  if(lv==='orta'){
    const a=ri(5);
    if(rnd()<.5){
      const shs=sample(S,5);
      const cards=range(5).map(i=>{const s=shs[i],c=ri(6);
        if(i!==a)return [{s,c},{s,c}];
        return rnd()<.5?[{s,c},{s,c:otherColor(c)}]:[{s,c},{s:pick(S.filter(x=>x!==s)),c}]});
      return {...base,opts:cards.map(([t,b])=>svg(`<g transform="translate(26,2) scale(.48)">${item(t)}</g><g transform="translate(26,52) scale(.48)">${item(b)}</g>`)),ans:a,
        sol:'Diğer kartlarda üstteki ve alttaki şekil birbirinin tıpatıp aynısı. Bu kartta ise iki şekil birbirinden farklı.'};
    }
    const d=ri(4)*90,od=(d+pick([90,180,270]))%360,cols=sample(range(6),5);
    return {...base,opts:range(5).map(i=>svg(item({s:'ok',c:cols[i],r:i===a?od:d}))),ans:a,
      sol:`Renkler önemli değil, hepsi zaten farklı renkte. Okların hepsi <b>${DIR[d]}</b> bakıyor, bu ise <b>${DIR[od]}</b> bakıyor.`};
  }
  const p=pick(POLY),col=ri(6),ks=shuffle([0,1,2,3]),a=ri(5);
  return {...base,opts:range(5).map(i=>svg(drawPoly(i===a?rotP(mirP(p),ri(4)):rotP(p,ks.pop()),col))),ans:a,
    sol:'Dört şekil aynı parçanın döndürülmüş hali. Bu ise parçanın aynadaki (ters çevrilmiş) hali; ne kadar döndürsen de diğerlerine benzemez. Kağıttan kesip döndürerek denemek çok öğretici olur.'};
}

/* ---------- 4. SAYMA ---------- */
function genSayma(lv){
  const N=lv==='kolay'?7:lv==='orta'?11:15,cnt=lv==='zor'?3+ri(5):2+ri(4);
  const tS=pick(['daire','kare','ucgen','yildiz','altigen']),tC=ri(6),byC=lv!=='kolay';
  const others=S.filter(x=>x!==tS&&!(tS==='kare'&&x==='baklava'));
  const its=[];
  for(let i=0;i<cnt;i++)its.push({s:tS,c:byC?tC:ri(6),t:1});
  while(its.length<N){let d;
    if(!byC)d={s:pick(others),c:ri(6)};
    else{const v=rnd();d=v<.4?{s:tS,c:otherColor(tC)}:v<.8?{s:pick(others),c:tC}:{s:pick(others),c:otherColor(tC)}}
    its.push(d)}
  const cols=5,rows=lv==='zor'?4:3,H=rows*60;
  const cells=sample(range(cols*rows),N);
  const placed=shuffle(its).map((it,k)=>{const cl=cells[k],x=(cl%cols)*60+30+ri(13)-6,y=Math.floor(cl/cols)*60+30+ri(13)-6;
    const sz=lv==='zor'?34+ri(14):42,r=lv==='zor'&&(it.s==='ucgen'||it.s==='yildiz')?pick([0,30,60,90,180]):0;
    return {...it,x,y,sz,r}});
  const start=Math.max(1,cnt-ri(4));
  const opts=range(4).map(i=>`<span class="num">${start+i}</span>`);
  const name=byC?`${C[tC].ad} ${SAD[tS]}`:SAD[tS];
  return {tip:'Sayma',prompt:`Resimde kaç tane <u>${name}</u> var?${byC?'':' (Rengi önemli değil.)'}`,
    speak:`Resimde kaç tane ${name} var?${byC?' Rengine de dikkat et.':' Rengi önemli değil.'}`,
    stem:solved=>{let n=0;
      const body=placed.map(p=>{let h=`<g transform="translate(${p.x-p.sz/2},${p.y-p.sz/2}) scale(${p.sz/100})">${item(p)}</g>`;
        if(solved&&p.t){n++;h+=`<circle cx="${p.x}" cy="${p.y}" r="${p.sz*.66}" fill="none" stroke="#111" stroke-width="2.5" stroke-dasharray="5 3"/><text x="${p.x+p.sz*.5}" y="${p.y-p.sz*.42}" font-size="14" font-weight="800" fill="#111">${n}</text>`}
        return h}).join('');
      return `<div class="scene">${svg(body,`-12 -12 324 ${H+24}`)}</div>`},
    opts,ans:cnt-start,
    sol:`${byC?`Hem şekline hem rengine bakmak gerekiyor. Aynı şekildeki başka renkler ve aynı renkteki başka şekiller tuzak. `:''}İşaretlenenleri say: <b>${cnt} tane ${name}</b> var. Saydıklarını parmakla işaretlemek karışmayı önler.`};
}

/* ---------- 5. AYNA ---------- */
function drawGrid(g,n){const u=80/n;let h='';
  for(let i=0;i<n*n;i++){const r=Math.floor(i/n),c=i%n;h+=`<rect x="${10+c*u}" y="${10+r*u}" width="${u}" height="${u}" fill="${g[i]<0?'#fff':C[g[i]].hex}" stroke="#a9b0b0" stroke-width="1.5"/>`}
  return h+'<rect x="10" y="10" width="80" height="80" fill="none" stroke="#333" stroke-width="2.5"/>'}
function genAyna(lv){
  const n=lv==='kolay'?3:4,k=lv==='kolay'?3:lv==='orta'?5:6,two=lv==='zor',cA=ri(6),cB=otherColor(cA);
  const flipH=g=>g.map((_,i)=>g[Math.floor(i/n)*n+(n-1-i%n)]);
  const flipV=g=>g.map((_,i)=>g[(n-1-Math.floor(i/n))*n+i%n]);
  const moveOne=g=>{const f=range(n*n).filter(i=>g[i]>=0),e=range(n*n).filter(i=>g[i]<0),a=pick(f),b=pick(e),h=g.slice();h[b]=h[a];h[a]=-1;return h};
  const swapC=g=>g.map(v=>v===cA?cB:v===cB?cA:v);
  const key=g=>g.join(',');
  for(let tr=0;tr<100;tr++){
    const g=Array(n*n).fill(-1);sample(range(n*n),k).forEach((p,i)=>g[p]=two&&i%2?cB:cA);
    const cor=flipH(g);if(key(cor)===key(g))continue;
    const pool=[g,flipV(g),flipH(flipV(g)),moveOne(cor),moveOne(cor)];if(two)pool.unshift(swapC(cor));
    const f=finish(cor,pool,key,x=>svg(drawGrid(x,n)));if(f.opts.length<4)continue;
    return {tip:'Ayna',prompt:'Şeklin aynadaki görüntüsü hangisi?',
      speak:'Mavi çizgi bir ayna. Soldaki şeklin aynadaki görüntüsü hangisi?',
      stem:()=>`<div class="ayna">${svg(`${drawGrid(g,n)}<line x1="110" y1="4" x2="110" y2="96" stroke="#1e78d2" stroke-width="5"/><text x="110" y="108" font-size="10" text-anchor="middle" fill="#1e78d2">ayna</text><rect x="120" y="10" width="80" height="80" fill="#fafafa" stroke="#999" stroke-dasharray="5 4"/><text x="160" y="62" font-size="36" text-anchor="middle" fill="#aaa">?</text>`,'0 0 210 112')}</div>`,
      ...f,sol:`Ayna yan tarafta durduğu için <b>sağ ile sol yer değiştirir, yukarı ile aşağı değişmez</b>. Aynaya en yakın kareler görüntüde de aynaya en yakın olur.${two?' Renklerin de yeri korunur, renkler değişmez.':''}`};
  }
}

const TYPES={oruntu:{ad:'Örüntü',g:genOruntu},matris:{ad:'Matris',g:genMatris},farkli:{ad:'Farklı Olan',g:genFarkli},sayma:{ad:'Sayma',g:genSayma},ayna:{ad:'Ayna',g:genAyna}};

/* ---------- arayüz ---------- */
if(typeof document!=='undefined'){
const $=s=>document.querySelector(s);
const st={mode:'oruntu',lv:'kolay',q:null,ok:0,bad:0,den:null,ses:true,showSol:false,review:null};
const LV={kolay:'Kolay',orta:'Orta',zor:'Zor'};
const cur=()=>st.mode!=='deneme'?st.q:st.review!==null?st.den.list[st.review]:st.den.list[st.den.i];

/* --- ses: en iyi Türkçe kadın sesini seç, telaffuz düzeltmeleri --- */
const LN={A:'A',B:'Be',C:'Ce',D:'De',E:'E'};
const SIRA=['','birinci','ikinci','üçüncü','dördüncü','beşinci','altıncı','yedinci','sekizinci','dokuzuncu','onuncu'];
const konusma=t=>t.replace(/<[^>]+>/g,'').replace(/→/g,',').replace(/(\d+)°/g,'$1 derece')
  .replace(/(\d+)\. (satır|sütun|sıra)/g,(m,n,w)=>(SIRA[+n]||n)+' '+w).replace(/[()]/g,', ').replace(/\s+([,.])/g,'$1').replace(/\s+/g,' ').trim();
const ss='speechSynthesis' in window;let sesler=[],secili=null;
const puan=v=>{const n=v.name;let p=0;
  if(/natural|online|neural|premium|enhanced|wavenet/i.test(n))p+=10;
  if(/emel|yelda|seda|filiz|google|female|kadın/i.test(n))p+=6;
  if(/tolga|ahmet|cem\b|male/i.test(n)&&!/female/i.test(n))p-=20;
  return p};
const sesAd=v=>v.name.replace(/\s*-\s*Turkish.*$/i,'').replace(/^Microsoft\s+/,'').replace(/\s*\(Natural\)/i,' (doğal)');
function sesleriYukle(){if(!ss)return;
  sesler=speechSynthesis.getVoices().filter(v=>/^tr/i.test(v.lang)).sort((a,b)=>puan(b)-puan(a));
  let k=null;try{k=localStorage.getItem('bilsem-ses')}catch(e){}
  secili=sesler.find(v=>v.name===k)||sesler[0]||null;
  const sel=$('#ses-sec');if(!sel)return;
  sel.innerHTML=sesler.length?sesler.map((v,i)=>`<option value="${i}"${v===secili?' selected':''}>${sesAd(v)}</option>`).join(''):'<option>Türkçe ses bulunamadı</option>';
  sel.disabled=!sesler.length;
  const ip=$('#ses-ipucu');if(ip){const iyi=sesler.some(v=>puan(v)>0);
    ip.hidden=iyi;ip.innerHTML=/Android|iPhone|iPad/i.test(navigator.userAgent)?'Bu cihazda Türkçe kadın sesi yok. Telefon ayarlarından Türkçe metin okuma sesi indirilebilir.':'Bu tarayıcıda Türkçe kadın sesi yok. Daha doğal kadın sesi (Emel) için sayfayı <b>Microsoft Edge</b> ile açın.'}}
if(ss){sesleriYukle();speechSynthesis.onvoiceschanged=sesleriYukle}
function say(t,force){if(!(force||st.ses)||!ss)return;speechSynthesis.cancel();
  konusma(t).split(/(?<=[.!?])\s+/).filter(Boolean).forEach(p=>{const u=new SpeechSynthesisUtterance(p);
    u.lang='tr-TR';u.rate=.92;u.pitch=1.05;if(secili)u.voice=secili;speechSynthesis.speak(u)})}
const speakQ=f=>{const q=cur();if(q)say(q.speak||q.prompt,f)};
const cevapSesi=q=>`Doğru cevap ${LN[L[q.ans]]}.`;

function newQ(){st.q={...TYPES[st.mode].g(st.lv),chosen:null};st.showSol=false;render()}
function startDeneme(){const t=shuffle(Object.keys(TYPES).flatMap(k=>[k,k]));
  st.den={list:t.map(k=>({...TYPES[k].g(st.lv),chosen:null})),i:0,done:false};st.review=null;render()}

function card(q,o){
  const stem=q.stem(o.sol);
  const opts=`<div class="opts${q.opts.length>4?' n5':''}">${q.opts.map((h,i)=>{let c='opt';if(o.marks){if(i===q.ans)c+=' ok';else if(i===q.chosen)c+=' no'}else if(i===q.chosen)c+=' sel';
      return `<button class="${c}" data-opt="${i}" aria-label="Şık ${L[i]}"><b>${L[i]}</b>${h}</button>`}).join('')}</div>`;
  return `<div class="card${stem?'':' secmeli'}">
  <div class="qh"><span class="tag">${o.head}</span><button class="spk" data-act="speak" aria-label="Soruyu sesli oku" title="Soruyu sesli oku">🔊</button></div>
  <div class="soru"><p class="prompt">${q.prompt}</p><div class="stem">${stem||opts}</div></div>
  <div class="cevap">
    ${stem?opts:''}
    ${o.fb?`<div class="fb ${o.fbc}">${o.fb}</div>`:''}
    ${o.sol?`<div class="sol"><h3>Çözüm · Doğru cevap: ${L[q.ans]}</h3><p>${q.sol}</p></div>`:''}
    <div class="acts">${o.acts}</div>
  </div></div>`}

function render(){
  $('#modes').innerHTML=[...Object.entries(TYPES).map(([k,v])=>[k,v.ad]),['deneme','📝 Deneme']].map(([k,a])=>`<button data-mode="${k}" class="${st.mode===k?'on':''}">${a}</button>`).join('');
  $('#levels').innerHTML=Object.entries(LV).map(([k,a])=>`<button data-lv="${k}" class="${st.lv===k?'on':''}">${a}</button>`).join('');
  const app=$('#app');
  if(st.mode!=='deneme'){const q=st.q,ans=q.chosen!==null;
    $('#score').textContent=`✅ ${st.ok}   ❌ ${st.bad}`;
    app.innerHTML=card(q,{head:`${q.tip} · ${LV[st.lv]}`,marks:ans||st.showSol,sol:st.showSol,
      fb:ans?(q.chosen===q.ans?'Aferin, doğru! 🎉':`Olmadı. Doğru cevap: ${L[q.ans]}`):'',fbc:q.chosen===q.ans?'ok':'no',
      acts:`<button data-act="sol">${st.showSol?'Çözümü gizle':'Çözümü gör'}</button><button class="pri" data-act="next">Yeni soru ›</button>`});
    return}
  const d=st.den,n=d.list.length;
  $('#score').textContent=d.done?'Deneme bitti':`Deneme: ${d.list.filter(q=>q.chosen!==null).length}/${n} cevaplandı`;
  if(!d.done){const q=d.list[d.i];
    app.innerHTML=card(q,{head:`Deneme · Soru ${d.i+1}/${n} · ${q.tip}`,marks:false,sol:false,
      acts:`<button data-act="prev" ${d.i===0?'disabled':''}>‹ Önceki</button><button class="pri" data-act="dnext">${d.i===n-1?'Bitir ✓':'Sonraki ›'}</button>`});return}
  if(st.review!==null){const i=st.review,q=d.list[i];
    app.innerHTML=card(q,{head:`İnceleme · Soru ${i+1}/${n} · ${q.tip}`,marks:true,sol:true,
      fb:q.chosen===null?'Boş bırakıldı':q.chosen===q.ans?'Doğru cevaplandı ✓':`Verilen cevap: ${L[q.chosen]} (yanlış)`,fbc:q.chosen===null?'mut':q.chosen===q.ans?'ok':'no',
      acts:`<button data-act="rprev" ${i===0?'disabled':''}>‹ Önceki</button><button data-act="back">Sonuçlar</button><button data-act="rnext" ${i===n-1?'disabled':''}>Sonraki ›</button>`});return}
  const dg=d.list.filter(q=>q.chosen===q.ans).length,bos=d.list.filter(q=>q.chosen===null).length;
  const msg=dg>=9?'Harika! 🌟':dg>=7?'Çok iyi! 👏':dg>=5?'Güzel, biraz daha pratikle daha da iyi olacak.':'Çözümlere birlikte bakalım, sonra tekrar deneyelim.';
  app.innerHTML=`<div class="card res"><div class="qh"><span class="tag">Deneme · ${LV[st.lv]}</span></div>
  <div class="soru"><h2>Deneme bitti!</h2><p class="big">${dg} / ${n}</p><p>${dg} doğru · ${n-dg-bos} yanlış · ${bos} boş</p><p>${msg}</p><p><button class="btn pri" data-act="again">Yeni deneme</button></p></div>
  <div class="cevap"><ol class="rl">${d.list.map((q,i)=>`<li><span>${q.chosen===null?'➖':q.chosen===q.ans?'✅':'❌'} ${i+1}. ${q.tip}</span><button data-act="rev" data-i="${i}">Çözüm</button></li>`).join('')}</ol></div></div>`;
}

document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!b.closest('.bilsem'))return;
  if(b.dataset.mode){st.mode=b.dataset.mode;st.review=null;st.mode==='deneme'?startDeneme():newQ();speakQ();return}
  if(b.dataset.lv){st.lv=b.dataset.lv;st.review=null;st.mode==='deneme'?startDeneme():newQ();speakQ();return}
  if(b.dataset.opt!==undefined){const i=+b.dataset.opt;
    if(st.mode==='deneme'){if(st.den.done)return;cur().chosen=i;render();return}
    const q=st.q;if(q.chosen!==null)return;q.chosen=i;
    if(i===q.ans){st.ok++;say('Aferin, doğru!')}else{st.bad++;say('Olmadı. '+cevapSesi(q))}
    render();return}
  const d=st.den;
  switch(b.dataset.act){
    case 'speak':speakQ(true);break;
    case 'sol':st.showSol=!st.showSol;render();if(st.showSol)say(cevapSesi(st.q)+' '+st.q.sol);break;
    case 'next':newQ();speakQ();break;
    case 'dnext':if(d.i<d.list.length-1){d.i++;render();speakQ()}else{d.done=true;render()}break;
    case 'prev':d.i--;render();break;
    case 'rev':st.review=+b.dataset.i;render();break;
    case 'rprev':st.review--;render();break;
    case 'rnext':st.review++;render();break;
    case 'back':st.review=null;render();break;
    case 'again':startDeneme();speakQ();break;
    case 'dinle':say('Merhaba! Ben hazırım. Birlikte soru çözelim mi?',true);break;
    case 'tam':if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{});break;
  }
});
$('#ses').addEventListener('change',e=>{st.ses=e.target.checked;if(!st.ses&&ss)speechSynthesis.cancel()});
$('#ses-sec').addEventListener('change',e=>{secili=sesler[+e.target.value]||secili;try{localStorage.setItem('bilsem-ses',secili.name)}catch(x){}say('Merhaba! Bu sesle okuyacağım.',true)});
if(!document.fullscreenEnabled)$('#tam').hidden=true;
document.addEventListener('fullscreenchange',()=>{$('#tam').textContent=document.fullscreenElement?'⤡ Tam ekrandan çık':'⛶ Tam ekran'});
newQ();
}
