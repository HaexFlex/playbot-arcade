import{
R_POISSON,R_GOE_LARGE_N,BERRY_RANDOM_WAVE_IPR,SINE_2D_IPR,
poissonPdf,goePdf,brodyPdf,analyzePairChaos,
}from "./chaos_lab.mjs";
import{unpackMask,decodeChladniGrid}from "./decode_chladni.mjs";
const $=(id)=>document.getElementById(id),COL=["#c2410c","#1d4ed8"];
const I18N={
"de-CH":{
tab:"Weyl & Chaos",title:"Weyl-Gesetz, Niveauabstände & Quantenchaos",
lead:"Spektralstatistiken (Weyl N(λ), P(s), ⟨r⟩) sind für Zwillinge identisch. Eigenfunktions-Lokalisierung (IPR, Narben, Randgewicht) bricht hingegen die Isospektralität.",
pair:"Zwillingspaar",bc:"Randbedingung",dir:"Dirichlet",neu:"Neumann",
badge:"Wellenfunktion trennt",nn:"Neumann: Nullmode λ₀ = 0 zählt als n = 1 (+1 Versatz in N(λ)).",
kWeyl:"max |ΔN_Weyl|",kDr:"|Δ⟨r⟩| (A vs. B)",kBrody:"Brody β · ⟨r⟩",
kSep:"Trenner max |ΔIPR|",kScar:"Stärkste Narbe (Berry 3,00)",kBnd:"Randgewicht (A / B)",
wt:"Weyl-Treppenfunktion N(λ) & Fluktuation δN(λ)",wh:"A und B liegen übereinander: Weyl trennt das Paar nicht.",
lwN:"Empirisch N(λ)",lwW:"Weyl 3-Term",lwF:"δN(λ)",
st:"Niveauabstände P(s) & Verhältnis ⟨r⟩",sh:"Histogramm vs. Poisson, GOE (Wigner) und Brody-Fit.",
lsH:"P(s)",lsP:"Poisson",lsG:"GOE",lsB:"Brody β",
it:"Eigenfunktions-IPR (A vs. B)",ih:"Klicke Balken oder Tabellenzeile für den |u|²-Vergleich.",
liA:"Trommel A",liB:"Trommel B",liBerry:"Berry (3,00)",liSin:"2D-Sinus (2,25)",liSel:"Gewählt",
tt:"Top Trenner- & Narben-Moden",pt:"Intensität |u|² (A vs. B)",dA:"Trommel A",dB:"Trommel B",
tagSep:"Trenner",tagScar:"Narbe",tagBoth:"Trenner + Narbe",
regP:"Poisson-nah",regI:"Intermediär",regG:"GOE-nah",
lpLow:"Niedrig |u|²",lpHigh:"Hoch |u|² (Narbe)",
thK:"Mode",thLam:"λ",thIprA:"IPR A",thIprB:"IPR B",thDipr:"ΔIPR",thBnd:"Rand A/B",thTag:"Typ",
},
en:{
tab:"Weyl & Chaos",title:"Weyl's Law, Level Spacings & Quantum Chaos",
lead:"Spectral statistics (Weyl N(λ), P(s), ⟨r⟩) are identical for twins. Eigenfunction localization (IPR, scars, boundary weight) breaks isospectrality.",
pair:"Twin pair",bc:"Boundary condition",dir:"Dirichlet",neu:"Neumann",
badge:"Wavefunction separates",nn:"Neumann: zero mode λ₀ = 0 counts as n = 1 (+1 offset in N(λ)).",
kWeyl:"max |ΔN_Weyl|",kDr:"|Δ⟨r⟩| (A vs. B)",kBrody:"Brody β · ⟨r⟩",
kSep:"Separator max |ΔIPR|",kScar:"Strongest scar (Berry 3.00)",kBnd:"Boundary wt (A / B)",
wt:"Weyl Staircase N(λ) & Fluctuation δN(λ)",wh:"A and B coincide: Weyl does not separate the pair.",
lwN:"Empirical N(λ)",lwW:"3-term Weyl",lwF:"δN(λ)",
st:"Level-Spacing Histogram P(s) & Ratio ⟨r⟩",sh:"Histogram vs. Poisson, GOE (Wigner), and Brody fit.",
lsH:"P(s)",lsP:"Poisson",lsG:"GOE",lsB:"Brody β",
it:"Eigenfunction IPR (A vs. B)",ih:"Click any bar or table row to inspect |u|² intensity.",
liA:"Drum A",liB:"Drum B",liBerry:"Berry (3.00)",liSin:"2D sine (2.25)",liSel:"Selected",
tt:"Top Separator & Scar Modes",pt:"Intensity |u|² (A vs. B)",dA:"Drum A",dB:"Drum B",
tagSep:"Separator",tagScar:"Scar",tagBoth:"Sep + Scar",
regP:"Poisson-like",regI:"Intermediate",regG:"GOE-like",
lpLow:"Low |u|²",lpHigh:"High |u|² (scar)",
thK:"Mode",thLam:"λ",thIprA:"IPR A",thIprB:"IPR B",thDipr:"ΔIPR",thBnd:"Bnd A/B",thTag:"Role",
},
};
const MAP=[
["tab-chaos","tab"],["ch-title","title"],["ch-lead","lead"],["ch-pair-lbl","pair"],["ch-bc-lbl","bc"],
["ch-bc-dir","dir"],["ch-bc-neu","neu"],["ch-verdict-badge","badge"],["ch-weyl-title","wt"],["ch-weyl-hint","wh"],
["ch-leg-wn","lwN"],["ch-leg-ww","lwW"],["ch-leg-wf","lwF"],["ch-sp-title","st"],["ch-sp-hint","sh"],
["ch-leg-sh","lsH"],["ch-leg-sp","lsP"],["ch-leg-sg","lsG"],["ch-leg-sb","lsB"],["ch-ipr-title","it"],
["ch-ipr-hint","ih"],["ch-leg-ia","liA"],["ch-leg-ib","liB"],["ch-leg-berry","liBerry"],["ch-leg-sin","liSin"],
["ch-leg-sel","liSel"],["ch-tbl-title","tt"],["ch-prev-title","pt"],["ch-drum-a-lbl","dA"],["ch-drum-b-lbl","dB"],
["ch-leg-plow","lpLow"],["ch-leg-phigh","lpHigh"],["ch-th-k","thK"],["ch-th-lam","thLam"],["ch-th-ipra","thIprA"],
["ch-th-iprb","thIprB"],["ch-th-dipr","thDipr"],["ch-th-bnd","thBnd"],["ch-th-tag","thTag"],
];
let deps=null;
const st={pairId:null,geo:null,neu:null,bc:"dirichlet",res:null,idx:0,bars:[],masks:[null,null],grids:[new Map(),new Map()]};
const lang=()=>(deps&&deps.getLang()==="en"?"en":"de-CH");
const T=(k)=>I18N[lang()][k];
const num=(v,d)=>(!Number.isFinite(v)?"—":lang()==="de-CH"?v.toFixed(d).replace(".",","):v.toFixed(d));
const pct=(v)=>num(v*100,1)+ "%";
const src=()=>(st.bc==="neumann"&&st.neu?st.neu:st.geo);
function fit(c,hc){
const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.max(120,Math.round(c.getBoundingClientRect().width||c.width||300)),h=hc||w;
c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
const ctx=c.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
return{ctx,w,h};
}
function box(ctx,x,y,w,h){ctx.fillStyle="#fbf7ec";ctx.fillRect(x,y,w,h);ctx.strokeStyle="#e2dac6";ctx.strokeRect(x,y,w,h);}
function hline(ctx,x0,x1,y,col,d=[],lw=1){
ctx.save();ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.setLineDash(d);
ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke();ctx.restore();
}
function tfBox(b,w,h,p){
const dx=Math.max(b[1]- b[0],1e-6),dy=Math.max(b[3]- b[2],1e-6),s=Math.min((w - 2*p) / dx,(h - 2*p) / dy);
const ox=(w - dx*s) / 2 - b[0]*s,oy=(h + dy*s) / 2 + b[2]*s;
return{s,toS:(x,y)=>[ox + x*s,oy - y*s]};
}
function polyPath(ctx,poly,tf){
ctx.beginPath();poly.forEach(([x,y],i)=>{const[sx,sy]=tf.toS(x,y);i?ctx.lineTo(sx,sy):ctx.moveTo(sx,sy);});ctx.closePath();
}
function rgb(t){
const x=Math.max(0,Math.min(1,t));
if(x<0.35){const u=x / 0.35;return[251 - 24*u,247 - 70*u,236 - 140*u];}
if(x<0.72){const u=(x - 0.35) / 0.37;return[227 - 15*u,177 - 102*u,96 - 78*u];}
const u=(x - 0.72) / 0.28;return[212 - 110*u,75 - 55*u,18 + 30*u];
}
function rebuild(){
st.grids=[new Map(),new Map()];st.masks=[null,null];
if(!st.geo){st.res=null;return;}
const uN=st.bc==="neumann"&&!!st.neu;
st.res=analyzePairChaos(st.geo,uN?st.neu:null,uN?"neumann":"dirichlet");
for(let d=0;d<2;d++){const cg=src().drums[d].chladni_grid;st.masks[d]=unpackMask(cg.mask_b64,cg.grid_nx,cg.grid_ny);}
const bi=st.res.bestSeparatorMode?st.res.modeComparisons.findIndex((r)=>r.k===st.res.bestSeparatorMode.k):0;
st.idx=bi>=0?bi:0;
}
function getGrid(di,k){
if(st.grids[di].has(k))return st.grids[di].get(k);
const m=src().drums[di].modes.find((x)=>x.k===k&&x.chladni);
if(!m)return null;
const g=decodeChladniGrid(m.chladni,st.masks[di]);st.grids[di].set(k,g);return g;
}
function drawWeyl(){
const c=$("ch-weyl-chart");if(!c||!st.res)return;
const pts=st.res.drumA.weyl.points;if(!pts.length)return;
const{ctx,w,h}=fit(c,270),l=44,r=14,t=14,b=26,pw=w - l - r,topH=148,botT=t + topH + 24,botH=h - botT - b;
const lamMax=Math.max(1,pts[pts.length - 1].lambda*1.03),nMax=Math.max(5,pts[pts.length - 1].N + 2);
const X=(v)=>l +(v / lamMax)*pw,Y1=(n)=>t + topH -(n / nMax)*topH;
box(ctx,l,t,pw,topH);box(ctx,l,botT,pw,botH);
ctx.fillStyle="#6b7280";ctx.font="11px ui-monospace, monospace";ctx.textAlign="right";ctx.textBaseline="middle";
for(let i=0;i<=4;i++){const nv=Math.round((nMax*i) / 4),y=Y1(nv);hline(ctx,l,l + pw,y,"#ede6d6");ctx.fillText(String(nv),l - 6,y);}
ctx.strokeStyle=COL[0];ctx.lineWidth=1.8;ctx.beginPath();
let py=Y1(pts[0].N - 1);ctx.moveTo(X(0),py);
for(const pt of pts){const x=X(pt.lambda),y=Y1(pt.N);ctx.lineTo(x,py);ctx.lineTo(x,y);py=y;}
ctx.stroke();
ctx.strokeStyle="#18202c";ctx.setLineDash([5,3]);ctx.beginPath();
pts.forEach((pt,i)=>(i?ctx.lineTo(X(pt.lambda),Y1(pt.weyl)):ctx.moveTo(X(pt.lambda),Y1(pt.weyl))));
ctx.stroke();ctx.setLineDash([]);
const fMax=Math.max(1.2,st.res.drumA.weyl.maxAbsFluctuation*1.18),head=19,fTop=botT + head,fBot=botT + botH - 3;
const Y2=(f)=>(fTop + fBot) / 2 -(f / fMax)*((fBot - fTop) / 2),y0=Y2(0);
hline(ctx,l,l + pw,y0,"#94a3b8",[3,3]);
ctx.strokeStyle=COL[1];ctx.lineWidth=1.6;ctx.beginPath();
pts.forEach((pt,i)=>(i?ctx.lineTo(X(pt.lambda),Y2(pt.fluctuation)):ctx.moveTo(X(pt.lambda),Y2(pt.fluctuation))));
ctx.stroke();
ctx.fillStyle="#6b7280";ctx.textAlign="right";
ctx.fillText("+" + num(fMax,1),l - 6,botT + 8);ctx.fillText("0",l - 6,y0);ctx.fillText("-" + num(fMax,1),l - 6,botT + botH - 8);
ctx.textAlign="center";ctx.textBaseline="top";
for(let i=0;i<=4;i++)ctx.fillText(num((lamMax*i) / 4,0),X((lamMax*i) / 4),botT + botH + 5);
ctx.textAlign="left";ctx.fillStyle="#334155";
ctx.fillText("N(λ)",l + 6,t + 5);
const rmsLbl="δN(λ) · RMS = " + num(st.res.drumA.weyl.rmsFluctuation,2),rmsW=ctx.measureText(rmsLbl).width;
ctx.fillStyle="#fbf7ec";ctx.fillRect(l + 3,botT + 2,rmsW + 8,16);
ctx.strokeStyle="#e2dac6";ctx.lineWidth=1;ctx.strokeRect(l + 3.5,botT + 2.5,rmsW + 7,15);
ctx.fillStyle="#334155";ctx.fillText(rmsLbl,l + 7,botT + 4);
}
function drawSpacings(){
const c=$("ch-spacing-chart");if(!c||!st.res)return;
const sp=st.res.drumA.spacings,{ctx,w,h}=fit(c,260),l=42,r=14,t=14,b=64,pw=w - l - r,ph=h - t - b;
let yMax=1.15;for(const bn of sp.histogram)if(bn.density>yMax)yMax=bn.density*1.12;
const X=(s)=>l +(s / 3)*pw,Y=(d)=>t + ph -(d / yMax)*ph;
box(ctx,l,t,pw,ph);
ctx.fillStyle="#6b7280";ctx.font="11px ui-monospace, monospace";ctx.textAlign="right";ctx.textBaseline="middle";
for(let i=0;i<=4;i++){const v=(yMax*i) / 4,y=Y(v);hline(ctx,l,l + pw,y,"#ede6d6");if(i>0)ctx.fillText(num(v,1),l - 6,y);}
ctx.fillStyle="rgba(29,78,216,0.24)";ctx.strokeStyle="rgba(29,78,216,0.55)";ctx.lineWidth=1;
for(const bn of sp.histogram){const x0=X(bn.x0),x1=X(bn.x1),y=Y(bn.density);ctx.fillRect(x0 + 1,y,Math.max(1,x1 - x0 - 2),t + ph - y);ctx.strokeRect(x0 + 1,y,Math.max(1,x1 - x0 - 2),t + ph - y);}
const curve=(fn,col,d,lw)=>{
ctx.save();ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.setLineDash(d);ctx.beginPath();
for(let i=0;i<=75;i++){const s=(3*i) / 75,y=Y(Math.min(yMax,fn(s)));i?ctx.lineTo(X(s),y):ctx.moveTo(X(s),y);}
ctx.stroke();ctx.restore();
};
curve(poissonPdf,"#64748b",[4,3],1.7);curve(goePdf,"#15803d",[6,3],1.8);curve((s)=>brodyPdf(s,sp.brodyBeta),COL[0],[],2.2);
ctx.fillStyle="#6b7280";ctx.textAlign="center";ctx.textBaseline="top";
for(let s=0;s<=3;s +=0.5)ctx.fillText(num(s,1),X(s),t + ph + 4);
const by=t + ph + 28,bh=14,XR=(rv)=>l + Math.max(0,Math.min(1,(rv - 0.3) / 0.3))*pw;
ctx.fillStyle="#ede6d6";ctx.fillRect(l,by,pw,bh);
ctx.fillStyle="rgba(21,128,61,0.16)";ctx.fillRect(XR(R_POISSON),by,XR(R_GOE_LARGE_N)- XR(R_POISSON),bh);
ctx.strokeStyle="#d6ccb8";ctx.strokeRect(l,by,pw,bh);
const mk=(v,col,lbl,up)=>{
const x=XR(v);ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,by - 3);ctx.lineTo(x,by + bh + 3);ctx.stroke();
ctx.fillStyle=col;ctx.font="10.5px ui-monospace, monospace";
ctx.textAlign=x<l + 54?"left":x>l + pw - 54?"right":"center";
ctx.textBaseline=up?"bottom":"top";ctx.fillText(lbl,x,up?by - 4:by + bh + 5);
};
mk(R_POISSON,"#475569","Poisson " + num(R_POISSON,3),false);
mk(R_GOE_LARGE_N,"#15803d","GOE " + num(R_GOE_LARGE_N,3),false);
mk(sp.meanR,COL[0],"⟨r⟩ = " + num(sp.meanR,3),true);
}
function drawIpr(){
const c=$("ch-ipr-chart");if(!c||!st.res)return;
const rows=st.res.modeComparisons;if(!rows.length)return;
const{ctx,w,h}=fit(c,235),l=40,r=12,t=16,b=28,pw=w - l - r,ph=h - t - b;
let yMax=3.6;for(const rw of rows)yMax=Math.max(yMax,rw.iprA*1.12,rw.iprB*1.12);
const Y=(v)=>t + ph -(v / yMax)*ph;
box(ctx,l,t,pw,ph);
ctx.fillStyle="#6b7280";ctx.font="11px ui-monospace, monospace";ctx.textAlign="right";ctx.textBaseline="middle";
for(let v=0;v<=Math.ceil(yMax);v++){const y=Y(v);if(y>=t - 2){hline(ctx,l,l + pw,y,"#ede6d6");ctx.fillText(String(v),l - 6,y);}}
hline(ctx,l,l + pw,Y(SINE_2D_IPR),"#64748b",[3,3],1.5);
hline(ctx,l,l + pw,Y(BERRY_RANDOM_WAVE_IPR),"#15803d",[6,3],1.5);
const slot=pw / rows.length,bw=Math.max(2,Math.min(11,slot*0.38)),sepK=st.res.bestSeparatorMode?st.res.bestSeparatorMode.k:-1;
st.bars=[];
rows.forEach((rw,i)=>{
const cx=l +(i + 0.5)*slot;st.bars.push({idx:i,x0:l + i*slot,x1:l +(i + 1)*slot});
if(i===st.idx||rw.k===sepK){ctx.fillStyle=i===st.idx?"rgba(24,32,44,0.11)":"rgba(217,119,6,0.14)";ctx.fillRect(l + i*slot + 1,t,slot - 2,ph);}
ctx.fillStyle=COL[0];ctx.fillRect(cx - bw - 0.5,Y(rw.iprA),bw,t + ph - Y(rw.iprA));
ctx.fillStyle=COL[1];ctx.fillRect(cx + 0.5,Y(rw.iprB),bw,t + ph - Y(rw.iprB));
if(rows.length<=16||i%2===0||i===st.idx){
ctx.fillStyle=i===st.idx?"#18202c":"#6b7280";ctx.font=(i===st.idx?"bold ":"")+ "10.5px ui-monospace, monospace";
ctx.textAlign="center";ctx.textBaseline="top";ctx.fillText(String(rw.k),cx,t + ph + 5);
}
});
}
function drawDrum(di){
const c=$(di?"ch-canvas-b":"ch-canvas-a");if(!c||!st.res||!st.geo)return;
const row=st.res.modeComparisons[st.idx];if(!row)return;
const cg=src().drums[di].chladni_grid,poly=st.geo.drums[di].polygon,grid=getGrid(di,row.k),mask=st.masks[di];
const{ctx,w,h}=fit(c,Math.min(280,Math.round(c.getBoundingClientRect().width||280))),tf=tfBox(cg.bbox,w,h,12);
ctx.save();polyPath(ctx,poly,tf);ctx.fillStyle="#fbf7ec";ctx.fill();ctx.clip();
if(grid&&mask){
const[x0,x1,y0,y1]=cg.bbox,nx=cg.grid_nx,ny=cg.grid_ny;
const dx=nx>1?(x1 - x0) / (nx - 1):1,dy=ny>1?(y1 - y0) / (ny - 1):1,cw=Math.max(1,dx*tf.s)+ 0.8,ch=Math.max(1,dy*tf.s)+ 0.8;
let mx=1e-12;for(let i=0;i<grid.length;i++)if(mask[i]){const q=grid[i]*grid[i];if(q>mx)mx=q;}
for(let y=0;y<ny;y++){
const wy=y0 + y*dy,off=y*nx;
for(let x=0;x<nx;x++){
const idx=off + x;if(!mask[idx])continue;
const[r,g,b]=rgb(Math.pow((grid[idx]*grid[idx]) / mx,0.55)),[sx,sy]=tf.toS(x0 + x*dx,wy);
ctx.fillStyle="rgb(" +(r|0)+ "," +(g|0)+ "," +(b|0)+ ")";ctx.fillRect(sx - cw / 2,sy - ch / 2,cw,ch);
}
}
}
ctx.restore();polyPath(ctx,poly,tf);ctx.strokeStyle=COL[di];ctx.lineWidth=2;ctx.stroke();
const el=$(di?"ch-stats-b":"ch-stats-a");
if(el)el.textContent="k = " + row.k + " · IPR " + num(di?row.iprB:row.iprA,2)+ " · S " + pct(di?row.entropyFracB:row.entropyFracA)+ " · P/RMS " + num(di?row.peakToRmsB:row.peakToRmsA,2)+ " · " + pct(di?row.boundaryWeightB:row.boundaryWeightA);
}
function renderMeta(){
const r=st.res,sp=r.drumA.spacings,nn=$("ch-neu-note");
if(nn){nn.hidden=st.bc!=="neumann";nn.textContent=T("nn");}
const reg=sp.regime==="poisson-like"?T("regP"):sp.regime==="goe-like"?T("regG"):T("regI");
const sA=r.mostScarredA,sB=r.mostScarredB,sc=!sB||(sA&&sA.ipr>=sB.ipr)?{s:"A",m:sA}:{s:"B",m:sB},sep=r.bestSeparatorMode;
const kpis=[
[T("kWeyl"),num(r.maxWeylDiff,4)],[T("kDr"),num(Math.abs(r.deltaMeanR),4)],
[T("kBrody"),"β = " + num(sp.brodyBeta,2)+ " · ⟨r⟩ = " + num(sp.meanR,3)+ " (" + reg + ")"],
[T("kSep"),sep?num(r.maxAbsDeltaIpr,2)+ " (k = " + sep.k + ")":"—"],
[T("kScar"),sc.m?"k = " + sc.m.k + " (" + sc.s + "): " + num(sc.m.ipr,2):"—"],
[T("kBnd"),pct(r.meanBoundaryWeightA)+ " / " + pct(r.meanBoundaryWeightB)],
];
const met=$("ch-metrics");if(met)met.innerHTML=kpis.map(([k,v])=>'<div class="bil-kpi"><span>' + k + '</span><strong>' + v + '</strong></div>').join("");
const cur=r.modeComparisons[st.idx],pr=$("ch-prev-mode");
if(pr&&cur)pr.textContent="k = " + cur.k + " · λ = " + num(cur.lambdaA,2)+ " · ΔIPR = " +(cur.deltaIpr>=0?"+":"")+ num(cur.deltaIpr,2);
const tb=$("ch-tbody");
if(tb){
const rows=r.modeComparisons,bySep=[...rows].sort((a,b)=>b.absDeltaIpr - a.absDeltaIpr).slice(0,5),byScar=[...rows].sort((a,b)=>Math.max(b.iprA,b.iprB)- Math.max(a.iprA,a.iprB)).slice(0,5);
const sepS=new Set(bySep.map((x)=>x.k)),scarS=new Set(byScar.map((x)=>x.k)),mg=new Map();
for(const x of[...bySep,...byScar])if(!mg.has(x.k))mg.set(x.k,x);
tb.innerHTML=[...mg.values()].sort((a,b)=>b.absDeltaIpr - a.absDeltaIpr).map((rw)=>{
const idx=rows.findIndex((x)=>x.k===rw.k),tag=sepS.has(rw.k)&&scarS.has(rw.k)?T("tagBoth"):sepS.has(rw.k)?T("tagSep"):T("tagScar");
const cls=(idx===st.idx?"ch-row-active ":"")+(sep&&rw.k===sep.k?"ch-row-sep":"");
return '<tr class="' + cls.trim()+ '" data-idx="' + idx + '"><td>k = ' + rw.k + '</td><td>' + num(rw.lambdaA,2)+ '</td><td>' + num(rw.iprA,2)+ '</td><td>' + num(rw.iprB,2)+ '</td><td><strong>' +(rw.deltaIpr>0?"+":"")+ num(rw.deltaIpr,2)+ '</strong></td><td>' + pct(rw.boundaryWeightA)+ ' / ' + pct(rw.boundaryWeightB)+ '</td><td>' + tag + '</td></tr>';
}).join("");
}
}
function paint(){if(!st.res)return;drawWeyl();drawSpacings();drawIpr();drawDrum(0);drawDrum(1);renderMeta();}
function setIdx(i){if(!st.res||!st.res.modeCount)return;st.idx=Math.max(0,Math.min(st.res.modeCount - 1,i));drawIpr();drawDrum(0);drawDrum(1);renderMeta();}
function setBc(bc){
if((bc!=="dirichlet"&&bc!=="neumann")||(st.bc===bc&&st.res))return;
st.bc=bc;
document.querySelectorAll("#view-chaos [data-ch-bc]").forEach((b)=>{const on=b.dataset.chBc===bc;b.classList.toggle("active",on);b.setAttribute("aria-checked",String(on));});
rebuild();paint();
}
export function refreshChaosLang(){
if(!deps)return;
for(const[id,k]of MAP){const el=$(id);if(el)el.textContent=T(k);}
if(deps.isObstruction()){
const o=deps.getObstructionTexts();
for(const[id,v]of[["ch-obs-title",o.title],["ch-obs-badge",o.badge],["ch-obs-body",o.body],["ch-obs-alg",o.algebra],["ch-obs-back",o.back]]){const el=$(id);if(el)el.textContent=v;}
}
if(deps.isActive()&&st.res)paint();
}
export async function renderChaos(){
if(!deps)return;
const obs=deps.isObstruction(),oe=$("ch-obstruction"),be=$("ch-body");
if(oe)oe.hidden=!obs;
if(be)be.hidden=obs;
refreshChaosLang();
if(obs)return;
const pid=deps.getPairId();if(!pid)return;
if(st.pairId!==pid||!st.geo){
st.pairId=pid;
const[geo,neu]=await Promise.all([deps.fetchDirichlet(pid),deps.fetchNeumann(pid).catch(()=>null)]);
if(st.pairId!==pid)return;
st.geo=geo;st.neu=neu;
const nb=$("ch-bc-neu");if(nb)nb.disabled=!neu;
if(!neu&&st.bc==="neumann")st.bc="dirichlet";
document.querySelectorAll("#view-chaos [data-ch-bc]").forEach((b)=>{const on=b.dataset.chBc===st.bc;b.classList.toggle("active",on);b.setAttribute("aria-checked",String(on));});
const pn=$("ch-pair-name");if(pn)pn.textContent=geo.pair_id +(geo.family?" (" + geo.family + ")":"");
rebuild();
}
paint();
}
export function resizeChaos(){if(deps&&deps.isActive()&&st.res&&!deps.isObstruction())paint();}
export function getChaosState(){
const cur=st.res&&st.res.modeComparisons[st.idx]?st.res.modeComparisons[st.idx]:null;
return{
pairId:st.pairId,bc:st.bc,modeIdx:st.idx,modeCount:st.res?st.res.modeCount:0,
maxWeylDiff:st.res?st.res.maxWeylDiff:0,deltaMeanR:st.res?st.res.deltaMeanR:0,
brodyBeta:st.res?st.res.drumA.spacings.brodyBeta:0,meanR:st.res?st.res.drumA.spacings.meanR:0,
maxAbsDeltaIpr:st.res?st.res.maxAbsDeltaIpr:0,bestSeparatorMode:st.res?st.res.bestSeparatorMode:null,currentMode:cur,
};
}
export function initChaosView(d){
deps=d;
document.querySelectorAll("#view-chaos [data-ch-bc]").forEach((b)=>b.addEventListener("click",()=>setBc(b.dataset.chBc)));
const tb=$("ch-tbody");if(tb)tb.addEventListener("click",(e)=>{const tr=e.target.closest("tr[data-idx]");if(tr)setIdx(Number(tr.dataset.idx));});
const ic=$("ch-ipr-chart");if(ic)ic.addEventListener("click",(e)=>{if(!st.bars.length)return;const x=e.clientX - ic.getBoundingClientRect().left,hit=st.bars.find((b)=>x>=b.x0&&x<=b.x1);if(hit)setIdx(hit.idx);});
refreshChaosLang();
}
