// Versuchslabor M10 S1 side-by-side compare (helper for Playbot, 2026-12-17 ~01:40 CET).
// URL: compare.html?b=<batch>&r=<runA|cell:<cell>>&vs=<runB|cell:<cell>>[&b2=<batch2>]  (B side uses b2, default b).
// Gate (VIEWER-PLAN v2 §1 allowlist, fail closed, same as chart.js/heatmap.js): prereg/unknown -> only 'anadone';
// kind 'pilot' -> running..anadone. If EITHER side is locked or unknown: friendly refusal and NO series requests.
// Run/cell ids are only used if they appear in the batch's _index.json (no free paths). All text via textContent.
(function(){
"use strict";
var KEY="playbot-lang",root=document.documentElement,NS="http://www.w3.org/2000/svg";
var sec=document.getElementById("cmp");
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;}
function sv(t,a){var e=document.createElementNS(NS,t);for(var k in a)e.setAttribute(k,a[k]);return e;}
function bi(en,de){var f=document.createDocumentFragment();var a=el("span",null,en);a.lang="en";var b=el("span",null,String(de).replace(/ß/g,"ss"));b.lang="de-CH";f.appendChild(a);f.appendChild(b);return f;}
function obj(x){return x&&typeof x==="object"&&!Array.isArray(x);}
function getJSON(u){return fetch(u,{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();});}
function okId(s){return typeof s==="string"&&/^[A-Za-z0-9_.\-\/]{1,120}$/.test(s)&&s.indexOf("..")<0;}
function enc(p){return p.split("/").map(encodeURIComponent).join("/");}
function LF(){return window.LaborFmt||{loc:function(s){return String(s);},num:function(v,d){return v==null||!isFinite(v)?"–":d==null?String(v):Number(v).toFixed(d);},set:function(n,en,l){n.setAttribute("data-lnum",en);if(l)n.setAttribute("data-lnum-l",l);n.textContent=en;}};} // number formatter lives in nav.js (loaded last); data-lnum nodes get relabelled there
function fmt(v){return v==null||!isFinite(v)?"–":String(Math.abs(v)>=100?Math.round(v):Math.round(v*10)/10);} // raw dot form; shown via LF().set
// language
function setLang(l){if(l!=="en"&&l!=="de-CH")l="en";root.setAttribute("data-lang",l);root.lang=l;try{localStorage.setItem(KEY,l);}catch(e){}
 document.querySelectorAll(".toggle button").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-set")===l?"true":"false");});}
document.querySelectorAll(".toggle button").forEach(function(b){b.addEventListener("click",function(){setLang(b.getAttribute("data-set"));});});
var saved=null;try{saved=localStorage.getItem(KEY);}catch(e){}setLang(saved||((navigator.language||"").toLowerCase().indexOf("de")===0?"de-CH":"en"));

function note(en,de,cls,state){sec.textContent="";var p=el("p",cls||"hint");p.appendChild(bi(en,de));sec.appendChild(p);sec.setAttribute("data-cmp",state||"empty");}
var Q=new URLSearchParams(location.search);
var B1=Q.get("b"),B2=Q.get("b2")||B1,RA=Q.get("r"),RB=Q.get("vs");
if(!okId(B1)||!okId(B2)){note("No batch chosen. Open this page from a batch page (link «Compare»).","Kein Batch gewählt. Öffne diese Seite von einer Batch-Seite aus (Link «Vergleichen»).");return;}
document.getElementById("cbid").textContent=B1===B2?B1:B1+"  ↔  "+B2;
document.getElementById("back").href="batch.html?id="+encodeURIComponent(B1);

var PILOT_OK={running:1,stage1done:1,alldone:1,anadone:1};
function batchInfo(id,idx){var bs=obj(idx)&&Array.isArray(idx.batches)?idx.batches:[];
 for(var i=0;i<bs.length;i++)if(obj(bs[i])&&bs[i].id===id)return Promise.resolve(bs[i]);
 if(obj(idx)&&Array.isArray(idx.batches)&&!/^_fixture/.test(id))return Promise.resolve({unknown:true}); // 04:05: unknown id -> no request
 return getJSON("./data/batch/"+enc(id)+".json").then(function(f){var x=obj(f)&&obj(f.batch)?f.batch:f;return obj(x)&&typeof x.state==="string"?x:null;},function(){return null;});}
function isOpen(b){if(!b)return false;var st=typeof b.state==="string"?b.state.toLowerCase():"";var kind=b.kind==="pilot"?"pilot":"prereg";
 return st==="anadone"||(kind==="pilot"&&!!PILOT_OK[st]);}

var S={kind:"prey",reg:"_total",day:null,side:{},ix:{},cache:{}};
getJSON("./data/index.json").catch(function(){return null;}).then(function(idx){
 return Promise.all([batchInfo(B1,idx),B2===B1?null:batchInfo(B2,idx)]);
}).then(function(bb){var b1=bb[0],b2=B2===B1?b1:bb[1];
 var unk=[];if(b1&&b1.unknown)unk.push(B1);if(B2!==B1&&b2&&b2.unknown)unk.push(B2);
 if(unk.length){sec.textContent="";sec.setAttribute("data-cmp","unknown");document.getElementById("back").href="index.html";
  var u=el("div","refuse");var uh=el("p");uh.appendChild(bi("Unknown batch «"+unk.join(", ")+"»: not in the overview data.","Unbekannter Batch «"+unk.join(", ")+"»: nicht in den Übersichtsdaten."));u.appendChild(uh);
  var up=el("p");var ua=el("a");ua.href="index.html";ua.appendChild(bi("← back to the overview of all batches","← zurück zur Übersicht aller Batches"));up.appendChild(ua);u.appendChild(up);sec.appendChild(u);return;}
 var locked=[];if(!isOpen(b1))locked.push(B1);if(B2!==B1&&!isOpen(b2))locked.push(B2);
 if(locked.length){sec.textContent="";sec.setAttribute("data-cmp","refused");
  var p=el("div","refuse");var h=el("p");h.appendChild(bi("Comparison not available yet for "+locked.join(", ")+".","Vergleich für "+locked.join(", ")+" noch nicht verfügbar."));p.appendChild(h);
  var t=el("p","hint");t.appendChild(bi("Population data stay locked until the preregistered analysis has run (ANADONE). This keeps the experiment blind – please check back later.","Die Bestandesdaten bleiben gesperrt, bis die vorregistrierte Auswertung gelaufen ist (ANADONE). So bleibt das Experiment blind – bitte später wieder vorbeischauen."));p.appendChild(t);
  sec.appendChild(p);return;}
 var ids=B1===B2?[B1]:[B1,B2];
 return Promise.all(ids.map(function(id){return getJSON("./data/series/"+enc(id)+"/_index.json").then(function(ix){
   if(!ix||ix.schema!=="labor-series-index-v1"||!Array.isArray(ix.runs))throw new Error("bad index");
   S.ix[id]=ix.runs.filter(function(r){return obj(r)&&typeof r.run==="string"&&typeof r.file==="string"&&/^[A-Za-z0-9_.\-\/]+\.json$/.test(r.file)&&r.file.indexOf("..")<0&&r.file.charAt(0)!=="/";})
    .map(function(r){return {run:r.run,cell:String(r.cell!=null?r.cell:"?"),seed:r.seed,file:r.file};});
   if(!S.ix[id].length)throw new Error("empty");});}))
 .then(function(){
  var la=S.ix[B1],lb=S.ix[B2];
  S.side.A={b:B1,sel:valid(B1,RA)?RA:la[0].run};
  S.side.B={b:B2,sel:valid(B2,RB)?RB:(B1===B2&&lb.length>1?lb[1].run:lb[0].run)};
  build();return Promise.all([loadSide("A"),loadSide("B")]).then(redraw);
 },function(){note("No population series exported for this batch yet.","Für diesen Batch sind noch keine Bestandesreihen exportiert.");});
}).catch(function(e){note("Compare could not be shown ("+e.message+").","Vergleich konnte nicht angezeigt werden ("+e.message+").","err");});

function valid(b,sel){if(typeof sel!=="string")return false;var l=S.ix[b];
 if(sel.indexOf("cell:")===0){var c=sel.slice(5);return l.some(function(x){return x.cell===c;});}
 return l.some(function(x){return x.run===sel;});}
function cells(b){var o=[];S.ix[b].forEach(function(x){if(o.indexOf(x.cell)<0)o.push(x.cell);});return o;}
function loadFile(b,file){var k=b+"|"+file;if(!S.cache[k])S.cache[k]=getJSON("./data/series/"+enc(b)+"/"+enc(file)).then(function(s){if(!s||s.schema!=="labor-series-v1"||!Array.isArray(s.days))throw new Error("bad series");return s;});return S.cache[k];}
function loadSide(k){var sd=S.side[k],l=S.ix[sd.b];
 var items=sd.sel.indexOf("cell:")===0?l.filter(function(x){return x.cell===sd.sel.slice(5);}):l.filter(function(x){return x.run===sd.sel;});
 var want=sd.sel;
 return Promise.all(items.map(function(x){return loadFile(sd.b,x.file).catch(function(){return null;});})).then(function(rs){if(sd.sel!==want)return;sd.runs=rs.filter(Boolean);});}
function regionsAll(){var o=[];["A","B"].forEach(function(k){(S.side[k].runs||[]).forEach(function(r){(r.regions||[]).forEach(function(g){if(typeof g==="string"&&o.indexOf(g)<0)o.push(g);});});});return o.sort();}
function val(r,i){var m=r[S.kind];if(!obj(m))return null;
 if(S.reg==="_total"){var s=0,n=0;(r.regions||Object.keys(m)).forEach(function(g){var a=m[g];if(Array.isArray(a)&&typeof a[i]==="number"&&isFinite(a[i])){s+=a[i];n++;}});return n?s:null;}
 var a=m[S.reg];return Array.isArray(a)&&typeof a[i]==="number"&&isFinite(a[i])?a[i]:null;}
// series for a side: main line (run or cell mean) + seed lines when it is a cell
function seriesOf(k){var rs=S.side[k].runs||[];var lines=rs.map(function(r){var p=[];r.days.forEach(function(d,i){var v=val(r,i);if(typeof d==="number"&&v!=null)p.push([d,v]);});return p;});
 if(rs.length<=1)return {main:lines[0]||[],seeds:[]};
 var acc={};lines.forEach(function(p){p.forEach(function(q){var a=acc[q[0]]||(acc[q[0]]=[0,0]);a[0]+=q[1];a[1]++;});});
 var main=Object.keys(acc).map(Number).sort(function(a,b){return a-b;}).map(function(d){return [d,acc[d][0]/acc[d][1]];});
 return {main:main,seeds:lines};}

var W=560,H=300,ML=48,MR=12,MT=12,MB=30,P={};
function build(){sec.textContent="";sec.setAttribute("data-cmp","on");document.getElementById("cfoot").hidden=false;
 var ctl=el("div","cmpctl");
 function picker(k,lab){var l=el("label");l.appendChild(lab);var s=el("select");s.id="pick"+k;var sd=S.side[k];
  var g1=el("optgroup");g1.label=root.getAttribute("data-lang")==="de-CH"?"Zellmittel":"Cell means";
  cells(sd.b).forEach(function(c){var o=el("option",null,"⌀ "+c);o.value="cell:"+c;g1.appendChild(o);});s.appendChild(g1);
  var g2=el("optgroup");g2.label=root.getAttribute("data-lang")==="de-CH"?"Läufe":"Runs";
  S.ix[sd.b].forEach(function(x){var o=el("option",null,x.run);o.value=x.run;g2.appendChild(o);});s.appendChild(g2);
  s.value=sd.sel;s.addEventListener("change",function(){sd.sel=s.value;sd.runs=null;syncURL();loadSide(k).then(redraw);});l.appendChild(s);return l;}
 var fa=document.createDocumentFragment();fa.appendChild(bi("A"+(B1!==B2?" ("+B1+")":""),"A"+(B1!==B2?" ("+B1+")":"")));ctl.appendChild(picker("A",fa));
 var fb=document.createDocumentFragment();fb.appendChild(bi("B"+(B1!==B2?" ("+B2+")":""),"B"+(B1!==B2?" ("+B2+")":"")));ctl.appendChild(picker("B",fb));
 var rl=el("label");rl.appendChild(bi("Region","Region"));var rs=el("select");rs.id="region";rl.appendChild(rs);ctl.appendChild(rl);
 rs.addEventListener("change",function(){S.reg=rs.value;redraw();});
 var kl=el("label");kl.appendChild(bi("Species","Art"));var seg=el("div","seg");seg.id="kind";
 [["prey","Prey","Beute"],["pred","Predators","Räuber"]].forEach(function(x){var b=el("button");b.type="button";b.setAttribute("data-kind",x[0]);b.appendChild(bi(x[1],x[2]));
  b.addEventListener("click",function(){S.kind=x[0];redraw();});seg.appendChild(b);});kl.appendChild(seg);ctl.appendChild(kl);
 sec.appendChild(ctl);
 var grid=el("div","cmpgrid");["A","B"].forEach(function(k){var p=el("article","cmppanel "+k.toLowerCase());p.id="panel"+k;
  var h=el("h3");h.appendChild(el("span","tag",k));var t=el("span");t.id="title"+k;h.appendChild(t);p.appendChild(h);
  var svg=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"cmpsvg",role:"img","data-side":k});p.appendChild(svg);
  var ro=el("p","readout");ro.id="ro"+k;ro.setAttribute("aria-live","polite");p.appendChild(ro);grid.appendChild(p);P[k]={svg:svg,ro:ro};
  bindDrag(svg);});
 sec.appendChild(grid);}
