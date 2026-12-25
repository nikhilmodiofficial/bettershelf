// BetterShelf: covers, the dive, recall and the shelf. Feed order and memory live in engine.js.
{
const $=(s,r=document)=>r.querySelector(s),feed=$('#feed'),sheet=$('#sheet'),head=$('header'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
// Every element is built here from plain values. Text is only ever added as text, so content can't turn into markup.
const NS='http://www.w3.org/2000/svg',SVG=new Set(['svg','path','g','clipPath']);
function h(tag,props,...kids){const e=SVG.has(tag)?document.createElementNS(NS,tag):document.createElement(tag);
  for(const [k,v] of Object.entries(props||{})){if(v==null||v===false)continue;if(k==='vars')for(const [n,x] of Object.entries(v))e.style.setProperty('--'+n,x);else e.setAttribute(k,v===true?'':String(v))}
  e.append(...kids.flat(2).filter(k=>k!=null&&k!==false&&k!==''));return e}
const mark=d=>h('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':4,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},h('path',{d}));
let deck=[],st=Engine.fresh(),ses=Engine.newSession(),items=[],cur=-1,t0=0,spent=0,save=()=>{},hearts=0,busy=false;
const KEY='marginalia-v1';

// Saved state is data from outside this run: keep only known cards and finite numbers.
function clean(x){
  const o=Engine.fresh(),num=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b,ids=new Set(deck.map(c=>c.id));if(!x||typeof x!=='object')return o;
  for(const [k,c] of Object.entries(x.cards||{}))if(ids.has(k)&&c&&typeof c==='object'){const n={};for(const f of['t','seen','due','box','read','skipped','saved'])if(num(c[f],0,f==='box'?Engine.CFG.boxes.length-1:4e12))n[f]=c[f];o.cards[k]=n}
  for(const [k,v] of Object.entries(x.taste||{}))if(/^[tk]:[\w ]{1,40}$/.test(k)&&num(v,-2,2))o.taste[k]=v;
  for(const [k,v] of Object.entries(x.days||{}))if(/^\d{1,6}$/.test(k)&&v&&typeof v==='object'){const n={ideas:0,sOk:0,sN:0,lOk:0,lN:0};for(const f in n)if(num(v[f],0,1e5))n[f]=v[f];o.days[k]=n}
  return o}
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch{}save()};
const byId=id=>deck.find(c=>c.id===id),saved=id=>!!st.cards[id]?.saved,palette=(e,n)=>getComputedStyle(e).getPropertyValue('--'+n).trim();

