// AR-B1 Two-Layer Mosaic Map / Zwei-Schichten-Karte. Reads ./data/mosaik.json (built by build_mosaik.py from runs/w17/b2).
// All UI text comes from the explicit string table S; language stored in localStorage "playbot-lang" (same key as the lab).
(function(){
"use strict";
var KEY="playbot-lang", root=document.documentElement;
var S={
 title:{en:"Two-Layer Mosaic Map",de:"Zwei-Schichten-Karte"},
 docTitle:{en:"Wild Crossing – Two-Layer Mosaic Map",de:"Wildwechsel – Zwei-Schichten-Karte"},
 sub:{en:"Plant defence D and prey defence tolerance T in the three regions of batch B2, day by day (all 36 runs, 10-day logs).",de:"Pflanzenabwehr D und Abwehrtoleranz T der Beute in den drei Gebieten des Batches B2, Tag für Tag (alle 36 Läufe, Protokolle alle 10 Tage)."},
 lab:{en:"← Lab notebook",de:"← Laborjournal"},
 e42:{en:"Entry 42",de:"Eintrag 42"},
 bannerH:{en:"What B2 showed, and what it did not",de:"Was B2 gezeigt hat und was nicht"},
 bannerP1:{en:"Batch B2 repeated the mosaic test on 12 fresh seeds: evolving plants with the weak gate a = 0.3 (E.3), evolving plants without a gate (E0, control) and fixed plants with a = 0.3 (F.3). Both main tests passed, so the B2 verdict is: confirmed.",de:"Batch B2 wiederholte den Mosaik-Test auf 12 frischen Läufen: sich entwickelnde Pflanzen mit dem schwachen Tor a = 0,3 (E.3), sich entwickelnde Pflanzen ohne Tor (E0, Kontrolle) und feste Pflanzen mit a = 0,3 (F.3). Beide Haupttests wurden bestanden, das B2-Urteil lautet also: bestätigt."},
 gPass:{en:"PASS",de:"bestanden"}, gFail:{en:"FAIL",de:"nicht bestanden"},
 verdictPill:{en:"B2 verdict: confirmed",de:"B2-Urteil: bestätigt"},
 bannerConcise:{en:"Prey adapted to their regions under evolving plants (E.3 vs E0), but plants barely moved in 1500 days (H5 FAIL). 3 of 36 runs are invalid (E.3 s1051, F.3 s1103, E0 s1093) and excluded from medians.",de:"Die Beute passte sich ihren Gebieten bei sich entwickelnden Pflanzen an (E.3 vs. E0), aber die Pflanzen bewegten sich in 1500 Tagen kaum (H5 nicht bestanden). 3 von 36 Läufen sind ungültig (E.3 s1051, F.3 s1103, E0 s1093) und fliessen nicht in Mediane ein."},
 bannerDetailsSum:{en:"Full B2 gate statistics & cell medians (H1–H5)",de:"Alle B2-Kriterien & Zell-Mediane (H1–H5)"},
 gH1:{en:"H1 prey mosaic under evolving D: detected E.3 11/12 (need 8) vs E0 2/12, Fisher one-sided p = 0.0003 (≤ 0.025)",de:"H1 Beute-Mosaik bei sich entwickelnder Abwehr D: erkannt E.3 11/12 (nötig 8) vs. E0 2/12, einseitiger Fisher-Test p = 0,0003 (≤ 0,025)"},
 gH2:{en:"H2 plant contrast persists: ΔD ≥ 0.30 in valid E.3 runs 11/12 (need 10)",de:"H2 Pflanzenkontrast bleibt: ΔD ≥ 0,30 in gültigen E.3-Läufen 11/12 (nötig 10)"},
 gH3:{en:"H3 strong detector on E.3: S = 11, F = 436.20, critical F(1, 10; 0.05) = 4.96, F marker M0 = 0.51 (secondary)",de:"H3 strenger Detektor auf E.3: S = 11, F = 436,20, kritischer Wert F(1, 10; 0,05) = 4,96, F Vergleichsmarker M0 = 0,51 (Nebentest)"},
 gH4:{en:"H4 evolving vs fixed plants: S = 10, Wilcoxon two-sided p = 0.6953 (≤ 0.05): no clear difference, median ΔT E.3 0.588 vs F.3 0.601 (secondary)",de:"H4 sich entwickelnde vs. feste Pflanzen: S = 10, zweiseitiger Wilcoxon-Test p = 0,6953 (≤ 0,05): kein klarer Unterschied, Median ΔT E.3 0,588 vs. F.3 0,601 (Nebentest)"},
 gH5:{en:"H5 plant defence moves: |D shift| ≥ 0.05 in E.3 0/12 (need 8; plant data ok 12) (secondary, decides nothing)",de:"H5 Pflanzenabwehr bewegt sich: |D-Verschiebung| ≥ 0,05 in E.3 0/12 (nötig 8; Pflanzendaten in Ordnung 12) (Nebentest, entscheidet nichts)"},
 bannerP2:{en:"Cell medians of ΔT (region 3 − region 1, window day 1200–1500, valid runs): E.3 0.581 (11/12 detected), F.3 0.598 (11/12), E0 0.096 (2/12).",de:"Zell-Mediane von ΔT (Gebiet 3 − Gebiet 1, Fenster Tag 1200–1500, gültige Läufe): E.3 0,581 (11/12 erkannt), F.3 0,598 (11/12), E0 0,096 (2/12)."},
 bannerP3:{en:"Honest reading: the prey matched their regions, but the plants barely changed (H5 not passed). «Evolving plants» here means plants that could evolve but hardly did in 1500 days. Three runs are invalid because prey died out in one end region (E.3 s1051: R3; F.3 s1103: R1) or the run ended early (E0 s1093: day 680).",de:"Ehrliche Lesart: Die Beute passte sich ihren Gebieten an, aber die Pflanzen veränderten sich kaum (H5 nicht bestanden). «Sich entwickelnde Pflanzen» heisst hier: Pflanzen, die sich entwickeln konnten, es in 1500 Tagen aber kaum taten. Drei Läufe sind ungültig, weil die Beute in einem Randgebiet ausstarb (E.3 s1051: R3; F.3 s1103: R1) oder der Lauf früh endete (E0 s1093: Tag 680)."},
 controls:{en:"Controls",de:"Steuerung"},
 arm:{en:"Arm",de:"Arm"}, layer:{en:"Layer",de:"Schicht"}, seed:{en:"Seed",de:"Lauf"}, day:{en:"Day",de:"Tag"}, jump:{en:"Jump",de:"Springe zu"},
 armE3:{en:"E.3 · evolving plants, a = 0.3",de:"E.3 · sich entwickelnde Pflanzen, a = 0,3"},
 armF3:{en:"F.3 · fixed plants, a = 0.3",de:"F.3 · feste Pflanzen, a = 0,3"},
 armE0:{en:"E0 · control, a = 0",de:"E0 · Kontrolle, a = 0"},
 armShortE3:{en:"E.3 evolving plants",de:"E.3 sich entwickelnde Pflanzen"},
 armShortF3:{en:"F.3 fixed plants",de:"F.3 feste Pflanzen"},
 armShortE0:{en:"E0 control",de:"E0 Kontrolle"},
 layBoth:{en:"Both & fronts",de:"Beide & Fronten"}, layD:{en:"Plant D",de:"Pflanzen D"}, layT:{en:"Prey T",de:"Beute T"}, layM:{en:"Mismatch |T−D|",de:"Fehlanpassung |T−D|"},
 armMedian:{en:"Arm median (valid runs)",de:"Arm-Median (gültige Läufe)"},
 seedOpt:{en:"s{s}",de:"s{s}"},
 invalidTag:{en:"invalid",de:"ungültig"},
 detTag:{en:"detected",de:"erkannt"}, notDetTag:{en:"not detected",de:"nicht erkannt"},
 noteMedian:{en:"Median over the {n} valid runs of {a}.",de:"Median über die {n} gültigen Läufe von {a}."},
 noteInvalid:{en:"{a} s{s} is invalid: {why}. Shown as logged, not part of the arm median.",de:"{a} s{s} ist ungültig: {why}. Gezeigt wie protokolliert, nicht Teil des Arm-Medians."},
 whyRows:{en:"too few usable rows in the window ({r}), prey gone in an end region",de:"zu wenige brauchbare Zeilen im Fenster ({r}), Beute in einem Randgebiet verschwunden"},
 whyEarly:{en:"run ended on day {d} before day 1500",de:"Lauf endete an Tag {d} vor Tag 1500"},
 noteValid:{en:"{a} s{s}: valid, {det}. ΔT {dT}, ΔD {dD}.",de:"{a} s{s}: gültig, {det}. ΔT {dT}, ΔD {dD}."},
 play:{en:"▶ Play",de:"▶ Abspielen"}, pause:{en:"❚❚ Pause",de:"❚❚ Pause"},
 dayLabel:{en:"Day {d}",de:"Tag {d}"},
 mapH:{en:"Map of the three regions",de:"Karte der drei Gebiete"},
 mapSubBoth:{en:"{a} · {s} · day {d}. Each region is split: plant defence D on top, prey tolerance T below. The two north–south barriers have one corridor each; the fronts are the steps ΔD and ΔT across each barrier.",de:"{a} · {s} · Tag {d}. Jedes Gebiet ist geteilt: oben die Pflanzenabwehr D, unten die Toleranz T der Beute. Die zwei Nord-Süd-Barrieren haben je einen Korridor; die Fronten sind die Stufen ΔD und ΔT über jede Barriere."},
 mapSubD:{en:"{a} · {s} · day {d}. Plant defence D (biomass-weighted mean of all plant guilds).",de:"{a} · {s} · Tag {d}. Pflanzenabwehr D (biomassegewichtetes Mittel aller Pflanzengilden)."},
 mapSubT:{en:"{a} · {s} · day {d}. Prey defence tolerance T (mean of the prey in the region).",de:"{a} · {s} · Tag {d}. Abwehrtoleranz T der Beute (Mittel der Beute im Gebiet)."},
 mapSubM:{en:"{a} · {s} · day {d}. Mismatch |T−D|: how far the prey mean T is from the plant defence D of the same region. Darker = larger mismatch.",de:"{a} · {s} · Tag {d}. Fehlanpassung |T−D|: wie weit das Beute-Mittel T von der Pflanzenabwehr D desselben Gebiets entfernt ist. Dunkler = grössere Fehlanpassung."},
 R1:{en:"R1 Mountain",de:"R1 Gebirge"}, R2:{en:"R2 Steppe",de:"R2 Steppe"}, R3:{en:"R3 Floodplain",de:"R3 Auen"}, R4:{en:"Corridors",de:"Korridore"},
 R1s:{en:"R1",de:"R1"}, R2s:{en:"R2",de:"R2"}, R3s:{en:"R3",de:"R3"},
 barrier:{en:"barrier",de:"Barriere"},
 plantD:{en:"Plant D",de:"Pflanzen D"}, preyT:{en:"Prey T",de:"Beute T"}, mism:{en:"|T−D|",de:"|T−D|"},
 noPrey:{en:"no prey",de:"keine Beute"}, ended:{en:"run ended",de:"Lauf beendet"}, na:{en:"–",de:"–"},
 nPrey:{en:"n {n}",de:"n {n}"}, effS:{en:"eff {e}",de:"eff {e}"},
 frontD:{en:"ΔD {v}",de:"ΔD {v}"}, frontT:{en:"ΔT {v}",de:"ΔT {v}"},
 corrCross:{en:"crossings {c} / 100 d",de:"Wechsel {c} / 100 d"},
 corrCrossMed:{en:"median crossings {c} / 100 d",de:"Median Wechsel {c} / 100 d"},
 corrN:{en:"n {n}",de:"n {n}"},
 corrNote:{en:"Corridor crossing rate = prey crossings per 100 days in the window (day 1200–1500), per run.",de:"Korridor-Wechselrate = Beute-Wechsel pro 100 Tage im Fenster (Tag 1200–1500), pro Lauf."},
 legD:{en:"Plant D 0 → 1",de:"Pflanzen D 0 → 1"}, legT:{en:"Prey T 0 → 1",de:"Beute T 0 → 1"}, legM:{en:"Mismatch |T−D| 0 → 0.5+",de:"Fehlanpassung |T−D| 0 → 0,5+"},
 legNoPrey:{en:"hatched = no prey (T undefined) or run ended",de:"schraffiert = keine Beute (T undefiniert) oder Lauf beendet"},
 legFront:{en:"fronts: ΔD / ΔT = step from the left to the right region",de:"Fronten: ΔD / ΔT = Stufe vom linken zum rechten Gebiet"},
 trajH:{en:"Trajectories over time",de:"Verläufe über die Zeit"},
 trajSub:{en:"Plant D (dashed) and prey T (solid) in R1, R2, R3, days 10–1500. Shaded: evaluation window day 1200–1500. The red line is the current day; tap or click the chart to jump.",de:"Pflanzen D (gestrichelt) und Beute T (durchgezogen) in R1, R2, R3, Tag 10–1500. Schattiert: Auswertungsfenster Tag 1200–1500. Die rote Linie ist der aktuelle Tag; tippe oder klicke auf die Grafik, um zu springen."},
 legTrajD:{en:"Plant D (dashed)",de:"Pflanzen D (gestrichelt)"}, legTrajT:{en:"Prey T (solid)",de:"Beute T (durchgezogen)"}, legW:{en:"window day 1200–1500",de:"Fenster Tag 1200–1500"},
 windowTag:{en:"W",de:"W"},
 roH:{en:"Readout at day {d}",de:"Werte an Tag {d}"},
 roRegion:{en:"Region",de:"Gebiet"}, roD:{en:"D",de:"D"}, roT:{en:"T",de:"T"}, roM:{en:"|T−D|",de:"|T−D|"}, roEff:{en:"eff",de:"eff"}, roN:{en:"n",de:"n"},
 roFront:{en:"Fronts at day {d}: R1→R2 ΔD {d1}, ΔT {t1} · R2→R3 ΔD {d2}, ΔT {t2}",de:"Fronten an Tag {d}: R1→R2 ΔD {d1}, ΔT {t1} · R2→R3 ΔD {d2}, ΔT {t2}"},
 stripH:{en:"All 12 seeds of {a}",de:"Alle 12 Läufe von {a}"},
 stripSub:{en:"Window day 1200–1500: ΔT (prey gap R3 − R1) and ΔD (plant gap R3 − R1) per seed. Tap or click a seed to open its mosaic. Hatched = invalid seed.",de:"Fenster Tag 1200–1500: ΔT (Beute-Abstand R3 − R1) und ΔD (Pflanzen-Abstand R3 − R1) pro Lauf. Tippe oder klicke auf einen Lauf, um sein Mosaik zu öffnen. Schraffiert = ungültiger Lauf."},
 legDT:{en:"ΔT prey",de:"ΔT Beute"}, legDD:{en:"ΔD plants",de:"ΔD Pflanzen"}, legInv:{en:"invalid",de:"ungültig"}, legInvPhone:{en:"invalid seed (*)",de:"ungültiger Lauf (*)"}, legNotDet:{en:"dot = valid, not detected (ΔT < 0.20)",de:"Punkt = gültig, nicht erkannt (ΔT < 0,20)"}, legSel:{en:"outline = selected",de:"Umriss = ausgewählt"},
 seedAria:{en:"Seed {s}, {st}, ΔT {dT}, ΔD {dD}",de:"Lauf {s}, {st}, ΔT {dT}, ΔD {dD}"},
 validWord:{en:"valid",de:"gültig"},
 loading:{en:"Loading…",de:"Wird geladen…"},
 loadErr:{en:"Could not load data/mosaik.json.",de:"data/mosaik.json konnte nicht geladen werden."},
 foot:{en:"Source: runs/w17/b2 (ana.json for gates and per-run values; 36 logs w17b, every 10 days). D = biomass-weighted mean plant defence, T = mean prey tolerance. Arm median = median over the valid runs of the arm. Invalid runs are shown but never enter a median or a gate count.",de:"Quelle: runs/w17/b2 (ana.json für Kriterien und Werte pro Lauf; 36 Protokolle w17b, alle 10 Tage). D = biomassegewichtete mittlere Pflanzenabwehr, T = mittlere Toleranz der Beute. Arm-Median = Median über die gültigen Läufe des Arms. Ungültige Läufe werden gezeigt, gehen aber nie in einen Median oder eine Kriterien-Zählung ein."},
 mapAria:{en:"Map of regions R1, R2, R3 at day {d}",de:"Karte der Gebiete R1, R2, R3 an Tag {d}"},
 trajAria:{en:"Trajectories of D and T, days 10 to 1500",de:"Verläufe von D und T, Tag 10 bis 1500"}
};
var lang="en", DATA=null;
var ST={arm:"E.3",layer:"both",seed:"median",day:1500,playing:false};
var timer=null;
var ARMS=["E.3","F.3","E0"];

function locNum(s){s=String(s);return lang==="de-CH"?s.replace(/(\d)\.(\d)/g,"$1,$2"):s;}
function t(k,vars){var o=S[k];var s=o?(lang==="de-CH"?o.de:o.en):k;if(vars)for(var v in vars)s=s.split("{"+v+"}").join(vars[v]);return locNum(s.replace(/\u00df/g,"ss"));}
function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=String(txt);return e;}
function $(id){return document.getElementById(id);}
function fmt(x,d){if(x==null||!isFinite(x))return "–";var s=Number(x).toFixed(d==null?3:d);if(Number(s)<0)s="−"+s.slice(1);return locNum(s);}
function fmtS(x,d){if(x==null||!isFinite(x))return "–";var s=Number(x).toFixed(d==null?3:d);if(Number(s)>0)s="+"+s;else if(Number(s)<0)s="−"+s.slice(1);return locNum(s);}
function fmtN(x){if(x==null||!isFinite(x))return "–";var s=Math.abs(x-Math.round(x))<1e-9?String(Math.round(x)):Number(x).toFixed(1);return locNum(s);}
var NS="http://www.w3.org/2000/svg";
function sv(tag,attrs){var e=document.createElementNS(NS,tag);for(var k in attrs)e.setAttribute(k,attrs[k]);return e;}
function txt(x,y,s,attrs){var a={x:x,y:y};for(var k in (attrs||{}))a[k]=attrs[k];var e=sv("text",a);e.textContent=s;return e;}
function narrow(){return window.innerWidth<700;}

// ---------- colour ramps (colour-blind safe: YlGn for D, sequential blue for T, light-to-dark purple for mismatch) ----------
var RAMP_D=["#ffffe5","#d9f0a3","#78c679","#238443","#004529"];
var RAMP_T=["#f7fbff","#c6dbef","#6baed6","#2171b5","#08306b"];
var RAMP_M=["#f7f7f7","#d4b9da","#df65b0","#ce1256","#67001f"];
function hex(c){return [parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16)];}
function ramp(R,v){if(v==null||!isFinite(v))return null;v=Math.max(0,Math.min(1,v));var x=v*(R.length-1),i=Math.min(R.length-2,Math.floor(x)),f=x-i;var a=hex(R[i]),b=hex(R[i+1]);
 return [0,1,2].map(function(k){return Math.round(a[k]+(b[k]-a[k])*f);});}
