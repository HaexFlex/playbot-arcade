// Versuchslabor M11 S4 timeline (Experiment-Tagebuch), helper for Playbot 2026-12-17 ~01:40 CET.
// Reads ./data/batch/<id>.json -> "events" [{t,kind,run?,exit?}] (allowed in all states: time/kind/run only).
// Never requests series data. Job lines (JOBDONE/EXIT) collapse into a dense tick strip with count;
// milestones are labelled rows. All text via textContent. EN + de-CH (ss, no sharp s).
(function(){
"use strict";
var sec=document.getElementById("timeline");if(!sec)return;
var ID=(new URLSearchParams(location.search).get("id")||"").trim();
var K={FROZEN:["Preregistration frozen","Vorregistrierung eingefroren","ms-frozen"],
 START:["Batch launched","Batch gestartet","ms-start"],PREFLIGHT:["Preflight check","Vorabprüfung","ms-pre"],
 STAGE1DONE:["Stage 1 done","Stufe 1 fertig","ms-done"],SPARE:["Spare runs decided","Reserveläufe entschieden","ms-pre"],
 ALLDONE:["All runs done","Alle Läufe fertig","ms-done"],ANADONE:["Preregistered analysis ran","Vorregistrierte Auswertung gelaufen","ms-ana"],
 HARDSTOP:["Hard stop","Harter Stopp","ms-stop"],WAIT:["Waiting for another batch","Wartet auf anderen Batch","ms-wait"]};
var JOB={JOBDONE:1,EXIT:1};
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;}
function bi(en,de){var f=document.createDocumentFragment(),a=el("span",null,en),b=el("span",null,String(de).replace(/ß/g,"ss"));
 a.lang="en";b.lang="de-CH";f.appendChild(a);f.appendChild(b);return f;}
function ts(t){var m=/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(t||"");return m?Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5]):null;}
function fmt(t){var m=/^\d{4}-(\d{2})-(\d{2}) (\d{2}:\d{2})$/.exec(t||"");return m?(+m[2])+"."+(+m[1])+". "+m[3]:"–";}
function dur(ms){if(ms==null||ms<0)return null;var m=Math.round(ms/60000),h=Math.floor(m/60);return h?(h+" h "+("0"+m%60).slice(-2)+" min"):(m+" min");}
function css(){if(document.getElementById("tl-css"))return;var s=el("style");s.id="tl-css";s.textContent=
 "#timeline ol.tl{list-style:none;margin:8px 0 0;padding:0 0 0 18px;border-left:2px solid var(--line);margin-left:6px}"+
 "#timeline .tl>li{position:relative;padding:6px 0 10px 10px;min-width:0}"+
 "#timeline .tl>li:before{content:'';position:absolute;left:-26px;top:11px;width:12px;height:12px;border-radius:50%;background:var(--card);border:2px solid var(--muted)}"+
 "#timeline .ms-start:before,#timeline .ms-done:before{border-color:var(--acc)}#timeline .ms-ana:before{background:var(--acc);border-color:var(--acc)}"+
 "#timeline .ms-frozen:before{border-color:var(--run)}#timeline .ms-stop:before{border-color:var(--fail)}#timeline .ms-wait:before{border-color:var(--wait)}"+
 "#timeline .tl>li.jobs:before{width:8px;height:8px;left:-24px;top:13px;border-radius:2px;background:var(--run);border-color:var(--run)}"+
 "#timeline .tlt{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.8rem;color:var(--muted);margin-right:8px;white-space:nowrap}"+
 "#timeline .tll{font-weight:600}#timeline .tld{font-size:.8rem;color:var(--muted);margin-left:6px}"+
 "#timeline .strip{position:relative;height:22px;margin:6px 0 2px;background:var(--card);border:1px solid var(--line);border-radius:4px;overflow:hidden;max-width:100%}"+
 "#timeline .strip i{position:absolute;top:3px;bottom:3px;width:2px;margin-left:-1px;background:var(--run);opacity:.55}"+
 "#timeline .strip i.f{background:var(--fail);opacity:1;width:3px}"+
 "#timeline .sx{display:flex;justify-content:space-between;font-size:.72rem;color:var(--muted);font-family:ui-monospace,Menlo,Consolas,monospace}";
 document.head.appendChild(s);}
