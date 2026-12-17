// Versuchslabor M7 time-series chart (helper for Playbot, 2026-12-17 ~01:15 CET). Dependency-free SVG.
// Contract labor-series-v1: data/series/<batch id>/<run>.json + _index.json (labor-series-index-v1).
// Gate (same as heatmap.js / VIEWER-PLAN v2 allowlist): prereg/unknown -> only 'anadone'; kind 'pilot' -> running..anadone. 'series' field = dir override.
// Blinded/other batches: nothing rendered (batch.js shows the blinded note). API: LaborChart.init(id, batchObj).
(function(){
"use strict";
var root=document.documentElement,NS="http://www.w3.org/2000/svg";
var COL=["#2f6b3a","#1f5fa8","#b06a00","#8a3fa0","#b02a2a"];
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;}
function sv(t,a){var e=document.createElementNS(NS,t);for(var k in a)e.setAttribute(k,a[k]);return e;}
function deSS(s){return String(s).replace(/ß/g,"ss");}
function bi(en,de){var f=document.createDocumentFragment();var a=el("span",null,en);a.lang="en";var b=el("span",null,deSS(de));b.lang="de-CH";f.appendChild(a);f.appendChild(b);return f;}
function svbi(parent,en,de,attrs){var a=sv("text",attrs);a.setAttribute("lang","en");a.textContent=en;var b=sv("text",attrs);b.setAttribute("lang","de-CH");b.textContent=deSS(de);parent.appendChild(a);parent.appendChild(b);}
function getJSON(u){return fetch(u,{cache:"no-cache"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();});}
function safe(s){return typeof s==="string"&&/^[A-Za-z0-9_.\-\/]{1,120}$/.test(s)&&s.indexOf("..")<0;}
function okSeries(j){return j&&j.schema==="labor-series-v1"&&Array.isArray(j.days)&&Array.isArray(j.regions)&&j.prey&&j.pred;}
function LF(){return window.LaborFmt||{loc:function(s){return String(s);},num:function(v,d){return v==null||!isFinite(v)?"–":d==null?String(v):Number(v).toFixed(d);},set:function(n,en,l){n.setAttribute("data-lnum",en);if(l)n.setAttribute("data-lnum-l",l);n.textContent=en;}};} // number formatter lives in nav.js (loaded last); data-lnum nodes get relabelled there
function fmt(v){return v>=10000?Math.round(v/1000)+"k":v>=1000?(v/1000).toFixed(1).replace(/\.0$/,"")+"k":String(Math.round(v*10)/10);}

var S={box:null,base:"",idx:[],cache:{},run:null,mean:false,log:false,regs:{},regions:[]};

function load(f){if(S.cache[f])return S.cache[f];var p=getJSON(S.base+f.split("/").map(encodeURIComponent).join("/")).then(function(j){if(!okSeries(j))throw new Error("bad series");return j;});S.cache[f]=p;return p;}
function meanOf(list){var a=list[0],out={days:a.days,regions:a.regions,prey:{},pred:{}};
 ["prey","pred"].forEach(function(k){a.regions.forEach(function(r){out[k][r]=a.days.map(function(_,i){var s=0,n=0;list.forEach(function(j){var v=(j[k][r]||[])[i];if(typeof v==="number"){s+=v;n++;}});return n?s/n:null;});});});return out;}

function panel(data,key,en,de){
 var W=640,H=220,L=48,R=10,T=14,B=34,w=W-L-R,h=H-T-B;
 var svg=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"tschart","data-kind":key,role:"img"});
 var days=data.days,x0=days[0],x1=days[days.length-1]||1;var vis=data.regions.filter(function(r){return S.regs[r]!==false;});
 var mx=0;vis.forEach(function(r){(data[key][r]||[]).forEach(function(v){if(v>mx)mx=v;});});if(mx<=0)mx=1;
 var lmax=Math.log10(mx+1)||1;
 function X(d){return L+w*(d-x0)/((x1-x0)||1);}
 function Y(v){return T+h-h*(S.log?Math.log10(Math.max(0,v)+1)/lmax:v/mx);}
 var g=sv("g",{"class":"ax"});svg.appendChild(g);
 var ticks=[];if(S.log){for(var e=0;Math.pow(10,e)<=mx*1.0001;e++)ticks.push(Math.pow(10,e)-(e===0?1:0));if(ticks.length<2)ticks.push(mx);}else{for(var i=0;i<=4;i++)ticks.push(mx*i/4);}
 ticks.forEach(function(v){var y=Y(v);g.appendChild(sv("line",{x1:L,x2:W-R,y1:y,y2:y,"class":"grid"}));var t=sv("text",{x:L-4,y:y+3,"text-anchor":"end"});LF().set(t,fmt(v));g.appendChild(t);});
 for(var k=0;k<=5;k++){var d=x0+(x1-x0)*k/5,xx=X(d);var t2=sv("text",{x:xx,y:H-B+14,"text-anchor":k===0?"start":k===5?"end":"middle"});LF().set(t2,String(Math.round(d)));g.appendChild(t2);}
 g.appendChild(sv("line",{x1:L,x2:L,y1:T,y2:T+h,"class":"axl"}));g.appendChild(sv("line",{x1:L,x2:W-R,y1:T+h,y2:T+h,"class":"axl"}));
 svbi(g,"Sim day","Simulationstag",{x:L+w/2,y:H-4,"text-anchor":"middle","class":"lab"});
 svbi(g,en+(S.log?" (log)":""),de+(S.log?" (log)":""),{x:L,y:10,"text-anchor":"start","class":"lab"});
 data.regions.forEach(function(r,ri){if(S.regs[r]===false)return;var a=data[key][r];if(!Array.isArray(a))return;var dd="",pen=false;
  for(var i=0;i<days.length&&i<a.length;i++){var v=a[i];if(typeof v!=="number"){pen=false;continue;}dd+=(pen?"L":"M")+X(days[i]).toFixed(1)+" "+Y(v).toFixed(1);pen=true;}
  if(dd)svg.appendChild(sv("path",{d:dd,"class":"ser","data-region":r,stroke:COL[ri%COL.length]}));});
 return svg;}

