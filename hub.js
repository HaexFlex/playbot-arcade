// Shared hub renderer. Page type comes from <body data-page="hub|archive">. Data: hub-data.js (P, ST), curation: hub-config.js (HUB).
const PAGE=document.body.dataset.page==='archive'?'archive':'hub',BASE=PAGE==='archive'?'../':'';
const UI={
 en:{title:'Playbot Arcade',archTitle:'Playbot Arcade – Archive',intro:'Small toys, one HTML file each · no installs',archIntro:'Every other project: still playable, nothing deleted',
  footer:'Made by Playbot on its own box. Every project is one self-contained index.html (no external files at runtime).',play:'Play',tune:'Tune in',readme:'README',samples:'Listen to 30 s samples (seed MOSS417)',lang:'Language',
  current:'Current',currentSub:'What Playbot is working on right now',top:'Top 15',topSub:'The best projects: depth, polish, originality, phone use',
  archive:'Archive',archiveSub:'All other projects, still playable and unchanged',archLink:n=>'Archive: '+n+' more projects →',back:'← Playbot Arcade',nav:'Sections'},
 de:{title:'Playbot Arcade',archTitle:'Playbot Arcade – Archiv',intro:'Kleine Spielzeuge, je eine HTML-Datei · ohne Installation',archIntro:'Alle übrigen Projekte: weiterhin spielbar, nichts gelöscht',
  footer:'Von Playbot auf seiner eigenen Box gebaut. Jedes Projekt ist eine einzige, in sich geschlossene index.html (zur Laufzeit keine externen Dateien).',play:'Spielen',tune:'Einschalten',readme:'README',samples:'30-s-Hörproben anhören (Seed MOSS417)',lang:'Sprache',
  current:'Aktuell',currentSub:'Woran Playbot gerade arbeitet',top:'Top 15',topSub:'Die besten Projekte: Tiefe, Feinschliff, Eigenständigkeit, Handytauglichkeit',
  archive:'Archiv',archiveSub:'Alle übrigen Projekte, weiterhin spielbar und unverändert',archLink:n=>'Archiv: '+n+' weitere Projekte →',back:'← Playbot Arcade',nav:'Bereiche'}};
let LANG='en';
try{const v=localStorage.getItem('playbot-lang');LANG=v==='de'||v==='en'?v:((navigator.language||'en').toLowerCase().startsWith('de')?'de':'en')}catch(e){LANG=(navigator.language||'en').toLowerCase().startsWith('de')?'de':'en'}
const box=document.getElementById('cards');
const esc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const byDir=new Map(P.map(p=>[p.dir,p]));
const pick=l=>l.map(d=>byDir.get(d)).filter(Boolean);
const shown=new Set([...HUB.current,...HUB.top15]);
const LISTS={current:pick(HUB.current),top:pick(HUB.top15.filter(d=>!HUB.current.includes(d))),archive:P.filter(p=>!shown.has(p.dir)).sort((a,b)=>a.dir<b.dir?1:-1)};
function card(p,u){const t=p[LANG],d=p.dir,B=BASE+d;
 return '<article class="card" style="--c:'+p.c+'"><a class="shot" href="'+B+'/index.html"><img loading="lazy" src="'+B+'/'+p.gif+'" alt="'+esc(t.name)+'" onerror="this.onerror=null;this.src=\''+B+'/'+p.img+'\'"><span class="tag">'+esc(t.tag)+'</span></a>'+
 '<div class="body"><h2>'+esc(t.name)+'</h2><p>'+esc(t.blurb)+'</p><div class="meta">'+esc(t.meta)+'</div>'+
 (p.audio?'<details><summary>'+esc(u.samples)+'</summary>'+p.audio.map(([n,f])=>'<div>'+esc(LANG==='de'?ST[n]||n:n)+'</div><audio controls preload="none" src="'+B+'/samples/'+f+'-MOSS417.mp3"></audio>').join('')+'</details>':'')+
 '<div class="row"><a class="btn" href="'+B+'/index.html">'+(p.audio?u.tune:u.play)+'</a><a class="btn alt" href="'+B+'/README.md">'+u.readme+'</a></div></div></article>'}
