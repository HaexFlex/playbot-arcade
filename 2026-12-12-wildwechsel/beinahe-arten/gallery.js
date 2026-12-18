// AR-B2 Near-Species / Beinahe-Arten gallery. Reads ./data/near_species.json (built by build_gallery.py from runs/w17/b3).
// All UI text comes from the explicit string table S; language stored in localStorage "playbot-lang" (same key as the lab).
(function(){
"use strict";
var KEY="playbot-lang", root=document.documentElement;
var S={
 title:{en:"Near-Species Gallery",de:"Galerie der Beinahe-Arten"},
 docTitle:{en:"Wild Crossing – Near-Species Gallery",de:"Wildwechsel – Galerie der Beinahe-Arten"},
 sub:{en:"Every persistent T-cluster lineage (lifetime ≥ 500 d) from the 24 runs of batch B3, drawn from its real measured traits.",de:"Jede persistente T-Cluster-Linie (Lebensdauer ≥ 500 d) aus den 24 Läufen des Batches B3, gezeichnet aus ihren echten gemessenen Merkmalen."},
 lab:{en:"← Lab notebook",de:"← Laborjournal"},
 e43:{en:"Entry 43",de:"Eintrag 43"},
 bannerH:{en:"Why «near-species»? B3 did not show speciation.",de:"Warum «Beinahe-Arten»? B3 hat keine Artbildung gezeigt."},
 bannerP1:{en:"Batch B3 (mate choice on the trait T, w = 2.0, versus control M0) failed both preregistered primary gates. The lineages below are real, measured, long-lived clusters in T, but they are not species: they did not pass the speciation test.",de:"Batch B3 (Partnerwahl nach dem Merkmal T, w = 2,0, gegen Kontrolle M0) hat beide vorregistrierten Hauptkriterien verfehlt. Die Linien unten sind echte, gemessene, langlebige Cluster in T, aber keine Arten: Sie haben den Artbildungs-Test nicht bestanden."},
 bannerP2:{en:"Diagnosis (DIAG-B3): inside M_T, evolved choosiness correlates with stronger isolation (r = −0.873) but also with shorter cluster overlap (r = −0.821). M_T_s1381 is the only seed that passed both H1 and H2.",de:"Diagnose (DIAG-B3): Innerhalb von M_T hängt die entwickelte Wählerischkeit mit stärkerer Isolation zusammen (r = −0,873), aber auch mit kürzerer Cluster-Überlappung (r = −0,821). M_T_s1381 ist der einzige Seed, der sowohl H1 als auch H2 bestanden hat."},
 bannerP3:{en:"Portraits are procedural illustrations: body colour, size, markings, crest and aura are mapped from each lineage's measured mean traits. Names are generated deterministically from those traits.",de:"Die Porträts sind prozedurale Illustrationen: Körperfarbe, Grösse, Zeichnung, Kamm und Aura sind aus den gemessenen mittleren Merkmalen jeder Linie abgeleitet. Die Namen werden deterministisch aus diesen Merkmalen erzeugt."},
 gH1:{en:"H1 FAIL",de:"H1 nicht bestanden"},gH2:{en:"H2 FAIL",de:"H2 nicht bestanden"},gH3:{en:"H3 PASS",de:"H3 bestanden"},gH4:{en:"H4 PASS",de:"H4 bestanden"},
 gH1t:{en:"persistent overlap: M_T 8/12 vs M0 5/12, Fisher p = 0.2068",de:"persistente Überlappung: M_T 8/12 vs. M0 5/12, Fisher p = 0,2068"},
 gH2t:{en:"choice-pool isolation: M_T 4/12 vs M0 0/12",de:"Isolation im Wahlpool: M_T 4/12 vs. M0 0/12"},
 gH3t:{en:"assortment p = 0.0002, median R_ch M_T 0.849 vs M0 0.988",de:"Assortativität p = 0,0002, Median R_ch M_T 0,849 vs. M0 0,988"},
 gH4t:{en:"mosaic dT ≥ 0.20: M_T 12/12, M0 12/12",de:"Mosaik dT ≥ 0,20: M_T 12/12, M0 12/12"},
 verdict:{en:"B3 verdict",de:"B3-Urteil"},
 verdictLine:{en:"B3 verdict: FAIL · H1: FAIL | M_T 8/12 (need >= 8) vs M0 baseline 5/12, Fisher one-sided (M_T > M0) p = 0.2068 (<= 0.05) | H2: FAIL | M_T isolated (ratio <= 0.8 & p <= 0.05 on n_cands >= 2) 4/12 (need >= 8) | M0 0/12",de:"B3-Urteil: nicht bestanden · H1: nicht bestanden | M_T 8/12 (nötig >= 8) vs. M0-Basislinie 5/12, einseitiger Fisher-Test (M_T > M0) p = 0,2068 (<= 0,05) | H2: nicht bestanden | M_T isoliert (Verhältnis <= 0,8 und p <= 0,05 bei Kandidatenzahl >= 2) 4/12 (nötig >= 8) | M0 0/12"},
 filters:{en:"Filters",de:"Filter"},
 arm:{en:"Arm",de:"Arm"}, cat:{en:"Category",de:"Kategorie"}, seed:{en:"Seed",de:"Seed"}, sort:{en:"Sort",de:"Sortieren"}, search:{en:"Search",de:"Suche"},
 all:{en:"All",de:"Alle"}, allSeeds:{en:"All seeds",de:"Alle Seeds"},
 c_h1h2_survivor:{en:"H1+H2 survivor",de:"H1+H2-Überlebende"},
 c_h2_isolated:{en:"H2 isolated",de:"H2 isoliert"},
 c_h1_persistent:{en:"H1 persistent",de:"H1 persistent"},
 c_mt_other:{en:"M_T, neither gate",de:"M_T, kein Kriterium"},
 c_control_m0:{en:"Control M0",de:"Kontrolle M0"},
 s_life:{en:"Lifetime (long first)",de:"Lebensdauer (lang zuerst)"},
 s_T:{en:"Mean T (low first)",de:"Mittleres T (tief zuerst)"},
 s_ch:{en:"Choosiness (high first)",de:"Wählerischkeit (hoch zuerst)"},
 s_n:{en:"Mean count n (large first)",de:"Mittlere Anzahl n (gross zuerst)"},
 s_R:{en:"Seed R_ch (low first)",de:"Seed R_ch (tief zuerst)"},
 searchPh:{en:"name, run or id",de:"Name, Lauf oder ID"},
 count:{en:"{k} of {n} near-species shown ({mt} from M_T, {m0} from M0 in total)",de:"{k} von {n} Beinahe-Arten gezeigt (insgesamt {mt} aus M_T, {m0} aus M0)"},
 none:{en:"No near-species matches these filters.",de:"Keine Beinahe-Art passt zu diesen Filtern."},
 loading:{en:"Loading…",de:"Wird geladen…"},
 loadErr:{en:"Could not load data/near_species.json.",de:"data/near_species.json konnte nicht geladen werden."},
 run:{en:"Run",de:"Lauf"}, life:{en:"Lifetime",de:"Lebensdauer"}, days:{en:"d",de:"d"},
 T:{en:"Mean T",de:"Mittleres T"}, ch:{en:"Choosiness",de:"Wählerischkeit"}, n:{en:"Mean n",de:"Mittleres n"},
 region:{en:"Main region",de:"Hauptregion"}, R1:{en:"R1 moor",de:"R1 Moor"}, R2:{en:"R2 ford",de:"R2 Furt"}, R3:{en:"R3 heath",de:"R3 Heide"}, R4:{en:"R4",de:"R4"},
 open:{en:"Open details",de:"Details öffnen"}, close:{en:"Close",de:"Schliessen"},
 traits:{en:"Measured traits (means over all assigned individuals)",de:"Gemessene Merkmale (Mittel über alle zugeordneten Individuen)"},
 hue:{en:"Hue",de:"Farbton"}, sat:{en:"Saturation",de:"Sättigung"}, light:{en:"Lightness",de:"Helligkeit"},
 size:{en:"Size",de:"Grösse"}, display:{en:"Display",de:"Zurschaustellung"}, Tsd:{en:"T spread (sd)",de:"T-Streuung (sd)"},
 occ:{en:"Region occupancy",de:"Regionsbelegung"},
 traj:{en:"Lifetime trajectory",de:"Lebenslauf"},
 trajT:{en:"cluster mean T",de:"Cluster-Mittel T"}, trajN:{en:"assigned individuals n",de:"zugeordnete Individuen n"},
 span:{en:"Day {a} to {b}, {s} snapshots",de:"Tag {a} bis {b}, {s} Schnappschüsse"},
 end:{en:"End",de:"Ende"},
 e_survived_2000:{en:"survived to day 2000",de:"bis Tag 2000 überlebt"},
 e_merged:{en:"merged with another lineage",de:"mit einer anderen Linie verschmolzen"},
 e_vanished:{en:"vanished (no matching cluster)",de:"verschwunden (kein passender Cluster)"},
 seedM:{en:"B3 metrics of this seed",de:"B3-Kennzahlen dieses Seeds"},
 m_h1:{en:"H1 seed gate (≥ 2 lineages overlap ≥ 500 d)",de:"H1-Seed-Kriterium (≥ 2 Linien überlappen ≥ 500 d)"},
 m_h2:{en:"H2 isolated (R_ch ≤ 0.80 and p ≤ 0.05)",de:"H2 isoliert (R_ch ≤ 0,80 und p ≤ 0,05)"},
 m_ov:{en:"Max overlap of two lineages",de:"Max. Überlappung zweier Linien"},
 m_np:{en:"Persistent lineages in run",de:"Persistente Linien im Lauf"},
 m_nl:{en:"All lineages in run",de:"Alle Linien im Lauf"},
 m_R:{en:"Choice-pool ratio R_ch",de:"Wahlpool-Verhältnis R_ch"},
 m_p:{en:"Permutation p (R_ch)",de:"Permutations-p (R_ch)"},
 m_fc:{en:"Fraction of pairings with choice",de:"Anteil Paarungen mit Wahl"},
 m_mos:{en:"Mosaic dT (R3 − R1, last 300 d)",de:"Mosaik-dT (R3 − R1, letzte 300 d)"},
 yes:{en:"yes",de:"ja"}, no:{en:"no",de:"nein"},
 nameOther:{en:"German name",de:"Englischer Name"},
 id:{en:"Lineage id",de:"Linien-ID"},
 foot:{en:"Source: runs/w17/b3 (ana.json and snap18.tsv). Clustering identical to the B3 analysis: 1-D GMM on T per snapshot, Hungarian lineage matching, merge ends both lineages.",de:"Quelle: runs/w17/b3 (ana.json und snap18.tsv). Clustering identisch zur B3-Auswertung: 1-D-GMM auf T pro Schnappschuss, Linien-Zuordnung mit Hungarian-Algorithmus, Verschmelzung beendet beide Linien."},
 portrait:{en:"Portrait of {n}",de:"Porträt von {n}"}
};
var lang="en", DATA=null;
var F={arm:"all",cat:"all",seed:"all",sort:"life",q:""};
var lastFocus=null;

// de-CH: decimal comma (digit.digit -> digit,digit); file names like ana.json or near_species.json are left alone.
function locNum(s){s=String(s);return lang==="de-CH"?s.replace(/(\d)\.(\d)/g,"$1,$2"):s;}
function t(k,vars){var o=S[k];var s=o?(lang==="de-CH"?o.de:o.en):k;if(vars)for(var v in vars)s=s.split("{"+v+"}").join(vars[v]);return locNum(s.replace(/\u00df/g,"ss"));}
function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=String(txt);return e;}
function $(id){return document.getElementById(id);}
function fmt(x,d){if(x==null||!isFinite(x))return "–";return locNum(Number(x).toFixed(d==null?3:d));}
function pct(x){return Math.round(x*100)+"%";}
function nm(L){return lang==="de-CH"?L.name["de-CH"]:L.name.en;}
function altnm(L){return lang==="de-CH"?L.name.en:L.name["de-CH"];}
function runOf(L){for(var i=0;i<DATA.runs.length;i++)if(DATA.runs[i].run===L.run)return DATA.runs[i];return {};}

// ---------- procedural SVG portrait ----------
var NS="http://www.w3.org/2000/svg";
function sv(tag,attrs){var e=document.createElementNS(NS,tag);for(var k in attrs)e.setAttribute(k,attrs[k]);return e;}
function hsl(h,s,l){return "hsl("+Math.round(h*360)+","+Math.round(s*100)+"%,"+Math.round(l*100)+"%)";}
function portrait(L,big){
 var W=240,H=170;
 var s=sv("svg",{viewBox:"0 0 "+W+" "+H,role:"img","class":"portrait"+(big?" big":""),"aria-label":t("portrait",{n:nm(L)})});
 var uid=L.id.replace(/[^A-Za-z0-9]/g,"_");
 // habitat background by dominant region
 var bgc=["","#dfe9d6","#d9e4ef","#ece3cf"][L.dominant_region]||"#e6e6e0";
 var dark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;
 if(dark)bgc=["","#26301f","#1f2833","#312b1f"][L.dominant_region]||"#262626";
 s.appendChild(sv("rect",{x:0,y:0,width:W,height:H,rx:8,fill:bgc}));
 if(L.dominant_region===1){for(var i=0;i<5;i++)s.appendChild(sv("path",{d:"M0 "+(130+i*8)+" Q60 "+(124+i*8)+" 120 "+(130+i*8)+" T240 "+(130+i*8),fill:"none",stroke:"#3b7a57","stroke-opacity":.35,"stroke-width":1.5}));}
 if(L.dominant_region===2){s.appendChild(sv("path",{d:"M0 140 Q60 132 120 140 T240 140 L240 170 L0 170 Z",fill:"#2f6fb0","fill-opacity":.25}));}
 if(L.dominant_region===3){s.appendChild(sv("path",{d:"M0 125 L50 80 L90 115 L140 70 L190 112 L240 90 L240 170 L0 170 Z",fill:"#b0762f","fill-opacity":.22}));}
 var sizeN=Math.max(0,Math.min(1,(L.size_mean-0.2)/(1.0-0.2)));
 var rx=46+34*sizeN, ry=26+22*sizeN;
 var cx=W/2, cy=96;
 var light=0.22+0.56*Math.max(0,Math.min(1,L.light_mean));
 var body=hsl(L.hue_mean,L.sat_mean,light);
 var dark2=hsl(L.hue_mean,Math.min(1,L.sat_mean+.1),Math.max(0.08,light-0.2));
 var lite=hsl(L.hue_mean,L.sat_mean,Math.min(0.95,light+0.22));
 // choosiness aura ring
 var ch=Math.max(0,Math.min(1,L.choosiness_mean));
 if(ch>0.02){s.appendChild(sv("ellipse",{cx:cx,cy:cy,rx:rx+10+14*ch,ry:ry+10+12*ch,fill:"none",stroke:dark?"#e6e6e0":"#333","stroke-opacity":(0.15+0.6*ch).toFixed(2),"stroke-width":(1+3*ch).toFixed(1),"stroke-dasharray":ch>0.5?"none":"4 4"}));}
 // legs
 for(var lx=-1;lx<=1;lx+=2){s.appendChild(sv("rect",{x:cx+lx*rx*0.45-3,y:cy+ry*0.7,width:6,height:22,rx:3,fill:dark2}));s.appendChild(sv("rect",{x:cx+lx*rx*0.8-3,y:cy+ry*0.55,width:6,height:24,rx:3,fill:dark2}));}
 // tail
 s.appendChild(sv("path",{d:"M"+(cx-rx)+" "+cy+" Q"+(cx-rx-22)+" "+(cy-10)+" "+(cx-rx-18)+" "+(cy-26),fill:"none",stroke:dark2,"stroke-width":4,"stroke-linecap":"round"}));
 // display crest
 var dp=Math.max(0,Math.min(1,L.display_mean));
 if(dp>0.03){var pts=[];var nC=3+Math.round(4*dp);for(var c=0;c<nC;c++){var x0=cx-rx*0.5+(rx*1.0)*c/nC,x1=cx-rx*0.5+(rx*1.0)*(c+1)/nC;var hgt=8+30*dp*(0.7+0.3*Math.sin(c*1.7+L.hue_mean*6));pts.push("M"+x0.toFixed(1)+" "+(cy-ry*0.75).toFixed(1)+" L"+((x0+x1)/2).toFixed(1)+" "+(cy-ry*0.75-hgt).toFixed(1)+" L"+x1.toFixed(1)+" "+(cy-ry*0.75).toFixed(1));}s.appendChild(sv("path",{d:pts.join(" ")+" Z",fill:lite,stroke:dark2,"stroke-width":1}));}
 // body + head
 var clip=sv("clipPath",{id:"cl"+uid});clip.appendChild(sv("ellipse",{cx:cx,cy:cy,rx:rx,ry:ry}));
 var defs=sv("defs",{});defs.appendChild(clip);s.appendChild(defs);
 s.appendChild(sv("ellipse",{cx:cx,cy:cy,rx:rx,ry:ry,fill:body,stroke:dark2,"stroke-width":1.5}));
 // T-band markings: low T = horizontal bands, mid = spots, high = vertical stripes; count grows with T
 var g=sv("g",{"clip-path":"url(#cl"+uid+")"});
 var T=L.T_mean, cnt=2+Math.round(5*T);
 if(T<1/3){for(var b=0;b<cnt;b++){var yy=cy-ry+ (2*ry)*(b+0.5)/cnt;g.appendChild(sv("rect",{x:cx-rx,y:yy-2.2,width:2*rx,height:4.4,fill:b%2?lite:dark2,"fill-opacity":.75}));}}
 else if(T<2/3){for(var p=0;p<cnt*2;p++){var px=cx-rx*0.85+ (1.7*rx)*((p*0.618)%1), py=cy-ry*0.8+(1.6*ry)*((p*0.382+0.2)%1);g.appendChild(sv("circle",{cx:px.toFixed(1),cy:py.toFixed(1),r:(3+3*T).toFixed(1),fill:p%2?lite:dark2,"fill-opacity":.8}));}}
 else{for(var v=0;v<cnt;v++){var xx=cx-rx+(2*rx)*(v+0.5)/cnt;g.appendChild(sv("path",{d:"M"+xx.toFixed(1)+" "+(cy-ry)+" Q"+(xx+6).toFixed(1)+" "+cy+" "+xx.toFixed(1)+" "+(cy+ry),fill:"none",stroke:v%2?lite:dark2,"stroke-width":4,"stroke-opacity":.8}));}}
 s.appendChild(g);
 // head
 var hx=cx+rx*0.95, hy=cy-ry*0.55, hr=12+8*sizeN;
 s.appendChild(sv("path",{d:"M"+(cx+rx*0.5)+" "+(cy-ry*0.3)+" Q"+(hx-6)+" "+(hy+10)+" "+hx+" "+hy,fill:"none",stroke:body,"stroke-width":hr*0.9,"stroke-linecap":"round"}));
 s.appendChild(sv("circle",{cx:hx,cy:hy,r:hr,fill:body,stroke:dark2,"stroke-width":1.2}));
 s.appendChild(sv("circle",{cx:hx+hr*0.3,cy:hy-hr*0.2,r:2.6,fill:"#111"}));
 s.appendChild(sv("circle",{cx:hx+hr*0.36,cy:hy-hr*0.26,r:0.9,fill:"#fff"}));
 // region indicator dots
 var fr=L.region_fracs, cols=["#3b7a57","#2f6fb0","#b0762f"];
 for(var r=0;r<3;r++){s.appendChild(sv("circle",{cx:14+r*16,cy:16,r:3+5*fr[r],fill:cols[r],"fill-opacity":r+1===L.dominant_region?1:.45}));}
 return s;
}

// ---------- cards ----------
function occBar(L){var o=el("div","occ");o.setAttribute("aria-hidden","true");
 var vals=[L.region_fracs[0],L.region_fracs[1],L.region_fracs[2],L.region4_frac||0];
 for(var i=0;i<4;i++){var e=el("i","o"+(i+1));e.style.width=(vals[i]*100).toFixed(2)+"%";o.appendChild(e);}return o;}
function badge(L){return el("span","badge c-"+L.category,t("c_"+L.category));}
function card(L){
 var b=el("button","card");b.type="button";b.setAttribute("data-id",L.id);
 b.appendChild(portrait(L,false));
 b.appendChild(el("h3",null,nm(L)));
 b.appendChild(el("p","alt",altnm(L)));
 b.appendChild(el("p","meta",L.run+" · L"+L.lineage_id));
 var bd=el("div","badges");bd.appendChild(badge(L));b.appendChild(bd);
 var dl=el("dl","kv");
 function kv(k,v){dl.appendChild(el("dt",null,k));dl.appendChild(el("dd",null,v));}
 kv(t("life"),L.lifetime_days+" "+t("days")+" ("+L.first_day+"–"+L.last_day+")");
 kv(t("T"),fmt(L.T_mean));kv(t("ch"),fmt(L.choosiness_mean));kv(t("n"),fmt(L.n_mean,0));
 kv(t("region"),t("R"+L.dominant_region)+" "+pct(L.region_fracs[L.dominant_region-1]));
 b.appendChild(dl);b.appendChild(occBar(L));
 b.setAttribute("aria-label",nm(L)+" – "+t("open"));
 b.addEventListener("click",function(){openDetail(L,b);});
 return b;
}
function filtered(){
 var q=F.q.trim().toLowerCase();
 var arr=DATA.lineages.filter(function(L){
  if(F.arm!=="all"&&L.arm!==F.arm)return false;
  if(F.cat!=="all"&&L.category!==F.cat)return false;
  if(F.seed!=="all"&&String(L.seed)!==F.seed)return false;
  if(q){var hay=(L.name.en+" "+L.name["de-CH"]+" "+L.id+" "+L.run).toLowerCase();if(hay.indexOf(q)<0)return false;}
  return true;});
 var R=function(L){var r=runOf(L).choice_ratio;return r==null?9:r;};
 var cmp={life:function(a,b){return b.lifetime_days-a.lifetime_days;},T:function(a,b){return a.T_mean-b.T_mean;},
  ch:function(a,b){return b.choosiness_mean-a.choosiness_mean;},n:function(a,b){return b.n_mean-a.n_mean;},
  R:function(a,b){return R(a)-R(b);}}[F.sort];
 arr.sort(function(a,b){var c=cmp(a,b);return c||(a.id<b.id?-1:1);});
 return arr;
}
function renderGrid(){
 var g=$("grid");g.textContent="";
 var arr=filtered();
 arr.forEach(function(L){g.appendChild(card(L));});
 var c=DATA.counts;
 $("count").textContent=arr.length?t("count",{k:arr.length,n:c.total,mt:c.M_T,m0:c.M0}):t("none");
}
function btnGroup(host,items,key,label){
 host.textContent="";host.setAttribute("aria-label",label);
 items.forEach(function(it){var b=el("button",null,t(it[1]));b.type="button";b.setAttribute("data-val",it[0]);
  b.setAttribute("aria-pressed",F[key]===it[0]?"true":"false");
  b.addEventListener("click",function(){F[key]=it[0];syncControls();renderGrid();});host.appendChild(b);});
}
function syncControls(){
 btnGroup($("f-arm"),[["all","all"],["M_T","armMT"],["M0","armM0"]],"arm",t("arm"));
 btnGroup($("f-cat"),[["all","all"],["h1h2_survivor","c_h1h2_survivor"],["h2_isolated","c_h2_isolated"],["h1_persistent","c_h1_persistent"],["mt_other","c_mt_other"],["control_m0","c_control_m0"]],"cat",t("cat"));
 var ss=$("f-seed");ss.textContent="";var o=el("option",null,t("allSeeds"));o.value="all";ss.appendChild(o);
 var seeds=[];DATA.runs.forEach(function(r){if(seeds.indexOf(r.seed)<0)seeds.push(r.seed);});seeds.sort();
 seeds.forEach(function(s){var op=el("option",null,String(s));op.value=String(s);ss.appendChild(op);});ss.value=F.seed;
 var so=$("f-sort");so.textContent="";[["life","s_life"],["T","s_T"],["ch","s_ch"],["n","s_n"],["R","s_R"]].forEach(function(x){var op=el("option",null,t(x[1]));op.value=x[0];so.appendChild(op);});so.value=F.sort;
 $("f-search").placeholder=t("searchPh");
}
S.armMT={en:"M_T",de:"M_T"};S.armM0={en:"M0",de:"M0"};

function renderStatic(){
 document.title=t("docTitle");
 $("h-title").textContent=t("title");$("h-sub").textContent=t("sub");
 ["lnk-lab","lnk-lab2"].forEach(function(i){$(i).textContent=t("lab");});
 ["lnk-43","lnk-432"].forEach(function(i){$(i).textContent=t("e43");});
 $("langtoggle").setAttribute("aria-label",lang==="de-CH"?"Sprache":"Language");
 Array.prototype.forEach.call(document.querySelectorAll("#langtoggle button"),function(b){b.setAttribute("aria-pressed",b.getAttribute("data-set")===lang?"true":"false");});
 $("banner-h").textContent=t("bannerH");
 var bb=$("banner-body");bb.textContent="";
 bb.appendChild(el("p",null,t("bannerP1")));
 var gs=el("div","gates");
 [["gH1","gH1t","FAIL"],["gH2","gH2t","FAIL"],["gH3","gH3t","PASS"],["gH4","gH4t","PASS"]].forEach(function(x){
  var g=el("span","gate");var b=el("b",x[2],t(x[0]));g.appendChild(b);g.appendChild(document.createTextNode(" · "+t(x[1])));gs.appendChild(g);});
 bb.appendChild(gs);
 if(DATA){if(lang==="de-CH"){bb.appendChild(el("p","ocode verdict-loc",t("verdictLine")));}else{var v=el("p","ocode verdict-raw",t("verdict")+": "+DATA.b3.verdict+" · "+DATA.b3.gates.H1+" | "+DATA.b3.gates.H2);bb.appendChild(v);}}
 bb.appendChild(el("p",null,t("bannerP2")));
 bb.appendChild(el("p","hint",t("bannerP3")));
 $("ctl-h").textContent=t("filters");
 $("lab-arm").textContent=t("arm");$("lab-cat").textContent=t("cat");$("lab-seed").textContent=t("seed");$("lab-sort").textContent=t("sort");$("lab-search").textContent=t("search");
 $("d-close").textContent=t("close");
 $("foot").textContent=t("foot");
}

// ---------- detail ----------
function traitBars(L){
 var box=el("div","tb");
 var rows=[["T",L.T_mean,0,1,3],["Tsd",L.T_sd,0,0.5,3],["hue",L.hue_mean,0,1,3],["sat",L.sat_mean,0,1,3],["light",L.light_mean,0,1,3],
  ["size",L.size_mean,0.2,5,3],["ch",L.choosiness_mean,0,1,3],["display",L.display_mean,0,1,3]];
 rows.forEach(function(r){box.appendChild(el("span",null,t(r[0])));
  var tr=el("span","track");var i=el("i");var f=Math.max(0,Math.min(1,(r[1]-r[2])/(r[3]-r[2])));i.style.width=(f*100).toFixed(1)+"%";
  if(r[0]==="hue")i.style.background=hsl(L.hue_mean,Math.max(.3,L.sat_mean),.5);
  tr.appendChild(i);box.appendChild(tr);box.appendChild(el("span","val",fmt(r[1],r[4])));});
 return box;
}
function chart(L){
 var W=560,H=250,ml=46,mr=50,mt=14,mb=34;
 var s=sv("svg",{viewBox:"0 0 "+W+" "+H,"class":"chart",role:"img",id:"traj-chart"});
 var tr=L.trajectory, days=tr.days;
 var x=function(d){return ml+(W-ml-mr)*d/2000;};
 var yT=function(v){return mt+(H-mt-mb)*(1-v);};
 var nmax=Math.max.apply(null,tr.n)||1;nmax=Math.ceil(nmax/100)*100;
 var yN=function(v){return mt+(H-mt-mb)*(1-v/nmax);};
 for(var k=0;k<=4;k++){var yy=mt+(H-mt-mb)*k/4;s.appendChild(sv("line",{x1:ml,x2:W-mr,y1:yy,y2:yy,stroke:"#888","stroke-opacity":.25}));
  var a=sv("text",{x:ml-6,y:yy+4,"text-anchor":"end"});a.textContent=locNum((1-k/4).toFixed(2));s.appendChild(a);
  var b=sv("text",{x:W-mr+6,y:yy+4});b.textContent=String(Math.round(nmax*(1-k/4)));s.appendChild(b);}
 for(var d=0;d<=2000;d+=500){var tx=sv("text",{x:x(d),y:H-mb+16,"text-anchor":"middle"});tx.textContent=String(d);s.appendChild(tx);}
 // lineage span shading
 s.appendChild(sv("rect",{x:x(L.first_day),y:mt,width:Math.max(1,x(L.last_day)-x(L.first_day)),height:H-mt-mb,fill:"#2f6b3a","fill-opacity":.08}));
 function path(vals,yf){var p="";for(var i=0;i<days.length;i++){if(vals[i]==null)continue;p+=(p?" L":"M")+x(days[i]).toFixed(1)+" "+yf(vals[i]).toFixed(1);}return p;}
 s.appendChild(sv("path",{d:path(tr.n,yN),fill:"none",stroke:"#2f6fb0","stroke-width":2,"stroke-dasharray":"5 3","class":"ser-n"}));
 s.appendChild(sv("path",{d:path(tr.T,yT),fill:"none",stroke:"#2f6b3a","stroke-width":2.4,"class":"ser-T"}));
 for(var i=0;i<days.length;i++){s.appendChild(sv("circle",{cx:x(days[i]),cy:yT(tr.T[i]),r:2.6,fill:"#2f6b3a"}));}
 var ec=L.end_reason==="survived_2000"?"#2f6b3a":(L.end_reason==="merged"?"#a04020":"#8a6d1a");
 s.appendChild(sv("line",{x1:x(L.last_day),x2:x(L.last_day),y1:mt,y2:H-mb,stroke:ec,"stroke-width":1.5,"stroke-dasharray":"2 3"}));
 s.appendChild(sv("line",{x1:ml,x2:W-mr,y1:H-mb,y2:H-mb,stroke:"#888"}));
 return s;
}
function openDetail(L,src){
 lastFocus=src||document.activeElement;
 var body=$("d-body");body.textContent="";
 $("d-title").textContent=nm(L);
 body.appendChild(el("p","alt",t("nameOther")+": "+altnm(L)));
 body.appendChild(portrait(L,true));
 var bd=el("div","badges");bd.appendChild(badge(L));body.appendChild(bd);
 var dl=el("dl","kv");
 function kv(k,v){dl.appendChild(el("dt",null,k));dl.appendChild(el("dd",null,v));}
 kv(t("id"),L.id);kv(t("run"),L.run+" ("+L.arm+")");
 kv(t("life"),L.lifetime_days+" "+t("days")+" · "+t("span",{a:L.first_day,b:L.last_day,s:L.n_snaps}));
 kv(t("end"),t("e_"+L.end_reason));
 body.appendChild(dl);
 body.appendChild(el("h3",null,t("traits")));body.appendChild(traitBars(L));
 body.appendChild(el("h3",null,t("occ")));body.appendChild(occBar(L));
 var ol=el("p","hint",t("R1")+" "+pct(L.region_fracs[0])+" · "+t("R2")+" "+pct(L.region_fracs[1])+" · "+t("R3")+" "+pct(L.region_fracs[2]));body.appendChild(ol);
 body.appendChild(el("h3",null,t("traj")));
 body.appendChild(chart(L));
 var lg=el("div","leg");var a=el("span");var ai=el("i");ai.style.background="#2f6b3a";a.appendChild(ai);a.appendChild(document.createTextNode(t("trajT")+" (0–1)"));lg.appendChild(a);
 var b=el("span");var bi=el("i");bi.style.background="#2f6fb0";b.appendChild(bi);b.appendChild(document.createTextNode(t("trajN")));lg.appendChild(b);
 var c=el("span",null,t("end")+": "+t("e_"+L.end_reason));lg.appendChild(c);body.appendChild(lg);
 body.appendChild(el("h3",null,t("seedM")));
 var R=runOf(L);var tb=el("table","seeds");
 function row(k,v){var tr=el("tr");tr.appendChild(el("th",null,k));tr.appendChild(el("td",null,v));tb.appendChild(tr);}
 row(t("run"),R.run);row(t("m_h1"),R.h1_pass?t("yes"):t("no"));row(t("m_h2"),R.h2_iso?t("yes"):t("no"));
 row(t("m_ov"),R.max_overlap_days+" "+t("days")+" / "+R.max_overlap_snaps+" snapshots".replace("snapshots",lang==="de-CH"?"Schnappschüsse":"snapshots"));
 row(t("m_np"),R.n_persistent);row(t("m_nl"),R.n_lineages);row(t("m_R"),fmt(R.choice_ratio,4));
 row(t("m_p"),R.h2_p==null?"–":locNum(Number(R.h2_p).toExponential(2)));row(t("m_fc"),fmt(R.frac_choice,3));row(t("m_mos"),fmt(R.dT_mosaic,3));
 body.appendChild(tb);
 $("detail").hidden=false;$("backdrop").hidden=false;document.body.classList.add("lock");
 $("detail").setAttribute("data-id",L.id);
 $("d-close").focus();
}
function closeDetail(){
 if($("detail").hidden)return;
 $("detail").hidden=true;$("backdrop").hidden=true;document.body.classList.remove("lock");
 $("detail").removeAttribute("data-id");
 if(lastFocus&&lastFocus.focus)lastFocus.focus();
}
function setLang(l){
 if(l!=="en"&&l!=="de-CH")l="en";lang=l;root.setAttribute("data-lang",l);root.lang=l;
 try{localStorage.setItem(KEY,l);}catch(e){}
 renderStatic();
 if(DATA){var openId=$("detail").getAttribute("data-id");syncControls();renderGrid();
  if(openId){var L=DATA.lineages.filter(function(x){return x.id===openId;})[0];if(L)openDetail(L,lastFocus);}}
}

Array.prototype.forEach.call(document.querySelectorAll("#langtoggle button"),function(b){b.addEventListener("click",function(){setLang(b.getAttribute("data-set"));});});
$("f-seed").addEventListener("change",function(){F.seed=this.value;renderGrid();});
$("f-sort").addEventListener("change",function(){F.sort=this.value;renderGrid();});
$("f-search").addEventListener("input",function(){F.q=this.value;renderGrid();});
$("d-close").addEventListener("click",closeDetail);
$("backdrop").addEventListener("click",closeDetail);
document.addEventListener("keydown",function(e){if(e.key==="Escape")closeDetail();
 if(e.key==="Tab"&&!$("detail").hidden){var f=$("detail").querySelectorAll("button,[href],select,input,[tabindex]:not([tabindex='-1'])");if(!f.length)return;var first=f[0],last=f[f.length-1];
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});

var saved=null;try{saved=localStorage.getItem(KEY);}catch(e){}
lang=(saved==="de-CH"||saved==="en")?saved:((navigator.language||"").toLowerCase().indexOf("de")===0?"de-CH":"en");
root.setAttribute("data-lang",lang);root.lang=lang;
renderStatic();$("status").textContent=t("loading");
fetch("data/near_species.json").then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).then(function(d){
 DATA=d;renderStatic();syncControls();renderGrid();$("status").textContent="";
}).catch(function(e){$("status").textContent=t("loadErr");$("status").className="err";});
window.NearSpecies={strings:S,get lang(){return lang;}};
})();