function rgb(c){return c?"rgb("+c[0]+","+c[1]+","+c[2]+")":"none";}
function ink(c){if(!c)return "var(--fg)";var L=(0.2126*c[0]+0.7152*c[1]+0.0722*c[2])/255;return L>0.55?"#111":"#fff";}

// ---------- data access ----------
function runOf(arm,seed){for(var i=0;i<DATA.runs.length;i++){var r=DATA.runs[i];if(r.arm===arm&&r.seed===seed)return r;}return null;}
function dayIdx(d){return Math.max(0,Math.min(DATA.meta.days.length-1,Math.round((d-10)/10)));}
function current(){
 // returns {traj, cross, isMedian, run}
 if(ST.seed==="median"){var m=DATA.arm_median[ST.arm];return {traj:m.traj,cross:m.cross_per_100d,isMedian:true,run:null,m:m};}
 var r=runOf(ST.arm,ST.seed);return {traj:r.traj,cross:r.cross_per_100d,isMedian:false,run:r};
}
function at(tr,reg,f,i){var v=tr[reg][f][i];return v==null?null:v;}
function endedAt(tr,i){return tr.R1.meanD[i]==null;}
function selLabel(){return ST.seed==="median"?t("armMedian"):"s"+ST.seed;}
function armShort(a){return t(a==="E.3"?"armShortE3":a==="F.3"?"armShortF3":"armShortE0");}

