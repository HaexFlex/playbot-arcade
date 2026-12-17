// Versuchslabor M6 batch page (helper for Playbot, 2026-12-17 ~00:45 CET).
// batch.html?id=<batch id>. Reads ./data/batch/<id>.json (id path kept, e.g. w17/b1 -> data/batch/w17/b1.json;
// an index entry field 'batch_file' overrides) and ./data/index.json for header fallback. Every field optional;
// all text via textContent. Progress only, never outcome data.
(function(){
"use strict";
var KEY="playbot-lang", root=document.documentElement;
var STATES={waiting:["waiting","wartet","st-waiting"],running:["running","läuft","st-running"],stage1done:["stage 1 done","Stufe 1 fertig","st-alldone"],
 alldone:["all runs done","alle Läufe fertig","st-alldone"],anadone:["analysed","ausgewertet","st-anadone"],failed:["failed","fehlgeschlagen","st-failed"],hardstopped:["hard-stopped","hart gestoppt","st-hardstopped"],legacy:["legacy (old log)","altes Protokoll","st-alldone"]};
var RUNST={done:["done","fertig"],running:["running","läuft"],waiting:["waiting","wartet"],failed:["failed","Fehler"],unknown:["unknown","unbekannt"]};
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=String(x);return e;}
function deSS(s){return String(s).replace(/ß/g,"ss");}
function bi(en,de){var f=document.createDocumentFragment();var a=el("span",null,en);a.lang="en";var b=el("span",null,deSS(de));b.lang="de-CH";f.appendChild(a);f.appendChild(b);return f;}
function num(x){return (typeof x==="number"&&isFinite(x)&&x>=0)?x:null;}
function str(x){return (typeof x==="string"&&x.trim())?x.trim():(typeof x==="number"&&isFinite(x)?String(x):null);}
function obj(x){return x&&typeof x==="object"&&!Array.isArray(x)?x:null;}
function pick(){for(var i=0;i<arguments.length;i++){var v=arguments[i];if(v!=null&&v!=="")return v;}return null;}
function runState(s){s=(str(s)||"").toLowerCase();
 if(/^(done|ok|finished|complete|completed|alldone|anadone)$/.test(s))return "done";
 if(/^(running|active|started)$/.test(s))return "running";
 if(/^(waiting|queued|pending|todo)$/.test(s))return "waiting";
 if(/^(failed|error|crashed|hardstopped|killed)$/.test(s))return "failed";return "unknown";}
function entryOf(b){var e=pick(b.entry,b.notebook_entry);if(obj(e))e=pick(e.n,e.id);if(e==null)return null;
 var s=String(e).replace(/^#?entry-?/i,"").trim();return /^\d{1,4}$/.test(s)?s:null;}
function etaS(b){var s=num(b.eta_s);if(s==null)return null;var h=s/3600;var v="≈ "+(h<1?Math.round(s/60)+" min":h.toFixed(1)+" h");var vd=(window.LaborFmt?window.LaborFmt.loc(v,"de-CH"):v.replace(/(\d)\.(\d)/g,"$1,$2"));return [v+" left (at snapshot)",vd+" verbleibend (beim Schnappschuss)"];}
function bilingual(v){if(obj(v)){var en=str(v.en)||str(v["de-CH"])||str(v.de),de=str(v["de-CH"])||str(v.de)||en;return en?[en,de]:null;}var s=str(v);return s?[s,s]:null;}

var params=new URLSearchParams(location.search), ID=(params.get("id")||"").trim();
var stEl=document.getElementById("status");
function status(en,de,err){stEl.textContent="";stEl.className=err?"err":"hint";if(en)stEl.appendChild(bi(en,de));}
function getJSON(u){return fetch(u,{cache:"no-cache"}).then(function(r){if(!r.ok){var e=new Error("HTTP "+r.status);e.status=r.status;throw e;}return r.json();});}

function header(b,ix){
 var t=bilingual(b.title)||bilingual(b.label)||[ID,ID];var h=document.getElementById("btitle");h.textContent="";h.appendChild(bi(t[0],t[1]));
 document.getElementById("bid").textContent=ID;
 var hd=document.getElementById("head");hd.textContent="";
 var sk=(str(b.state)||"unknown").toLowerCase(),sm=STATES[sk]||[sk,sk,"st-unknown"];
 var bd=el("span","badge "+sm[2]);bd.appendChild(bi(sm[0],sm[1]));hd.appendChild(bd);hd.setAttribute("data-state",sk);
 var runs=Array.isArray(b.runs)?b.runs.filter(obj):[];
 var tot=num(b.runs_total),done=num(b.runs_done),run=num(b.runs_running);
 if(runs.length){if(tot==null)tot=runs.length;if(done==null)done=runs.filter(function(r){return runState(r.state)==="done";}).length;
  if(run==null)run=runs.filter(function(r){return runState(r.state)==="running";}).length;}
 var bar=el("div","bar");bar.setAttribute("role","progressbar");
 if(tot){var pd=Math.min(100,100*(done||0)/tot),pr=Math.min(100-pd,100*(run||0)/tot);var i1=el("i");i1.style.width=pd.toFixed(1)+"%";bar.appendChild(i1);
  var i2=el("i","r");i2.style.width=pr.toFixed(1)+"%";bar.appendChild(i2);bar.setAttribute("aria-valuemin","0");bar.setAttribute("aria-valuemax",String(tot));bar.setAttribute("aria-valuenow",String(done||0));}
 else bar.className="bar unk";
 hd.appendChild(bar);
 var D=done==null?"?":done,T=tot==null?"?":tot,pg=el("div","prog");
 pg.appendChild(bi(D+" / "+T+" runs done"+(run?" · "+run+" running":""),D+" / "+T+" Läufe fertig"+(run?" · "+run+" laufen":"")));hd.appendChild(pg);
 var dl=el("dl");[["Start","Start",str(b.started)],["Hard stop (deadline)","Hartstopp (Frist)",pick(str(b.hardstop_deadline),str(b.hardstop))],
  ["Hard-stopped at","Hart gestoppt um",str(b.hardstopped_at)],["ETA (estimate)","Voraussichtlich fertig",pick(str(b.eta),str(b.eta_text),etaS(b))],["Updated","Aktualisiert",pick(str(b.updated),str(b.generated))]]
  .forEach(function(r){if(!r[2]&&r[0]!=="Start")return;var dt=el("dt");dt.appendChild(bi(r[0],r[1]));var dd=el("dd");
   if(Array.isArray(r[2]))dd.appendChild(bi(r[2][0],r[2][1]));else if(r[2])dd.textContent=deSS(r[2]);else dd.appendChild(bi("not started","noch nicht gestartet"));dl.appendChild(dt);dl.appendChild(dd);});
 hd.appendChild(dl);
 if(str(b.prereg)&&sk!=="anadone"){var n=el("p","blind");n.setAttribute("data-blind","1");
  n.appendChild(bi("🔒 Blinded until analysis: this batch is preregistered, so results stay hidden until the preregistered analysis has run. Only progress is shown.",
   "🔒 Verblindet bis zur Auswertung: Dieser Batch ist vorregistriert, darum bleiben Resultate verborgen, bis die vorregistrierte Auswertung gelaufen ist. Gezeigt wird nur der Fortschritt."));hd.appendChild(n);}
 var lk=el("div","links"),en=entryOf(b);
 var el2=str(b.entry_link);if(el2&&/^#entry-\d+$/.test(el2))el2="../"+el2;if(el2&&!/^(\.\.\/|\.\/|#|https:\/\/)/.test(el2))el2=null;if(en||el2){var a=el("a");a.href=el2||("../#entry-"+en);if(!en)en="";a.appendChild(bi("Notebook entry "+en+" →","Journal-Eintrag "+en+" →"));lk.appendChild(a);}
 if(lk.childNodes.length)hd.appendChild(lk);
 // prereg block
 var pb=document.getElementById("prereg");pb.textContent="";var ps=bilingual(b.prereg_summary),pp=str(b.prereg);
 if(ps||pp){var box=el("div","preg");var h2=el("h2");h2.appendChild(bi("Preregistration","Vorregistrierung"));box.appendChild(h2);
  if(ps)box.appendChild(el("p","psum")).appendChild(bi(ps[0],ps[1]));
  if(pp){var p=el("p","hint");p.appendChild(bi(ps?"Full text: ":"Summary not exported yet. Full text: ",ps?"Volltext: ":"Zusammenfassung noch nicht exportiert. Volltext: "));
   var pf=str(b.prereg_file);
   // 05:05: link the exported frozen copy data/prereg/<id>.md (../runs/ does not exist online); else plain text
   if(pf&&/^prereg\/[A-Za-z0-9_.\-\/]+\.md$/.test(pf)&&pf.indexOf("..")<0){var a2=el("a",null,pp);a2.href="./data/"+pf.split("/").map(encodeURIComponent).join("/");p.appendChild(a2);}
   else{p.appendChild(el("code",null,pp));p.appendChild(bi(" (not published)"," (nicht veröffentlicht)"));}
   var sh=str(b.prereg_sha16);if(sh&&/^[0-9a-f]{16}$/.test(sh)){p.appendChild(document.createTextNode(" · sha16 "));p.appendChild(el("code","sha16",sh));}
   box.appendChild(p);}
  pb.appendChild(box);}
 document.title=t[root.getAttribute("data-lang")==="de-CH"?1:0]+" – "+(root.getAttribute("data-lang")==="de-CH"?"Versuchslabor":"experiment lab");
}

function legend(){var lg=document.getElementById("legend");lg.textContent="";["done","running","waiting","failed"].forEach(function(k){var s=el("span");s.appendChild(el("i","t-"+k));s.appendChild(bi(RUNST[k][0],RUNST[k][1]));lg.appendChild(s);});}

function grid(b){
 var box=document.getElementById("gridbox");box.textContent="";
 var runs=Array.isArray(b&&b.runs)?b.runs.filter(function(r){return obj(r)&&str(r.cell)!=null&&str(r.seed)!=null;}):[];
 if(!runs.length){var p=el("p","hint nogrid");p.appendChild(bi("No grid data yet: the per-run list for this batch has not been exported.","Noch keine Rasterdaten: Die Liste der einzelnen Läufe wurde für diesen Batch noch nicht exportiert."));box.appendChild(p);return;}
 legend();
 var cells=(Array.isArray(b.cells)?b.cells.map(str).filter(Boolean):[]),seeds=(Array.isArray(b.seeds)?b.seeds.map(str).filter(Boolean):[]);
 runs.forEach(function(r){var c=str(r.cell),s=str(r.seed);if(cells.indexOf(c)<0)cells.push(c);if(seeds.indexOf(s)<0)seeds.push(s);});
 var jd={};(Array.isArray(b.jobs)?b.jobs:[]).forEach(function(j){if(obj(j)&&str(j.id)&&num(j.day)!=null){var m=/^([^\/]+)\/.*_s(\d+)$/.exec(str(j.id));if(m)jd[m[1]+"\u0000"+m[2]]=j.day;}});
 var map={};runs.forEach(function(r){map[str(r.cell)+"\u0000"+str(r.seed)]=r;});
 var tb=el("table","rgrid"),th=el("thead"),tr=el("tr");tr.appendChild(el("th"));seeds.forEach(function(s){tr.appendChild(el("th",null,s));});th.appendChild(tr);tb.appendChild(th);
 var body=el("tbody"),tip=document.getElementById("tip"),sel=null;
 cells.forEach(function(c){var row=el("tr");row.appendChild(el("th",null,c));seeds.forEach(function(s){var td=el("td"),r=map[c+"\u0000"+s];
  if(!r){td.appendChild(el("span","tile t-none"));row.appendChild(td);return;}
  var k=runState(r.state),day=num(pick(r.day,r.sim_day,jd[c+"\u0000"+s])),dt=num(pick(b.days_per_run,b.days));
  var dEn=day==null?"":" · day "+day+(dt?" / "+dt:""),dDe=day==null?"":" · Tag "+day+(dt?" / "+dt:"");
  var txtEn="cell "+c+" · seed "+s+" · "+RUNST[k][0]+dEn,txtDe=deSS("Zelle "+c+" · Seed "+s+" · "+RUNST[k][1]+dDe);
  var t=el("button","tile t-"+k);t.type="button";t.setAttribute("data-state",k);t.setAttribute("data-cell",c);t.setAttribute("data-seed",s);
  t.title=root.getAttribute("data-lang")==="de-CH"?txtDe:txtEn;t.setAttribute("aria-label",t.title);t._en=txtEn;t._de=txtDe;
  t.addEventListener("click",function(){if(sel)sel.classList.remove("sel");sel=t;t.classList.add("sel");tip.textContent="";tip.appendChild(bi(txtEn,txtDe));
   var ol=el("a","openrun");ol.href="run.html?b="+encodeURIComponent(ID)+"&r="+encodeURIComponent(c+"_s"+s);ol.appendChild(bi(" · open run →"," · Lauf öffnen →"));tip.appendChild(ol);});  // M8 link
  td.appendChild(t);row.appendChild(td);});body.appendChild(row);});
 tb.appendChild(body);box.appendChild(tb);
 tip.textContent="";tip.appendChild(bi("Tap or hover a square for details.","Quadrat antippen oder darüberfahren für Details."));
}

function set(l){if(l!=="en"&&l!=="de-CH")l="en";root.setAttribute("data-lang",l);root.lang=l;try{localStorage.setItem(KEY,l);}catch(e){}
 document.querySelectorAll(".toggle button").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-set")===l?"true":"false");});
 document.querySelectorAll(".tile[data-state]").forEach(function(t){t.title=l==="de-CH"?t._de:t._en;t.setAttribute("aria-label",t.title);});}
document.querySelectorAll(".toggle button").forEach(function(b){b.addEventListener("click",function(){set(b.getAttribute("data-set"));});});
var saved=null;try{saved=localStorage.getItem(KEY);}catch(e){}
set(saved||((navigator.language||"").toLowerCase().indexOf("de")===0?"de-CH":"en"));

if(!ID||!/^[A-Za-z0-9_.\-\/]{1,120}$/.test(ID)||ID.indexOf("..")>=0){
 document.getElementById("btitle").appendChild(bi("No batch chosen","Kein Batch gewählt"));grid(null);
 status("Open a batch from the overview (link «All batches» above).","Batch in der Übersicht wählen (Link «Alle Batches» oben).",true);return;}
var ixP=getJSON("./data/index.json").then(function(j){var bs=(j&&Array.isArray(j.batches))?j.batches:[];for(var i=0;i<bs.length;i++)if(obj(bs[i])&&bs[i].id===ID)return {b:bs[i],j:j};return {b:null,j:j};},function(){return {b:null,j:null};});
// 04:05: ids missing from a loaded index.json (and not _fixture*) are unknown -> no per-batch requests at all (also timeline.js/heatmap.js).
window.LaborBatchIx=ixP.then(function(ix){return {unknown:!!(ix.j&&!ix.b&&!/^_fixture/.test(ID)),b:ix.b};});
function unknownBatch(){
 var h=document.getElementById("btitle");h.textContent="";h.appendChild(bi("Unknown batch","Unbekannter Batch"));
 document.getElementById("bid").textContent=ID;
 ["head","prereg","runsec","chart","cmpline","heatmap","timeline"].forEach(function(k){var e=document.getElementById(k);if(e){e.textContent="";e.hidden=true;}});
 status("Unknown batch «"+ID+"»: not in the overview data and no batch file.","Unbekannter Batch «"+ID+"»: nicht in den Übersichtsdaten und keine Batch-Datei.",true);
 var p=el("p","backov");var a=el("a");a.href="index.html";a.appendChild(bi("← back to the overview of all batches","← zurück zur Übersicht aller Batches"));p.appendChild(a);stEl.parentNode.insertBefore(p,stEl.nextSibling);}
ixP.then(function(ix){
 if(ix.j&&!ix.b&&!/^_fixture/.test(ID))return {unknown:1};
 var f=ix.b&&str(ix.b.batch_file);var url=(f&&/^[A-Za-z0-9_.\-\/]+\.json$/.test(f)&&f.indexOf("..")<0)?"./data/"+f.replace(/^data\//,""):"./data/batch/"+ID.split("/").map(encodeURIComponent).join("/")+".json";
 return getJSON(url).then(function(bj){return {ix:ix,bj:obj(bj)||{}};},function(e){return {ix:ix,bj:null,err:e};});
}).then(function(r){
 if(r.unknown){unknownBatch();return;}
 var base=r.ix.b||{},b={};function mg(o){if(o)Object.keys(o).forEach(function(k){if(o[k]!=null&&k!=="batch")b[k]=o[k];});}mg(base);mg(r.bj);mg(r.bj&&obj(r.bj.batch));
 // 04:25: _fixture* ids without index entry/batch file keep the pre-04:05 path (no unknownBatch(): it hid #heatmap/#timeline).
 if(!r.ix.b&&!r.bj){if(!/^_fixture/.test(ID)){unknownBatch();return;}document.getElementById("btitle").textContent=ID;grid(null);status("Unknown batch «"+ID+"»: not in the overview data and no batch file.","Unbekannter Batch «"+ID+"»: nicht in den Übersichtsdaten und keine Batch-Datei.",true);return;}
 header(b,r.ix.b);grid(r.bj);status(null);
 if(window.LaborChart)window.LaborChart.init(ID,b);
 var meta=document.getElementById("meta");meta.textContent="";var sch=r.bj&&str(r.bj.schema),gen=pick(r.bj&&str(r.bj.generated),r.ix.j&&str(r.ix.j.generated));
 meta.appendChild(bi("Data: "+(sch||"overview only")+(gen?" · snapshot "+gen:""),"Daten: "+(sch||"nur Übersicht")+(gen?" · Schnappschuss "+gen:"")));
}).catch(function(e){status("Could not show the batch ("+e.message+").","Batch konnte nicht angezeigt werden ("+e.message+").",true);});
})();