function render(ev){
 sec.textContent="";css();
 var h=el("h2");h.appendChild(bi("Experiment diary","Experiment-Tagebuch"));sec.appendChild(h);
 var p=el("p","hint");p.appendChild(bi("From the batch log: times and steps only, no results.","Aus dem Batch-Protokoll: nur Zeiten und Schritte, keine Resultate."));sec.appendChild(p);
 ev=(Array.isArray(ev)?ev:[]).filter(function(e){return e&&typeof e.kind==="string"&&(K[e.kind]||JOB[e.kind]);});
 sec.setAttribute("data-events",String(ev.length));
 var nLog=ev.filter(function(e){return e.kind!=="FROZEN";}).length;sec.setAttribute("data-loglines",String(nLog));
 if(!ev.length){var q=el("p","hint");q.appendChild(bi("No log entries yet.","Noch keine Protokolleinträge."));sec.appendChild(q);return;}
 var ol=el("ol","tl"),i=0,last=null;
 while(i<ev.length){var e=ev[i];
  if(JOB[e.kind]){var g=[];while(i<ev.length&&JOB[ev[i].kind]){g.push(ev[i]);i++;}ol.appendChild(strip(g));if(g[g.length-1].t)last=g[g.length-1].t;continue;}
  var k=K[e.kind],li=el("li",k[2]);li.setAttribute("data-kind",e.kind);li.setAttribute("data-n","1");
  li.appendChild(el("span","tlt",fmt(e.t)));var lb=el("span","tll");lb.appendChild(bi(k[0],k[1]));li.appendChild(lb);
  var d=(last&&e.t)?dur(ts(e.t)-ts(last)):null;if(d){var dd=el("span","tld");dd.appendChild(bi("+"+d+" later","+"+d+" später"));li.appendChild(dd);}
  if(e.run){var r=el("span","tld",e.run);li.appendChild(r);}
  ol.appendChild(li);if(e.t)last=e.t;i++;}
 sec.appendChild(ol);}
function strip(g){
 var li=el("li","jobs");li.setAttribute("data-kind","JOBS");li.setAttribute("data-n",String(g.length));
 var runs={},fail=0;g.forEach(function(e){if(e.run)runs[e.run]=1;if(e.kind==="EXIT"&&e.exit!==0&&e.exit!=null)fail++;});
 var nr=Object.keys(runs).length;
 var t0=null,t1=null;g.forEach(function(e){var v=ts(e.t);if(v==null)return;if(t0==null||v<t0)t0=v;if(t1==null||v>t1)t1=v;});
 var tl=g[g.length-1].t;g.forEach(function(e){var v=ts(e.t);if(v!=null&&v===t1)tl=e.t;}); // 05:05: last finished run, not first
 li.appendChild(el("span","tlt",fmt(tl)));var lb=el("span","tll");
 lb.appendChild(bi(nr+" run"+(nr===1?"":"s")+" finished",nr+(nr===1?" Lauf":" Läufe")+" fertig"));li.appendChild(lb);
 var dd=el("span","tld");dd.appendChild(bi(g.length+" log lines"+(fail?", "+fail+" with error exit":""),g.length+" Protokollzeilen"+(fail?", "+fail+" mit Fehlercode":"")));li.appendChild(dd);
 var s=el("div","strip");s.setAttribute("role","img");s.setAttribute("aria-label",nr+" runs");
 g.forEach(function(e){var v=ts(e.t);if(v==null)return;var x=(t1>t0)?(v-t0)/(t1-t0)*100:50;var k=el("i",(e.kind==="EXIT"&&e.exit)?"f":null);
  k.style.left=(1+x*0.98).toFixed(2)+"%";k.title=(e.run||"")+" "+fmt(e.t);s.appendChild(k);});
 li.appendChild(s);var ax=el("div","sx");ax.appendChild(el("span",null,fmt(g[0].t)));
 var sp=dur(t1-t0);ax.appendChild(el("span",null,sp||""));ax.appendChild(el("span",null,fmt(g[g.length-1].t)));li.appendChild(ax);return li;}
if(!ID||!/^[A-Za-z0-9_.\-\/]+$/.test(ID)||ID.indexOf("..")>=0){sec.hidden=true;return;}
(window.LaborBatchIx||Promise.resolve({})).then(function(k){if(k&&k.unknown)throw new Error("unknown batch");
 return fetch("data/batch/"+ID.split("/").map(encodeURIComponent).join("/")+".json",{cache:"no-cache"});})
 .then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();})
 .then(function(d){render(d&&d.events);})
 .catch(function(){sec.textContent="";sec.hidden=true;});
})();