// ---------- controls ----------
function btnGroup(host,items,isOn,onPick,label){
 host.textContent="";host.setAttribute("aria-label",label);
 items.forEach(function(it){var b=el("button",null,it[1]);b.type="button";b.setAttribute("data-val",it[0]);
  b.setAttribute("aria-pressed",isOn(it[0])?"true":"false");
  b.addEventListener("click",function(){onPick(it[0]);});host.appendChild(b);});
}
function syncControls(){
 btnGroup($("c-arm"),ARMS.map(function(a){return [a,t(a==="E.3"?"armE3":a==="F.3"?"armF3":"armE0")];}),function(v){return v===ST.arm;},function(v){ST.arm=v;if(ST.seed!=="median"&&!runOf(ST.arm,ST.seed))ST.seed="median";renderAll();},t("arm"));
 btnGroup($("c-layer"),[["both",t("layBoth")],["D",t("layD")],["T",t("layT")],["M",t("layM")]],function(v){return v===ST.layer;},function(v){ST.layer=v;renderAll();},t("layer"));
 btnGroup($("c-jump"),[10,300,750,1500].map(function(d){return [String(d),t("dayLabel",{d:d})];}),function(v){return Number(v)===ST.day;},function(v){setDay(Number(v));},t("jump"));
 var ss=$("c-seed");ss.textContent="";var o=el("option",null,t("armMedian"));o.value="median";ss.appendChild(o);
 if(DATA){DATA.runs.filter(function(r){return r.arm===ST.arm;}).forEach(function(r){
  var lab="s"+r.seed+" · "+(r.valid?(r.det?t("detTag"):t("notDetTag")):t("invalidTag"));
  var op=el("option",null,lab);op.value=String(r.seed);ss.appendChild(op);});}
 ss.value=String(ST.seed);
 $("c-play").textContent=ST.playing?t("pause"):t("play");
 $("c-play").setAttribute("aria-pressed",ST.playing?"true":"false");
 $("c-day").value=String(ST.day);$("c-day").setAttribute("aria-label",t("day"));
 $("day-out").textContent=t("dayLabel",{d:ST.day});
 $("lab-arm").textContent=t("arm");$("lab-layer").textContent=t("layer");$("lab-seed").textContent=t("seed");$("lab-day").textContent=t("day");$("lab-jump").textContent=t("jump");
 var note=$("seed-note");note.textContent="";
 if(DATA){
  if(ST.seed==="median")note.textContent=t("noteMedian",{n:DATA.arm_median[ST.arm].n_valid,a:ST.arm});
  else{var r=runOf(ST.arm,ST.seed);
   if(!r.valid){var why=r.last<1500?t("whyEarly",{d:r.last}):t("whyRows",{r:locNum(r.rows)});note.textContent=t("noteInvalid",{a:ST.arm,s:r.seed,why:why});}
   else note.textContent=t("noteValid",{a:ST.arm,s:r.seed,det:r.det?t("detTag"):t("notDetTag"),dT:fmt(r.dT),dD:fmt(r.dD)});}
 }
}
function setDay(d){d=Math.max(10,Math.min(1500,Math.round((d-10)/10)*10+10));ST.day=d;renderAll();}
function setPlay(on){ST.playing=on;if(timer){clearInterval(timer);timer=null;}
 if(on){if(ST.day>=1500)ST.day=10;timer=setInterval(function(){if(ST.day>=1500){setPlay(false);renderAll();return;}ST.day+=10;renderAll();},220);}
 renderAll();}