// ---------- posters: break the line so the words fill the screen, then use the font's width axis to justify each row
const ruler=document.body.appendChild(h('div',{class:'measure','aria-hidden':'true'},h('span',{class:'ruler'}))).firstChild,memo={};
const measure=(t,w)=>memo[t+w]??=(ruler.style.fontStretch=w+'%',ruler.textContent=t,ruler.getBoundingClientRect().width/100);
// Real ink, not letter boxes: rows line up on the ink of their first and last letters, and sit as close as the shapes allow without touching.
const pen=document.createElement('canvas').getContext('2d'),STOPS=[[50,'ultra-condensed'],[75,'condensed'],[100,'normal'],[125,'expanded'],[150,'extra-expanded']],inks={};
function inkOf(c,stop){return inks[c+stop]??=(()=>{pen.font='900 100px Anybody';if('fontStretch' in pen)pen.fontStretch=STOPS[stop][1];const m=pen.measureText(c);return {l:-m.actualBoundingBoxLeft/100,r:(m.width-m.actualBoundingBoxRight)/100,up:m.actualBoundingBoxAscent/100,down:m.actualBoundingBoxDescent/100}})()}
const side=(c,k,s)=>{const x=(Math.max(50,Math.min(150,k))-50)/25,a=Math.min(3,Math.floor(x)),f=x-a;return inkOf(c,a)[s]*(1-f)+inkOf(c,a+1)[s]*f};
function glyphs(row){const out=[],w=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);let t;while(t=w.nextNode())for(let i=0;i<t.length;i++)if(t.data[i]!==' '){const g=document.createRange();g.setStart(t,i);g.setEnd(t,i+1);const b=g.getBoundingClientRect();out.push([t.data[i],b.left,b.right])}return out}
function fit(poster,text,word,fx){
  const W=poster.clientWidth,H=poster.clientHeight-10;if(W<40||H<40)return;const ws=text.split(' '),longest=Math.max(...ws.map(w=>w.length));poster.classList.add('still');let lead=.9,rows=[],trim=1;
  for(let pass=0;pass<8;pass++){
    let best=null;for(let L=longest;L<=text.length;L++){const br=[[]];let n=0;for(const w of ws){if(n&&n+1+w.length>L){br.push([]);n=0}br.at(-1).push(w);n+=w.length+(n?1:0)}
      const tx=br.map(x=>x.join(' ')),size=Math.min(H/((br.length-1)*lead+1.02),W*.36,...tx.map(t=>W*.995/measure(t,50))),fill=tx.reduce((a,t)=>a+Math.min(1,measure(t,150)*size/W),0)/tx.length,score=size*fill**2;if(!best||score>best.score)best={score,size,br}}
    let used=false;const size=best.size*trim;poster.style.fontSize=size.toFixed(2)+'px';poster.style.lineHeight=lead;
    rows=best.br.map((x,n)=>h('span',{class:'ln',vars:{n}},x.map((w,i)=>[i?' ':'',!used&&w===word?(used=true,dress(w,fx)):w])));poster.replaceChildren(...rows);
    const st=rows.map((e,n)=>({e,lo:50,hi:150,k:100,a:best.br[n][0][0],z:best.br[n].at(-1).at(-1)}));
    for(let q=0;q<9;q++){for(const o of st){o.k=q<8?(o.lo+o.hi)/2:o.lo;o.e.style.fontStretch=o.k.toFixed(2)+'%'}if(q===8)break;const w=st.map(o=>o.e.getBoundingClientRect().width);st.forEach((o,n)=>{w[n]-(side(o.a,o.k,'l')+side(o.z,o.k,'r'))*size<=W?o.lo=o.k:o.hi=o.k})}
    const wide=Math.max(...st.map(o=>(o.e.getBoundingClientRect().width-(side(o.a,o.k,'l')+side(o.z,o.k,'r'))*size)/W));if(wide>1.004&&pass<7){trim*=.997/wide;continue}
    for(const o of st)o.e.style.marginLeft=(-side(o.a,o.k,'l')*size).toFixed(2)+'px';
    const g=rows.map(glyphs);let need=.8;for(let n=1;n<g.length;n++)for(const [c,l,z] of g[n-1]){const d=inkOf(c,2).down;for(const [c2,l2,z2] of g[n])if(l<z2+size*.02&&l2<z+size*.02)need=Math.max(need,d+inkOf(c2,2).up+.045)}
    const tall=((rows.length-1)*need+1.02)*size/H;poster.style.lineHeight=need.toFixed(3);if(tall<=1.004)break;if(pass>=2)trim*=.997/tall;lead=Math.max(lead,need)}
  const n=$('.f-count',poster);if(n)n.style.width=n.getBoundingClientRect().width+'px';poster.classList.remove('still')}
const FX=new Set(['rock','march','fade','swell','shrink','flip','fall','rise','lag']);
function dress(w,fx){const L=[...w],b=(c,l,cls)=>h('b',{class:cls,vars:{l}},c);
  if(fx==='gap'){const o=Math.min(1,L.length-1);return h('span',{class:'fx f-gap'},L.map((c,l)=>b(c,l,l===o&&'hole')))}
  if(fx==='slice')return h('span',{class:'fx f-slice'},h('span',{class:'cut'},w),h('span',{class:'cut'},w));
  if(fx==='echo')return h('span',{class:'fx f-echo'},L.map((c,l)=>b(c,l)));
  if(fx==='eyes')return h('span',{class:'fx f-eyes'},L.map((c,l)=>b(c,l,c==='o'&&'eye')));
  if(fx==='count')return h('span',{class:'fx f-count','data-to':parseInt(w,10)||0},w);
  return h('span',{class:'fx f-'+(FX.has(fx)?fx:'swell')},L.map((c,l)=>b(c,l)))}
function count(node,to,ms=900,suffix=''){if(calm){node.textContent=to+suffix;return}const a=performance.now(),f=t=>{const k=Math.min(1,Math.max(0,(t-a)/ms));node.textContent=Math.round(to*(1-(1-k)**4))+suffix;if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)}

