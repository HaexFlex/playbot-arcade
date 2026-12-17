// Versuchslabor M5 overview (helper for Playbot, 2026-12-17 ~00:10 CET). Reads ./data/index.json (labor-index-v0+).
// Defensive: every field optional, unknown states shown as-is, all text via textContent (no innerHTML from data).
(function(){
"use strict";
var KEY="playbot-lang", root=document.documentElement;
var TITLES={"en":"Wild Crossing – experiment lab","de-CH":"Wildwechsel – Versuchslabor"};
var STATES={
 waiting:{en:"waiting",de:"wartet",cls:"st-waiting",grp:"waiting",ord:1},
 running:{en:"running",de:"läuft",cls:"st-running",grp:"running",ord:0},
 stage1done:{en:"stage 1 done",de:"Stufe 1 fertig",cls:"st-alldone",grp:"done",ord:2},
 alldone:{en:"all runs done",de:"alle Läufe fertig",cls:"st-alldone",grp:"done",ord:3},
 anadone:{en:"analysed",de:"ausgewertet",cls:"st-anadone",grp:"done",ord:4},
 failed:{en:"failed",de:"fehlgeschlagen",cls:"st-failed",grp:"failed",ord:5},
 hardstopped:{en:"hard-stopped",de:"hart gestoppt",cls:"st-hardstopped",grp:"failed",ord:5},
 legacy:{en:"legacy (old log)",de:"altes Protokoll",cls:"st-alldone",grp:"done",ord:3}
};
var FILTERS=[["all","all","alle"],["running","running","läuft"],["waiting","waiting","wartet"],["done","done","fertig"],["failed","failed","Fehler"]];
var curFilter="all", DATA=null;

function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=String(txt);return e;}
function bi(en,de){var f=document.createDocumentFragment();var a=el("span",null,en);a.lang="en";var b=el("span",null,de);b.lang="de-CH";f.appendChild(a);f.appendChild(b);return f;}
function num(x){return (typeof x==="number"&&isFinite(x)&&x>=0)?x:null;}
function str(x){return (typeof x==="string"&&x.trim())?x.trim():null;}
function deSS(s){return String(s).replace(/ß/g,"ss");}
function stateOf(b){var s=str(b.state);s=s?s.toLowerCase():"unknown";
 var m=STATES[s]; if(m) return {key:s,m:m};
 return {key:s,m:{en:s,de:s,cls:"st-unknown",grp:"other",ord:6}};}
function title(b){var t=b.title;
 if(t&&typeof t==="object"){var en=str(t.en)||str(t["de-CH"]),de=str(t["de-CH"])||str(t.de)||en;if(en)return [en,de];}
 var s=str(t)||str(b.label)||str(b.id)||"?";return [s,s];}
function series(b){var id=str(b.id)||"";var k=id.split("/")[0];return k||"other";}
function snum(k){var m=/^w(\d+)/.exec(k);return m?parseInt(m[1],10):-1;}
function entryOf(b){var e=b.entry!=null?b.entry:(b.notebook_entry!=null?b.notebook_entry:b.notebook);
 if(e&&typeof e==="object")e=e.n!=null?e.n:e.id; if(e==null)return null;
 var s=String(e).replace(/^#?entry-?/i,"").trim(); return /^\d{1,4}$/.test(s)?s:null;}
function isBlind(st,b){ // overview never shows outcome data; this only labels the blinding status
 if(st.key==="running")return "run";
 if(str(b.prereg)&&(st.key==="waiting"||st.key==="stage1done"||st.key==="alldone"))return "pre";
 return null;}

function card(b){
 var st=stateOf(b), t=title(b), a=el("article","card");a.setAttribute("data-state",st.key);a.setAttribute("data-grp",st.m.grp);
 var top=el("div","top"), l=el("div");var h=el("h3");h.appendChild(bi(t[0],deSS(t[1])));l.appendChild(h);
 var idl=el("div","bid",str(b.id)||"");if(b.legacy_format===true){var lg=el("span","leg");lg.appendChild(bi("legacy log","altes Format"));idl.appendChild(lg);}
 l.appendChild(idl);top.appendChild(l);
 var bd=el("span","badge "+st.m.cls);bd.appendChild(bi(st.m.en,deSS(st.m.de)));top.appendChild(bd);a.appendChild(top);
 // progress
 var done=num(b.runs_done), run=num(b.runs_running), tot=num(b.runs_total), fail=null;
 if(b.exit_codes&&typeof b.exit_codes==="object"){fail=0;Object.keys(b.exit_codes).forEach(function(k){if(k!=="0"){var v=num(b.exit_codes[k]);if(v)fail+=v;}});}
 var bar=el("div","bar");bar.setAttribute("role","progressbar");
 if(tot&&tot>0){var pd=Math.min(100,100*(done||0)/tot),pr=Math.min(100-pd,100*(run||0)/tot);
  var i1=el("i");i1.style.width=pd.toFixed(1)+"%";bar.appendChild(i1);var i2=el("i","r");i2.style.width=pr.toFixed(1)+"%";bar.appendChild(i2);
  bar.setAttribute("aria-valuemin","0");bar.setAttribute("aria-valuemax",String(tot));bar.setAttribute("aria-valuenow",String(done||0));}
 else{bar.className="bar unk";if(done){var i3=el("i");i3.style.width=(st.m.grp==="done"?100:50)+"%";bar.appendChild(i3);}}
 a.appendChild(bar);
 var pg=el("div","prog"), D=done==null?"?":done, T=tot==null?"?":tot;
 pg.appendChild(bi(D+" / "+T+" runs done"+(run?" · "+run+" running":"")+(fail?" · "+fail+" with error":"")+(tot==null&&done?" (total not logged)":""),
                   D+" / "+T+" Läufe fertig"+(run?" · "+run+" laufen":"")+(fail?" · "+fail+" mit Fehler":"")+(tot==null&&done?" (Gesamtzahl nicht protokolliert)":"")));
 a.appendChild(pg);
 // times
 var dl=el("dl"),rows=[["Start","Start",str(b.started)],["Hard stop (deadline)","Hartstopp (Frist)",str(b.hardstop_deadline)||str(b.hardstop)],
  ["Hard-stopped at","Hart gestoppt um",str(b.hardstopped_at)],["Updated","Aktualisiert",str(b.updated)]];
 if(str(b.wait_for))rows.push(["Waiting for","Wartet auf",str(b.wait_for)]);
 rows.forEach(function(r){if(!r[2]&&r[0]!=="Start")return;var dt=el("dt");dt.appendChild(bi(r[0],r[1]));var dd=el("dd");
  if(r[2])dd.textContent=deSS(r[2]);else dd.appendChild(bi("not started","noch nicht gestartet"));dl.appendChild(dt);dl.appendChild(dd);});
 a.appendChild(dl);
 var bl=isBlind(st,b);
 if(bl){var n=el("p","blind");n.appendChild(bl==="run"?bi("🔒 Blinded until analysis: results stay hidden while the batch runs (as preregistered).","🔒 Verblindet bis zur Auswertung: Resultate bleiben verborgen, solange der Batch läuft (wie vorregistriert).")
  :bi("🔒 Blinded until analysis: results are released only after the preregistered analysis.","🔒 Verblindet bis zur Auswertung: Resultate erst nach der vorregistrierten Auswertung."));a.appendChild(n);}
 // links
 var lk=el("div","links");if(str(b.id)){var bp=el("a","blink");bp.href="batch.html?id="+encodeURIComponent(str(b.id));bp.appendChild(bi("Batch page →","Batch-Seite →"));lk.appendChild(bp);}
 var en=entryOf(b);
 if(en){var x=el("a");x.href="../#entry-"+en;x.appendChild(bi("Notebook entry "+en,"Journal-Eintrag "+en));lk.appendChild(x);}
 if(str(b.prereg)){var pr2=el("span","hint");pr2.appendChild(bi("Prereg: ","Vorregistrierung: "));var pf=str(b.prereg_file);
  // 05:05: link the frozen prereg copy (data/prereg/<id>.md) + sha16; plain text when none was exported
  if(pf&&/^prereg\/[A-Za-z0-9_.\-\/]+\.md$/.test(pf)&&pf.indexOf("..")<0){var pa=el("a",null,str(b.prereg));pa.href="data/"+pf.split("/").map(encodeURIComponent).join("/");pr2.appendChild(pa);}
  else pr2.appendChild(document.createTextNode(str(b.prereg)));
  var sh=str(b.prereg_sha16);if(sh&&/^[0-9a-f]{16}$/.test(sh)){var sc=el("code","sha16",sh);sc.title="sha256 (first 16 hex)";pr2.appendChild(document.createTextNode(" · sha16 "));pr2.appendChild(sc);}
  lk.appendChild(pr2);}
 a.appendChild(lk);
 return a;}

function sortB(x,y){var a=stateOf(x).m.ord,b=stateOf(y).m.ord;if(a!==b)return a-b;
 var sa=str(x.started)||"",sb=str(y.started)||"";if(sa!==sb)return sa<sb?1:-1;return (str(x.id)||"")<(str(y.id)||"")?-1:1;}

function render(){
 var list=document.getElementById("list");list.textContent="";
 var bs=(DATA&&Array.isArray(DATA.batches))?DATA.batches.filter(function(b){return b&&typeof b==="object";}):[];
 // summary
 var cnt={running:0,waiting:0,done:0,failed:0,other:0};bs.forEach(function(b){cnt[stateOf(b).m.grp]++;});
 var sm=document.getElementById("summary");sm.textContent="";
 [["running","running","laufen"],["waiting","waiting","warten"],["done","done","fertig"],["failed","failed / stopped","Fehler / gestoppt"],["other","other state","anderer Zustand"]].forEach(function(r){
  if(r[0]==="other"&&!cnt.other)return;var p=el("span","pill");p.appendChild(el("b",null,cnt[r[0]]));p.appendChild(document.createTextNode(" "));p.appendChild(bi(r[1],r[2]));sm.appendChild(p);});
 var groups={};bs.forEach(function(b){if(curFilter!=="all"&&stateOf(b).m.grp!==curFilter)return;var k=series(b);(groups[k]=groups[k]||[]).push(b);});
 var keys=Object.keys(groups).sort(function(a,b){return snum(b)-snum(a)||(a<b?-1:1);});
 if(!keys.length){var e=el("p","hint");e.appendChild(bi("No batches in this view.","Keine Batches in dieser Ansicht."));list.appendChild(e);}
 keys.forEach(function(k,ix){var arr=groups[k].sort(sortB);
  var live=arr.some(function(b){var g=stateOf(b).key;return g==="running";});
  var d=el("details");d.open=(ix===0||live||curFilter!=="all");var s=el("summary");
  s.appendChild(document.createTextNode(k.toUpperCase()+" · "));s.appendChild(bi(arr.length+" batch"+(arr.length===1?"":"es"),arr.length+" Batch"+(arr.length===1?"":"es")));
  d.appendChild(s);var g=el("div","grid");arr.forEach(function(b){g.appendChild(card(b));});d.appendChild(g);list.appendChild(d);});
 var meta=document.getElementById("meta");meta.textContent="";
 var sch=DATA&&str(DATA.schema), gen=DATA&&(str(DATA.generated)||str(DATA.updated));
 meta.appendChild(bi("Data: "+(sch||"unknown schema")+(gen?" · snapshot "+gen:""),"Daten: "+(sch||"unbekanntes Schema")+(gen?" · Schnappschuss "+gen:"")));
}

function filters(){var f=document.getElementById("filters");FILTERS.forEach(function(r){var b=el("button");b.type="button";b.setAttribute("data-f",r[0]);
 b.setAttribute("aria-pressed",r[0]===curFilter?"true":"false");b.appendChild(bi(r[1],r[2]));
 b.addEventListener("click",function(){curFilter=r[0];f.querySelectorAll("button").forEach(function(x){x.setAttribute("aria-pressed",x.getAttribute("data-f")===curFilter?"true":"false");});render();});f.appendChild(b);});}

function set(l){if(l!=="en"&&l!=="de-CH")l="en";root.setAttribute("data-lang",l);root.lang=l;try{localStorage.setItem(KEY,l);}catch(e){}
 document.title=TITLES[l];document.querySelectorAll(".toggle button").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-set")===l?"true":"false");});}
document.querySelectorAll(".toggle button").forEach(function(b){b.addEventListener("click",function(){set(b.getAttribute("data-set"));});});
var saved=null;try{saved=localStorage.getItem(KEY);}catch(e){}
set(saved||((navigator.language||"").toLowerCase().indexOf("de")===0?"de-CH":"en"));
filters();
var stEl=document.getElementById("status");
fetch("./data/index.json",{cache:"no-cache"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();})
 .then(function(j){DATA=(j&&typeof j==="object")?j:{};render();stEl.textContent="";})
 .catch(function(e){var m=/^HTTP \d+$/.test(e&&e.message||"")?e.message:"invalid data",md=m==="invalid data"?"ungültige Daten":m;stEl.textContent="";stEl.className="err";stEl.appendChild(bi("Could not load the data ("+m+").","Daten konnten nicht geladen werden ("+md+")."));});
})();