// ---------- map ----------
function regionVals(C,i){
 var out={};
 ["R1","R2","R3","R4"].forEach(function(r){var D=at(C.traj,r,"meanD",i),T=at(C.traj,r,"meanT",i),n=at(C.traj,r,"n",i),e=at(C.traj,r,"eff",i);
  out[r]={D:D,T:T,n:n,eff:e,M:(D!=null&&T!=null)?Math.abs(T-D):null,ended:endedAt(C.traj,i)};});
 return out;
}
function hatchDef(defs,id){var p=sv("pattern",{id:id,width:8,height:8,patternUnits:"userSpaceOnUse",patternTransform:"rotate(45)"});
 p.appendChild(sv("rect",{width:8,height:8,fill:"#cfcabf"}));p.appendChild(sv("rect",{width:3,height:8,fill:"#9a948a"}));defs.appendChild(p);}

function drawMap(){
 var host=$("map");host.textContent="";
 var C=current(),i=dayIdx(ST.day),V=regionVals(C,i);
 var ph=narrow();
 var W=ph?380:960, H;
 var regs=["R1","R2","R3"];
 var svg;
 if(!ph){
  H=ST.layer==="both"?372:318;
  svg=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"viz",id:"map-svg",role:"img"});
 }else{
  H=ST.layer==="both"?612:528;
  svg=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"viz",id:"map-svg",role:"img"});
 }
 svg.setAttribute("aria-label",t("mapAria",{d:ST.day}));
 svg.setAttribute("data-layer",ST.layer);svg.setAttribute("data-arm",ST.arm);svg.setAttribute("data-seed",String(ST.seed));svg.setAttribute("data-day",String(ST.day));
 var defs=sv("defs",{});hatchDef(defs,"hatch");svg.appendChild(defs);
 var fs=ph?13:15, fsm=ph?11.5:13;
 function cell(x,y,w,h,col,lines,kind){
  var g=sv("g",{"class":"cell cell-"+kind});
  if(col)g.appendChild(sv("rect",{x:x,y:y,width:w,height:h,rx:6,fill:rgb(col),stroke:"rgba(0,0,0,.25)"}));
  else{g.appendChild(sv("rect",{x:x,y:y,width:w,height:h,rx:6,fill:"url(#hatch)",stroke:"rgba(0,0,0,.25)"}));}
  var inkc=col?ink(col):"#111";
  var lh=fs+4, total=lines.length*lh, y0=y+h/2-total/2+fs;
  lines.forEach(function(L,k){var e=txt(x+w/2,y0+k*lh,L.s,{"text-anchor":"middle","font-size":L.big?fs+3:fsm,"font-weight":L.big?700:500});e.setAttribute("fill",inkc);if(L.big)e.setAttribute("class","big");g.appendChild(e);});
  svg.appendChild(g);return g;
 }
 function layerContent(v,lay){
  if(lay==="D")return {col:ramp(RAMP_D,v.D),lines:[{s:t("plantD")},{s:fmt(v.D),big:true}]};
  if(lay==="T"){if(v.T==null)return {col:null,lines:[{s:t("preyT")},{s:v.ended?t("ended"):t("noPrey"),big:true},{s:t("nPrey",{n:fmtN(v.n)})}]};
   return {col:ramp(RAMP_T,v.T),lines:[{s:t("preyT")},{s:fmt(v.T),big:true},{s:t("nPrey",{n:fmtN(v.n)})+" · "+t("effS",{e:fmt(v.eff,2)})}]};}
  if(v.M==null)return {col:null,lines:[{s:t("mism")},{s:v.ended?t("ended"):t("noPrey"),big:true}]};
  return {col:ramp(RAMP_M,Math.min(1,v.M/0.5)),lines:[{s:t("mism")},{s:fmt(v.M),big:true},{s:"D "+fmt(v.D,2)+" · T "+fmt(v.T,2)}]};
 }
 var fronts=[];
 for(var b=0;b<2;b++){var a=V[regs[b]],c=V[regs[b+1]];
  fronts.push({dD:(a.D!=null&&c.D!=null)?c.D-a.D:null,dT:(a.T!=null&&c.T!=null)?c.T-a.T:null});}
 svg.setAttribute("data-fronts",JSON.stringify(fronts.map(function(f){return [f.dD==null?null:+f.dD.toFixed(4),f.dT==null?null:+f.dT.toFixed(4)];})));

 if(!ph){
  var x0=16,rw=272,bw=56,top=34,rh=ST.layer==="both"?236:196;
  var xs=[x0,x0+rw+bw,x0+2*(rw+bw)];
  regs.forEach(function(r,k){var e=txt(xs[k]+rw/2,22,t(r),{"text-anchor":"middle","font-size":16,"font-weight":700});svg.appendChild(e);});
  regs.forEach(function(r,k){var v=V[r];
   if(ST.layer==="both"){
    var c1=layerContent(v,"D");cell(xs[k],top,rw,rh/2-3,c1.col,c1.lines,"D");
    var c2=layerContent(v,"T");cell(xs[k],top+rh/2+3,rw,rh/2-3,c2.col,c2.lines,"T");
   }else{var c=layerContent(v,ST.layer);cell(xs[k],top,rw,rh,c.col,c.lines,ST.layer);}
  });
  // barriers with corridor gap
  for(var q=0;q<2;q++){
   var bx=xs[q]+rw, mid=bx+bw/2, gapTop=top+rh*0.40, gapBot=top+rh*0.60;
   svg.appendChild(sv("rect",{x:mid-7,y:top,width:14,height:gapTop-top,fill:"var(--wall)","class":"barrier"}));
   svg.appendChild(sv("rect",{x:mid-7,y:gapBot,width:14,height:top+rh-gapBot,fill:"var(--wall)","class":"barrier"}));
   // corridor opening
   var cv=V.R4, clay=ST.layer==="M"?"M":(ST.layer==="D"?"D":"T");
   var cc=clay==="D"?ramp(RAMP_D,cv.D):(clay==="M"?(cv.M==null?null:ramp(RAMP_M,Math.min(1,cv.M/0.5))):(cv.T==null?null:ramp(RAMP_T,cv.T)));
   svg.appendChild(sv("rect",{x:bx+4,y:gapTop,width:bw-8,height:gapBot-gapTop,fill:cc?rgb(cc):"url(#hatch)",stroke:"var(--wall)","stroke-dasharray":"3 2","class":"corridor"}));
   var bl=txt(mid,top+rh+18,t("barrier"),{"text-anchor":"middle","font-size":11,"class":"mut"});svg.appendChild(bl);
   // front labels above the barrier
   var fy=top+rh+40;
   var f=fronts[q];
   if(ST.layer==="both"||ST.layer==="D"||ST.layer==="M"){}
   var lines=[];
   if(ST.layer!=="T")lines.push(t("frontD",{v:fmtS(f.dD)}));
   if(ST.layer!=="D")lines.push(t("frontT",{v:fmtS(f.dT)}));
   lines.forEach(function(s,k){var e=txt(mid,fy+k*17,s,{"text-anchor":"middle","font-size":13,"font-weight":600,"class":"front"});svg.appendChild(e);});
   // step arrows: small triangles showing direction
  }
  // corridor info line
  var cy=H-12;
  var info=t("corrN",{n:fmtN(V.R4.n)})+" · "+(V.R4.T==null?(V.R4.ended?t("ended"):t("noPrey")):"T "+fmt(V.R4.T))+" · D "+fmt(V.R4.D)+" · "+t(C.isMedian?"corrCrossMed":"corrCross",{c:fmt(C.cross,1)});
  svg.appendChild(txt(W/2,cy,info,{"text-anchor":"middle","font-size":13,"class":"corrinfo"}));
 } else {
  // phone: regions stacked vertically, barriers horizontal
  var x0=10,rw=W-20,top=6,lab=22,rh=ST.layer==="both"?132:104,bh=40,step=rh+bh+lab+8;
  var ys=[top+lab,top+lab+step,top+lab+2*step];
  regs.forEach(function(r,k){var v=V[r];
   svg.appendChild(txt(x0+4,ys[k]-6,t(r),{"font-size":14,"font-weight":700}));
   if(ST.layer==="both"){
    var c1=layerContent(v,"D");cell(x0,ys[k],rw/2-3,rh,c1.col,c1.lines,"D");
    var c2=layerContent(v,"T");cell(x0+rw/2+3,ys[k],rw/2-3,rh,c2.col,c2.lines,"T");
   }else{var c=layerContent(v,ST.layer);cell(x0,ys[k],rw,rh,c.col,c.lines,ST.layer);}
  });
  for(var q=0;q<2;q++){
   var by=ys[q]+rh+2, midY=by+bh/2;
   var gx0=x0+rw*0.40, gx1=x0+rw*0.60;
   svg.appendChild(sv("rect",{x:x0,y:midY-6,width:gx0-x0,height:12,fill:"var(--wall)","class":"barrier"}));
   svg.appendChild(sv("rect",{x:gx1,y:midY-6,width:x0+rw-gx1,height:12,fill:"var(--wall)","class":"barrier"}));
   var cv=V.R4, clay=ST.layer==="M"?"M":(ST.layer==="D"?"D":"T");
   var cc=clay==="D"?ramp(RAMP_D,cv.D):(clay==="M"?(cv.M==null?null:ramp(RAMP_M,Math.min(1,cv.M/0.5))):(cv.T==null?null:ramp(RAMP_T,cv.T)));
   svg.appendChild(sv("rect",{x:gx0,y:by+5,width:gx1-gx0,height:bh-10,fill:cc?rgb(cc):"url(#hatch)",stroke:"var(--wall)","stroke-dasharray":"3 2","class":"corridor"}));
   var f=fronts[q], parts=[];
   if(ST.layer!=="T")parts.push(t("frontD",{v:fmtS(f.dD)}));
   if(ST.layer!=="D")parts.push(t("frontT",{v:fmtS(f.dT)}));
   var ftxt=parts.join(" · ");
   var fw=ftxt.length*7.0+10;
   svg.appendChild(sv("rect",{x:x0+2,y:midY-11,width:fw,height:22,rx:4,fill:"var(--card)","fill-opacity":.94,stroke:"var(--line)","class":"frontbg"}));
   svg.appendChild(txt(x0+7,midY+4.5,ftxt,{"font-size":12.5,"font-weight":600,"class":"front"}));
   var btxt=t("barrier");
   svg.appendChild(sv("rect",{x:x0+rw-btxt.length*6.4-12,y:midY-10,width:btxt.length*6.4+10,height:20,rx:4,fill:"var(--card)","fill-opacity":.94,"class":"frontbg"}));
   svg.appendChild(txt(x0+rw-7,midY+4,btxt,{"text-anchor":"end","font-size":11,"class":"mut"}));
  }
  var yb=ys[2]+rh+20;
  svg.appendChild(txt(W/2,yb,t("R4")+": "+t("corrN",{n:fmtN(V.R4.n)})+" · "+(V.R4.T==null?(V.R4.ended?t("ended"):t("noPrey")):"T "+fmt(V.R4.T))+" · D "+fmt(V.R4.D),{"text-anchor":"middle","font-size":12.5,"class":"corrinfo"}));
  svg.appendChild(txt(W/2,yb+18,t(C.isMedian?"corrCrossMed":"corrCross",{c:fmt(C.cross,1)}),{"text-anchor":"middle","font-size":12.5,"class":"corrinfo"}));
 }
 host.appendChild(svg);
 var sub={both:"mapSubBoth",D:"mapSubD",T:"mapSubT",M:"mapSubM"}[ST.layer];
 $("map-sub").textContent=t(sub,{a:armShort(ST.arm),s:selLabel(),d:ST.day});
 // legend
 var lg=$("legend");lg.textContent="";
 function rampLeg(R,label){var s=el("span","ramp");var i=el("i");i.style.background="linear-gradient(90deg,"+R.join(",")+")";s.appendChild(i);s.appendChild(document.createTextNode(label));return s;}
 if(ST.layer==="both"||ST.layer==="D")lg.appendChild(rampLeg(RAMP_D,t("legD")));
 if(ST.layer==="both"||ST.layer==="T")lg.appendChild(rampLeg(RAMP_T,t("legT")));
 if(ST.layer==="M")lg.appendChild(rampLeg(RAMP_M,t("legM")));
 if(ST.layer!=="D")lg.appendChild(el("span",null,t("legNoPrey")));
 lg.appendChild(el("span",null,t("legFront")));
 lg.appendChild(el("span",null,t("corrNote")));
}