function syncURL(){var q=new URLSearchParams();q.set("b",B1);if(B2!==B1)q.set("b2",B2);q.set("r",S.side.A.sel);q.set("vs",S.side.B.sel);
 try{history.replaceState(null,"","?"+q.toString().replace(/%2F/g,"/").replace(/%3A/g,":"));}catch(e){}}
var SC=null,SER={};
function redraw(){var regs=regionsAll(),rs=document.getElementById("region");
 if(S.reg!=="_total"&&regs.indexOf(S.reg)<0)S.reg="_total";
 rs.textContent="";var o=el("option");o.value="_total";o.textContent=root.getAttribute("data-lang")==="de-CH"?"alle (Summe)":"all (sum)";rs.appendChild(o);
 regs.forEach(function(g){var x=el("option",null,g);x.value=g;rs.appendChild(x);});rs.value=S.reg;
 document.querySelectorAll("#kind button").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-kind")===S.kind?"true":"false");});
 SER.A=seriesOf("A");SER.B=seriesOf("B");
 // identical scales: union over both sides incl. seed lines
 var x0=Infinity,x1=-Infinity,y1=0;["A","B"].forEach(function(k){[SER[k].main].concat(SER[k].seeds).forEach(function(p){p.forEach(function(q){if(q[0]<x0)x0=q[0];if(q[0]>x1)x1=q[0];if(q[1]>y1)y1=q[1];});});});
 if(!isFinite(x0)){x0=10;x1=1000;}if(x1<=x0)x1=x0+1;y1=niceMax(y1);
 SC={x0:x0,x1:x1,y1:y1};var days={};["A","B"].forEach(function(k){SER[k].main.forEach(function(q){days[q[0]]=1;});});SC.days=Object.keys(days).map(Number).sort(function(a,b){return a-b;});
 if(S.day==null||S.day<x0||S.day>x1)S.day=SC.days.length?SC.days[Math.floor(SC.days.length/2)]:x0;
 ["A","B"].forEach(function(k){var sd=S.side[k];document.getElementById("title"+k).textContent=(B1!==B2?sd.b+" · ":"")+(sd.sel.indexOf("cell:")===0?"⌀ "+sd.sel.slice(5)+" (n="+(sd.runs||[]).length+")":sd.sel);drawPanel(k);});
 sec.setAttribute("data-ymax",String(y1));setCursor(S.day);}
