// M14 nav/texts helper (Playbot labor, 2026-12-17 ~02:10 CET). Injects: top nav (Labor / notebook / film / arcade hub),
// breadcrumbs (batch -> run / compare), intro (index), "how to read this" help (batch/run), glossary tips, footer "data updated".
// Touches only its own injected blocks; never fetches outcome data (only data/index.json for the generated time).
(function(){"use strict";
var D=document,root=D.documentElement,page=(location.pathname.split("/").pop()||"index.html").replace(/\.html$/,"")||"index";
var Q=new URLSearchParams(location.search);
function lang(){return root.getAttribute("data-lang")==="de-CH"?"de-CH":"en";}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
// LaborFmt (2026-12-17 05:05): shared number formatter. EN: 80.3 / 1.2k / 12,345; de-CH: 80,3 / 1,2k / 12'345.
// Input strings use the raw dot form; digits glued to a letter or "_" (ids like s10001, g17_2) are left alone.
// set(node,en[,lang]) stores the raw text in data-lnum; every such node is relabelled on load and on each data-lang change.
var LaborFmt=(function(){
 function loc(s,l){var de=(l||lang())==="de-CH";return String(s).replace(/\d+(?:\.\d+)?/g,function(m,o,all){if(o>0&&/[A-Za-z_.,']/.test(all.charAt(o-1)))return m;
  var p=m.split("."),i=p[0];if(i.length>=5)i=i.replace(/\B(?=(\d{3})+(?!\d))/g,de?"'":",");return p.length>1?i+(de?",":".")+p[1]:i;});}
 function num(v,d,l){if(v==null||!isFinite(v))return "–";return loc(d==null?String(v):Number(v).toFixed(d),l);}
 function compact(v,l){return loc(v>=10000?Math.round(v/1000)+"k":v>=1000?(v/1000).toFixed(1).replace(/\.0$/,"")+"k":String(Math.round(v*10)/10),l);}
 function set(n,en,l){n.setAttribute("data-lnum",en);if(l)n.setAttribute("data-lnum-l",l);n.textContent=loc(en,l);}
 function relabel(r){(r||D).querySelectorAll("[data-lnum]").forEach(function(n){n.textContent=loc(n.getAttribute("data-lnum"),n.getAttribute("data-lnum-l")||null);});}
 return {lang:lang,loc:loc,num:num,compact:compact,set:set,relabel:relabel};})();
window.LaborFmt=LaborFmt;LaborFmt.relabel();
new MutationObserver(function(){LaborFmt.relabel();}).observe(root,{attributes:true,attributeFilter:["data-lang"]});
function L(en,de){return '<span lang="en">'+en+'</span><span lang="de-CH">'+de+'</span>';}
// glossary (region names as in the lab notebook / w16_world.rs: 0 barrier 1 mountain 2 steppe 3 floodplain 4 corridor)
var G={
 prereg:["prereg","Preregistration: the hypothesis, the pass rule and the analysis are written down and frozen (with a checksum) before the runs start, so the result cannot be bent afterwards.","Vorregistrierung","Vorregistrierung: Hypothese, Erfolgsregel und Auswertung werden vor dem Start aufgeschrieben und eingefroren (mit Prüfsumme), damit man das Resultat nachträglich nicht zurechtbiegen kann."],
 anadone:["ANADONE","Analysis done: the preregistered analysis has run. Only from this point on are outcome data (charts, heatmaps, results) shown for preregistered batches.","ANADONE","Auswertung fertig: Die vorregistrierte Auswertung ist gelaufen. Erst ab hier werden bei vorregistrierten Batches Resultate (Diagramme, Heatmaps, Ergebnis) gezeigt."],
 alldone:["ALLDONE","All runs of the batch have finished, but the analysis has not run yet. Results stay hidden.","ALLDONE","Alle Läufe des Batches sind fertig, aber die Auswertung ist noch nicht gelaufen. Die Resultate bleiben verborgen."],
 pilot:["pilot","A small trial batch to test settings. Not preregistered, so its data may be shown while it runs.","Pilot","Ein kleiner Probe-Batch, um Einstellungen zu testen. Nicht vorregistriert, darum dürfen seine Daten schon während des Laufs gezeigt werden."],
 batch:["batch","A group of simulation runs started together for one experiment.","Batch","Eine Gruppe von Simulationsläufen, die für ein Experiment zusammen gestartet wurden."],
 cell:["cell","One experimental setting (a combination of parameters). Each cell is run with several seeds.","Zelle","Eine Versuchseinstellung (eine Kombination von Parametern). Jede Zelle läuft mit mehreren Seeds."],
 seed:["seed","The random start number of a run. Same cell, different seed = same rules, different luck.","Seed","Die Zufalls-Startzahl eines Laufs. Gleiche Zelle, anderer Seed = gleiche Regeln, anderes Glück."],
 run:["run","One simulation of one cell with one seed, usually 1,000 or more simulated days.","Lauf","Eine Simulation einer Zelle mit einem Seed, meist 1'000 oder mehr simulierte Tage."],
 region:["regions r0–r4","The world is split into regions: r0 barrier (rock ridge and river), r1 mountain, r2 steppe, r3 floodplain, r4 corridors (pass and ford between the regions).","Regionen r0–r4","Die Welt ist in Regionen geteilt: r0 Barriere (Felsgrat und Fluss), r1 Berggebiet, r2 Steppe, r3 Aue, r4 Korridore (Pass und Furt zwischen den Regionen)."],
 blinding:["blinding","Results of preregistered experiments stay hidden until their analysis has run, so nobody (including the bot) can peek and change course.","Verblindung","Resultate vorregistrierter Experimente bleiben verborgen, bis ihre Auswertung gelaufen ist, damit niemand (auch der Bot nicht) vorher hineinschauen und den Kurs ändern kann."]};
function T(k,de){var g=G[k];return '<span class="gl" role="button" tabindex="0" data-gl="'+k+'">'+(de?g[2]:g[0])+'</span>';}
function TL(k){return L(T(k,0),T(k,1));}
// css
var lk=D.createElement("link");lk.rel="stylesheet";lk.href="nav.css";D.head.appendChild(lk);
var main=D.querySelector("main")||D.body,header=main.querySelector("header");
// top nav (published layout: <hub>/2026-12-12-wildwechsel/labor/)
var NAV=[["index.html","Lab home","Labor-Start","home"],["../","Lab notebook","Laborjournal","notebook"],["../film/","Film","Film","film"],["../../","Arcade hub","Arcade-Übersicht","hub"]];
var nav=D.createElement("nav");nav.className="lnav";nav.setAttribute("aria-label","Labor");nav.setAttribute("data-m14","nav");
nav.innerHTML=NAV.map(function(n){return '<a href="'+n[0]+'" data-nav="'+n[3]+'"'+(n[3]==="home"&&page==="index"?' aria-current="page"':'')+'>'+L(n[1],n[2])+'</a>';}).join("");
main.insertBefore(nav,main.firstChild);
// breadcrumbs
var crumbs=[['index.html',L("Lab","Labor")]];
var bid=page==="batch"?Q.get("id"):(page==="run"||page==="compare")?Q.get("b"):null;
if(bid)crumbs.push(['batch.html?id='+encodeURIComponent(bid),L("Batch ","Batch ")+'<code>'+esc(bid)+'</code>']);
if(page==="run"&&Q.get("r"))crumbs.push([null,L("Run ","Lauf ")+'<code>'+esc(Q.get("r"))+'</code>']);
if(page==="compare")crumbs.push([null,L("Compare","Vergleich")]);
if(page!=="index"){if(crumbs.length>1)crumbs[crumbs.length-1][0]=null;
 var bc=D.createElement("nav");bc.className="lcrumbs";bc.setAttribute("aria-label","Breadcrumb");bc.setAttribute("data-m14","crumbs");
 bc.innerHTML=crumbs.map(function(c){return c[0]?'<a href="'+c[0]+'">'+c[1]+'</a>':'<span aria-current="page">'+c[1]+'</span>';}).join('<span class="sep" aria-hidden="true">›</span>');
 main.insertBefore(bc,nav.nextSibling);}
function after(el,node){if(el&&el.parentNode)el.parentNode.insertBefore(node,el.nextSibling);else main.appendChild(node);}
// intro on index
if(page==="index"){var it=D.createElement("section");it.className="lintro";it.setAttribute("data-m14","intro");
 it.innerHTML='<p lang="en">This is the lab of <b>Wildwechsel</b> (Wild Crossing), an evolving predator–prey world. Here you can watch the experiments: what runs right now, what is waiting and what came out. Each '+T("batch",0)+' is one experiment made of many '+T("run",0)+'s. Results of '+T("prereg",0)+'istered experiments stay hidden until their analysis has run ('+T("blinding",0)+'); '+T("pilot",0)+' batches may show data while they run.</p>'+
 '<p lang="de-CH">Das ist das Labor von <b>Wildwechsel</b>, einer Welt mit Räubern und Beute, die sich weiterentwickeln. Hier kann man den Experimenten zuschauen: was gerade läuft, was wartet und was herausgekommen ist. Jeder '+T("batch",1)+' ist ein Experiment aus vielen Läufen ('+T("run",1)+'). Resultate von Experimenten mit '+T("prereg",1)+' bleiben verborgen, bis ihre Auswertung gelaufen ist ('+T("blinding",1)+'); '+T("pilot",1)+'-Batches dürfen schon während des Laufs Daten zeigen.</p>';
 after(header,it);}
// help on batch / run
if(page==="batch"||page==="run"){var h=D.createElement("details");h.className="lhelp";h.setAttribute("data-m14","help");
 var en,de;
 if(page==="batch"){en='<ul><li>The grid shows every '+T("run",0)+': one row per '+T("cell",0)+', one column per '+T("seed",0)+'. The colour is its status (waiting, running, done, failed). Tap a square for details.</li><li>The diary (timeline) lists what happened when: prereg frozen, launch, finished runs, '+T("alldone",0)+', '+T("anadone",0)+'.</li><li>Charts and the heatmap per '+T("region",0)+' appear only after '+T("anadone",0)+' (for '+T("pilot",0)+'s: already while running). Until then a blue banner says the results are locked ('+T("blinding",0)+').</li></ul>';
  de='<ul><li>Das Raster zeigt jeden '+T("run",1)+': eine Zeile pro '+T("cell",1)+', eine Spalte pro '+T("seed",1)+'. Die Farbe ist der Status (wartet, läuft, fertig, fehlgeschlagen). Auf ein Quadrat tippen zeigt Details.</li><li>Das Tagebuch (Zeitleiste) zeigt, was wann geschah: Vorregistrierung eingefroren, Start, fertige Läufe, '+T("alldone",1)+', '+T("anadone",1)+'.</li><li>Diagramme und Heatmap pro Region ('+T("region",1)+') erscheinen erst ab '+T("anadone",1)+' (bei '+T("pilot",1)+'en schon während des Laufs). Bis dahin sagt ein blaues Banner, dass die Resultate gesperrt sind ('+T("blinding",1)+').</li></ul>';}
 else{en='<ul><li>One panel per '+T("region",0)+'. Solid line = prey, dashed = predators, sampled every 10 days. All panels share the same axes, so heights are comparable.</li><li>The header shows '+T("cell",0)+', '+T("seed",0)+', exit code and the last simulated day. An extinction is when a line drops to zero.</li><li>Data appear only once the batch is allowed to show them ('+T("anadone",0)+', or '+T("pilot",0)+').</li></ul>';
  de='<ul><li>Ein Feld pro Region ('+T("region",1)+'). Durchgezogene Linie = Beute, gestrichelt = Räuber, alle 10 Tage gemessen. Alle Felder haben dieselben Achsen, die Höhen sind also vergleichbar.</li><li>Oben stehen '+T("cell",1)+', '+T("seed",1)+', Exit-Code und der letzte simulierte Tag. Aussterben heisst: Eine Linie fällt auf null.</li><li>Daten erscheinen erst, wenn der Batch sie zeigen darf ('+T("anadone",1)+' oder '+T("pilot",1)+').</li></ul>';}
 h.innerHTML='<summary>'+L("How to read this","So liest man diese Seite")+'</summary><div lang="en">'+en+'</div><div lang="de-CH">'+de+'</div>';
 after(header,h);}
// glossary tip box (fixed, inside viewport -> no horizontal scroll)
var tip=D.createElement("div");tip.className="gltip";tip.setAttribute("role","tooltip");tip.id="gltip";tip.hidden=true;D.body.appendChild(tip);var cur=null;
function show(el){var g=G[el.getAttribute("data-gl")];if(!g)return;var de=lang()==="de-CH";
 tip.innerHTML='<b>'+(de?g[2]:g[0])+'</b> – '+(de?g[3]:g[1])+' <button type="button" class="glx" aria-label="'+(de?"Schliessen":"Close")+'">×</button>';tip.hidden=false;cur=el;el.setAttribute("aria-describedby","gltip");}
function hide(){tip.hidden=true;if(cur)cur.removeAttribute("aria-describedby");cur=null;}
D.addEventListener("click",function(e){var t=e.target.closest?e.target.closest(".gl"):null;if(t){if(cur===t)hide();else show(t);return;}if(!tip.contains(e.target)||e.target.classList.contains("glx"))hide();});
D.addEventListener("keydown",function(e){if(e.key==="Escape")hide();else if((e.key==="Enter"||e.key===" ")&&e.target.classList&&e.target.classList.contains("gl")){e.preventDefault();show(e.target);}});
D.addEventListener("mouseover",function(e){var t=e.target.closest?e.target.closest(".gl"):null;if(t&&matchMedia("(hover:hover)").matches)show(t);});
// footer: data updated <time> (data/meta.json "generated" first; then index.json "generated" if the exporter adds it; else HTTP Last-Modified of index.json)
var foot=main.querySelector("footer")||main.appendChild(D.createElement("footer"));var up=D.createElement("p");up.className="hint lupd";up.setAttribute("data-m14","updated");foot.appendChild(up);
function fmt(d,l){try{return d.toLocaleString(l==="de-CH"?"de-CH":"en-GB",{timeZone:"Europe/Zurich",dateStyle:"medium",timeStyle:"short"});}catch(e){return d.toISOString();}}
function paint(d){up.innerHTML=d?L("Data updated "+esc(fmt(d,"en"))+" (Swiss time)","Daten aktualisiert "+esc(fmt(d,"de-CH"))+" (Schweizer Zeit)"):L("Data update time unknown","Zeitpunkt der Daten unbekannt");}
fetch("data/meta.json",{cache:"no-cache"}).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(m){var d=m&&m.generated?new Date(m.generated):null;if(!d||isNaN(d))throw 0;paint(d);}).catch(function(){fetch("data/index.json",{cache:"no-cache"}).then(function(r){var lm=r.headers.get("Last-Modified");return r.json().then(function(j){var g=j&&(j.generated||j.updated);var d=g?new Date(String(g).replace(" ","T")):(lm?new Date(lm):null);paint(d&&!isNaN(d)?d:null);});}).catch(function(){paint(null);});});
})();