// ---------- trajectories ----------
var RCOL={R1:"var(--r1)",R2:"var(--r2)",R3:"var(--r3)"};
function drawTraj(){
 var host=$("traj");host.textContent="";
 var C=current(),ph=narrow();
 var W=ph?380:960,H=ph?260:330,ml=ph?36:48,mr=12,mt=14,mb=34;
 var svg=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"viz",id:"traj-svg",role:"img"});
 svg.setAttribute("aria-label",t("trajAria"));
 var days=DATA.meta.days;
 var x=function(d){return ml+(W-ml-mr)*(d-10)/(1500-10);};
 var y=function(v){return mt+(H-mt-mb)*(1-v);};
 svg.appendChild(sv("rect",{x:x(1200),y:mt,width:x(1500)-x(1200),height:H-mt-mb,fill:"#8a6d1a","fill-opacity":.13,"class":"win"}));
 svg.appendChild(txt((x(1200)+x(1500))/2,mt+13,t("windowTag"),{"text-anchor":"middle","font-size":11,"class":"mut"}));
 for(var k=0;k<=4;k++){var yy=y(k/4);svg.appendChild(sv("line",{x1:ml,x2:W-mr,y1:yy,y2:yy,stroke:"#888","stroke-opacity":.25}));
  svg.appendChild(txt(ml-5,yy+4,locNum((k/4).toFixed(2)),{"text-anchor":"end","font-size":11,"class":"mut"}));}
 for(var d=0;d<=1500;d+=300){if(d<10&&d!==0)continue;var dd=Math.max(d,10);svg.appendChild(txt(x(dd),H-mb+16,String(d),{"text-anchor":"middle","font-size":11,"class":"mut"}));}
 function path(vals){var p="",pen=false;for(var i=0;i<days.length;i++){var v=vals[i];if(v==null){pen=false;continue;}p+=(pen?" L":" M")+x(days[i]).toFixed(1)+" "+y(v).toFixed(1);pen=true;}return p.trim();}
 ["R1","R2","R3"].forEach(function(r){
  svg.appendChild(sv("path",{d:path(C.traj[r].meanD),fill:"none",stroke:RCOL[r],"stroke-width":2,"stroke-dasharray":"6 4","class":"ser-D ser-"+r}));
  svg.appendChild(sv("path",{d:path(C.traj[r].meanT),fill:"none",stroke:RCOL[r],"stroke-width":2.4,"class":"ser-T ser-"+r}));
 });
 svg.appendChild(sv("line",{x1:ml,x2:W-mr,y1:H-mb,y2:H-mb,stroke:"#888"}));
 var cx=x(ST.day);
 svg.appendChild(sv("line",{x1:cx,x2:cx,y1:mt,y2:H-mb,stroke:"var(--cursor)","stroke-width":2,"class":"cursor","data-day":String(ST.day)}));
 // interaction: click/tap to jump
 var hit=sv("rect",{x:ml,y:mt,width:W-ml-mr,height:H-mt-mb,fill:"transparent","class":"traj-hit",style:"cursor:crosshair"});
 svg.appendChild(hit);
 svg.addEventListener("click",function(ev){var rc=svg.getBoundingClientRect();var px=(ev.clientX-rc.left)/rc.width*W;var d=10+(px-ml)/(W-ml-mr)*1490;setPlay(false);setDay(d);});
 host.appendChild(svg);
 var lg=$("traj-legend");lg.textContent="";
 ["R1","R2","R3"].forEach(function(r){var s=el("span","ln");s.style.color=RCOL[r];s.appendChild(el("i"));s.appendChild(document.createTextNode(t(r)));lg.appendChild(s);});
 lg.appendChild(el("span","ln dash",t("legTrajD")));lg.appendChild(el("span","ln",t("legTrajT")));
 var w=el("span");var wi=el("i","sw");wi.style.background="rgba(138,109,26,.25)";w.appendChild(wi);w.appendChild(document.createTextNode(t("legW")));lg.appendChild(w);
}

