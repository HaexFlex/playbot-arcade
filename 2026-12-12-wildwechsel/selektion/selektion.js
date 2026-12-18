// AR-A Selection vs. Migration / Selektion vs. Wanderung.
// Reads ./data/selektion.json (built by build_selektion.py from runs/w17/g17_1 and runs/w17/g17_2).
// All UI text comes from the explicit string table S; language stored in localStorage "playbot-lang".
(function(){
"use strict";
var KEY="playbot-lang", root=document.documentElement;
var DOSES=["p095","p090","p080","p050"];
var ARMS=["x1","q090"];

var S={
 title:{en:"Selection vs. Migration",de:"Selektion vs. Wanderung"},
 docTitle:{en:"Wild Crossing – Selection vs. Migration",de:"Wildwechsel – Selektion vs. Wanderung"},
 sub:{en:"Armour divergence across mountain (r1), transition (r2) and floodplain (r3) under four real sieve doses (G17.1, 96 runs) and the confirmatory retest (G17.2, 36 runs), window days 700–1000.",de:"Panzer-Divergenz über Gebirge (r1), Übergang (r2) und Aue (r3) bei vier echten Sieb-Dosen (G17.1, 96 Läufe) und dem bestätigenden Nachtest (G17.2, 36 Läufe), Fenster Tage 700–1000."},
 lab:{en:"← Lab notebook",de:"← Laborjournal"},
 e38:{en:"Entry 38",de:"Eintrag 38"},
 e39:{en:"Entry 39",de:"Eintrag 39"},
 bannerH:{en:"What G17.1 and G17.2 showed, and what they did not",de:"Was G17.1 und G17.2 gezeigt haben und was nicht"},
 badgeA1:{en:"G17.1 (G-A1a/b): FAIL",de:"G17.1 (G-A1a/b): nicht bestanden"},
 badgeA2:{en:"G17.2 (G-A2a): PASS",de:"G17.2 (G-A2a): bestanden"},
 bannerConcise:{en:"G17.1 (4 sieve doses × 2 arms, VMIN 200) failed its preregistered gate (G-A1a/b FAIL; q090 had 0% detection). G17.2 retested fresh runs at p = 0.50 with VMIN 100 and m = 1 and PASSED G-A2a (S = 12/24 testable, F = 28.63, mean r1−r3 = +0.4515), confirming the q090 miss was a detector-filter artefact — while p = 0.80–0.95 remain honest nulls.",de:"G17.1 (4 Sieb-Dosen × 2 Arme, VMIN 200) verfehlte sein vorab festgelegtes Kriterium (G-A1a/b nicht bestanden; q090 hatte 0% Erkennung). G17.2 testete frische Läufe bei p = 0,50 mit VMIN 100 und m = 1 neu und BESTAND G-A2a (S = 12/24 auswertbar, F = 28,63, Mittel r1−r3 = +0,4515). Der q090-Fehlschlag war also ein Filter-Artefakt – p = 0,80–0,95 bleiben ehrliche Nullbefunde."},
 bannerDetailsSum:{en:"Full gate statistics & honest caveats (G17.1 & G17.2)",de:"Vollständige Kriterien & ehrliche Grenzen (G17.1 & G17.2)"},
 gA1a:{en:"G-A1a (G17.1, p = 0.50 full-run H2p ≥ 1 Armour cell in both arms, VMIN 200, Bonferroni m = 9): x1 passed r1−r3 Armour (S = 8, F = 31.37 ≥ 15.58, P_detect = 0.5636), but q090 failed (S = 4, F = 10.38 < 51.62, P_detect = 0.0000).",de:"G-A1a (G17.1, p = 0,50 voller H2p-Test ≥ 1 Panzer-Zelle in beiden Armen, VMIN 200, Bonferroni m = 9): x1 bestand r1−r3 Panzer (S = 8, F = 31,37 ≥ 15,58, Erkennungsrate = 0,5636), q090 scheiterte (S = 4, F = 10,38 < 51,62, Erkennungsrate = 0,0000)."},
 gA1b:{en:"G-A1b (G17.1 detection curve S_80 ≤ S_r at p = 0.80): S_80 undefined in both arms (90% CI unbounded; p = 0.80–0.95 had P_detect = 0.0000).",de:"G-A1b (G17.1 Erkennungskurve S_80 ≤ S_r bei p = 0,80): S_80 in beiden Armen nicht bestimmbar (90%-Intervall unbeschränkt; p = 0,80–0,95 hatten Erkennungsrate = 0,0000)."},
 gA2a:{en:"G-A2a (G17.2 confirmatory retest on fresh q090 runs at p = 0.50, VMIN 100, m = 1, α = 0.05, SMIN 10): S = 12/24 testable, F = 28.629 ≥ Fcrit = 4.844, F > F_M0 = 1.054, mean r1−r3 = +0.4515 (sd = 0.2923; r1 = 0.4626, r3 = 0.0111).",de:"G-A2a (G17.2 bestätigender Nachtest auf frischen q090-Läufen bei p = 0,50, VMIN 100, m = 1, α = 0,05, SMIN 10): S = 12/24 auswertbar, F = 28,629 ≥ Fkrit = 4,844, F > F_M0 = 1,054, Mittel r1−r3 = +0,4515 (Standardabweichung = 0,2923; r1 = 0,4626, r3 = 0,0111)."},
 gX1Ref:{en:"G17.2 x1 reference (n = 12, descriptive only, not gated): S = 8/12 testable, F = 36.882, Fcrit = 5.591, F_M0 = 0.147, mean r1−r3 = +0.6629 (sd = 0.3087). Would be INCONCLUSIVE under SMIN 10 (S = 8 < 10); reported without re-scoring.",de:"G17.2 x1-Referenz (n = 12, rein beschreibend, nicht gewertet): S = 8/12 auswertbar, F = 36,882, Fkrit = 5,591, F_M0 = 0,147, Mittel r1−r3 = +0,6629 (Standardabweichung = 0,3087). Wäre unter SMIN 10 nicht eindeutig (S = 8 < 10); unverändert berichtet."},
 caveat:{en:"Caveats: VMIN 100 & m = 1 were chosen after seeing G17.1 (hence fresh runs in G17.2; G17.1 stays FAIL). Half of G17.2 q090 runs were unusable (8 untestable, 4 excluded before day 700), margin to SMIN 10 was small (S = 12), and weak doses p = 0.80–0.95 are not rescued.",de:"Grenzen: VMIN 100 und m = 1 wurden nach Sicht von G17.1 gewählt (darum frische Läufe in G17.2; G17.1 bleibt nicht bestanden). Die Hälfte der q090-Läufe in G17.2 war nicht nutzbar (8 nicht auswertbar, 4 vor Tag 700 ausgeschlossen), der Abstand zu SMIN 10 war klein (S = 12) und schwache Dosen p = 0,80–0,95 werden dadurch nicht gerettet."},
 ctlH:{en:"Controls",de:"Steuerung"},
 labMode:{en:"Experiment",de:"Experiment"},
 labArm:{en:"Corridor",de:"Korridor"},
 labDose:{en:"Sieve strength",de:"Siebstärke"},
 labSlider:{en:"Discrete sieve strength step",de:"Diskrete Stufe der Siebstärke"},
 mode1:{en:"G17.1 Ladder (4 doses, VMIN 200)",de:"G17.1 Leiter (4 Dosen, VMIN 200)"},
 mode2:{en:"G17.2 Retest (p = 0.50, VMIN 100)",de:"G17.2 Nachtest (p = 0,50, VMIN 100)"},
 armX1:{en:"x1 (Open corridor)",de:"x1 (Offener Korridor)"},
 armQ:{en:"q090 (Throttled corridor)",de:"q090 (Gedrosselter Korridor)"},
 dose95:{en:"p = 0.95 (weakest)",de:"p = 0,95 (schwach)"},
 dose90:{en:"p = 0.90",de:"p = 0,90"},
 dose80:{en:"p = 0.80",de:"p = 0,80"},
 dose50:{en:"p = 0.50 (strongest)",de:"p = 0,50 (stark)"},
 doseLocked:{en:"Locked to p = 0.50 (only dose tested in G17.2)",de:"Fest auf p = 0,50 (einzige Dosis in G17.2)"},
 mapH:{en:"Armour Region Heatmap (d700–1000)",de:"Panzer-Karte der drei Gebiete (Tage 700–1000)"},
 mapSubMean:{en:"Mean Armour across testable runs in the active cell. Corridor width reflects migration (x1 open vs q090 throttled).",de:"Mittlerer Panzer über auswertbare Läufe der aktiven Zelle. Die Korridorbreite zeigt die Wanderung (x1 offen vs. q090 gedrosselt)."},
 mapSubRun:{en:"Individual run Armour means (d700–1000) and minimum 10-day rolling prey count (rm10 min).",de:"Mittlerer Panzer eines einzelnen Laufs (Tage 700–1000) und tiefster 10-Tage-Beutebestand (rm10 min)."},
 backToMean:{en:"← Cell mean",de:"← Zell-Mittel"},
 r1Name:{en:"r1 Mountain",de:"r1 Gebirge"},
 r2Name:{en:"r2 Transition",de:"r2 Übergang"},
 r3Name:{en:"r3 Floodplain",de:"r3 Aue"},
 r1Role:{en:"favours high Armour",de:"begünstigt hohen Panzer"},
 r2Role:{en:"mixing zone",de:"Mischzone"},
 r3Role:{en:"favours low Armour",de:"begünstigt tiefen Panzer"},
 passLab:{en:"Pass",de:"Pass"},
 fordLab:{en:"Ford",de:"Furt"},
 gapLab:{en:"r1 − r3 gap",de:"Abstand r1 − r3"},
 viewMean:{en:"Cell mean",de:"Zell-Mittel"},
 viewRun:{en:"Run",de:"Lauf"},
 noData:{en:"no data",de:"keine Daten"},
 crossUnit:{en:"/100 d",de:"/100 T"},
 mapLegRamp:{en:"Armour (0.00 → 1.00)",de:"Panzer (0,00 → 1,00)"},
 mapLegOpen:{en:"Wide corridor: x1 open",de:"Breiter Korridor: x1 offen"},
 mapLegThrot:{en:"Narrow corridor: q090 throttled",de:"Enger Korridor: q090 gedrosselt"},
 curveH:{en:"Measured Selection Pull vs. Response",de:"Gemessener Selektionszug vs. Wirkung"},
 curveSubDiff:{en:"Mean r1 − r3 Armour gap against measured sieve pull S_r/day. Click any point to inspect that real cell.",de:"Mittlerer Panzer-Abstand r1 − r3 gegen gemessenen Siebzug S_r/Tag. Punkt anklicken, um diese echte Zelle zu öffnen."},
 curveSubPdet:{en:"G17.1 detection rate P_detect (220 subsets of 9 runs, VMIN 200) against S_r/day. Click any point to jump to that cell.",de:"G17.1 Erkennungsrate (220 Teilmengen zu 9 Läufen, VMIN 200) gegen S_r/Tag. Punkt anklicken, um die Zelle zu öffnen."},
 metDiff:{en:"Armour gap (r1−r3)",de:"Abstand (r1−r3)"},
 metPdet:{en:"P_detect (G17.1)",de:"Erkennung (G17.1)"},
 xAxis:{en:"Measured sieve pull S_r / day",de:"Gemessener Siebzug S_r / Tag"},
 yDiff:{en:"Mean Armour r1 − r3",de:"Mittlerer Panzer r1 − r3"},
 yPdet:{en:"P_detect (G17.1)",de:"Erkennungsrate (G17.1)"},
 curveLegX1:{en:"x1 open (G17.1)",de:"x1 offen (G17.1)"},
 curveLegQ:{en:"q090 throttled (G17.1)",de:"q090 gedrosselt (G17.1)"},
 curveLegG2:{en:"G17.2 retest (p = 0.50, VMIN 100)",de:"G17.2 Nachtest (p = 0,50, VMIN 100)"},
 curveLegNoInterp:{en:"Discrete real cells only — dashed guides are visual, no interpolation.",de:"Nur diskrete echte Zellen – gestrichelte Linien dienen nur der Übersicht, keine Interpolation."},
 pdetNoteG2:{en:"G17.2 uses all testable runs at once (no subset P_detect); shown as reference at y = 0.",de:"G17.2 wertet alle auswertbaren Läufe gemeinsam aus (keine Teilmengen-Rate); als Hinweis bei y = 0 markiert."},
 roH:{en:"Active Cell Statistics",de:"Kennzahlen der aktiven Zelle"},
 thMetric:{en:"Metric",de:"Messgrösse"},
 thValue:{en:"Value",de:"Wert"},
 thRule:{en:"Context / Rule",de:"Kontext / Regel"},
 mCell:{en:"Cell",de:"Zelle"},
 mTestable:{en:"Testable runs (S / n)",de:"Auswertbare Läufe (S / n)"},
 mMeans:{en:"Region Armour means (r1 / r2 / r3)",de:"Gebietsmittel Panzer (r1 / r2 / r3)"},
 mGap:{en:"Mean gap r1 − r3 (sd)",de:"Mittlerer Abstand r1 − r3 (Standardabw.)"},
 mF:{en:"F statistic vs Fcrit",de:"F-Wert vs. Fkrit"},
 mFM0:{en:"Neutral control F_Marker0",de:"Neutraler Vergleich F_Marker0"},
 mSr:{en:"Sieve pull S_r / day",de:"Siebzug S_r / Tag"},
 mSgen:{en:"Generation pull S_gen (T_gen)",de:"Generationszug S_gen (T_gen)"},
 mPdet:{en:"P_detect (220 subsets of 9)",de:"Erkennungsrate (220 Teilmengen zu 9)"},
 mVerdict:{en:"Cell detector status",de:"Detektor-Status der Zelle"},
 stripH:{en:"Individual Runs in Active Cell",de:"Einzelne Läufe der aktiven Zelle"},
 stripSub:{en:"Click any run to project its exact r1, r2, r3 Armour onto the map and inspect viability details.",de:"Einen Lauf anklicken, um seinen exakten Panzer in r1, r2, r3 auf der Karte anzuzeigen und die Bestandsdaten zu prüfen."},
 stTestable:{en:"testable",de:"auswertbar"},
 stUntestable:{en:"untestable",de:"nicht auswertbar"},
 stExcluded:{en:"excluded",de:"ausgeschlossen"},
 stIncomplete:{en:"incomplete",de:"unvollständig"},
 vPass:{en:"PASS",de:"bestanden"},
 vFail:{en:"FAIL",de:"nicht bestanden"},
 vInc:{en:"INCONCLUSIVE (descriptive ref)",de:"nicht eindeutig (beschreibende Referenz)"},
 vNT:{en:"NT (S < 3)",de:"nicht auswertbar (S < 3)"},
 detMeanTitle:{en:"Cell mean view",de:"Ansicht Zell-Mittel"},
 detMeanBody:{en:"Showing the mean across testable runs in this cell. Select any run chip above to inspect a single run's region Armour and viability.",de:"Angezeigt wird das Mittel über die auswertbaren Läufe dieser Zelle. Oben einen Lauf wählen, um Einzelwerte und Bestand zu prüfen."},
 detRunStatus:{en:"Status",de:"Status"},
 detReason:{en:"Viability note",de:"Bestandshinweis"},
 detRm10:{en:"rm10 min (r1 / r2 / r3)",de:"rm10 min (r1 / r2 / r3)"},
 detExt:{en:"Extinction day (r1 / r2 / r3)",de:"Aussterbetag (r1 / r2 / r3)"},
 detLast:{en:"Last logged day",de:"Letzter Protokolltag"},
 detSr:{en:"Run S_r / day",de:"Lauf S_r / Tag"},
 detCross:{en:"Prey crossings (Pass / Ford)",de:"Beute-Wechsel (Pass / Furt)"},
 detArmour:{en:"Armour (r1 / r2 / r3)",de:"Panzer (r1 / r2 / r3)"},
 winShort:{en:"d700–1000",de:"Tage 700–1000"},
 dayPref:{en:"d",de:"Tag "},
 dayUnit:{en:" d",de:" T"},
 noneWord:{en:"none",de:"keine"},
 rsn_ok:{en:"Both r1 and r3 stayed ≥ VMIN throughout d700–1000.",de:"Sowohl r1 als auch r3 blieben in Tagen 700–1000 ≥ VMIN."},
 rsn_ext_r1_pre700:{en:"r1 went extinct before day 700.",de:"r1 starb vor Tag 700 aus."},
 rsn_ext_r3_pre700:{en:"r3 went extinct before day 700.",de:"r3 starb vor Tag 700 aus."},
 rsn_ext_both_pre700:{en:"Both r1 and r3 went extinct before day 700.",de:"Sowohl r1 als auch r3 starben vor Tag 700 aus."},
 rsn_ext_r1_win:{en:"r1 went extinct inside window d700–1000.",de:"r1 starb im Fenster Tage 700–1000 aus."},
 rsn_ext_r3_win:{en:"r3 went extinct inside window d700–1000.",de:"r3 starb im Fenster Tage 700–1000 aus."},
 rsn_ext_both_win:{en:"Both r1 and r3 went extinct inside window d700–1000.",de:"Sowohl r1 als auch r3 starben im Fenster Tage 700–1000 aus."},
 rsn_thin_r1:{en:"r1 dipped below VMIN during d700–1000.",de:"r1 fiel in Tagen 700–1000 unter VMIN."},
 rsn_thin_r3:{en:"r3 dipped below VMIN during d700–1000.",de:"r3 fiel in Tagen 700–1000 unter VMIN."},
 rsn_thin_both:{en:"Both r1 and r3 dipped below VMIN during d700–1000.",de:"Sowohl r1 als auch r3 fielen in Tagen 700–1000 unter VMIN."},
 rsn_no_trait:{en:"Missing trait sample (n < 20 in window).",de:"Fehlende Merkmalsprobe (n < 20 im Fenster)."},
 rsn_incomplete:{en:"Run did not complete cleanly.",de:"Lauf wurde nicht vollständig abgeschlossen."},
 ruleVmin200:{en:"VMIN 200, Bonferroni over testable cells",de:"VMIN 200, Bonferroni über auswertbare Zellen"},
 ruleVmin100Q:{en:"VMIN 100, m = 1, α = 0.05, SMIN 10 (gated)",de:"VMIN 100, m = 1, α = 0,05, SMIN 10 (gewertet)"},
 ruleVmin100X:{en:"VMIN 100, m = 1, descriptive reference only",de:"VMIN 100, m = 1, rein beschreibende Referenz"},
 ruleNoG172:{en:"Only defined for G17.1 (220 subsets of 9)",de:"Nur für G17.1 definiert (220 Teilmengen zu 9)"},
 ruleNeedFM:{en:"Must satisfy F ≥ Fcrit and F > F_M0",de:"Muss F ≥ Fkrit und F > F_M0 erfüllen"},
 ruleSr1:{en:"Mean newborn sieve pull over runs with data",de:"Mittlerer Jungtier-Siebzug über Läufe mit Daten"},
 ruleSr2:{en:"Mean on testable runs (all runs in parentheses)",de:"Mittel auf auswertbaren Läufen (alle in Klammern)"},
 foot:{en:"Data: 132 real simulation runs (96 in runs/w17/g17_1 + 36 in runs/w17/g17_2), preregistered window days 700–1000. Discrete real cells only; no interpolation.",de:"Daten: 132 echte Simulationsläufe (96 in runs/w17/g17_1 + 36 in runs/w17/g17_2), vorab festgelegtes Fenster Tage 700–1000. Nur diskrete echte Zellen; keine Interpolation."},
 loadErr:{en:"Could not load ./data/selektion.json.",de:"./data/selektion.json konnte nicht geladen werden."}
};

var DATA=null;
var ST={lang:"en",mode:"g17_1",arm:"x1",dose:"p050",runSeed:null,metric:"diff"};

function $(id){return document.getElementById(id);}
function isDE(){return ST.lang==="de-CH";}
function t(k){var e=S[k];return e?(isDE()?e.de:e.en):k;}
function fmt(x,d){
 if(x==null||isNaN(x))return "–";
 var s=Number(x).toFixed(d==null?2:d);
 return isDE()?s.replace(".",","):s;
}
function sfmt(x,d){
 if(x==null||isNaN(x))return "–";
 return (x>=0?"+":"")+fmt(x,d);
}
function el(tag,cls,txt){
 var n=document.createElement(tag);
 if(cls)n.className=cls;
 if(txt!=null)n.textContent=txt;
 return n;
}
function svg(tag,attrs,txt){
 var n=document.createElementNS("http://www.w3.org/2000/svg",tag);
 if(attrs)for(var k in attrs)n.setAttribute(k,String(attrs[k]));
 if(txt!=null)n.textContent=txt;
 return n;
}

// Perceptual Armour color ramp 0..1
var RAMP=[[0,[243,239,228]],[0.3,[216,195,122]],[0.65,[115,163,104]],[1,[42,102,58]]];
function rampColor(v){
 if(v==null||isNaN(v))return null;
 var x=Math.max(0,Math.min(1,v));
 for(var i=0;i<RAMP.length-1;i++){
  var a=RAMP[i],b=RAMP[i+1];
  if(x>=a[0]&&x<=b[0]){
   var f=(x-a[0])/(b[0]-a[0]);
   return [0,1,2].map(function(k){return Math.round(a[1][k]+(b[1][k]-a[1][k])*f);});
  }
 }
 return RAMP[RAMP.length-1][1];
}
function rgb(c){return c?"rgb("+c[0]+","+c[1]+","+c[2]+")":"var(--soft)";}
function ink(c){
 if(!c)return "var(--fg)";
 var L=(0.2126*c[0]+0.7152*c[1]+0.0722*c[2])/255;
 return L>0.56?"#1a1a18":"#ffffff";
}

function cellId(mode,dose,arm){return mode+":"+(mode==="g17_2"?"p050":dose)+":"+arm;}
function activeCell(){return DATA.cells[cellId(ST.mode,ST.dose,ST.arm)];}
function activeRun(cell){
 if(ST.runSeed==null)return null;
 for(var i=0;i<cell.runs.length;i++)if(cell.runs[i].seed===ST.runSeed)return cell.runs[i];
 return null;
}

function verdictText(cell){
 if(cell.mode==="g17_1"){
  if(!cell.pair_testable)return t("vNT");
  return cell.verdict==="PASS"?t("vPass"):t("vFail");
 }
 if(cell.arm==="q090")return cell.verdict==="PASS"?t("vPass"):t("vFail");
 return t("vInc");
}
function verdictClass(cell){
 if(cell.mode==="g17_1"){return cell.verdict==="PASS"?"PASS":"FAIL";}
 return cell.arm==="q090"?(cell.verdict==="PASS"?"PASS":"FAIL"):"INC";
}
function statusLabel(st){
 if(st==="testable")return t("stTestable");
 if(st==="untestable")return t("stUntestable");
 if(st==="excluded")return t("stExcluded");
 return t("stIncomplete");
}

function renderStatic(){
 document.title=t("docTitle");
 root.setAttribute("lang",isDE()?"de-CH":"en");
 root.setAttribute("data-lang",ST.lang);
 $("h-title").textContent=t("title");
 $("h-sub").textContent=t("sub");
 $("lnk-lab").textContent=t("lab"); $("lnk-lab2").textContent=t("lab");
 $("lnk-38").textContent=t("e38"); $("lnk-382").textContent=t("e38");
 $("lnk-39").textContent=t("e39"); $("lnk-392").textContent=t("e39");
 $("banner-h").textContent=t("bannerH");
 $("ctl-h").textContent=t("ctlH");
 $("lab-mode").textContent=t("labMode");
 $("lab-arm").textContent=t("labArm");
 $("lab-dose").textContent=t("labDose");
 $("lab-slider").textContent=t("labSlider");
 $("map-h").textContent=t("mapH");
 $("btn-mean").textContent=t("backToMean");
 $("curve-h").textContent=t("curveH");
 $("ro-h").textContent=t("roH");
 $("strip-h").textContent=t("stripH");
 $("strip-sub").textContent=t("stripSub");
 $("foot").textContent=t("foot");

 var lbs=document.querySelectorAll("#langtoggle button");
 lbs.forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-set")===ST.lang?"true":"false");});
}

function renderBanner(){
 var host=$("banner-body");
 host.textContent="";
 var top=el("div","banner-top");
 top.appendChild(el("span","verdict-badge fail",t("badgeA1")));
 top.appendChild(el("span","verdict-badge",t("badgeA2")));
 host.appendChild(top);
 host.appendChild(el("p","banner-concise",t("bannerConcise")));

 var det=el("details","gate-details");
 det.id="banner-details";
 det.appendChild(el("summary",null,t("bannerDetailsSum")));
 var body=el("div","gate-details-body");
 var list=el("div","gate-list");
 [["FAIL",t("gA1a")],["FAIL",t("gA1b")],["PASS",t("gA2a")],["INC",t("gX1Ref")]].forEach(function(it){
  var row=el("div","gate-row");
  var b=el("b",it[0],it[0]==="PASS"?t("vPass"):(it[0]==="FAIL"?t("vFail"):t("vInc")));
  row.appendChild(b);
  row.appendChild(document.createTextNode(" — "+it[1]));
  list.appendChild(row);
 });
 body.appendChild(list);
 body.appendChild(el("p",null,t("caveat")));
 det.appendChild(body);
 host.appendChild(det);
}

function btnGroup(host,items,isOn,onPick,label,disabledFn){
 host.textContent="";
 host.setAttribute("aria-label",label);
 items.forEach(function(it){
  var b=el("button",null,it[1]);
  b.type="button";
  b.setAttribute("data-val",it[0]);
  b.setAttribute("aria-pressed",isOn(it[0])?"true":"false");
  if(disabledFn&&disabledFn(it[0]))b.disabled=true;
  b.addEventListener("click",function(){if(!b.disabled)onPick(it[0]);});
  host.appendChild(b);
 });
}

function renderControls(){
 btnGroup($("c-mode"),[["g17_1",t("mode1")],["g17_2",t("mode2")]],
  function(v){return v===ST.mode;},
  function(v){
   ST.mode=v;
   if(v==="g17_2")ST.dose="p050";
   ST.runSeed=null;
   renderAll();
  },t("labMode"));

 btnGroup($("c-arm"),[["x1",t("armX1")],["q090",t("armQ")]],
  function(v){return v===ST.arm;},
  function(v){ST.arm=v;ST.runSeed=null;renderAll();},t("labArm"));

 var isG2=ST.mode==="g17_2";
 var doseItems=[["p095",t("dose95")],["p090",t("dose90")],["p080",t("dose80")],["p050",t("dose50")]];
 btnGroup($("c-dose"),doseItems,
  function(v){return (isG2?"p050":ST.dose)===v;},
  function(v){ST.dose=v;ST.runSeed=null;renderAll();},
  t("labDose"),
  function(v){return isG2&&v!=="p050";});

 var rng=$("c-dose-range");
 var idx=DOSES.indexOf(isG2?"p050":ST.dose);
 rng.value=String(idx>=0?idx:3);
 rng.disabled=isG2;
 rng.setAttribute("aria-label",t("labSlider"));
 var lk=$("dose-lock");
 lk.hidden=!isG2;
 lk.textContent=t("doseLocked");

 btnGroup($("c-metric"),[["diff",t("metDiff")],["pdet",t("metPdet")]],
  function(v){return v===ST.metric;},
  function(v){ST.metric=v;renderCurve();},t("curveH"));
}

function renderMap(cell,run){
 var host=$("map");
 host.textContent="";
 var isRun=run!=null;
 $("map-sub").textContent=isRun?t("mapSubRun"):t("mapSubMean");
 $("btn-mean").hidden=!isRun;

 var r1=isRun?run.r1:cell.mean_r1;
 var r2=isRun?run.r2:cell.mean_r2;
 var r3=isRun?run.r3:cell.mean_r3;
 var diff=isRun?run.diff:cell.mean_diff;
 var passR=isRun?run.prey_pass:cell.prey_pass_mean;
 var fordR=isRun?run.prey_ford:cell.prey_ford_mean;
 var open=cell.arm==="x1";

 var W=560, H=255;
 var s=svg("svg",{id:"map-svg",class:"viz",viewBox:"0 0 "+W+" "+H,role:"img",
  "aria-label":t("mapH"),
  "data-mode":cell.mode,"data-arm":cell.arm,"data-dose":cell.dose,
  "data-run":isRun?String(run.seed):"mean",
  "data-r1":r1==null?"":r1,"data-r2":r2==null?"":r2,"data-r3":r3==null?"":r3,"data-diff":diff==null?"":diff});

 // Top header bar inside SVG: view label + r1-r3 gap badge + verdict
 var headTxt=(isRun?(t("viewRun")+" s"+run.seed+" ("+statusLabel(run.status)+")"):(t("viewMean")+" (S = "+cell.S+"/"+cell.n+")"))
  +" · "+(cell.mode==="g17_1"?"G17.1":"G17.2")+" · "+cell.arm+" · p = "+fmt(cell.p,2);
 s.appendChild(svg("text",{x:12,y:20,"font-size":12.5,"font-weight":600},headTxt));

 // Gap badge on top right
 var gapStr=t("gapLab")+": "+sfmt(diff,4);
 s.appendChild(svg("rect",{x:388,y:6,width:160,height:24,rx:6,fill:"var(--soft)",stroke:"var(--line)","stroke-width":1}));
 s.appendChild(svg("text",{x:468,y:22,"text-anchor":"middle","font-size":12,"font-weight":700},gapStr));

 // Corridors (drawn behind regions)
 var cy=130, ch=open?38:10;
 var corrFill=open?"var(--soft)":"var(--wall)";
 var corrStroke=open?"var(--r2)":"var(--warn)";
 // Pass (r1-r2)
 s.appendChild(svg("rect",{x:152,y:cy-ch/2,width:56,height:ch,fill:corrFill,stroke:corrStroke,"stroke-width":open?1.5:1.5,"stroke-dasharray":open?"none":"4,2"}));
 // Ford (r2-r3)
 s.appendChild(svg("rect",{x:352,y:cy-ch/2,width:56,height:ch,fill:corrFill,stroke:corrStroke,"stroke-width":open?1.5:1.5,"stroke-dasharray":open?"none":"4,2"}));

 // Throttle barrier ticks when q090
 if(!open){
  [172,180,188,372,380,388].forEach(function(tx){
   s.appendChild(svg("line",{x1:tx,y1:cy-16,x2:tx,y2:cy+16,stroke:"var(--warn)","stroke-width":1.6,opacity:.7}));
  });
 }else{
  // Open flow arrows
  [[166,194],[366,394]].forEach(function(pr){
   s.appendChild(svg("line",{x1:pr[0],y1:cy-6,x2:pr[1],y2:cy-6,stroke:"var(--r2)","stroke-width":1.5}));
   s.appendChild(svg("line",{x1:pr[0],y1:cy+6,x2:pr[1],y2:cy+6,stroke:"var(--r2)","stroke-width":1.5}));
  });
 }

 // Corridor labels above & below
 s.appendChild(svg("text",{x:180,y:cy-26,"text-anchor":"middle","font-size":11,class:"mut"},t("passLab")));
 s.appendChild(svg("text",{x:380,y:cy-26,"text-anchor":"middle","font-size":11,class:"mut"},t("fordLab")));
 s.appendChild(svg("text",{x:180,y:cy+34,"text-anchor":"middle","font-size":10.5,class:"mut"},fmt(passR,1)+t("crossUnit")));
 s.appendChild(svg("text",{x:380,y:cy+34,"text-anchor":"middle","font-size":10.5,class:"mut"},fmt(fordR,1)+t("crossUnit")));

 // 3 regions
 var regs=[
  {x:12,w:140,val:r1,name:t("r1Name"),role:t("r1Role"),rm:isRun?run.rm10min[0]:null},
  {x:212,w:140,val:r2,name:t("r2Name"),role:t("r2Role"),rm:isRun?run.rm10min[1]:null},
  {x:412,w:136,val:r3,name:t("r3Name"),role:t("r3Role"),rm:isRun?run.rm10min[2]:null}
 ];
 regs.forEach(function(rg){
  var c=rampColor(rg.val);
  var txInk=ink(c);
  var cx=rg.x+rg.w/2;
  s.appendChild(svg("rect",{x:rg.x,y:48,width:rg.w,height:164,rx:12,fill:rgb(c),stroke:"var(--line)","stroke-width":1.5}));
  s.appendChild(svg("text",{x:cx,y:73,"text-anchor":"middle","font-size":13,"font-weight":700,fill:txInk},rg.name));
  s.appendChild(svg("text",{x:cx,y:90,"text-anchor":"middle","font-size":10.5,fill:txInk,opacity:.85},rg.role));
  s.appendChild(svg("text",{x:cx,y:140,"text-anchor":"middle","font-size":28,"font-weight":700,fill:txInk},rg.val==null?"–":fmt(rg.val,3)));
  var subLine=isRun?("rm10 min: "+(rg.rm==null?"–":rg.rm)):(rg.val==null?t("noData"):"Armour");
  if(!isRun&&rg.val!=null)subLine=isDE()?"Panzer (Mittel)":"Armour (mean)";
  s.appendChild(svg("text",{x:cx,y:165,"text-anchor":"middle","font-size":11,fill:txInk,opacity:.88},subLine));
  if(isRun&&rg.rm!=null&&rg.rm<cell.vmin&&rg.name!==t("r2Name")){
   s.appendChild(svg("text",{x:cx,y:186,"text-anchor":"middle","font-size":10.5,"font-weight":600,fill:txInk},"< VMIN "+cell.vmin));
  }
 });

 // Bottom footer note inside SVG
 var vc=verdictClass(cell);
 var vCol=vc==="PASS"?"var(--acc)":(vc==="FAIL"?"var(--fail)":"var(--wait)");
 var footLine=t("mVerdict")+": "+verdictText(cell)+" · F = "+fmt(cell.F,2)+(cell.Fcrit!=null?" (Fcrit "+fmt(cell.Fcrit,2)+")":"")+" · S_r = "+sfmt(cell.S_r_day,4);
 if(isDE())footLine=footLine.replace("Fcrit","Fkrit");
 s.appendChild(svg("text",{x:12,y:240,"font-size":11.5,"font-weight":600,fill:vCol},footLine));

 host.appendChild(s);

 // Legend
 var leg=$("map-legend");
 leg.textContent="";
 var rmSpan=el("span","ramp");
 var grad="linear-gradient(90deg,"+RAMP.map(function(p){return rgb(p[1])+" "+Math.round(p[0]*100)+"%";}).join(",")+")";
 var bar=el("i"); bar.style.background=grad;
 rmSpan.appendChild(document.createTextNode(fmt(0,2)));
 rmSpan.appendChild(bar);
 rmSpan.appendChild(document.createTextNode(fmt(1,2)+" "+t("mapLegRamp")));
 leg.appendChild(rmSpan);

 var s1=el("span"); var sw1=el("i","sw"); sw1.style.background="var(--r2)"; s1.appendChild(sw1); s1.appendChild(document.createTextNode(t("mapLegOpen"))); leg.appendChild(s1);
 var s2=el("span"); var sw2=el("i","sw"); sw2.style.background="var(--warn)"; s2.appendChild(sw2); s2.appendChild(document.createTextNode(t("mapLegThrot"))); leg.appendChild(s2);
}

function renderCurve(){
 var host=$("curve");
 host.textContent="";
 var isPdet=ST.metric==="pdet";
 $("curve-sub").textContent=isPdet?t("curveSubPdet"):t("curveSubDiff");

 var W=540, H=255, L=54, R=20, T=18, B=42;
 var pw=W-L-R, ph=H-T-B;
 var activeId=cellId(ST.mode,ST.dose,ST.arm);

 var s=svg("svg",{id:"curve-svg",class:"viz",viewBox:"0 0 "+W+" "+H,role:"img",
  "aria-label":t("curveH"),"data-metric":ST.metric,"data-active":activeId});

 // Collect points
 var pts=[];
 Object.keys(DATA.cells).forEach(function(cid){
  var c=DATA.cells[cid];
  var xv=c.S_r_day;
  var yv=isPdet?(c.P_detect!=null?c.P_detect:0):c.mean_diff;
  if(xv!=null&&yv!=null)pts.push({id:cid,c:c,x:xv,y:yv,isG2:c.mode==="g17_2"});
 });

 var xMin=0, xMax=0.13;
 var yMin=isPdet?0:-0.25, yMax=isPdet?1.0:0.80;
 var sx=function(v){return L+((v-xMin)/(xMax-xMin))*pw;};
 var sy=function(v){return T+(1-(v-yMin)/(yMax-yMin))*ph;};

 // Gridlines
 var yTicks=isPdet?[0,0.25,0.5,0.75,1.0]:[-0.2,0,0.2,0.4,0.6,0.8];
 yTicks.forEach(function(yv){
  var y=sy(yv);
  s.appendChild(svg("line",{x1:L,y1:y,x2:W-R,y2:y,stroke:"var(--line)","stroke-width":yv===0?1.4:0.8,"stroke-dasharray":yv===0?"none":"2,3"}));
  s.appendChild(svg("text",{x:L-7,y:y+4,"text-anchor":"end","font-size":10.5,class:"mut"},fmt(yv,isPdet?2:1)));
 });
 [0,0.03,0.06,0.09,0.12].forEach(function(xv){
  var x=sx(xv);
  s.appendChild(svg("line",{x1:x,y1:T,x2:x,y2:H-B,stroke:"var(--line)","stroke-width":0.7,"stroke-dasharray":"2,3"}));
  s.appendChild(svg("text",{x:xv===0?x+3:x,y:H-B+15,"text-anchor":xv===0?"start":"middle","font-size":10.5,class:"mut"},fmt(xv,2)));
 });

 // Axes labels
 s.appendChild(svg("text",{x:L+pw/2,y:H-6,"text-anchor":"middle","font-size":11.5,class:"mut"},t("xAxis")));
 var yl=svg("text",{x:14,y:T+ph/2,"text-anchor":"middle","font-size":11.5,class:"mut",transform:"rotate(-90 14 "+(T+ph/2)+")"},isPdet?t("yPdet"):t("yDiff"));
 s.appendChild(yl);

 // Dashed visual guides for G17.1 per arm (sorted by S_r)
 ARMS.forEach(function(arm){
  var ap=pts.filter(function(p){return !p.isG2&&p.c.arm===arm;}).sort(function(a,b){return a.x-b.x;});
  var dStr=ap.map(function(p,i){return (i?"L":"M")+sx(p.x).toFixed(1)+","+sy(p.y).toFixed(1);}).join(" ");
  s.appendChild(svg("path",{d:dStr,fill:"none",stroke:arm==="x1"?"var(--r2)":"var(--r3)","stroke-width":1.8,"stroke-dasharray":"5,4",opacity:.75}));
 });

 // Points (interactive!)
 pts.forEach(function(p){
  var cx=sx(p.x), cy=sy(p.y);
  var col=p.c.arm==="x1"?"var(--r2)":"var(--r3)";
  var active=p.id===activeId;
  var lbl=(p.isG2?"G17.2 ":"G17.1 ")+p.c.arm+" p = "+fmt(p.c.p,2)+", S_r = "+fmt(p.x,4)+", "+(isPdet?(t("metPdet")+" = "+fmt(p.y,2)):("r1−r3 = "+sfmt(p.y,3)));
  var g=svg("g",{class:"pt-btn","data-cell":p.id,role:"button",tabindex:"0","aria-label":lbl});
  if(active){
   g.appendChild(svg("circle",{cx:cx,cy:cy,r:13,fill:"none",stroke:"var(--fg)","stroke-width":2.2}));
  }
  // Invisible larger hit target
  g.appendChild(svg("circle",{class:"pt-hit",cx:cx,cy:cy,r:16,fill:"transparent"}));
  if(p.isG2){
   // Diamond marker for G17.2
   var r=7.5;
   var d="M"+cx+","+(cy-r)+" L"+(cx+r)+","+cy+" L"+cx+","+(cy+r)+" L"+(cx-r)+","+cy+" Z";
   g.appendChild(svg("path",{d:d,fill:col,stroke:"var(--card)","stroke-width":1.8}));
   var lx, ly;
   if(isPdet){
    lx=p.c.arm==="x1"?cx-6:cx+10;
    ly=p.c.arm==="x1"?cy-30:cy-15;
   }else{
    lx=p.c.arm==="x1"?cx+4:cx+8;
    ly=p.c.arm==="x1"?cy-16:cy+30;
   }
   g.appendChild(svg("text",{x:lx,y:ly,"text-anchor":"middle","font-size":10,"font-weight":700,fill:col,class:"pt-lbl"},"G17.2 "+p.c.arm));
  }else{
   g.appendChild(svg("circle",{cx:cx,cy:cy,r:6,fill:col,stroke:"var(--card)","stroke-width":1.6}));
   var dx=0, dy=-16, anc="middle";
   if(isPdet){
    if(p.c.dose==="p095"&&p.c.arm==="q090"){dx=-4;dy=-15;}
    else if(p.c.dose==="p095"&&p.c.arm==="x1"){dx=6;dy=-28;}
    else if(p.c.dose==="p090"&&p.c.arm==="q090"){dx=-4;dy=-15;}
    else if(p.c.dose==="p090"&&p.c.arm==="x1"){dx=8;dy=-28;}
    else if(p.c.dose==="p080"&&p.c.arm==="x1"){dx=-8;dy=-28;}
    else if(p.c.dose==="p080"&&p.c.arm==="q090"){dx=8;dy=-15;}
    else if(p.c.dose==="p050"&&p.c.arm==="x1"){dx=-17;dy=4;anc="end";}
    else if(p.c.dose==="p050"&&p.c.arm==="q090"){dx=0;dy=-16;}
   }else{
    if(p.c.dose==="p095"&&p.c.arm==="q090"){dx=-10;dy=-15;}
    else if(p.c.dose==="p095"&&p.c.arm==="x1"){dx=-12;dy=19;}
    else if(p.c.dose==="p090"&&p.c.arm==="q090"){dx=0;dy=-16;}
    else if(p.c.dose==="p090"&&p.c.arm==="x1"){dx=0;dy=-17;}
    else if(p.c.dose==="p080"&&p.c.arm==="x1"){dx=14;dy=18;}
    else if(p.c.dose==="p080"&&p.c.arm==="q090"){dx=-10;dy=-16;}
    else if(p.c.dose==="p050"&&p.c.arm==="x1"){dx=-17;dy=4;anc="end";}
    else if(p.c.dose==="p050"&&p.c.arm==="q090"){dx=0;dy=-16;}
   }
   g.appendChild(svg("text",{x:cx+dx,y:cy+dy,"text-anchor":anc,"font-size":9.5,class:"mut pt-lbl"},fmt(p.c.p,2)));
  }
  var pick=function(){
   ST.mode=p.c.mode; ST.arm=p.c.arm; ST.dose=p.c.dose; ST.runSeed=null;
   renderAll();
  };
  g.addEventListener("click",pick);
  g.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();pick();}});
  s.appendChild(g);
 });

 host.appendChild(s);

 var leg=$("curve-legend");
 leg.textContent="";
 var l1=el("span","ln dash"); l1.style.color="var(--r2)"; l1.appendChild(el("i")); l1.appendChild(document.createTextNode(t("curveLegX1"))); leg.appendChild(l1);
 var l2=el("span","ln dash"); l2.style.color="var(--r3)"; l2.appendChild(el("i")); l2.appendChild(document.createTextNode(t("curveLegQ"))); leg.appendChild(l2);
 var l3=el("span"); var d3=el("i","sw"); d3.style.background="var(--r3)"; d3.style.transform="rotate(45deg) scale(0.8)"; l3.appendChild(d3); l3.appendChild(document.createTextNode(t("curveLegG2"))); leg.appendChild(l3);
 leg.appendChild(el("span",null,t("curveLegNoInterp")));
 if(isPdet)leg.appendChild(el("span",null,t("pdetNoteG2")));
}

