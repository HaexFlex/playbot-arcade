// Versuchslabor M12 S2-lite trait means (helper for Playbot, 2026-12-17 ~02:15 CET). Fills <section id="traits"> on run.html.
// Data: data/traits/<batch>/<run>.json (labor-traits-v1: n-weighted mean over home regions r1-r3 of the w15tr 10-day means).
// Gate = run.js gate (fail closed): prereg/unknown -> only at 'anadone'; pilot (kind 'pilot' in every source) -> running..anadone.
// Locked/unknown batches => NO /data/traits/ request at all. Batches without export are found via traits/_batches.json (no 404s).
(function(){
"use strict";
var sec=document.getElementById("traits");if(!sec)return;
var NS="http://www.w3.org/2000/svg";
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;}
function sv(t,a){var e=document.createElementNS(NS,t);for(var k in a)e.setAttribute(k,a[k]);return e;}
function deSS(s){return String(s).replace(/ß/g,"ss");}
function bi(en,de){var f=document.createDocumentFragment();var a=el("span",null,en);a.lang="en";var b=el("span",null,deSS(de));b.lang="de-CH";f.appendChild(a);f.appendChild(b);return f;}
function obj(x){return x&&typeof x==="object"&&!Array.isArray(x)?x:null;}
function safe(s){return typeof s==="string"&&/^[A-Za-z0-9_.\-\/]{1,120}$/.test(s)&&s.indexOf("..")<0&&s.charAt(0)!=="/";}
function enc(p){return p.split("/").map(encodeURIComponent).join("/");}
function getJSON(u){return fetch(u,{cache:"no-cache"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();});}
var css=document.createElement("style");css.textContent=
 ".trwrap h2{font-size:1rem;margin:14px 0 2px}.trwrap .trnote{font-size:.85rem;color:var(--muted);margin:2px 0 6px}"+
 ".trgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:10px;margin:6px 0}"+
 "@media (min-width:900px){.trgrid{grid-template-columns:repeat(3,1fr)}}"+
 ".trcard{background:var(--card);border-radius:8px;padding:6px 6px 2px;box-shadow:0 1px 3px rgba(0,0,0,.08);min-width:0}"+
 ".trcard h3{font-size:.82rem;margin:0 2px 1px;font-weight:600}.trcard p{font-size:.75rem;color:var(--muted);margin:0 2px 2px}"+
 ".trsvg{display:block;width:100%;height:auto}.trsvg text{font-size:10px;fill:var(--muted);font-family:system-ui,sans-serif}"+
 ".trsvg .ln{fill:none;stroke:var(--acc);stroke-width:1.6;stroke-linejoin:round}.trsvg .ln.pd{stroke:var(--warn)}.trsvg .ax{stroke:var(--line);stroke-width:1}";
document.head.appendChild(css);
// Meanings from wildwechsel core (examples/w15_world.rs, w17_world.rs, src/genome.rs): Armour slot = heritable flee gain
// (Sim::w6_flee: innate turn-away from threats); Marker0 = neutral marker (no effect, drift control). Genes are 0..1.
var T=[
 ["prey_vmax","Prey: top speed","Beute: Höchsttempo","speed units, inherited cap","Tempo-Einheiten, vererbte Obergrenze"],
 ["prey_sight","Prey: sight range","Beute: Sichtweite","distance units","Distanz-Einheiten"],
 ["prey_Armour","Prey: flee instinct","Beute: Fluchtinstinkt","gene 0–1 (slot «Armour» = innate turn-away)","Gen 0–1 (Platz «Armour» = angeborenes Abwenden)"],
 ["prey_Display","Prey: display ornament","Beute: Schmuckmerkmal","gene 0–1, seen by mates and predators","Gen 0–1, sichtbar für Partner und Räuber"],
 ["prey_Size","Prey: body size","Beute: Körpergrösse","gene 0–1","Gen 0–1"],
 ["prey_Hue","Prey: colour hue","Beute: Farbton","gene 0–1","Gen 0–1"],
 ["prey_Marker0","Prey: neutral marker","Beute: neutraler Marker","gene 0–1, no effect (drift control)","Gen 0–1, ohne Wirkung (Drift-Kontrolle)"],
 ["pred_vmax","Predators: top speed","Räuber: Höchsttempo","speed units","Tempo-Einheiten"],
 ["pred_sight","Predators: sight range","Räuber: Sichtweite","distance units","Distanz-Einheiten"]];
var P=new URLSearchParams(location.search),B=(P.get("b")||"").trim(),R=(P.get("r")||"").trim();
if(!safe(B)||!safe(R))return;
function gate(ix,bf){var srcs=[ix,bf].filter(obj);if(!srcs.length)return false;if(!ix&&!/^_fixture/.test(B))return false;
 var pilot=srcs.every(function(s){return s.kind==="pilot";});
 return srcs.every(function(s){var st=String(s.state||"").toLowerCase();return st==="anadone"||(pilot&&/^(running|stage1done|alldone)$/.test(st));});}
function note(en,de){sec.textContent="";var h=el("h2");h.appendChild(bi("Trait means","Merkmal-Mittelwerte"));sec.appendChild(h);
 var p=el("p","trnote");p.appendChild(bi(en,de));sec.appendChild(p);sec.hidden=false;}
function LF(){return window.LaborFmt||{loc:function(s){return String(s);},num:function(v,d){return v==null||!isFinite(v)?"–":d==null?String(v):Number(v).toFixed(d);},set:function(n,en,l){n.setAttribute("data-lnum",en);if(l)n.setAttribute("data-lnum-l",l);n.textContent=en;}};} // number formatter lives in nav.js (loaded last); data-lnum nodes get relabelled there
function fmt(v,span){var d=span>=5?1:span>=0.5?2:3;return v.toFixed(d);}
function chart(days,vals,pd){var W=220,H=110,L=34,Rr=6,Tp=6,Bt=18,w=W-L-Rr,h=H-Tp-Bt;
 var s=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"trsvg",role:"img"});
 var xs=[],ys=[];days.forEach(function(d,i){var v=vals[i];if(typeof v==="number"&&isFinite(v)){xs.push(d);ys.push(v);}});
 var x0=days[0],x1=days[days.length-1];
 if(!ys.length){var t=sv("text",{x:L+w/2,y:Tp+h/2,"text-anchor":"middle"});t.textContent="–";s.appendChild(t);return s;}
 var y0=Math.min.apply(null,ys),y1=Math.max.apply(null,ys);if(y1-y0<1e-9){y0-=0.05;y1+=0.05;}
 function X(v){return L+w*(v-x0)/((x1-x0)||1);}function Y(v){return Tp+h-h*(v-y0)/(y1-y0);}
 s.appendChild(sv("line",{x1:L,y1:Tp+h,x2:L+w,y2:Tp+h,"class":"ax"}));s.appendChild(sv("line",{x1:L,y1:Tp,x2:L,y2:Tp+h,"class":"ax"}));
 [[y1,Tp+8],[y0,Tp+h]].forEach(function(a){var t=sv("text",{x:L-3,y:a[1],"text-anchor":"end"});LF().set(t,fmt(a[0],y1-y0));s.appendChild(t);});
 [[x0,"start"],[x1,"end"]].forEach(function(a){var t=sv("text",{x:X(a[0]),y:H-4,"text-anchor":a[1]});LF().set(t,"d"+a[0]);s.appendChild(t);});
 var dstr="",pen=false;days.forEach(function(d,i){var v=vals[i];if(typeof v==="number"&&isFinite(v)){dstr+=(pen?"L":"M")+X(d).toFixed(1)+" "+Y(v).toFixed(1);pen=true;}else pen=false;});
 s.appendChild(sv("path",{d:dstr,"class":"ln"+(pd?" pd":"")}));return s;}