// ---------- cards
// Layers of one idea: the claim, then the story or evidence, then its limits and a use. Each dive goes one deeper and flips the colours.
const layers=c=>[{h:c.hook,t:c.body},...(c.deep||[]).map(x=>({h:x[0],t:x[1]}))];
const HEART='M15 26C4 18 2 13 2 8.6A6.6 6.6 0 0 1 15 6.2 6.6 6.6 0 0 1 28 8.6C28 13 26 18 15 26Z';
const heart=c=>{const id='h'+(++hearts),on=saved(c.id);return h('button',{class:'heart','data-a':'save','aria-pressed':String(on)},h('svg',{viewBox:'0 0 30 28','aria-hidden':'true'},h('clipPath',{id},h('path',{d:HEART})),h('g',{'clip-path':'url(#'+id+')'},h('path',{class:'wave',fill:'currentColor',d:'M-4 3Q1 -1 6 3T16 3T26 3T36 3T46 3V34H-4Z'})),h('path',{d:HEART,fill:'none',stroke:'currentColor','stroke-width':2.6,'stroke-linejoin':'round'})),h('span',{class:'sr'},on?'Saved':'Save'))};
// A story told in beats: one big line whose key word acts it out, and a sentence or two under it. Only ideas that carry beats use this.
const row=label=>[h('button',{class:'back','data-a':'back','aria-label':'Back'},h('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},h('path',{d:'M14 5l-7 7 7 7'}))),label];
const tale=(c,L,n)=>h('div',{class:'in flip tale'},h('div',{class:'hd'},h('h2',null,L[n].h),h('div',{class:'steps','aria-hidden':'true'},c.beats.map(()=>h('i')))),
  h('div',{class:'stage'},c.beats.map((b,i)=>h('div',{class:'beat','data-b':i,'aria-hidden':'true'},h('p',{class:'poster','aria-label':b[0]}),h('p',{class:'line'},b[3])))),
  h('div',{class:'row',vars:{d:3}},row(heart(c)),h('button',{class:'more','data-a':'more'},'Next')));
const fitBeats=it=>{for(const e of it.el.querySelectorAll('.beat')){const b=it.card.beats[e.dataset.b];fit($('.poster',e),b[0],b[1],b[2])}};
function beat(it,n){it.beat=n;const l=$('.tale',it.el),all=l.querySelectorAll('.beat');all.forEach((e,i)=>{e.classList.remove('now');e.setAttribute('aria-hidden',i!==n)});void l.offsetWidth;all[n].classList.add('now');l.querySelectorAll('.steps i').forEach((e,i)=>e.classList.toggle('r',i<=n));
  $('.more',l).textContent=n<all.length-1?'Next':'What it misses';const k=$('.f-count',all[n]);if(k)count(k,+k.dataset.to)}
function turn(it,d){if(busy||it.depth!==2||!$('.tale',it.el))return false;const n=(it.beat||0)+d;if(n<0||n>=it.card.beats.length)return false;beat(it,n);return true}
const inside=(c,L,n)=>{if(n===1&&c.beats)return tale(c,L,n);const end=n===L.length-1;return h('div',{class:'in'+(n%2?' flip':'')},h('div',{class:'hd'},!n&&h('p',{class:'said',hidden:true}),h('h2',null,L[n].h),!n&&c.book&&h('p',{class:'from'},c.author?c.book+', '+c.author:c.book)),
  h('div',{class:'tx',vars:{d:1}},h('p',{class:'body'},L[n].t),end&&h('p',{class:'ex'},c.ex),end&&h('button',{class:'less','data-a':'less'},'Show less like this')),
  h('div',{class:'row',vars:{d:3}},h('button',{class:'back','data-a':'back','aria-label':'Back'},h('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'},h('path',{d:'M14 5l-7 7 7 7'}))),heart(c),h('button',{class:'more','data-a':end?'next':'more'},end?'Next idea':n?'What it misses':'Go deeper')))};
const options=(a,key)=>h('div',{class:'opts'},mix(a).map(([t,k])=>h('button',{class:'opt',['data-'+key]:k},t)));
function add(){
  const first=location.hash==='#stories'&&deck.filter(c=>c.beats)[items.length];if(first)ses.shown.push(first.id);const it=first?{kind:'idea',card:first}:Engine.next(st,ses,deck),c=it.card,s=h('section',{class:'card','data-n':items.length,'data-c':c.topic});it.el=s;items.push(it);
  if(it.kind==='idea'){it.guess=it.again?null:c.guess;it.text=it.guess?it.guess.q:c.hook;
    s.append(h('div',{class:'cover'+(it.guess?' ask':'')},h('h2',{class:'poster','aria-label':it.text}),it.guess?options(it.guess.a,'g'):h('div',{class:'row'},h('span',{class:'where'},it.again?'Once more: '+c.topic.toLowerCase():c.topic),h('button',{class:'dive'},'Go inside'))),...layers(c).map((_,n,L)=>inside(c,L,n)))}
  else{s.classList.add('quiz');it.text=c.q;
    s.append(h('div',{class:'cover ask'},h('h2',{class:'poster','aria-label':c.q}),h('div',{class:'side'},options(c.a,'k'),h('div',{class:'why','aria-live':'polite'},h('p',null,'You read this one '+(st.cards[c.id]?.seen<Engine.day()?'on an earlier day':'a few swipes ago')+'. Can you pull it back?'),h('p',{class:'full','aria-hidden':'true'},'Not quite, so this one will come back. '+c.body)))))}
  feed.append(s);io.observe(s);fit($('.poster',s),it.text,it.kind==='idea'?c.w:null,c.fx);if(it.kind==='idea'&&c.beats)fitBeats(it)}
const mix=a=>a.map((t,k)=>[t,k,Math.random()]).sort((x,y)=>x[2]-y[2]);
const height=c=>.62+(c.body.length%9)/8*.38;
const ROW=12; // the strip fills with spines, then starts a new row: a rhythm, not a stop
function strip(){const got=items.filter(x=>x.opened),n=got.length,row=n?got.slice(Math.floor((n-1)/ROW)*ROW):[];$('#strip').replaceChildren(...Array.from({length:ROW},(_,i)=>h('i',{class:row[i]&&'r',vars:{h:row[i]?height(row[i].card).toFixed(2):1}})));$('#strip').setAttribute('aria-label',`${n} ideas opened this session`)}

// ---------- the dive: the camera falls into one letter and comes out in the reversed colours
function inkPoint(p,plain){ // the thickest solid spot of a letter near the middle of the poster
  const hit=plain?p:$('.fx',p)||p.querySelector('.ln:nth-child(2)')||p.firstElementChild,fs=parseFloat(getComputedStyle(p).fontSize),walk=document.createTreeWalker(hit,NodeFilter.SHOW_TEXT),opts=[];let node;
  while(node=walk.nextNode())for(let i=0;i<node.length;i++){const ch=node.data[i];if(/[a-z0-9]/i.test(ch)){const r=document.createRange();r.setStart(node,i);r.setEnd(node,i+1);const b=r.getBoundingClientRect();if(b.width&&b.bottom<innerHeight&&b.right<=innerWidth+2)opts.push([ch,b])}}
  const c=inkPoint.c??=document.createElement('canvas'),S=96;c.width=c.height=S;const g=c.getContext('2d',{willReadFrequently:true});let best={r:0,x:innerWidth/2,y:innerHeight/2};
  for(const [ch,b] of opts.slice(0,8)){g.clearRect(0,0,S,S);g.font='900 80px Anybody';g.textBaseline='alphabetic';const w=g.measureText(ch).width;g.fillText(ch,8,74);const a=g.getImageData(0,0,S,S).data,on=(x,y)=>x>=0&&y>=0&&x<S&&y<S&&a[(y*S+x)*4+3]>200;
    for(let y=12;y<84;y+=3)for(let x=8;x<8+w;x+=3)if(on(x,y)){let r=1;while(r<22&&on(x-r,y)&&on(x+r,y)&&on(x,y-r)&&on(x,y+r)&&on(x-r*.7|0,y-r*.7|0)&&on(x+r*.7|0,y+r*.7|0))r++;const base=(b.top+b.bottom)/2+fs*.33;if(r>best.r)best={r,x:b.left+(x-8)/w*b.width,y:base+(y-74)/80*fs,px:r/80*fs*Math.min(1,b.width/(w/80*fs))}}}
  return best}
function open(it,pick){
  if(turn(it,1))return;
  const s=it.el,ins=s.querySelectorAll('.in'),n=it.depth||0;if(busy||n>=ins.length)return;
  const from=n?ins[n-1]:$('.cover',s),layer=ins[n],done=()=>{busy=false;from.style.cssText='';layer.style.cssText='';from.classList.remove('now');layer.classList.add('now','fresh');s.classList.add('open');if(layer.classList.contains('tale'))beat(it,0);setTimeout(()=>layer.classList.remove('fresh'),1100);it.depth=n+1;
    if(!n&&!it.opened){it.opened=1;spent=0;t0=0}else if(n>(it.best||0)){it.best=n;Engine.like(st,it.card,Engine.CFG.reward.deeper)}play();ink(it);strip();const h=$('h2',layer);h.tabIndex=-1;h.focus({preventScroll:true});
    if(pick!=null){const ok=pick==='0',p=$('.said',layer);p.hidden=false;p.textContent=ok?`You said “${it.guess.a[0]}”. Right.`:`You said “${it.guess.a[pick]}”. It is “${it.guess.a[0]}”.`;if(ok)rays(innerWidth/2,p.getBoundingClientRect().top+10,[palette(s,'g'),palette(s,'t')])}};
  if(calm)return done();busy=true;const p=n?inkPoint($('.beat.now .poster',from)||$('h2',from),true):inkPoint($('.poster',s)),box=s.getBoundingClientRect(),x=p.x-box.left,y=p.y-box.top,R=Math.hypot(Math.max(x,box.width-x),Math.max(y,box.height-y))+20,a=performance.now(),D=n?560:680,Z=n?70:40;(it.path??=[])[n]={x,y,px:p.px||6,R,Z};
  layer.style.visibility='visible';layer.style.zIndex=3;for(const k of layer.children)k.style.opacity=0;from.style.transformOrigin=`${x}px ${y}px`;
  const step=t=>{const k=Math.min(1,Math.max(0,(t-a)/D)),z=k<.16?1-Math.sin(k/.16*Math.PI)*.035:Z**(((k-.16)/.84)**1.7),r=Math.max((p.px||6)*z*.8*(k>.16),R*Math.max(0,(k-.7)/.3)**2);from.style.transform=`scale(${z})`;layer.style.clipPath=`circle(${r}px at ${x}px ${y}px)`;if(k<1)requestAnimationFrame(step);else{for(const q of layer.children)q.style.opacity='';done()}};requestAnimationFrame(step)}
// Back out the way you came in: the same dive, played in reverse and quicker.
function back(it){if(turn(it,-1))return;const n=(it.depth||0)-1;if(busy||n<0)return;const s=it.el,ins=s.querySelectorAll('.in'),layer=ins[n],to=n?ins[n-1]:$('.cover',s),p=it.path?.[n],done=()=>{busy=false;layer.style.cssText='';to.style.cssText='';layer.classList.remove('now');it.depth=n;if(n)to.classList.add('now');else s.classList.remove('open');ink(it);const f=n?$('.more',to):$('.dive,.opt',to);f?.focus({preventScroll:true})};
  if(calm||!p)return done();busy=true;to.style.visibility='visible';if(n)to.style.clipPath='none';layer.style.zIndex=3;to.style.transformOrigin=`${p.x}px ${p.y}px`;const a=performance.now(),D=380;for(const k of layer.children)k.style.opacity=0;
  const step=t=>{const k=1-Math.min(1,Math.max(0,(t-a)/D)),z=p.Z**(k**1.7),r=Math.max(p.px*z*.8*(k>.02),p.R*Math.max(0,(k-.7)/.3)**2);to.style.transform=`scale(${z})`;layer.style.clipPath=`circle(${r}px at ${p.x}px ${p.y}px)`;if(k>0)requestAnimationFrame(step);else{for(const q of layer.children)q.style.opacity='';done()}};requestAnimationFrame(step)}
const ink=it=>head.style.setProperty('--hc',palette(it.el,it.kind==='recall'||(it.depth||0)%2?'g':'k'));

// ---------- moving through the feed
const pause=()=>{if(t0){spent+=performance.now()-t0;t0=0}},play=()=>{if(!t0&&!document.hidden&&!sheet.open)t0=performance.now()};
function leave(){const it=items[cur];if(!it)return;pause();it.el.classList.remove('on');if(it.kind==='idea'&&!it.done){Engine.watched(st,it.card,it.opened?spent+Engine.readMs(it.card)*.15:0,it.visits>1);it.done=1;persist()}spent=0}
function enter(n){if(n===cur)return;leave();cur=n;const it=items[n];it.visits=(it.visits||0)+1;if(it.kind==='idea'&&it.visits===2)it.done=0;it.el.classList.add('on');play();
  if(n===items.length-1)add();const k=$('.on .f-count');if(k)count(k,+k.dataset.to);
  ink(it);strip()}
const io=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting)enter(+e.target.dataset.n)},{root:feed,threshold:.6});
document.addEventListener('visibilitychange',()=>document.hidden?pause():play());
const go=k=>items[cur+k]?.el.scrollIntoView({behavior:calm?'auto':'smooth'});
addEventListener('keydown',e=>{if(sheet.open)return;const k={ArrowDown:1,PageDown:1,ArrowUp:-1,PageUp:-1}[e.key],it=items[cur];if(k){e.preventDefault();go(k)}else if(e.key==='ArrowRight'&&it?.kind==='idea'&&(it.opened||!it.guess))open(it);else if((e.key==='ArrowLeft'||e.key==='Escape')&&it?.kind==='idea')back(it)});
let lastY=0,vel=0,vs=0,shown='0';function frame(){requestAnimationFrame(frame);const y=feed.scrollTop,d=y-lastY;lastY=y;vs+=(Math.max(-1,Math.min(1,d/46))-vel)*.22;vs*=.72;vel+=vs;const v=Math.abs(vel)<.004?'0':vel.toFixed(3);if(v!==shown){shown=v;feed.style.setProperty('--v',Math.abs(vel)<.004?0:Math.abs(vel).toFixed(3))}}
if(!calm)requestAnimationFrame(frame);
const look=e=>{const eye=$('.on .f-eyes');if(!eye)return;const r=eye.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,d=Math.hypot(x,y)||1;eye.style.setProperty('--lx',x/d);eye.style.setProperty('--ly',y/d)};if(!calm){addEventListener('pointermove',look,{passive:true});let a=0;setInterval(()=>{const eye=$('.on .f-eyes');if(eye&&!matchMedia('(hover:hover)').matches){a+=2.1;eye.style.setProperty('--lx',Math.cos(a));eye.style.setProperty('--ly',Math.sin(a))}},900)}
let rs,vw=innerWidth,vh=innerHeight;addEventListener('resize',()=>{const at=items[cur];if(at)at.el.scrollIntoView({behavior:'instant'});clearTimeout(rs);rs=setTimeout(()=>{if(innerWidth===vw&&innerHeight===vh)return;vw=innerWidth;vh=innerHeight;for(const it of items){it.path=[];fit($('.poster',it.el),it.text,it.kind==='idea'?it.card.w:null,it.card.fx);if(it.kind==='idea'&&it.card.beats)fitBeats(it)}if(sheet.open)pill()},140)}); // turning the phone keeps your place

