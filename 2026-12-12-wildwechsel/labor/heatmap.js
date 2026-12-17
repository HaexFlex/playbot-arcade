// Versuchslabor M9 / S5 region heatmap (helper for Playbot, 2026-12-17 ~01:15 CET).
// Mount: <section id="heatmap"> in batch.html (batch.html?id=<batch id>). Reads ./data/index.json (state + kind gate) and the
// shared series contract ./data/series/<id>/_index.json (labor-series-index-v1) + <run>.json (labor-series-v1).
// Gate (VIEWER-PLAN v2 §1 allowlist, fail closed): prereg/unknown -> only state 'anadone'; kind 'pilot' -> running..anadone.
// Ids not in index.json are allowed only if they start with '_fixture' AND the series index says fixture_state 'anadone'.
// Blinded batches never request series files. No external libs; canvas by hand; colour scale = viridis (colour-blind safe).
(function(){
"use strict";
var sec=document.getElementById("heatmap");if(!sec)return;
var root=document.documentElement;
var ID=null;try{ID=new URLSearchParams(location.search).get("id");}catch(e){}
var VIR=["#440154","#482475","#414487","#355f8d","#2a788e","#21918c","#22a884","#44bf70","#7ad151","#bddf26","#fde725"];
function hex(h){return [parseInt(h.substr(1,2),16),parseInt(h.substr(3,2),16),parseInt(h.substr(5,2),16)];}
var VR=VIR.map(hex);
function col(t){if(!(t>=0))t=0;if(t>1)t=1;var x=t*(VR.length-1),i=Math.min(VR.length-2,Math.floor(x)),f=x-i,a=VR[i],b=VR[i+1];
 return "rgb("+Math.round(a[0]+(b[0]-a[0])*f)+","+Math.round(a[1]+(b[1]-a[1])*f)+","+Math.round(a[2]+(b[2]-a[2])*f)+")";}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;}
function deSS(s){return String(s).replace(/ß/g,"ss");}
function bi(en,de){var f=document.createDocumentFragment();var a=el("span",null,en);a.lang="en";var b=el("span",null,deSS(de));b.lang="de-CH";f.appendChild(a);f.appendChild(b);return f;}
function LF(){return window.LaborFmt||{loc:function(s){return String(s);},num:function(v,d){return v==null||!isFinite(v)?"–":d==null?String(v):Number(v).toFixed(d);},set:function(n,en,l){n.setAttribute("data-lnum",en);if(l)n.setAttribute("data-lnum-l",l);n.textContent=en;}};} // number formatter lives in nav.js (loaded last); data-lnum nodes get relabelled there
function de(){return root.getAttribute("data-lang")==="de-CH";}
function T(en,dch){return de()?deSS(dch):en;}
function obj(x){return x&&typeof x==="object"&&!Array.isArray(x)?x:null;}
function getJSON(u){return fetch(u,{cache:"no-cache"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();});}
function ints(a){return Array.isArray(a)?a.map(function(v){return (typeof v==="number"&&isFinite(v))?v:null;}):[];}

// styles live here so labor.css stays untouched
var st=el("style");st.textContent=
"#heatmap .hmctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}"+
"#heatmap .hmctl button,#heatmap .hmctl select{font:inherit;font-size:.85rem;min-height:40px;padding:4px 10px;border:1px solid var(--acc);background:transparent;color:var(--acc);border-radius:6px;cursor:pointer;max-width:100%}"+
"#heatmap .hmctl button[aria-pressed=true]{background:var(--acc);color:var(--bg)}"+
"#heatmap .hmctl label{font-size:.85rem;color:var(--muted);display:flex;gap:4px;align-items:center}"+
"#heatmap .hmbox{max-height:420px;overflow:auto;border:1px solid var(--line);border-radius:8px;background:var(--card);max-width:100%;position:relative}"+
"#heatmap .hmwrap{display:flex;width:max-content}"+
"#heatmap .hmlab{position:sticky;left:0;z-index:1;background:var(--card);flex:none}"+
"#heatmap canvas{display:block}"+
"#heatmap .hmleg{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.8rem;color:var(--muted);margin:6px 0}"+
"#heatmap .hmbar{width:180px;max-width:50vw;height:12px;border-radius:3px;border:1px solid var(--line)}"+
"#heatmap .hmro{min-height:1.5em;font-size:.85rem;margin:4px 0 0}";
document.head.appendChild(st);

var h2=el("h2");h2.appendChild(bi("Region heatmap","Regionen-Heatmap"));sec.appendChild(h2);
var body=el("div");sec.appendChild(body);
function note(en,dch,cls){body.textContent="";var p=el("p",cls||"hint");p.appendChild(bi(en,dch));body.appendChild(p);sec.setAttribute("data-hm",cls==="blind"?"blinded":"empty");}

if(!ID||!/^[A-Za-z0-9_.\-\/]{1,120}$/.test(ID)||ID.indexOf("..")>=0){note("No batch chosen.","Kein Batch gewählt.");return;}
var base="./data/series/"+ID.split("/").map(encodeURIComponent).join("/")+"/";
var PILOT_OK={running:1,stage1done:1,alldone:1,anadone:1};

(window.LaborBatchIx||Promise.resolve({})).then(function(k){if(k&&k.unknown){sec.textContent="";sec.hidden=true;throw "unknown";}
 return getJSON("./data/index.json");}).then(function(j){var bs=(j&&Array.isArray(j.batches))?j.batches:[];
 for(var i=0;i<bs.length;i++)if(obj(bs[i])&&bs[i].id===ID)return bs[i];return null;},function(e){if(e==="unknown")throw e;return null;})
.then(function(b){if(b)return b;return getJSON("./data/batch/"+ID.split("/").map(encodeURIComponent).join("/")+".json").then(function(f){var x=obj(f)&&obj(f.batch)?f.batch:f;return obj(x)&&typeof x.state==="string"?x:null;},function(){return null;});})
.then(function(b){
 var state=b&&typeof b.state==="string"?b.state.toLowerCase():null,kind=b&&b.kind==="pilot"?"pilot":"prereg";
 var fixture=!b&&/^_fixture/.test(ID);
 if(b){var open=state==="anadone"||(kind==="pilot"&&PILOT_OK[state]);
  if(!open){note("Locked: population data appear only after the preregistered analysis (ANADONE).","Gesperrt: Bestandesdaten erscheinen erst nach der vorregistrierten Auswertung (ANADONE).","blind");return;}}
 else if(!fixture){note("No population data for this batch.","Keine Bestandesdaten für diesen Batch.");return;}
 return getJSON(base+"_index.json").then(function(ix){
  if(!ix||ix.schema!=="labor-series-index-v1"||!Array.isArray(ix.runs))throw new Error("bad index");
  if(fixture&&ix.fixture_state!=="anadone"){note("Locked.","Gesperrt.","blind");return;}
  var rs=ix.runs.filter(function(r){return obj(r)&&typeof r.file==="string"&&/^[A-Za-z0-9_.\-\/]+\.json$/.test(r.file)&&r.file.indexOf("..")<0&&r.file.charAt(0)!=="/";});
  return Promise.all(rs.map(function(r){return getJSON(base+r.file.split("/").map(encodeURIComponent).join("/")).then(function(s){return s&&s.schema==="labor-series-v1"?s:null;},function(){return null;});}))
   .then(function(all){var runs=all.filter(Boolean);if(!runs.length){note("No population series exported yet.","Noch keine Bestandesreihen exportiert.");return;}build(runs);});
 },function(){note("No population series exported yet (analysis done, export pending).","Noch keine Bestandesreihen exportiert (Auswertung fertig, Export ausstehend).");});
}).catch(function(e){if(e==="unknown")return;note("Heatmap could not be shown ("+e.message+").","Heatmap konnte nicht angezeigt werden ("+e.message+").");});

function build(runs){
 runs.forEach(function(r){r.cell=String(r.cell!=null?r.cell:"?");r.seed=(typeof r.seed==="number")?r.seed:null;r.days=ints(r.days);});
 runs.sort(function(a,b){return a.cell<b.cell?-1:a.cell>b.cell?1:((a.seed||0)-(b.seed||0))||(String(a.run)<String(b.run)?-1:1);});
 var regs=[];runs.forEach(function(r){(Array.isArray(r.regions)?r.regions:[]).forEach(function(g){if(typeof g==="string"&&regs.indexOf(g)<0)regs.push(g);});});
 if(!regs.length)regs=["r0","r1","r2","r3","r4"];
 var days=[];runs.forEach(function(r){if(r.days.length>days.length)days=r.days;});
 var S={sp:"pred",view:"runs",reg:regs.indexOf("r1")>=0?"r1":regs[0],run:0};
 body.textContent="";sec.setAttribute("data-hm","shown");
 var ctl=el("div","hmctl");body.appendChild(ctl);
 function tog(group,opts){var g=el("div","hmctl");g.setAttribute("role","group");opts.forEach(function(o){var b=el("button");b.type="button";b.appendChild(bi(o[1],o[2]));
  b.addEventListener("click",function(){S[group]=o[0];sync();draw();});b._k=group;b._v=o[0];g.appendChild(b);});ctl.appendChild(g);return g;}
 tog("sp",[["pred","Predators","Räuber"],["prey","Prey","Beute"]]);
 tog("view",[["runs","Runs × days","Läufe × Tage"],["regions","Regions × days","Regionen × Tage"]]);
 var lr=el("label");lr.appendChild(bi("Region","Region"));var sr=el("select");sr.id="hm-reg";regs.forEach(function(g){var o=el("option",null,g);o.value=g;sr.appendChild(o);});
 sr.value=S.reg;sr.addEventListener("change",function(){S.reg=sr.value;draw();});lr.appendChild(sr);ctl.appendChild(lr);
 var lu=el("label");lu.appendChild(bi("Run","Lauf"));var su=el("select");su.id="hm-run";runs.forEach(function(r,i){var o=el("option",null,r.cell+" · "+(r.seed!=null?"s"+r.seed:r.run));o.value=String(i);su.appendChild(o);});
 su.addEventListener("change",function(){S.run=+su.value;draw();});lu.appendChild(su);ctl.appendChild(lu);
 var leg=el("div","hmleg");body.appendChild(leg);
 var box=el("div","hmbox");box.tabIndex=0;var wrap=el("div","hmwrap"),cl=el("canvas","hmlab"),cv=el("canvas","hmdat");wrap.appendChild(cl);wrap.appendChild(cv);box.appendChild(wrap);body.appendChild(box);
 var ro=el("p","hmro hint");ro.setAttribute("aria-live","polite");body.appendChild(ro);
 var ft=el("p","hint");ft.appendChild(bi("Colour = number of animals in the region on that day (sampled every 10 days); one colour scale per species across all regions and runs. Tap a cell for its value. Grey = no data.",
  "Farbe = Anzahl Tiere in der Region an diesem Tag (alle 10 Tage); eine Farbskala pro Tierart über alle Regionen und Läufe. Feld antippen für den Wert. Grau = keine Daten."));body.appendChild(ft);
 function sync(){ctl.querySelectorAll("button").forEach(function(b){b.setAttribute("aria-pressed",String(S[b._k]===b._v));});lr.style.display=S.view==="runs"?"":"none";lu.style.display=S.view==="regions"?"":"none";}
 function val(r,sp,g,k){var a=obj(r[sp])&&r[sp][g];if(!Array.isArray(a))return null;var v=a[k];return (typeof v==="number"&&isFinite(v))?v:null;}
 var MAX={};["pred","prey"].forEach(function(sp){var m=0;runs.forEach(function(r){regs.forEach(function(g){var a=obj(r[sp])&&r[sp][g];if(Array.isArray(a))a.forEach(function(v){if(typeof v==="number"&&v>m)m=v;});});});MAX[sp]=m||1;});
 var rows=[],CW=3,RH=12,TOP=18,LW=0,dpr=Math.max(1,Math.min(2,window.devicePixelRatio||1));
 function css(n){return getComputedStyle(root).getPropertyValue(n).trim()||"#888";}
 function draw(){
  var mx=MAX[S.sp];leg.textContent="";var sp=S.sp==="pred"?["Predators","Räuber"]:["Prey","Beute"];
  var l=el("span");l.appendChild(bi(sp[0]+": 0",sp[1]+": 0"));leg.appendChild(l);
  var bar=el("span","hmbar");bar.setAttribute("role","img");bar.setAttribute("aria-label",T("colour scale from 0 (dark purple) to "+LF().num(mx)+" (yellow)","Farbskala von 0 (dunkelviolett) bis "+LF().num(mx)+" (gelb)"));
  bar.style.background="linear-gradient(90deg,"+VIR.join(",")+")";leg.appendChild(bar);var mxs=el("span");LF().set(mxs,String(mx));leg.appendChild(mxs);
  var nd=el("span");nd.appendChild(bi("· grey = no data","· grau = keine Daten"));leg.appendChild(nd);
  rows=[];if(S.view==="runs"){var last=null;runs.forEach(function(r){rows.push({r:r,g:S.reg,lab:r.seed!=null?"s"+r.seed:String(r.run),grp:r.cell!==last?r.cell:null,gap:last!==null&&r.cell!==last});last=r.cell;});}
  else{var r=runs[S.run]||runs[0];regs.forEach(function(g){rows.push({r:r,g:g,lab:g,grp:null,gap:false});});}
  var fg=css("--fg"),mu=css("--muted"),ln=css("--line");
  var gaps=rows.filter(function(x){return x.gap;}).length,H=TOP+rows.length*RH+gaps*4+2,W=days.length*CW+30;
  var c=cl.getContext("2d");c.font="11px system-ui,sans-serif";var HD=S.view==="runs"?T("cell · seed","Zelle · Seed"):T("region","Region");LW=c.measureText(HD).width+10;rows.forEach(function(x){LW=Math.max(LW,c.measureText((x.grp?x.grp+"  ":"")+x.lab).width+12);});LW=Math.ceil(Math.min(LW,140));
  [[cl,LW],[cv,W]].forEach(function(p){p[0].width=Math.round(p[1]*dpr);p[0].height=Math.round(H*dpr);p[0].style.width=p[1]+"px";p[0].style.height=H+"px";});
  c=cl.getContext("2d");c.setTransform(dpr,0,0,dpr,0,0);c.font="11px system-ui,sans-serif";c.textBaseline="middle";
  var d=cv.getContext("2d");d.setTransform(dpr,0,0,dpr,0,0);d.font="10px system-ui,sans-serif";d.textBaseline="middle";
  c.fillStyle=mu;c.fillText(HD,4,TOP/2);
  d.fillStyle=mu;var last=days.length?days[days.length-1]:0,step=last>2000?500:last>600?250:100;
  var first=true;for(var k=0;k<days.length;k++){var dy=days[k];if(dy!=null&&dy%step===0){d.fillRect(k*CW,TOP-4,1,4);d.fillText((first?T("day ","Tag "):"")+dy,k*CW+2,TOP/2-1);first=false;}}
  var y=TOP,n=0;rows.forEach(function(x){if(x.gap){c.fillStyle=ln;c.fillRect(0,y+1,LW,1);y+=4;}x.y=y;
   c.fillStyle=x.grp?fg:mu;c.fillText((x.grp?x.grp+"  ":"")+x.lab,4,y+RH/2);
   for(var k=0;k<days.length;k++){var v=k<x.r.days.length?val(x.r,S.sp,x.g,k):null;d.fillStyle=v==null?ln:col(v/mx);d.fillRect(k*CW,y,CW,RH-1);if(v!=null)n++;}
   y+=RH;});
  cv.setAttribute("data-cells",String(n));sec.setAttribute("data-cells",String(n));
  cv.setAttribute("role","img");cv.setAttribute("aria-label",T("Heatmap of ","Heatmap ")+sp[de()?1:0]+", "+rows.length+T(" rows × "," Zeilen × ")+days.length+T(" time points"," Zeitpunkte"));
  ro.textContent="";
 }
 function pickAt(ev){var b=cv.getBoundingClientRect(),x=ev.clientX-b.left,y=ev.clientY-b.top,k=Math.floor(x/CW);
  for(var i=0;i<rows.length;i++){var r=rows[i];if(y>=r.y&&y<r.y+RH&&k>=0&&k<days.length){var v=k<r.r.days.length?val(r.r,S.sp,r.g,k):null;
   var sp=S.sp==="pred"?T("predators","Räuber"):T("prey","Beute");
   ro.textContent=deSS(r.r.cell+" · "+(r.r.seed!=null?"seed "+r.r.seed:r.r.run)+" · "+r.g+" · "+T("day ","Tag ")+LF().num(days[k])+": "+(v==null?T("no data","keine Daten"):LF().num(v)+" "+sp));return;}}}
 cv.addEventListener("click",pickAt);cv.addEventListener("mousemove",pickAt);
 new MutationObserver(function(){draw();}).observe(root,{attributes:true,attributeFilter:["data-lang"]});
 sync();draw();
}
})();