function renderReadout(cell){
 var tbl=$("readout");
 tbl.textContent="";
 var thead=el("thead"), thr=el("tr");
 [t("thMetric"),t("thValue"),t("thRule")].forEach(function(h){thr.appendChild(el("th",null,h));});
 thead.appendChild(thr); tbl.appendChild(thead);

 var tb=el("tbody");
 var ruleMode=cell.mode==="g17_1"?t("ruleVmin200"):(cell.arm==="q090"?t("ruleVmin100Q"):t("ruleVmin100X"));
 var rows=[
  [t("mCell"), (cell.mode==="g17_1"?"G17.1":"G17.2")+" · "+cell.arm+" · p = "+fmt(cell.p,2), ruleMode],
  [t("mTestable"), cell.S+" / "+cell.n+" ("+t("stUntestable")+": "+cell.counts.untestable+(cell.counts.excluded?", "+t("stExcluded")+": "+cell.counts.excluded:"")+")", "VMIN = "+cell.vmin],
  [t("mMeans"), fmt(cell.mean_r1,4)+" / "+fmt(cell.mean_r2,4)+" / "+fmt(cell.mean_r3,4), t("winShort")],
  [t("mGap"), sfmt(cell.mean_diff,4)+(cell.sd_diff!=null?" (± "+fmt(cell.sd_diff,4)+")":""), "r1 − r3"],
  [t("mF"), cell.F!=null?(fmt(cell.F,3)+" / "+fmt(cell.Fcrit,3)):t("vNT"), t("ruleNeedFM")],
  [t("mFM0"), cell.F_M0!=null?fmt(cell.F_M0,3):"–", "Marker0"],
  [t("mSr"), cell.mode==="g17_2"?(sfmt(cell.S_r_day,5)+" ("+sfmt(cell.S_r_day_all,5)+")"):sfmt(cell.S_r_day,5), cell.mode==="g17_2"?t("ruleSr2"):t("ruleSr1")],
  [t("mSgen"), cell.S_gen!=null?(sfmt(cell.S_gen,5)+" ("+fmt(cell.T_gen,3)+t("dayUnit")+")"):"–", "S_r × T_gen"],
  [t("mPdet"), cell.P_detect!=null?fmt(cell.P_detect,4):"–", cell.mode==="g17_1"?"K = 9 / 12":t("ruleNoG172")],
  [t("mVerdict"), verdictText(cell), cell.h2p_passing_cells&&cell.h2p_passing_cells.length?cell.h2p_passing_cells.map(function(x){return isDE()?x.replace(/\bArmour\b/g,"Panzer"):x;}).join(", "):"–"]
 ];
 rows.forEach(function(r){
  var tr=el("tr");
  tr.appendChild(el("td",null,r[0]));
  tr.appendChild(el("td",null,r[1]));
  tr.appendChild(el("td",null,r[2]));
  tb.appendChild(tr);
 });
 tbl.appendChild(tb);
}