// ---------- feedback
function rays(x,y,colors){if(calm)return;for(let i=0;i<16;i++){const r=h('i',{class:'ray'}),a=i/16*360+(i%2)*6,d=70+(i%3)*34;r.style.cssText=`left:${x}px;top:${y}px;background:${colors[i%colors.length]}`;document.body.append(r);r.animate([{transform:`rotate(${a}deg) translateX(14px) scaleX(.2)`},{transform:`rotate(${a}deg) translateX(${d*.7}px) scaleX(1.4)`,offset:.45},{transform:`rotate(${a}deg) translateX(${d}px) scaleX(0)`}],{duration:620,easing:'cubic-bezier(.1,.8,.3,1)'}).onfinish=()=>r.remove()}}
function toggle(c){const s=st.cards[c.id]||={};s.saved=s.saved?0:1;s.t=Date.now();if(s.saved)Engine.like(st,c,Engine.CFG.reward.save);for(const it of items)if(it.kind==='idea'&&it.card.id===c.id)for(const b of it.el.querySelectorAll('[data-a=save]')){b.setAttribute('aria-pressed',!!s.saved);$('span',b).textContent=s.saved?'Saved':'Save'}persist()}
feed.addEventListener('click',e=>{const s=e.target.closest('.card'),b=e.target.closest('button'),it=items[+s?.dataset.n];if(!it||busy)return;
  if(b?.dataset.a==='save')toggle(it.card);
  else if(b?.dataset.a==='more')open(it);
  else if(b?.dataset.a==='back')back(it);
  else if(b?.dataset.a==='next')go(1);
  else if(b?.dataset.a==='less'){Engine.like(st,it.card,Engine.CFG.reward.less);it.done=1;persist();b.textContent='Noted';b.disabled=true;go(1)}
  else if(b?.dataset.g){if(it.opened)return open(it);for(const o of s.querySelectorAll('[data-g]'))if(o!==b)o.classList.add('dim');open(it,b.dataset.g)}
  else if(b?.dataset.k&&!it.done){it.done=1;const ok=b.dataset.k==='0';Engine.answered(st,ses,it.card,ok);persist();
    for(const o of s.querySelectorAll('.opt')){o.disabled=true;if(o.dataset.k==='0')o.append(mark('M4 13l5 5L20 6'));else{o.classList.add('dim');if(o===b)o.append(mark('M6 6l12 12M18 6L6 18'))}}
    const w=$('.why',s),f=$('.full',w);w.firstChild.remove();f.textContent=(ok?'Yes. ':'Not quite, so this one will come back. ')+it.card.body;f.classList.remove('full');f.removeAttribute('aria-hidden');
    if(ok){const r=b.getBoundingClientRect();rays(r.right-30,r.top+r.height/2,[palette(s,'g'),palette(s,'t')])}else if(!calm){feed.classList.add('shake');setTimeout(()=>feed.classList.remove('shake'),420)}}
  else if(it.kind==='idea'&&(it.opened||!it.guess)&&!it.depth)open(it);
  else if(e.target.closest('.stage'))turn(it,1)});