function niceMax(v){if(!(v>0))return 1;var p=Math.pow(10,Math.floor(Math.log10(v))),m=v/p;return (m<=1?1:m<=2?2:m<=5?5:10)*p;}
function X(d){return ML+(d-SC.x0)/(SC.x1-SC.x0)*(W-ML-MR);}
function Y(v){return MT+(1-v/SC.y1)*(H-MT-MB);}
function path(p){return p.map(function(q,i){return (i?"L":"M")+X(q[0]).toFixed(1)+","+Y(q[1]).toFixed(1);}).join("");}
function drawPanel(k){var svg=P[k].svg;while(svg.firstChild)svg.removeChild(svg.firstChild);
 svg.appendChild(sv("line",{x1:ML,y1:H-MB,x2:W-MR,y2:H-MB,"class":"ax"}));svg.appendChild(sv("line",{x1:ML,y1:MT,x2:ML,y2:H-MB,"class":"ax"}));
 for(var i=0;i<=4;i++){var v=SC.y1*i/4,y=Y(v);svg.appendChild(sv("line",{x1:ML,y1:y,x2:W-MR,y2:y,"class":"ax",opacity:".4"}));var t=sv("text",{x:ML-4,y:y+4,"text-anchor":"end"});LF().set(t,fmt(v));svg.appendChild(t);}
 for(i=0;i<=5;i++){var d=Math.round(SC.x0+(SC.x1-SC.x0)*i/5),tx=sv("text",{x:X(d),y:H-MB+16,"text-anchor":i===0?"start":i===5?"end":"middle"});LF().set(tx,String(d));svg.appendChild(tx);}
 var dl=sv("text",{x:W-MR,y:H-2,"text-anchor":"end"});dl.textContent=root.getAttribute("data-lang")==="de-CH"?"Tag":"day";svg.appendChild(dl);
 SER[k].seeds.forEach(function(p){if(p.length)svg.appendChild(sv("path",{d:path(p),"class":"seedln"}));});
 if(SER[k].main.length)svg.appendChild(sv("path",{d:path(SER[k].main),"class":"ln"}));
 else{var e=sv("text",{x:W/2,y:H/2,"text-anchor":"middle"});e.textContent="–";svg.appendChild(e);}
 var c=sv("line",{"class":"cur",y1:MT,y2:H-MB,x1:0,x2:0});svg.appendChild(c);var dot=sv("circle",{"class":"dot",r:4,cx:-10,cy:-10});svg.appendChild(dot);P[k].cur=c;P[k].dot=dot;}
