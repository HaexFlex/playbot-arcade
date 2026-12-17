// Versuchslabor M13 film hook (helper for Playbot, 2026-12-17 ~02:15 CET). Appended to run.html.
// Waits for run.js gate (#rhead data-allowed); locked/unknown => NO request at all. Unlocked => reads data/film/index.json
// (tools/labor_film.py: anadone batches, one run per cell) and adds «Watch as film» only if this exact run has a film.
(function(){
"use strict";
var head=document.getElementById("rhead");if(!head)return;
var P=new URLSearchParams(location.search),B=(P.get("b")||"").trim(),R=(P.get("r")||"").trim(),done=false;
function safe(s){return /^[A-Za-z0-9_.\-\/]{1,120}$/.test(s)&&s.indexOf("..")<0&&s.charAt(0)!=="/";}
function sp(t,l){var e=document.createElement("span");e.lang=l;e.textContent=t;return e;}
function go(){if(done)return;var a=head.getAttribute("data-allowed");if(a===null)return;done=true;mo.disconnect();
 if(a!=="1"||!safe(B)||!safe(R))return;
 fetch("./data/film/index.json",{cache:"no-cache"}).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(j){
  var fs=(j&&Array.isArray(j.films)?j.films:[]).filter(function(x){return x&&x.batch===B&&typeof x.run==="string"&&typeof x.file==="string"&&safe(x.file);});
  var f=fs.filter(function(x){return x.run===R;})[0];
  if(!f){var t=R.split("/").pop(),m=fs.filter(function(x){return x.run.split("/").pop()===t;});if(m.length===1)f=m[0];} // short id (cell/seed fallback as run.js)
  if(!f)return;if(!document.getElementById("rfilm-css")){var st=document.createElement("style");st.id="rfilm-css";
   st.textContent=".rfilm{margin:8px 0 0}.rfilm a{display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border:1px solid currentColor;border-radius:6px;text-decoration:none}";document.head.appendChild(st);}var d=document.createElement("p");d.className="rfilm";d.setAttribute("data-film","1");
  var l=document.createElement("a");l.href="film/index.html?src="+encodeURIComponent(f.file)+"&b="+encodeURIComponent(B)+"&r="+encodeURIComponent(R);
  l.appendChild(sp("▶ Watch as film","en"));l.appendChild(sp("▶ Als Film ansehen","de-CH"));d.appendChild(l);head.appendChild(d);
 }).catch(function(){});}
var mo=new MutationObserver(go);mo.observe(head,{attributes:true,attributeFilter:["data-allowed"]});go();
})();