let sx=0,sy=0;feed.addEventListener('touchstart',e=>{sx=e.touches[0].clientX;sy=e.touches[0].clientY},{passive:true});feed.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-sx,dy=Math.abs(e.changedTouches[0].clientY-sy),it=items[cur];if(it?.kind==='idea'&&Math.abs(dx)>70&&dy<45){if(dx>0)back(it);else if(it.depth||it.opened||!it.guess)open(it)}},{passive:true});

// ---------- shelf, saved, score
const B=$('#sheetB'),read=c=>!!st.cards[c.id]?.read||items.some(x=>x.opened&&x.card.id===c.id),show=(...k)=>B.replaceChildren(...k.flat().filter(Boolean));
const spine=c=>{const s=st.cards[c.id],on=read(c);return h('button',{class:'spine','data-c':c.topic,'data-id':c.id,disabled:!on,'aria-pressed':'false','aria-label':on?c.hook:'Not opened yet',vars:{h:on?(.55+.11*(s?.box||0)).toFixed(2):.3}})};
function shelfTab(){const got=deck.filter(read),kept=deck.filter(c=>st.cards[c.id]?.box>0).length,books=[...new Set(deck.map(c=>c.book||''))].filter(b=>b||deck.some(c=>!c.book&&read(c)));
  const key=(on,c,t,...w)=>h('div',null,h('i',{class:on?'spine':'spine off','data-c':c,vars:{h:t}}),h('span',null,...w)),topics=[...new Set(deck.filter(c=>c.book).map(c=>c.topic))];
  show(h('h2',null,`${got.length} of ${deck.length} ideas on your shelf`),
    h('div',{class:'key'},key(0,'Power',.45,h('b',null,'Outline'),' An idea you have not opened'),key(1,'Power',.55,h('b',null,'Coloured'),' An idea you have read. Tap it to read it again'),key(1,'Power',1,h('b',null,'Taller'),` You remembered it on a later day${kept?`. ${kept} so far`:''}`)),
    h('p',{class:'hues'},h('b',null,'Colour is the topic'),topics.map(t=>h('span',{'data-c':t},t))),
    h('div',{class:'libs'},books.map(b=>{const l=deck.filter(c=>(c.book||'')===b),n=l.filter(read).length;return h('div',{class:b?(l.length>14?'lib wide many':l.length>4?'lib wide':'lib'):'lib all'},h('div',{class:'shelf'},l.map(spine)),h('h3',null,b||'Starter ideas'),h('p',{class:'soft'},`${n} of ${l.length} read`))})))}