function renderStrip(cell,run){
 var host=$("run-strip");
 host.textContent="";

 // Cell Mean chip first
 var mBtn=el("button","run-chip st-mean");
 mBtn.type="button";
 mBtn.setAttribute("data-run","mean");
 mBtn.setAttribute("aria-pressed",run==null?"true":"false");
 mBtn.appendChild(el("span","cid",t("viewMean")));
 mBtn.appendChild(el("span","cval",sfmt(cell.mean_diff,2)));
 mBtn.addEventListener("click",function(){ST.runSeed=null;renderAll();});
 host.appendChild(mBtn);

 cell.runs.forEach(function(r){
  var b=el("button","run-chip st-"+r.status);
  b.type="button";
  b.setAttribute("data-run",String(r.seed));
  b.setAttribute("aria-pressed",run&&run.seed===r.seed?"true":"false");
  b.setAttribute("aria-label",t("viewRun")+" s"+r.seed+", "+statusLabel(r.status)+", r1−r3 "+(r.diff==null?t("noData"):sfmt(r.diff,3)));
  b.appendChild(el("span","cid","s"+r.seed));
  b.appendChild(el("span","cval",r.diff==null?"–":sfmt(r.diff,2)));
  b.addEventListener("click",function(){ST.runSeed=r.seed;renderAll();});
  host.appendChild(b);
 });

 var leg=$("strip-legend");
 leg.textContent="";
 [["var(--acc)",t("stTestable")],["var(--wait)",t("stUntestable")],["var(--fail)",t("stExcluded")]].forEach(function(it){
  var sp=el("span");
  var dt=el("i","dot"); dt.style.background=it[0];
  sp.appendChild(dt); sp.appendChild(document.createTextNode(it[1]));
  leg.appendChild(sp);
 });

 // Detail card
 var det=$("run-detail");
 det.textContent="";
 if(!run){
  var hd=el("div","run-detail-head");
  hd.appendChild(el("strong",null,t("detMeanTitle")));
  hd.appendChild(el("span","verdict-badge"+(verdictClass(cell)==="FAIL"?" fail":(verdictClass(cell)==="INC"?" wait":"")),verdictText(cell)));
  det.appendChild(hd);
  det.appendChild(el("div",null,t("detMeanBody")));
  return;
 }
 var rhd=el("div","run-detail-head");
 rhd.appendChild(el("strong",null,t("viewRun")+" s"+run.seed+" ("+cell.arm+", p = "+fmt(cell.p,2)+")"));
 var stCls=run.status==="testable"?"":(run.status==="excluded"?" fail":" wait");
 rhd.appendChild(el("span","verdict-badge"+stCls,statusLabel(run.status)));
 det.appendChild(rhd);

 var grid=el("div","run-detail-grid");
 var addKV=function(k,v){
  var d=el("div");
  d.appendChild(el("span","k",k+":"));
  d.appendChild(document.createTextNode(v));
  grid.appendChild(d);
 };
 addKV(t("detReason"), t("rsn_"+run.reason));
 addKV(t("detArmour"), fmt(run.r1,4)+" / "+fmt(run.r2,4)+" / "+fmt(run.r3,4));
 addKV(t("gapLab"), sfmt(run.diff,4));
 addKV(t("detRm10"), run.rm10min.map(function(v){return v==null?"–":String(v);}).join(" / "));
 var exts=run.ext.map(function(v,i){return v==null?null:("r"+(i+1)+" "+t("dayPref")+v);}).filter(Boolean);
 addKV(t("detExt"), exts.length?exts.join(", "):t("noneWord"));
 addKV(t("detLast"), t("dayPref")+run.last);
 addKV(t("detSr"), sfmt(run.S_r,5));
 addKV(t("detCross"), fmt(run.prey_pass,1)+" / "+fmt(run.prey_ford,1)+t("crossUnit"));
 det.appendChild(grid);
}