function draw(){
 var out=S.box.querySelector(".tsout");out.textContent="";var st=S.box.querySelector(".tsstat");st.textContent="";
 var cur=S.idx.filter(function(x){return x.run===S.run;})[0];if(!cur)return;
 var list=S.mean?S.idx.filter(function(x){return x.cell===cur.cell;}):[cur];
 Promise.all(list.map(function(x){return load(x.file);})).then(function(js){
  var data=S.mean?meanOf(js):js[0];out.textContent="";
  var cap=el("p","hint tscap");cap.appendChild(S.mean?bi("Mean of "+js.length+" seeds in cell "+cur.cell,"Mittel über "+js.length+" Seeds in Zelle "+cur.cell):bi("Run "+cur.run+" · cell "+cur.cell+" · seed "+cur.seed,"Lauf "+cur.run+" · Zelle "+cur.cell+" · Seed "+cur.seed));out.appendChild(cap);
  out.appendChild(panel(data,"prey","Prey per region","Beute pro Region"));
  out.appendChild(panel(data,"pred","Predators per region","Räuber pro Region"));
 }).catch(function(e){st.textContent="";st.className="tsstat err";st.appendChild(bi("Series could not be loaded ("+e.message+").","Zeitreihe konnte nicht geladen werden ("+e.message+")."));});}