function render(j){sec.textContent="";var h=el("h2");h.appendChild(bi("Trait means","Merkmal-Mittelwerte"));sec.appendChild(h);
 var p=el("p","trnote");p.appendChild(bi("Mean of each logged trait over all animals in the three home regions (r1–r3), every 10 days. Each chart has its own vertical scale; gaps = no animals.",
  "Mittelwert jedes erfassten Merkmals über alle Tiere in den drei Heimatregionen (r1–r3), alle 10 Tage. Jedes Diagramm hat eine eigene senkrechte Skala; Lücken = keine Tiere."));sec.appendChild(p);
 var g=el("div","trgrid");T.forEach(function(t){var a=j.traits[t[0]];if(!Array.isArray(a)||a.length!==j.days.length)return;
  var c=el("div","trcard");c.setAttribute("data-trait",t[0]);var h3=el("h3");h3.appendChild(bi(t[1],t[2]));c.appendChild(h3);
  var q=el("p");q.appendChild(bi(t[3],t[4]));c.appendChild(q);c.appendChild(chart(j.days,a,t[0].indexOf("pred_")===0));g.appendChild(c);});
 sec.appendChild(g);sec.hidden=false;}
var ixP=getJSON("./data/index.json").then(function(j){var bs=(j&&Array.isArray(j.batches))?j.batches:[];for(var i=0;i<bs.length;i++)if(obj(bs[i])&&bs[i].id===B)return bs[i];return null;},function(){return null;});
var bfP=ixP.then(function(ix){if(!ix&&!/^_fixture/.test(B))return null;
 return getJSON("./data/batch/"+enc(B)+".json").then(function(j){return obj(j)?(obj(j.batch)||j):null;},function(){return null;});});
Promise.all([ixP,bfP]).then(function(r){
 if(!gate(r[0],r[1])){sec.hidden=true;sec.setAttribute("data-locked","1");return;} // locked: no traits request
 return getJSON("./data/traits/_batches.json").then(function(bl){
  if(!(bl&&Array.isArray(bl.batches)&&bl.batches.indexOf(B)>=0)){note("No trait means exported for this batch (only key batches are exported, to keep the site small).",
   "Für diesen Batch sind keine Merkmal-Mittelwerte exportiert (nur Schlüssel-Batches, damit die Seite klein bleibt).");sec.setAttribute("data-none","1");return;}
  var base="./data/traits/"+enc(B)+"/";
  return getJSON(base+"_index.json").then(function(ti){var m=/^(.*)_s(\d+)$/.exec(R),cell=m?m[1]:"",seed=m?m[2]:"";
   var list=(ti&&Array.isArray(ti.runs))?ti.runs:[],e=list.filter(function(x){return obj(x)&&x.run===R&&safe(x.file);})[0]||
    list.filter(function(x){return obj(x)&&safe(x.file)&&String(x.seed)===seed&&(String(x.cell)===cell||cell.slice(-String(x.cell).length-1)==="/"+x.cell||String(x.cell).slice(-cell.length-1)==="/"+cell);})[0];
   if(!e){note("No trait means for this run.","Für diesen Lauf gibt es keine Merkmal-Mittelwerte.");sec.setAttribute("data-none","1");return;}
   return getJSON(base+enc(e.file)).then(function(j){
    if(!(j&&j.schema==="labor-traits-v1"&&Array.isArray(j.days)&&j.days.length&&obj(j.traits)))throw new Error("bad traits file");render(j);});});
 });
}).catch(function(e){note("Trait means could not be loaded ("+e.message+").","Merkmal-Mittelwerte konnten nicht geladen werden ("+e.message+").");});
})();