function renderAll(){
 if(!DATA)return;
 renderStatic();
 renderBanner();
 renderControls();
 var cell=activeCell();
 var run=activeRun(cell);
 renderMap(cell,run);
 renderCurve();
 renderReadout(cell);
 renderStrip(cell,run);
}

function initLang(){
 var saved=null;
 try{saved=localStorage.getItem(KEY);}catch(e){}
 if(saved==="en"||saved==="de-CH")ST.lang=saved;
 document.querySelectorAll("#langtoggle button").forEach(function(b){
  b.addEventListener("click",function(){
   ST.lang=b.getAttribute("data-set");
   try{localStorage.setItem(KEY,ST.lang);}catch(e){}
   renderAll();
  });
 });
}

function initEvents(){
 $("c-dose-range").addEventListener("input",function(e){
  if(ST.mode==="g17_2")return;
  var i=Number(e.target.value);
  if(i>=0&&i<DOSES.length){ST.dose=DOSES[i];ST.runSeed=null;renderAll();}
 });
 $("btn-mean").addEventListener("click",function(){ST.runSeed=null;renderAll();});
}

initLang();
initEvents();
fetch("data/selektion.json")
 .then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();})
 .then(function(j){DATA=j;renderAll();})
 .catch(function(err){
  renderStatic();
  var st=$("status");
  st.className="hint err";
  st.textContent=t("loadErr")+" ("+err.message+")";
 });
})();