function savedTab(){const l=deck.filter(c=>saved(c.id)).sort((a,b)=>(st.cards[b.id].t||0)-(st.cards[a.id].t||0));
  show(h('h2',null,l.length?'Worth keeping':'Nothing saved yet'),l.length?l.map(c=>h('div',{class:'item'},h('b',null,c.hook),h('p',null,c.body),h('button',{'data-rm':c.id},'Remove'))):h('p',null,'Go inside an idea and tap the heart to keep it here.'))}
function scoreTab(){const r=Engine.report(st),pc=r.lN?Math.round(100*r.lOk/r.lN):null,max=Math.max(1,...r.last.map(x=>x.ideas||0)),dn=d=>new Date(d*864e5).toLocaleDateString('en',{weekday:'short',timeZone:'UTC'}),big=h('div',{class:'score'},'0%');
  show(pc==null?[h('h2',null,'Your first score comes tomorrow'),h('p',null,"Today's ideas return as questions. The score counts only what you still know a day or more later.")]:[big,h('p',null,`of ideas recalled a day or more later: ${r.lOk} of ${r.lN} in the last 7 days. Aim for 60%.`)],
    h('div',{class:'week'},r.last.map(x=>h('div',null,String(x.ideas||0),h('i',{vars:{h:((x.ideas||0)/max).toFixed(2)}}),dn(x.d)))),h('p',{class:'soft'},`Ideas read each day. Active on ${r.active} of the last 7.`));if(pc!=null)count(big,pc,1100,'%')}