function at(k,d){var m=SER[k].main;for(var i=0;i<m.length;i++)if(m[i][0]===d)return m[i][1];return null;}
function setCursor(d){if(!SC)return;var best=d,bd=Infinity;SC.days.forEach(function(x){var q=Math.abs(x-d);if(q<bd){bd=q;best=x;}});S.day=best;
 sec.setAttribute("data-day",String(best));var de=root.getAttribute("data-lang")==="de-CH";
 var lbl={prey:de?"Beute":"prey",pred:de?"Räuber":"predators"}[S.kind],rg=S.reg==="_total"?(de?"alle Regionen":"all regions"):S.reg;
 ["A","B"].forEach(function(k){var x=X(best);P[k].cur.setAttribute("x1",x);P[k].cur.setAttribute("x2",x);var v=at(k,best);
  if(v!=null){P[k].dot.setAttribute("cx",x);P[k].dot.setAttribute("cy",Y(v));}else{P[k].dot.setAttribute("cx",-10);}
  LF().set(P[k].ro,(de?"Tag ":"Day ")+best+" · "+lbl+" ("+rg+"): "+fmt(v));P[k].ro.setAttribute("data-v",v==null?"":String(v));});}
function bindDrag(svg){var down=false;
 function mv(ev){var r=svg.getBoundingClientRect();if(!r.width)return;var px=(ev.clientX-r.left)/r.width*W;var d=SC.x0+(px-ML)/(W-ML-MR)*(SC.x1-SC.x0);setCursor(Math.max(SC.x0,Math.min(SC.x1,d)));}
 svg.addEventListener("pointerdown",function(ev){if(!SC)return;down=true;try{svg.setPointerCapture(ev.pointerId);}catch(e){}mv(ev);});
 svg.addEventListener("pointermove",function(ev){if(!SC)return;if(down||ev.pointerType==="mouse")mv(ev);});
 ["pointerup","pointercancel"].forEach(function(t){svg.addEventListener(t,function(){down=false;});});}
// language switch re-labels SVG/readouts
document.querySelectorAll(".toggle button").forEach(function(b){b.addEventListener("click",function(){if(SC){redraw();}});});
})();
