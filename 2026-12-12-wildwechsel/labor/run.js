// Versuchslabor M8 run view (helper for Playbot, 2026-12-17 ~01:40 CET). run.html?b=<batch id>&r=<run id> (run id may contain '/').
// Gate (VIEWER-PLAN v2 allowlist, fail closed): kind must be 'pilot' in every source to count as pilot; prereg/unknown -> series only
// at 'anadone'; pilot -> running..anadone. Ids missing from index.json are locked unless they start with '_fixture'. Locked => banner,
// NO series request (not even _index.json). All text via textContent.
(function(){
"use strict";
var KEY="playbot-lang",root=document.documentElement,NS="http://www.w3.org/2000/svg";
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;}
function sv(t,a){var e=document.createElementNS(NS,t);for(var k in a)e.setAttribute(k,a[k]);return e;}
function deSS(s){return String(s).replace(/ß/g,"ss");}
function bi(en,de){var f=document.createDocumentFragment();var a=el("span",null,en);a.lang="en";var b=el("span",null,deSS(de));b.lang="de-CH";f.appendChild(a);f.appendChild(b);return f;}
function svbi(p,en,de,at){[["en",en],["de-CH",deSS(de)]].forEach(function(x){var t=sv("text",at);t.setAttribute("lang",x[0]);t.textContent=x[1];p.appendChild(t);});}
function obj(x){return x&&typeof x==="object"&&!Array.isArray(x)?x:null;}
function str(x){return (typeof x==="string"&&x.trim())?x.trim():(typeof x==="number"&&isFinite(x)?String(x):null);}
function safe(s){return typeof s==="string"&&/^[A-Za-z0-9_.\-\/]{1,120}$/.test(s)&&s.indexOf("..")<0&&s.charAt(0)!=="/";}
function enc(p){return p.split("/").map(encodeURIComponent).join("/");}
function getJSON(u){return fetch(u,{cache:"no-cache"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();});}
function LF(){return window.LaborFmt||{loc:function(s){return String(s);},num:function(v,d){return v==null||!isFinite(v)?"–":d==null?String(v):Number(v).toFixed(d);},set:function(n,en,l){n.setAttribute("data-lnum",en);if(l)n.setAttribute("data-lnum-l",l);n.textContent=en;}};} // number formatter lives in nav.js (loaded last); data-lnum nodes get relabelled there
function bin(en,de){var f=bi(en,de),c=f.childNodes;LF().set(c[0],en,"en");LF().set(c[1],deSS(de),"de-CH");return f;} // bilingual text with numbers
// state words (same wording as the overview badges); unknown words are shown as they are
var STW={done:["done","fertig"],finished:["done","fertig"],ok:["done","fertig"],running:["running","läuft"],waiting:["waiting","wartet"],pending:["waiting","wartet"],queued:["waiting","wartet"],
 failed:["failed","fehlgeschlagen"],error:["failed","fehlgeschlagen"],killed:["stopped","abgebrochen"],stage1done:["stage 1 done","Stufe 1 fertig"],alldone:["all runs done","alle Läufe fertig"],
 anadone:["analysed","ausgewertet"],legacy:["legacy (older format)","Altbestand (älteres Format)"],unknown:["unknown","unbekannt"]};
function stw(s){if(s==null)return null;var k=String(s).toLowerCase();return STW[k]?STW[k].slice():[String(s),String(s)];}
function bilErr(en,de){var e=new Error(en);e.de=de;return e;}
function fmt(v){return v>=10000?Math.round(v/1000)+"k":v>=1000?(v/1000).toFixed(1).replace(/\.0$/,"")+"k":String(Math.round(v));}
var stEl=document.getElementById("status");
function status(en,de,err){stEl.textContent="";stEl.className=err?"err":"hint";if(en)stEl.appendChild(bi(en,de));}

function set(l){if(l!=="en"&&l!=="de-CH")l="en";root.setAttribute("data-lang",l);root.lang=l;try{localStorage.setItem(KEY,l);}catch(e){}
 document.querySelectorAll(".toggle button").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-set")===l?"true":"false");});}
document.querySelectorAll(".toggle button").forEach(function(b){b.addEventListener("click",function(){set(b.getAttribute("data-set"));});});
var saved=null;try{saved=localStorage.getItem(KEY);}catch(e){}
set(saved||((navigator.language||"").toLowerCase().indexOf("de")===0?"de-CH":"en"));

var P=new URLSearchParams(location.search),B=(P.get("b")||"").trim(),R=(P.get("r")||"").trim();
var title=document.getElementById("rtitle"),head=document.getElementById("rhead"),box=document.getElementById("rpanels");
if(!safe(B)||!safe(R)){title.appendChild(bi("No run chosen","Kein Lauf gewählt"));
 status("Open a run from a batch page (tap a square, then «open run»).","Lauf auf einer Batch-Seite öffnen (Quadrat antippen, dann «Lauf öffnen»).",true);return;}
document.getElementById("backlink").href="batch.html?id="+encodeURIComponent(B);
document.getElementById("rbid").textContent=B+" · "+R;title.textContent=R;

function links(){var d=el("div","rlinks");var a=el("a");a.href="batch.html?id="+encodeURIComponent(B);a.appendChild(bi("← back to batch","← zurück zum Batch"));
 var c=el("a");c.href="compare.html?b="+encodeURIComponent(B)+"&r="+encodeURIComponent(R);c.setAttribute("data-compare","1");c.appendChild(bi("compare with other runs →","mit anderen Läufen vergleichen →"));
 d.appendChild(a);d.appendChild(c);return d;}
function gate(ix,bf){ // returns {allowed, state, kind}
 var srcs=[ix,bf].filter(obj);if(!srcs.length)return {allowed:false,state:"unknown",kind:"unknown"};
 if(!ix&&!/^_fixture/.test(B))return {allowed:false,state:String((bf&&bf.state)||"unknown"),kind:"unknown"};
 var pilot=srcs.every(function(s){return s.kind==="pilot";}),states=srcs.map(function(s){return String(s.state||"").toLowerCase();});
 var ok=states.every(function(st){return st==="anadone"||(pilot&&/^(running|stage1done|alldone)$/.test(st));});
 return {allowed:ok,state:states[0]||"unknown",kind:pilot?"pilot":"prereg"};}
function dl(rows){var d=el("dl");rows.forEach(function(r){if(r[2]==null)return;var dt=el("dt");dt.appendChild(bi(r[0],r[1]));var dd=el("dd");
 if(Array.isArray(r[2]))dd.appendChild(r[3]?bin(r[2][0],r[2][1]):bi(r[2][0],r[2][1]));else if(r[3])LF().set(dd,deSS(r[2]));else dd.textContent=deSS(r[2]);d.appendChild(dt);d.appendChild(dd);});return d;}
function parseRun(r){var m=/^(.*)_s(\d+)$/.exec(R);return m?{cell:m[1],seed:m[2]}:{cell:"",seed:null};}
function extinct(days,a){if(!Array.isArray(a)||!a.length)return null;var any=a.some(function(v){return v>0;});if(!any||a[a.length-1]>0)return null;
 var i=a.length-1;while(i>0&&!(a[i-1]>0))i--;return days[i];}

var ixP=getJSON("./data/index.json").then(function(j){var bs=(j&&Array.isArray(j.batches))?j.batches:[];for(var i=0;i<bs.length;i++)if(obj(bs[i])&&bs[i].id===B)return bs[i];return null;},function(){return null;});
var bfP=ixP.then(function(ix){if(!ix&&!/^_fixture/.test(B))return null; // unknown id: locked, nothing else requested
 return getJSON("./data/batch/"+enc(B)+".json").then(function(j){return obj(j)||null;},function(){return null;});});
Promise.all([ixP,bfP]).then(function(res){
 var ix=res[0],bj=res[1],bf=bj?(obj(bj.batch)||bj):null,g=gate(ix,bf),pr=parseRun(R);
 head.setAttribute("data-state",g.state);head.setAttribute("data-allowed",g.allowed?"1":"0");
 var runs=bj&&Array.isArray(bj.runs)?bj.runs.filter(obj):[],me=runs.filter(function(x){return str(x.cell)===pr.cell&&str(x.seed)===pr.seed;})[0]||
  runs.filter(function(x){var c=str(x.cell);return c&&str(x.seed)===pr.seed&&(pr.cell.indexOf(c+"/")===0||pr.cell.slice(-c.length-1)==="/"+c);})[0]||null;
 if(me)pr.cell=str(me.cell);
 if(!ix&&!bf){var ul=el("div","rlinks"),ua=el("a");ua.href="index.html";ua.appendChild(bi("← back to the overview of all batches","← zurück zur Übersicht aller Batches"));ul.appendChild(ua);head.appendChild(ul);
  document.getElementById("backlink").href="index.html";title.textContent="";title.appendChild(bi("Unknown batch","Unbekannter Batch"));status("Unknown batch «"+B+"».","Unbekannter Batch «"+B+"».",true);return;}
 head.appendChild(dl([["Batch","Batch",B],["Cell","Zelle",pr.cell],["Seed","Seed",pr.seed],["Batch state","Batch-Status",stw(g.state)],
  ["Run status","Laufstatus",me?stw(str(me.state)):null],["Exit code","Exit-Code",me?str(me.exit):null]]));
 if(!g.allowed){var n=el("p","blind");n.setAttribute("data-blind","1");
  n.appendChild(bi("🔒 Blinded until analysis: population data of this run stay hidden until the preregistered analysis of the batch has run. Only progress is shown.",
   "🔒 Verblindet bis zur Auswertung: Die Bestandsdaten dieses Laufs bleiben verborgen, bis die vorregistrierte Auswertung des Batches gelaufen ist. Gezeigt wird nur der Fortschritt."));
  head.appendChild(n);head.appendChild(links());status(null);return;} // no series request
 head.appendChild(links());
 var base="./data/series/"+enc(B)+"/";
 return getJSON(base+"_index.json").then(function(si){
  var list=(si&&Array.isArray(si.runs))?si.runs:[],m=list.filter(function(x){return obj(x)&&x.run===R&&safe(x.file);})[0]||list.filter(function(x){return obj(x)&&String(x.cell)===pr.cell&&String(x.seed)===pr.seed&&safe(x.file);})[0];
  if(!m)throw bilErr("run not in series index","Lauf nicht im Zeitreihen-Index");return getJSON(base+enc(m.file));
 }).then(function(j){
  if(!(j&&j.schema==="labor-series-v1"&&Array.isArray(j.days)&&j.days.length&&obj(j.prey)&&obj(j.pred)))throw bilErr("bad series file","Zeitreihen-Datei ungültig");
  render(j);status(null);
 }).catch(function(e){var p=el("p","hint rnone");p.appendChild(bi("No time series exported for this run ("+e.message+").","Für diesen Lauf ist keine Zeitreihe exportiert ("+(e.de||e.message)+")."));head.appendChild(p);status(null);});
}).catch(function(e){status("Could not show the run ("+e.message+").","Lauf konnte nicht angezeigt werden ("+(e.de||e.message)+").",true);});

function render(j){
 var regs=(Array.isArray(j.regions)?j.regions:Object.keys(j.prey)).filter(function(r){return /^r\d$/.test(r);}).slice(0,8),days=j.days;
 var x0=days[0],x1=days[days.length-1],my=1,mp=1,ext=[];
 regs.forEach(function(r){(j.prey[r]||[]).forEach(function(v){if(v>my)my=v;});(j.pred[r]||[]).forEach(function(v){if(v>mp)mp=v;});
  var a=extinct(days,j.prey[r]),b=extinct(days,j.pred[r]);if(a!=null)ext.push([r,"prey","Beute",a]);if(b!=null)ext.push([r,"predators","Räuber",b]);});
 var xd=extinct(days,days.map(function(_,i){return regs.reduce(function(s,r){return s+((j.pred[r]||[])[i]||0);},0);}));
 var exEn=ext.length?ext.map(function(e){return e[0]+" "+e[1]+": day "+e[3];}).join(" · "):"none in the sampled series",exDe=ext.length?ext.map(function(e){return e[0]+" "+e[2]+": Tag "+e[3];}).join(" · "):"keine in der Stichprobe";
 var d=dl([["Final day","Letzter Tag",String(x1),1],["Extinct since (to the end of the run)","Ausgestorben seit (bis Laufende)",[exEn,exDe],1],
  ["Predators gone everywhere since","Räuber überall weg seit",xd!=null?["day "+xd,"Tag "+xd]:["no","nein"],1]]);d.setAttribute("data-ext",String(ext.length));head.insertBefore(d,head.querySelector(".blind,.rlinks"));
 box.textContent="";var h=el("h2");h.appendChild(bi("Regions","Regionen"));box.appendChild(h);
 var lg=el("div","rleg");var a1=el("span");a1.appendChild(el("i"));a1.appendChild(bin("prey (left axis, max "+fmt(my)+")","Beute (linke Achse, max "+fmt(my)+")"));
 var a2=el("span");a2.appendChild(el("i","pd"));a2.appendChild(bin("predators (right axis, max "+fmt(mp)+")","Räuber (rechte Achse, max "+fmt(mp)+")"));lg.appendChild(a1);lg.appendChild(a2);box.appendChild(lg);
 var grid=el("div","rpanels");box.appendChild(grid);
 var W=200,H=120,L=26,Rr=26,T=6,Bm=16,w=W-L-Rr,hh=H-T-Bm;
 function X(v){return L+w*(v-x0)/((x1-x0)||1);}
 regs.forEach(function(r){var p=el("div","rpanel");p.setAttribute("data-region",r);var t=el("h3");t.appendChild(el("span",null,r));
  var re=ext.filter(function(e){return e[0]===r;});if(re.length){var sm=el("small");sm.appendChild(bin("† "+re.map(function(e){return e[1]+" "+e[3];}).join(", "),"† "+re.map(function(e){return e[2]+" "+e[3];}).join(", ")));t.appendChild(sm);}
  p.appendChild(t);var s=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"rsvg",role:"img","aria-label":r});
  s.appendChild(sv("line",{x1:L,y1:T+hh,x2:L+w,y2:T+hh,"class":"ax"}));s.appendChild(sv("line",{x1:L,y1:T,x2:L,y2:T+hh,"class":"ax"}));s.appendChild(sv("line",{x1:L+w,y1:T,x2:L+w,y2:T+hh,"class":"ax"}));
  [[fmt(my),L-3,T+8,"end"],["0",L-3,T+hh,"end"],[fmt(mp),L+w+3,T+8,"start"],["0",L+w+3,T+hh,"start"],[String(x0),L,H-3,"start"],[String(x1),L+w,H-3,"end"]].forEach(function(q){var e=sv("text",{x:q[1],y:q[2],"text-anchor":q[3]});LF().set(e,q[0]);s.appendChild(e);});
  svbi(s,"day","Tag",{x:L+w/2,y:H-3,"text-anchor":"middle"});
  [["prey",my],["pred",mp]].forEach(function(k){var arr=j[k[0]][r];if(!Array.isArray(arr))return;var dd="",pen=false;
   arr.forEach(function(v,i){if(typeof v!=="number"||!isFinite(v)||i>=days.length){pen=false;return;}dd+=(pen?"L":"M")+X(days[i]).toFixed(1)+" "+(T+hh-hh*Math.max(0,v)/k[1]).toFixed(1);pen=true;});
   if(dd)s.appendChild(sv("path",{d:dd,"class":k[0]}));});
  p.appendChild(s);grid.appendChild(p);});
 box.hidden=false;}
})();