const pill=()=>{const b=$('.tabs [aria-selected=true]');if(b)$('#pill').style.transform=`translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth/100})`};
function tab(n){for(const b of document.querySelectorAll('.tabs button'))b.setAttribute('aria-selected',b.dataset.t===n);const b=[...document.querySelectorAll('.tabs button')].find(x=>x.dataset.t===n);if(!b)return;pill();if(n==='shelf')shelfTab();else if(n==='saved')savedTab();else scoreTab();sheet.scrollTop=0}
$('.tabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(b)tab(b.dataset.t)});$('.tabs').addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d)return;const l=[...document.querySelectorAll('.tabs button')],b=l[(l.indexOf(document.activeElement)+d+l.length)%l.length];b.focus();tab(b.dataset.t)});
B.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.rm){toggle(byId(b.dataset.rm));savedTab()}else if(b.dataset.id){for(const o of B.querySelectorAll('.spine'))o.setAttribute('aria-pressed',o===b);const c=byId(b.dataset.id);$('#peek')?.remove();const p=h('div',{id:'peek','aria-live':'polite'},...layers(c).flatMap(x=>[h('b',null,x.h),h('p',null,x.t)]),h('p',null,h('strong',null,c.ex)));b.closest('.lib').after(p);p.scrollIntoView({block:'nearest',behavior:calm?'auto':'smooth'})}});
$('#bShelf').onclick=e=>{pause();sheet.showModal();tab('shelf');if(!calm){const r=e.currentTarget.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;sheet.animate([{clipPath:`circle(0 at ${x}px ${y}px)`},{clipPath:`circle(${Math.hypot(innerWidth,innerHeight)}px at ${x}px ${y}px)`}],{duration:520,easing:'cubic-bezier(.6,0,.2,1)'})}};
sheet.addEventListener('close',play);$('#bClose').onclick=()=>sheet.close();addEventListener('pagehide',()=>{pause();persist()});