// ---------- readout ----------
function drawReadout(){
 var C=current(),i=dayIdx(ST.day),V=regionVals(C,i);
 $("ro-h").textContent=t("roH",{d:ST.day});
 var tb=$("readout");tb.textContent="";
 var hd=el("tr");[t("roRegion"),t("roD"),t("roT"),t("roM"),t("roEff"),t("roN")].forEach(function(s){hd.appendChild(el("th",null,s));});
 var th=el("thead");th.appendChild(hd);tb.appendChild(th);
 var body=el("tbody");
 ["R1","R2","R3","R4"].forEach(function(r){var v=V[r];var tr=el("tr");tr.setAttribute("data-reg",r);
  var c0=el("td",null,t(r));tr.appendChild(c0);
  tr.appendChild(el("td",null,fmt(v.D)));
  tr.appendChild(el("td",null,v.T==null?(v.ended?t("ended"):(v.n===0?t("noPrey"):t("na"))):fmt(v.T)));
  tr.appendChild(el("td",null,fmt(v.M)));
  tr.appendChild(el("td",null,fmt(v.eff)));
  tr.appendChild(el("td",null,fmtN(v.n)));
  body.appendChild(tr);});
 tb.appendChild(body);
 var old=document.getElementById("ro-front");if(old)old.remove();
 var a=V.R1,b=V.R2,c=V.R3;
 function df(p,q){return (p!=null&&q!=null)?fmtS(q-p):"–";}
 var p=el("p","hint",t("roFront",{d:ST.day,d1:df(a.D,b.D),t1:df(a.T,b.T),d2:df(b.D,c.D),t2:df(b.T,c.T)}));p.id="ro-front";
 tb.parentNode.parentNode.appendChild(p);
}