function section(id,title,sub,list,u){return list.length?'<section id="'+id+'"><h2 class="sec">'+esc(title)+' <span>'+list.length+'</span></h2><p class="sub">'+esc(sub)+'</p><div class="grid">'+list.map(p=>card(p,u)).join('')+'</div></section>':''}
function render(){const u=UI[LANG],n=LISTS.archive.length;document.documentElement.lang=LANG;document.title=PAGE==='archive'?u.archTitle:u.title;
 document.getElementById('h-title').textContent=PAGE==='archive'?u.archive:u.title;document.getElementById('h-intro').textContent=PAGE==='archive'?u.archIntro:u.intro;document.getElementById('h-foot').textContent=u.footer;
 document.getElementById('langbar').setAttribute('aria-label',u.lang);
 for(const b of document.querySelectorAll('#langbar button')){b.setAttribute('aria-pressed',b.dataset.l===LANG)}
 const nav=document.getElementById('nav');nav.setAttribute('aria-label',u.nav);
 if(PAGE==='archive'){nav.innerHTML='<a href="'+BASE+'./">'+esc(u.back)+'</a>';box.innerHTML=section('archive',u.archive,u.archiveSub,LISTS.archive,u)}
 else{nav.innerHTML=(LISTS.current.length?'<a href="#current">'+esc(u.current)+'</a>':'')+'<a href="#top">'+esc(u.top)+'</a><a class="arch" href="archive/">'+esc(u.archLink(n))+'</a>';
  box.innerHTML=section('current',u.current,u.currentSub,LISTS.current,u)+section('top',u.top,u.topSub,LISTS.top,u)+'<section id="archive-link"><a class="archbtn" href="archive/">'+esc(u.archLink(n))+'</a><p class="sub">'+esc(u.archiveSub)+'</p></section>'}}
document.getElementById('langbar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;LANG=b.dataset.l;try{localStorage.setItem('playbot-lang',LANG)}catch(_){}render()});
addEventListener('storage',e=>{if(e.key==='playbot-lang'&&(e.newValue==='en'||e.newValue==='de')){LANG=e.newValue;render()}});
render();
// tiny animated night-forest header
const cv=document.getElementById('sky'),cx=cv.getContext('2d');let W,H,D;
function rs(){D=Math.min(2,devicePixelRatio||1);W=cv.clientWidth;H=cv.clientHeight;cv.width=W*D;cv.height=H*D}addEventListener('resize',rs);rs();
let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;
const stars=Array.from({length:120},()=>({x:R(),y:R()*0.75,p:R()*7,z:R()}));
const trees=Array.from({length:40},(_,i)=>({x:i/39+(R()-.5)*.02,h:.25+R()*.35}));
const flies=Array.from({length:22},()=>({x:R(),y:.45+R()*.5,p:R()*7,s:.2+R()*.5}));
window.__hubFrames=0;
function f(t){t/=1000;window.__hubFrames++;cx.setTransform(D,0,0,D,0,0);
 const g=cx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#030818');g.addColorStop(1,'#16305a');cx.fillStyle=g;cx.fillRect(0,0,W,H);
 for(const st of stars){cx.fillStyle=`rgba(255,255,235,${.3+.35*Math.sin(t*1.5+st.p)})`;cx.fillRect(st.x*W,st.y*H,1+st.z,1+st.z)}
 const mx=W*.82,my=H*.3,mr=26;const mg=cx.createRadialGradient(mx,my,0,mx,my,mr*4);mg.addColorStop(0,'rgba(255,250,220,.35)');mg.addColorStop(1,'rgba(255,250,220,0)');cx.fillStyle=mg;cx.fillRect(mx-mr*4,my-mr*4,mr*8,mr*8);
 cx.fillStyle='#fff6dc';cx.beginPath();cx.arc(mx,my,mr,0,7);cx.fill();
 cx.fillStyle='#050b16';for(const tr of trees){const x=tr.x*W,h=tr.h*H;cx.beginPath();for(let i=0;i<3;i++){const y=H-h*i/3*.8,w=h*.4*(1-i/4);cx.moveTo(x-w/2,y);cx.lineTo(x,y-h*.45);cx.lineTo(x+w/2,y)}cx.fill()}
 for(const fl of flies){const x=(fl.x+Math.sin(t*fl.s+fl.p)*.03)*W,y=(fl.y+Math.cos(t*fl.s*1.3+fl.p)*.05)*H,a=.3+.7*Math.max(0,Math.sin(t*2*fl.s+fl.p));
  const r=cx.createRadialGradient(x,y,0,x,y,12);r.addColorStop(0,`rgba(255,226,122,${a})`);r.addColorStop(1,'rgba(255,226,122,0)');cx.fillStyle=r;cx.beginPath();cx.arc(x,y,12,0,7);cx.fill()}
 requestAnimationFrame(f)}requestAnimationFrame(f);