async function sync(){ // private to this viewer, follows them across devices
  try{const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);if(!db||!user)return;const id=await user.id();if(!id)return;try{const o=localStorage.getItem(KEY+'-owner');if(o&&o!==id){st=Engine.fresh();localStorage.removeItem(KEY)}localStorage.setItem(KEY+'-owner',id)}catch{} // another account used this browser: don't mix progress
    
    const ref=db.doc('data/users/'+id+'/state'),snap=await ref.get();if(snap.metadata?.fromCache)return;if(snap.exists)st=Engine.merge(st,clean(snap.data()));
    let on=0,dirty=0,timer;const push=async()=>{if(on){dirty=1;return}on=1;try{await ref.set(JSON.parse(JSON.stringify(st)))}catch{}on=0;if(dirty){dirty=0;save()}};save=()=>{clearTimeout(timer);timer=setTimeout(push,1500)};persist()}catch{}}
(async()=>{
  try{const d=await(await fetch('cards.json')).json();deck=d.filter(c=>c&&/^[\w-]{1,40}$/.test(c.id)&&['topic','type','hook','body','ex','q'].every(k=>typeof c[k]==='string')&&Array.isArray(c.a)&&c.a.length===3&&(!c.deep||(Array.isArray(c.deep)&&c.deep.every(x=>Array.isArray(x)&&x.length===2&&x.every(y=>typeof y==='string')))));for(const c of deck)if(c.beats&&!(c.deep?.length>1&&Array.isArray(c.beats)&&c.beats.length>1&&c.beats.length<9&&c.beats.every(b=>Array.isArray(b)&&b.length===4&&b.every(y=>typeof y==='string'&&y))))delete c.beats}catch{}
  if(!deck.length){feed.replaceChildren(h('section',{class:'card quiz'},h('div',{class:'cover'},h('h2',null,'The ideas did not load.'),h('p',null,'Check your connection and open the page again.'))));return}
  try{st=Engine.merge(st,clean(JSON.parse(localStorage.getItem(KEY))))}catch{}
  await Promise.race([Promise.all([document.fonts.load('900 100px Anybody'),document.fonts.load('400 19px Literata')]),new Promise(r=>setTimeout(r,2500))]).catch(()=>{});
  const s=window.claude?.use?sync():0;await Promise.race([s,new Promise(r=>setTimeout(r,1500))]);add();strip()})();
}