// ---------- seed strip ----------
function drawStrip(){
 $("strip-h").textContent=t("stripH",{a:ST.arm});
 var host=$("strip");host.textContent="";
 var runs=DATA.runs.filter(function(r){return r.arm===ST.arm;});
 var ph=narrow();
 var cols=ph?6:runs.length, nrows=Math.ceil(runs.length/cols);
 var W=ph?346:960, rowH=ph?156:230, rowGap=ph?12:0;
 var H=nrows*rowH+(nrows-1)*rowGap;
 var ml=ph?30:44, mr=ph?4:8, mt=ph?16:24, mb=ph?30:40;
 var svg=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"viz",id:"strip-svg",role:"group"});
 var defs=sv("defs",{});hatchDef(defs,"hatch2");svg.appendChild(defs);
 var lo=-1,hi=1;
 runs.forEach(function(r){if(r.dT!=null){lo=Math.min(lo,r.dT);hi=Math.max(hi,r.dT);}});
 lo=Math.min(0,Math.floor(lo*5)/5);
 var gw=(W-ml-mr)/cols;
 for(var ri=0;ri<nrows;ri++){
  var oy=ri*(rowH+rowGap);
  var yr=function(v){return oy+mt+(rowH-mt-mb)*(1-(v-lo)/(hi-lo));};
  for(var k=0;k<=4;k++){var v=lo+(hi-lo)*k/4;var yy=yr(v);svg.appendChild(sv("line",{x1:ml,x2:W-mr,y1:yy,y2:yy,stroke:"#888","stroke-opacity":.25}));
   svg.appendChild(txt(ml-4,yy+4,locNum(v.toFixed(1)),{"text-anchor":"end","font-size":ph?10:11,"class":"mut"}));}
  // detection threshold 0.20
  svg.appendChild(sv("line",{x1:ml,x2:W-mr,y1:yr(0.2),y2:yr(0.2),stroke:"var(--warn)","stroke-width":1.2,"stroke-dasharray":"4 3","class":"thr"}));
  if(ri===0)svg.appendChild(txt(W-mr-2,yr(0.2)-4,"ΔT 0.20".replace("0.20",locNum("0.20")),{"text-anchor":"end","font-size":10.5,"class":"mut"}));
  svg.appendChild(sv("line",{x1:ml,x2:W-mr,y1:yr(0),y2:yr(0),stroke:"#888"}));
 }
 runs.forEach(function(r,k){
  var ri=Math.floor(k/cols), ci=k%cols;
  var oy=ri*(rowH+rowGap);
  var y=function(v){return oy+mt+(rowH-mt-mb)*(1-(v-lo)/(hi-lo));};
  var gx=ml+ci*gw;
  var g=sv("g",{"class":"seedbtn",tabindex:"0",role:"button","data-seed":String(r.seed)});
  var sel=String(ST.seed)===String(r.seed);
  g.setAttribute("aria-pressed",sel?"true":"false");
  g.setAttribute("aria-label",t("seedAria",{s:r.seed,st:r.valid?(r.det?t("detTag"):t("notDetTag")):t("invalidTag"),dT:fmt(r.dT),dD:fmt(r.dD)}));
  var hit=sv("rect",{x:gx+1,y:oy+2,width:gw-2,height:rowH-4,rx:5,fill:sel?"rgba(47,107,58,.10)":"transparent",stroke:sel?"var(--acc)":"none","stroke-width":2,"class":"hit"});
  g.appendChild(hit);
  var bwid=Math.max(4,(gw-(ph?10:8))/2);
  var pad=ph?5:4;
  function bar(v,x,fill,cls){if(v==null)return;var yv=y(v),y0=y(0);var top=Math.min(yv,y0),h=Math.max(1,Math.abs(yv-y0));
   g.appendChild(sv("rect",{x:x,y:top,width:bwid,height:h,fill:r.valid?fill:"url(#hatch2)",stroke:fill,"stroke-width":r.valid?0:1,"class":cls}));}
  bar(r.dT,gx+pad,"var(--run)","bar-dT");
  bar(r.dD,gx+pad+bwid,R_DCOL,"bar-dD");
  if(r.dT==null){g.appendChild(txt(gx+gw/2,y(0)-6,"–",{"text-anchor":"middle","font-size":13,"class":"mut"}));}
  var lab=txt(gx+gw/2,oy+rowH-mb+14,String(r.seed)+(ph&&!r.valid?"*":""),{"text-anchor":"middle","font-size":ph?11:12});
  if(!r.valid)lab.setAttribute("class","mut");
  g.appendChild(lab);
  if(!r.valid&&!ph){var iv=txt(gx+gw/2,oy+rowH-6,t("invalidTag"),{"text-anchor":"middle","font-size":10.5});iv.setAttribute("fill","var(--fail)");g.appendChild(iv);}
  else if(!r.det){g.appendChild(sv("circle",{cx:gx+gw/2,cy:oy+rowH-(ph?7:9),r:3,fill:"var(--muted)","class":"notdet"}));}
  function pick(){ST.seed=r.seed;renderAll();}
  g.addEventListener("click",pick);
  g.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();pick();}});
  svg.appendChild(g);
 });
 host.appendChild(svg);
 var lg=$("strip-legend");lg.textContent="";
 var a=el("span");var ai=el("i","sw");ai.style.background="var(--run)";a.appendChild(ai);a.appendChild(document.createTextNode(t("legDT")));lg.appendChild(a);
 var b=el("span");var bi=el("i","sw");bi.style.background=R_DCOL;b.appendChild(bi);b.appendChild(document.createTextNode(t("legDD")));lg.appendChild(b);
 var c=el("span");var ci=el("i","sw");ci.style.background="repeating-linear-gradient(45deg,#cfcabf 0 3px,#9a948a 3px 6px)";c.appendChild(ci);c.appendChild(document.createTextNode(t(ph?"legInvPhone":"legInv")));lg.appendChild(c);
 lg.appendChild(el("span",null,"• "+t("legNotDet")));
 lg.appendChild(el("span",null,t("legSel")));
}
var R_DCOL="#238443";