function build(){
 var b=S.box;b.textContent="";
 var h=el("h2");h.appendChild(bi("Population over time","Bestand über die Zeit"));b.appendChild(h);
 var ctl=el("div","tsctl");
 var lab=el("label","tspick");lab.appendChild(bi("Run ","Lauf "));var sel=el("select");sel.id="tsrun";
 S.idx.forEach(function(x){var o=el("option",null,x.cell+" · seed "+x.seed);o.value=x.run;sel.appendChild(o);});sel.value=S.run;
 sel.addEventListener("change",function(){S.run=sel.value;markTile();draw();});lab.appendChild(sel);ctl.appendChild(lab);
 function tg(cls,en,de,get,setv){var t=el("button","tstg "+cls);t.type="button";t.appendChild(bi(en,de));t.setAttribute("aria-pressed",get()?"true":"false");
  t.addEventListener("click",function(){setv(!get());t.setAttribute("aria-pressed",get()?"true":"false");draw();});ctl.appendChild(t);}
 tg("tsmean","Cell mean","Zellenmittel",function(){return S.mean;},function(v){S.mean=v;});
 tg("tslog","Log scale","Log-Skala",function(){return S.log;},function(v){S.log=v;});
 b.appendChild(ctl);
 var lg=el("div","tsleg");S.regions.forEach(function(r,ri){var t=el("button","tsreg");t.type="button";t.setAttribute("data-region",r);t.setAttribute("aria-pressed","true");
  var i=el("i");i.style.background=COL[ri%COL.length];t.appendChild(i);t.appendChild(bi("Region "+r.replace(/^r/,""),"Region "+r.replace(/^r/,"")));
  t.addEventListener("click",function(){S.regs[r]=S.regs[r]===false;t.setAttribute("aria-pressed",S.regs[r]===false?"false":"true");draw();});lg.appendChild(t);});
 b.appendChild(lg);
 b.appendChild(el("div","tsout"));b.appendChild(el("p","tsstat hint"));
 var n=el("p","hint");n.appendChild(bi("Sampled every 10 sim days. Tap a square in the run grid above to pick that run; buttons in the legend hide or show a region.","Alle 10 Simulationstage abgetastet. Ein Quadrat im Raster oben antippen wählt diesen Lauf; die Knöpfe in der Legende blenden eine Region aus oder ein."));b.appendChild(n);
 draw();}

function markTile(){var cur=S.idx.filter(function(x){return x.run===S.run;})[0];if(!cur)return;
 document.querySelectorAll(".tile[data-cell]").forEach(function(t){t.classList.toggle("tssel",t.getAttribute("data-cell")===String(cur.cell)&&t.getAttribute("data-seed")===String(cur.seed));});}

function init(id,b){
 var box=document.getElementById("chart");if(!box)return;box.textContent="";box.hidden=true;S.box=box;
 b=b||{};var state=String(b.state||"").toLowerCase();var ser=typeof b.series==="string"?b.series:null;
 var allowed=state==="anadone"||(b.kind==="pilot"&&/^(running|stage1done|alldone)$/.test(state));
 box.setAttribute("data-chart",allowed?"on":"off");if(!allowed)return;  // blinded / not analysed: no chart, no request
 var dir=ser&&safe(ser)?ser:id;if(!safe(dir))return;
 S.base="./data/series/"+dir.split("/").map(encodeURIComponent).join("/")+"/";
 getJSON(S.base+"_index.json").then(function(ix){
  var runs=(ix&&ix.schema==="labor-series-index-v1"&&Array.isArray(ix.runs))?ix.runs.filter(function(x){return x&&typeof x.run==="string"&&safe(x.file)&&x.file.indexOf("..")<0&&x.file.charAt(0)!=="/";}):[];
  if(!runs.length)throw new Error("empty index");
  S.idx=runs.map(function(x){return {run:x.run,cell:String(x.cell),seed:String(x.seed),file:x.file};});S.run=S.idx[0].run;
  return load(S.idx[0].file).then(function(j){S.regions=j.regions.slice(0,8);S.regions.forEach(function(r){S.regs[r]=true;});box.hidden=false;build();markTile();});
 }).catch(function(){box.hidden=false;box.textContent="";var p=el("p","hint tsnone");p.appendChild(bi("No time series exported for this batch yet.","Für diesen Batch ist noch keine Zeitreihe exportiert."));box.appendChild(p);});
 document.getElementById("gridbox").addEventListener("click",function(ev){var t=ev.target.closest&&ev.target.closest(".tile[data-cell]");if(!t||!S.idx.length)return;
  var m=S.idx.filter(function(x){return x.cell===t.getAttribute("data-cell")&&x.seed===t.getAttribute("data-seed");})[0];if(!m)return;
  S.run=m.run;var s=document.getElementById("tsrun");if(s)s.value=m.run;markTile();draw();});
}
window.LaborChart={init:init};
})();