// ---------- static text ----------
function renderStatic(){
 document.title=t("docTitle");
 $("h-title").textContent=t("title");$("h-sub").textContent=t("sub");
 ["lnk-lab","lnk-lab2"].forEach(function(i){$(i).textContent=t("lab");});
 ["lnk-42","lnk-422"].forEach(function(i){$(i).textContent=t("e42");});
 $("langtoggle").setAttribute("aria-label",lang==="de-CH"?"Sprache":"Language");
 Array.prototype.forEach.call(document.querySelectorAll("#langtoggle button"),function(b){b.setAttribute("aria-pressed",b.getAttribute("data-set")===lang?"true":"false");});
 $("banner-h").textContent=t("bannerH");
 var prevDet=$("banner-details"), wasOpen=prevDet?prevDet.open:false;
 var bb=$("banner-body");bb.textContent="";
 var top=el("div","banner-top");
 var vp=el("span","verdict-badge");var vb=el("b","PASS",t("verdictPill"));vp.appendChild(vb);top.appendChild(vp);
 var gs=el("div","gates");
 var st=DATA?DATA.status:{H1:"PASS",H2:"PASS",H3:"PASS",H4:"FAIL",H5:"FAIL"};
 var gateDefs=[["H1","gH1"],["H2","gH2"],["H3","gH3"],["H4","gH4"],["H5","gH5"]];
 gateDefs.forEach(function(x){
  var g=el("span","gate");g.setAttribute("data-gate",x[0]);
  g.appendChild(el("b",st[x[0]],x[0]+" "+t(st[x[0]]==="PASS"?"gPass":"gFail")));
  gs.appendChild(g);});
 top.appendChild(gs);
 bb.appendChild(top);
 bb.appendChild(el("p","banner-concise",t("bannerConcise")));
 var det=el("details","gate-details");det.id="banner-details";if(wasOpen)det.open=true;
 var sum=el("summary",null,t("bannerDetailsSum"));sum.id="banner-details-sum";det.appendChild(sum);
 var body=el("div","gate-details-body");
 body.appendChild(el("p",null,t("bannerP1")));
 var gl=el("div","gate-list");
 gateDefs.forEach(function(x){
  var r=el("div","gate-row");r.setAttribute("data-gate-detail",x[0]);
  r.appendChild(el("b",st[x[0]],x[0]+" "+t(st[x[0]]==="PASS"?"gPass":"gFail")));
  r.appendChild(document.createTextNode(" · "+t(x[1]).replace(/^H\d /,"")));
  gl.appendChild(r);});
 body.appendChild(gl);
 body.appendChild(el("p",null,t("bannerP2")));
 body.appendChild(el("p","hint",t("bannerP3")));
 det.appendChild(body);
 bb.appendChild(det);
 $("ctl-h").textContent=t("controls");
 $("map-h").textContent=t("mapH");$("traj-h").textContent=t("trajH");$("traj-sub").textContent=t("trajSub");$("strip-sub").textContent=t("stripSub");
 $("foot").textContent=t("foot");
}
function renderAll(){
 syncControls();
 if(!DATA)return;
 drawMap();drawTraj();drawReadout();drawStrip();
}
function setLang(l){
 if(l!=="en"&&l!=="de-CH")l="en";lang=l;root.setAttribute("data-lang",l);root.lang=l;
 try{localStorage.setItem(KEY,l);}catch(e){}
 renderStatic();renderAll();
}
Array.prototype.forEach.call(document.querySelectorAll("#langtoggle button"),function(b){b.addEventListener("click",function(){setLang(b.getAttribute("data-set"));});});
$("c-seed").addEventListener("change",function(){ST.seed=this.value==="median"?"median":Number(this.value);renderAll();});
$("c-day").addEventListener("input",function(){ST.day=Number(this.value);renderAll();});
$("c-play").addEventListener("click",function(){setPlay(!ST.playing);});
var rz=null;window.addEventListener("resize",function(){clearTimeout(rz);rz=setTimeout(function(){if(DATA)renderAll();},120);});

var saved=null;try{saved=localStorage.getItem(KEY);}catch(e){}
lang=(saved==="de-CH"||saved==="en")?saved:((navigator.language||"").toLowerCase().indexOf("de")===0?"de-CH":"en");
root.setAttribute("data-lang",lang);root.lang=lang;
renderStatic();syncControls();$("status").textContent=t("loading");
fetch("data/mosaik.json").then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).then(function(d){
 DATA=d;renderStatic();renderAll();$("status").textContent="";
}).catch(function(e){$("status").textContent=t("loadErr");$("status").className="err";});
window.Mosaik={strings:S,state:ST,get lang(){return lang;}};
})();
