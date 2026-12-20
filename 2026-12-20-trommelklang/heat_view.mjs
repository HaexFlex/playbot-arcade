import{
HEAT_I18N,kacAsymptotic,comparePairHeatTraces,compareSpectralZeta,
prepareHeatDrum,projectHeatSource,evalHeatField,computeLocalReturnCurve,
}from "./heat_lab.mjs";
const $=(id)=>document.getElementById(id);
const COL=["#c2410c","#1d4ed8"];
const KAC="#15803d";
const T_END={dirichlet:0.1,neumann:0.3};
const PLAY_MS=7000;
const SIGMA=0.22;
const NLOC=90;
const X={
"de-CH":{
center:"Mitte",corner:"Ecke",drumA:"Trommel A",drumB:"Trommel B",pair:"Aktives Zwillingspaar",
preset:"Wärmepunkt",kac:"Kac-Asymptotik",trunc:"{N}-Moden-Abbruch",fitC:"Kac-Näherung Ecken C",
exact:"exakt",zeta:"Spektrale Zeta",fitNote:"Näherungs-Fit aus {N} Eigenwerten (A = B); Abweichungen durch den endlichen Moden-Abbruch.",
tNow:"Temperatur am Punkt",neuZero:"Neumann: konstante Nullmode λ0 = 0 ergänzt (Wärme bleibt erhalten).",
},
en:{
center:"Center",corner:"Corner",drumA:"Drum A",drumB:"Drum B",pair:"Active twin pair",
preset:"Hot spot",kac:"Kac asymptotics",trunc:"{N}-mode truncation",fitC:"Kac approx. Corner C",
exact:"exact",zeta:"Spectral zeta",fitNote:"Approximate fit from {N} eigenvalues (A = B); deviations come from finite mode truncation.",
tNow:"temperature at spot",neuZero:"Neumann: constant zero mode λ0 = 0 added (heat is conserved).",
},
};
let deps=null;
const st={
pairId:null,geo:null,neu:null,bc:"dirichlet",built:false,
drums:[null,null],src:[null,null],preset:["center","corner"],
cmp:null,zeta:null,tau:0,playing:false,raf:0,last:0,
fields:[null,null],local:[null,null],tGrid:[],maps:[null,null],peaks:[1,1],
};
const lang=()=>(deps.getLang()==="en"?"en":"de-CH");
const T=(k)=>HEAT_I18N[lang()][k];
const X_=(k)=>X[lang()][k];
const num=(v,d)=>{
if(!Number.isFinite(v))return "—";
const s=v.toFixed(d);
return lang()==="de-CH"?s.replace(".",","):s;
};
const sci=(v)=>{
if(!Number.isFinite(v))return "—";
if(v===0)return "0";
const s=v.toExponential(1).replace("e-","e−");
return lang()==="de-CH"?s.replace(".",","):s;
};
const areaScale=()=>3.5 / (st.geo?st.geo.drums[0].area:3.5);
const tNow=()=>st.tau*T_END[st.bc]*areaScale();
const tLocMax=()=>1.2*T_END[st.bc]*areaScale();
function fitCanvas(c,cssH){
const dpr=Math.min(window.devicePixelRatio||1,2);
const w=Math.max(120,Math.round(c.getBoundingClientRect().width||300));
const h=cssH||w;
if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){
c.width=Math.round(w*dpr);
c.height=Math.round(h*dpr);
}
const ctx=c.getContext("2d");
ctx.setTransform(dpr,0,0,dpr,0,0);
ctx.clearRect(0,0,w,h);
return{ctx,w,h};
}
function inside(poly,x,y){
let c=false;
for(let i=0,j=poly.length - 1;i<poly.length;j=i++){
const[xi,yi]=poly[i],[xj,yj]=poly[j];
if((yi>y)!==(yj>y)&&x<((xj - xi)*(y - yi)) / (yj - yi)+ xi)c=!c;
}
return c;
}
function distB(poly,x,y){
let d=Infinity;
for(let i=0;i<poly.length;i++){
const[x1,y1]=poly[i],[x2,y2]=poly[(i + 1)%poly.length];
const dx=x2 - x1,dy=y2 - y1;
const u=Math.max(0,Math.min(1,((x - x1)*dx +(y - y1)*dy) / (dx*dx + dy*dy||1)));
d=Math.min(d,Math.hypot(x - x1 - u*dx,y - y1 - u*dy));
}
return d;
}
function cellXY(h,idx){
const iy=Math.floor(idx / h.nx),ix=idx - iy*h.nx;
return[h.xMin + ix*h.dx,h.yMin + iy*h.dy];
}
function presetPoint(di,kind){
const h=st.drums[di],poly=st.geo.drums[di].polygon;
if(kind==="center"){
let best=null,bd=-1;
for(const idx of h.interiorIdx){
const[x,y]=cellXY(h,idx);
const d=distB(poly,x,y);
if(d>bd){bd=d;best=[x,y];}
}
return best;
}
let bi=0,ba=Infinity,bdir=0;
const n=poly.length;
for(let i=0;i<n;i++){
const a=poly[(i + n - 1)%n],b=poly[i],c=poly[(i + 1)%n];
const a1=Math.atan2(a[1]- b[1],a[0]- b[0]),a2=Math.atan2(c[1]- b[1],c[0]- b[0]);
let d=a2 - a1;
while(d<0)d +=2*Math.PI;
const p1=[b[0]+ 1e-3*Math.cos(a1 + d / 2),b[1]+ 1e-3*Math.sin(a1 + d / 2)];
const inWedge=inside(poly,p1[0],p1[1]);
const ang=inWedge?d:2*Math.PI - d;
if(ang<ba){ba=ang;bi=i;bdir=inWedge?a1 + d / 2:a1 + d / 2 + Math.PI;}
}
const off=0.14*Math.sqrt(st.geo.drums[di].area);
return[poly[bi][0]+ off*Math.cos(bdir),poly[bi][1]+ off*Math.sin(bdir)];
}
function makeTf(h,w,hh,pad){
const dx=h.xMax - h.xMin,dy=h.yMax - h.yMin;
const s=Math.min((w - 2*pad) / dx,(hh - 2*pad) / dy);
const ox=(w - dx*s) / 2 - h.xMin*s;
const oy=(hh + dy*s) / 2 + h.yMin*s;
return{s,toS:(x,y)=>[ox + x*s,oy - y*s],toW:(sx,sy)=>[(sx - ox) / s,(oy - sy) / s]};
}
const RAMP=[[255,247,214],[254,217,118],[253,141,60],[227,60,30],[140,15,30]];
function ramp(v){
const u=Math.max(0,Math.min(1,v))*(RAMP.length - 1);
const i=Math.min(RAMP.length - 2,Math.floor(u)),f=u - i;
return[0,1,2].map((k)=>Math.round(RAMP[i][k]+(RAMP[i + 1][k]- RAMP[i][k])*f));
}
function computeFields(){
const t=tNow();
for(const di of[0,1]){
if(!st.drums[di]||!st.src[di])continue;
st.fields[di]=evalHeatField(st.drums[di],st.src[di],t);
if(!(st.peaks[di]>0))st.peaks[di]=Math.max(evalHeatField(st.drums[di],st.src[di],0).peakTemp,1e-9);
}
}
function drawDrum(di){
const c=$(di?"heat-canvas-b":"heat-canvas-a");
const h=st.drums[di],poly=st.geo.drums[di].polygon;
const{ctx,w,hh}=(()=>{const r=fitCanvas(c);return{ctx:r.ctx,w:r.w,hh:r.h};})();
const tf=makeTf(h,w,hh,10);
st.maps[di]=tf;
ctx.save();
ctx.beginPath();
poly.forEach(([x,y],i)=>{const[sx,sy]=tf.toS(x,y);if(i)ctx.lineTo(sx,sy);else ctx.moveTo(sx,sy);});
ctx.closePath();
ctx.fillStyle="#fbf7ec";ctx.fill();
ctx.clip();
const f=st.fields[di];
if(f){
const cw=Math.max(1,h.dx*tf.s)+ 0.6,ch=Math.max(1,h.dy*tf.s)+ 0.6;
const pk=st.peaks[di];
for(const idx of h.interiorIdx){
const v=f.field[idx] / pk;
if(v<=0.03)continue;
const[x,y]=cellXY(h,idx);
const[sx,sy]=tf.toS(x,y);
const[r,g,b]=ramp(v);
ctx.fillStyle="rgba(" + r + "," + g + "," + b + "," + Math.min(1,(v - 0.03) / 0.2).toFixed(3)+ ")";
ctx.fillRect(sx - cw / 2,sy - ch / 2,cw,ch);
}
}
ctx.restore();
ctx.lineWidth=st.bc==="neumann"?3:2;
ctx.strokeStyle=st.bc==="neumann"?"#7c5cbf":"#18202c";
ctx.setLineDash(st.bc==="neumann"?[6,3]:[]);
ctx.stroke();
ctx.setLineDash([]);
const s=st.src[di];
if(s){
const[sx,sy]=tf.toS(s.x,s.y);
ctx.strokeStyle="#18202c";ctx.lineWidth=1.5;
ctx.beginPath();ctx.arc(sx,sy,7,0,Math.PI*2);ctx.stroke();
ctx.fillStyle=COL[di];
ctx.beginPath();ctx.arc(sx,sy,3.5,0,Math.PI*2);ctx.fill();
}
}
function niceStep(raw){
const p=Math.pow(10,Math.floor(Math.log10(raw)));
const m=raw / p;
return(m<=1?1:m<=2?2:m<=5?5:10)*p;
}
function axes(ctx,w,h,pad,x0,x1,y0,y1,xLab,yLab,nx){
const pw=w - pad.l - pad.r,ph=h - pad.t - pad.b;
const Xc=(x)=>pad.l +((x - x0) / (x1 - x0))*pw;
const Yc=(y)=>pad.t + ph -((y - y0) / (y1 - y0))*ph;
ctx.font="11px system-ui, sans-serif";
ctx.strokeStyle="#e3dccb";ctx.fillStyle="#5a6475";ctx.lineWidth=1;
for(let i=0;i<=nx;i++){
const x=x0 +((x1 - x0)*i) / nx,sx=Xc(x);
ctx.beginPath();ctx.moveTo(sx,pad.t);ctx.lineTo(sx,pad.t + ph);ctx.stroke();
ctx.textAlign="center";ctx.fillText(num(x,2),sx,h - 9);
}
const stepY=niceStep((y1 - y0) / 4);
for(let y=Math.ceil(y0 / stepY)*stepY;y<=y1 + 1e-9;y +=stepY){
const sy=Yc(y);
ctx.beginPath();ctx.moveTo(pad.l,sy);ctx.lineTo(pad.l + pw,sy);ctx.stroke();
ctx.textAlign="right";
ctx.fillText(num(y,stepY<0.1?2:stepY<1?1:0),pad.l - 4,sy + 4);
}
const lastTickW=ctx.measureText(num(x1,2)).width;
ctx.textAlign="left";ctx.fillText(xLab,pad.l + pw + Math.ceil(lastTickW / 2)+ 6,h - 9);
ctx.fillText(yLab,2,pad.t - 8);
return{Xc,Yc,pw,ph};
}
function plotLine(ctx,ax,xs,ys,color,lw,dash){
ctx.save();ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.setLineDash(dash||[]);
ctx.beginPath();
let started=false;
for(let i=0;i<xs.length;i++){
if(!Number.isFinite(ys[i]))continue;
const x=ax.Xc(xs[i]),y=ax.Yc(ys[i]);
if(started)ctx.lineTo(x,y);else{ctx.moveTo(x,y);started=true;}
}
ctx.stroke();ctx.restore();
}
function geom(){
const d=st.geo.drums[0];
return{area:d.area,perimeter:d.perimeter,cornerC:d.corner_invariant_C||0};
}
function drawTrace(){
const c=$("heat-trace-canvas");
const W=Math.round(c.getBoundingClientRect().width||600);
const{ctx,w,h}=fitCanvas(c,W<520?220:270);
const tr=st.cmp.traceA,g=geom();
const pad={l:40,r:44,t:22,b:26};
const sMax=tr.sqrtT[tr.sqrtT.length - 1];
const nK=120,ks=[],kH=[];
for(let i=0;i<=nK;i++){
const s=(sMax*i) / nK;
ks.push(s);
kH.push(s<1e-6?g.area:kacAsymptotic(s*s,{...g,bc:st.bc}).H);
}
let yLo=0,yHi=g.area;
for(const v of tr.H){yLo=Math.min(yLo,v);yHi=Math.max(yHi,v);}
for(const v of kH){yLo=Math.min(yLo,v);yHi=Math.max(yHi,v);}
yHi*=1.08;
if(yLo<0)yLo*=1.08;
const ax=axes(ctx,w,h,pad,0,sMax,yLo,yHi,"√t","4πt·Z",W<520?4:6);
const sLo=Math.sqrt(tr.validWindow.tLo);
ctx.fillStyle="rgba(120, 113, 108, 0.16)";
ctx.fillRect(ax.Xc(0),pad.t,ax.Xc(sLo)- ax.Xc(0),ax.ph);
ctx.save();
ctx.fillStyle="#78716c";ctx.font="10px system-ui, sans-serif";ctx.textAlign="left";
ctx.fillText(X_("trunc").replace("{N}",String(tr.nModes)),ax.Xc(0)+ 3,pad.t + 11);
ctx.restore();
ctx.fillStyle="#18202c";
ctx.beginPath();ctx.arc(ax.Xc(0),ax.Yc(g.area),3.5,0,Math.PI*2);ctx.fill();
plotLine(ctx,ax,ks,kH,KAC,2,[6,4]);
plotLine(ctx,ax,tr.sqrtT,st.cmp.traceB.H,COL[1],4.5,[]);
plotLine(ctx,ax,tr.sqrtT,tr.H,COL[0],1.8,[4,3]);
const sn=Math.sqrt(tNow());
if(sn>0&&sn<=sMax){
ctx.strokeStyle="#b57b28";ctx.lineWidth=1.5;
ctx.beginPath();ctx.moveTo(ax.Xc(sn),pad.t);ctx.lineTo(ax.Xc(sn),pad.t + ax.ph);ctx.stroke();
}
}
function computeLocal(){
const tm=tLocMax();
st.tGrid=Array.from({length:NLOC},(_,i)=>(tm*i) / (NLOC - 1));
for(const di of[0,1]){
st.local[di]=st.src[di]?computeLocalReturnCurve(st.drums[di],st.src[di],st.tGrid):null;
}
}
function drawLocal(){
const c=$("heat-local-canvas");
const W=Math.round(c.getBoundingClientRect().width||600);
const{ctx,w,h}=fitCanvas(c,W<520?200:240);
const pad={l:40,r:34,t:22,b:26};
let yLo=0,yHi=1;
for(const l of st.local)if(l)for(const v of l.uNorm){yLo=Math.min(yLo,v);yHi=Math.max(yHi,v);}
yHi*=1.06;
const ax=axes(ctx,w,h,pad,0,tLocMax(),yLo,yHi,"t","u/u0",W<520?4:6);
for(const di of[1,0]){
const l=st.local[di];
if(l)plotLine(ctx,ax,l.t,l.uNorm,COL[di],di?3.6:1.8,di?[]:[4,3]);
}
const t=tNow();
ctx.strokeStyle="#b57b28";ctx.lineWidth=1.5;
ctx.beginPath();ctx.moveTo(ax.Xc(t),pad.t);ctx.lineTo(ax.Xc(t),pad.t + ax.ph);ctx.stroke();
for(const di of[0,1]){
const l=st.local[di];
if(!l)continue;
const k=Math.min(NLOC - 1,Math.round((t / tLocMax())*(NLOC - 1)));
ctx.fillStyle=COL[di];
ctx.beginPath();ctx.arc(ax.Xc(t),ax.Yc(l.uNorm[k]),4,0,Math.PI*2);ctx.fill();
}
}
function localAt(di){
const l=st.local[di];
if(!l)return NaN;
const k=Math.min(NLOC - 1,Math.round((tNow() / tLocMax())*(NLOC - 1)));
return l.uNorm[k];
}
function renderTexts(){
$("tab-heat").textContent=T("tabLabel");
if(!st.built)return;
$("heat-title").textContent=T("title");
$("heat-sub").textContent=T("subtitle");
$("heat-bc-d").textContent=T("bcDirichlet");
$("heat-bc-n").textContent=T("bcNeumann");
$("heat-time-label").textContent=T("timeLabel");
$("heat-reset").textContent=T("reset");
$("heat-preset-label").textContent=X_("preset");
$("heat-preset-c").textContent=X_("center");
$("heat-preset-k").textContent=X_("corner");
$("heat-hint").textContent=T("clickHint");
$("heat-name-a").textContent=T("drumA");
$("heat-name-b").textContent=T("drumB");
$("heat-trace-title").textContent=T("traceTitle");
const nEig=String(st.cmp?st.cmp.traceA.nModes:50);
const nSpa=String(st.drums[0]?st.drums[0].modes.length:(st.bc==="neumann"?9:16));
const truncLbl=X_("trunc").replace("{N}",nEig);
$("heat-trace-note").textContent=T("traceNote").replace("{N}",nEig);
$("heat-fit-note").textContent=X_("fitNote").replace("{N}",nEig);
$("heat-local-title").textContent=T("localTitle");
$("heat-local-note").textContent=T("localNote").replace("{M}",nSpa);
$("heat-trace-legend").innerHTML='<span><i style="background:' + COL[0]+ '"></i>A</span><span><i style="background:' + COL[1]+ '"></i>B (≡ A)</span>' +
'<span><i class="dashed"></i>' + X_("kac")+ '</span><span><i class="heat-shade"></i>' + truncLbl + '</span>';
$("heat-local-legend").innerHTML='<span><i style="background:' + COL[0]+ '"></i>' + X_("drumA")+ '</span><span><i style="background:' + COL[1]+ '"></i>' + X_("drumB")+ '</span>';
}
function renderControls(){
$("heat-play").textContent=st.playing?"❚❚ " + T("pause"):"▶ " + T("play");
$("heat-play").setAttribute("aria-pressed",String(st.playing));
$("heat-time").value=String(Math.round(st.tau*1000));
$("heat-time-out").textContent=num(tNow(),3);
for(const[id,v]of[["heat-bc-d","dirichlet"],["heat-bc-n","neumann"]]){
$(id).classList.toggle("active",st.bc===v);
$(id).setAttribute("aria-checked",String(st.bc===v));
}
for(const[id,v]of[["heat-preset-c","center"],["heat-preset-k","corner"]]){
const on=st.preset[0]===v&&st.preset[1]===v;
$(id).classList.toggle("active",on);
$(id).setAttribute("aria-pressed",String(on));
}
}
function renderReadouts(){
for(const di of[0,1]){
const s=st.src[di];
$("heat-stats-" +(di?"b":"a")).textContent=s
?"(" + num(s.x,2)+ "; " + num(s.y,2)+ ") · " + X_("tNow")+ " " + num(localAt(di)*100,1)+ " %"
:"—";
}
const cmp=st.cmp,fit=cmp.fitA,g=geom(),z=st.zeta;
let dLoc=0;
if(st.local[0]&&st.local[1])for(let i=0;i<NLOC;i++)dLoc=Math.max(dLoc,Math.abs(st.local[0].uNorm[i]- st.local[1].uNorm[i]));
const ex=(v)=>" (" + X_("exact")+ " " + num(v,2)+ ")";
const cells=[
[T("metricMaxDiffZ"),sci(cmp.maxAbsDiffZ)],
[T("metricMaxDiffZeta"),sci(z.maxAbsDiff)],
[T("metricFitArea"),num(fit.areaHat,2)+ ex(g.area)],
[T("metricFitPerim"),num(fit.perimeterHat,2)+ ex(g.perimeter)],
[X_("fitC"),num(fit.cornerCHat,2)+ ex(g.cornerC)],
[T("metricLocalDiff"),num(dLoc,3)],
[X_("zeta")+ " ζ(2) A / B",num(z.zetaA.values[1],4)+ " / " + num(z.zetaB.values[1],4)],
];
$("heat-metrics").innerHTML=cells.map(([l,v])=>'<div class="bil-kpi"><span>' + l + '</span><strong>' + v + '</strong></div>').join("");
$("heat-neu-note").textContent=X_("neuZero");
$("heat-neu-note").hidden=st.bc!=="neumann";
}
function renderFrame(){
computeFields();
drawDrum(0);drawDrum(1);
drawTrace();drawLocal();
renderControls();renderReadouts();
const sec=$("view-heat");
sec.dataset.t=tNow().toFixed(5);
sec.dataset.tau=st.tau.toFixed(3);
}
function renderAll(){
if(!st.geo)return;
renderTexts();
renderFrame();
$("heat-pair").textContent=X_("pair")+ ": " + st.pairId.replace("_"," / ");
const sec=$("view-heat");
sec.dataset.pair=st.pairId;
sec.dataset.bc=st.bc;
}
function buildDrums(){
const neu=st.bc==="neumann";
const src=neu&&st.neu?st.neu:st.geo;
st.drums=[0,1].map((di)=>{
const d=prepareHeatDrum({...src.drums[di],id:st.geo.drums[di].id},{maxModes:neu?50:16});
if(neu&&!(d.lambdas[0]<1e-9)){
const c=1 / Math.sqrt(d.areaNumeric);
const phi=new Float32Array(d.nx*d.ny);
for(const idx of d.interiorIdx)phi[idx]=c;
d.modes.unshift(phi);
d.lambdas.unshift(0);
}
return d;
});
const lam=[0,1].map((di)=>src.drums[di].eigenvalues);
const g=geom();
st.cmp=comparePairHeatTraces(lam[0],lam[1],{bc:st.bc,...g});
st.zeta=compareSpectralZeta(lam[0],lam[1]);
for(const di of[0,1])placePreset(di,st.preset[di]);
computeLocal();
}
function placePreset(di,kind){
st.preset[di]=kind;
const p=presetPoint(di,kind);
st.src[di]=projectHeatSource(st.drums[di],{x:p[0],y:p[1],sigma:SIGMA});
st.peaks[di]=0;
}
function placeAt(di,x,y){
st.src[di]=projectHeatSource(st.drums[di],{x,y,sigma:SIGMA});
st.preset[di]="custom";
st.peaks[di]=0;
computeLocal();
renderFrame();
$("view-heat").dataset[di?"srcB":"srcA"]=st.src[di].x.toFixed(4)+ "," + st.src[di].y.toFixed(4);
}
async function ensureData(){
const id=deps.getPairId();
if(!id)return false;
let dirty=false;
if(id!==st.pairId||!st.geo){
st.geo=await deps.fetchDirichlet(id);
st.neu=null;
st.pairId=id;
st.preset=["center","corner"];
st.tau=0;
dirty=true;
}
if(st.bc==="neumann"&&!st.neu){
st.neu=await deps.fetchNeumann(id);
dirty=true;
}
if(dirty||!st.cmp)buildDrums();
return true;
}
function renderObstruction(){
const obs=!!(deps.isObstruction&&deps.isObstruction());
$("heat-obstruction").hidden=!obs;
$("heat-body").hidden=obs;
const sec=$("view-heat");
sec.dataset.obstruction=String(obs);
if(!obs)return false;
stopPlay();
sec.dataset.pair="13_6";
const tx=deps.getObstructionTexts?deps.getObstructionTexts():{};
$("heat-obs-title").textContent=tx.title||"";
$("heat-obs-badge").textContent=tx.badge||"";
$("heat-obs-body").textContent=tx.body||"";
$("heat-obs-algebra").textContent=tx.algebra||"";
$("heat-obs-back").textContent=tx.back||"";
return true;
}
async function render(){
try{
renderTexts();
if(renderObstruction())return;
if(await ensureData())renderAll();
}catch(err){
console.error(err);
$("heat-title").textContent=String(err.message||err);
}
}
function tick(now){
if(!st.playing)return;
st.tau +=Math.min(200,now - st.last) / PLAY_MS;
st.last=now;
if(st.tau>=1){st.tau=1;st.playing=false;}
renderFrame();
if(st.playing)st.raf=requestAnimationFrame(tick);
}
function stopPlay(){
st.playing=false;
if(st.raf)cancelAnimationFrame(st.raf);
st.raf=0;
}
function bindDrum(di){
const c=$(di?"heat-canvas-b":"heat-canvas-a");
c.addEventListener("pointerdown",(ev)=>{
if(!st.geo||!st.maps[di])return;
const r=c.getBoundingClientRect();
const[x,y]=st.maps[di].toW(ev.clientX - r.left,ev.clientY - r.top);
if(!inside(st.geo.drums[di].polygon,x,y))return;
placeAt(di,x,y);
});
}
export function initHeatView(d){
deps=d;
st.built=true;
bindDrum(0);bindDrum(1);
$("heat-play").addEventListener("click",()=>{
if(st.playing){stopPlay();renderControls();return;}
if(st.tau>=1)st.tau=0;
st.playing=true;
st.last=performance.now();
st.raf=requestAnimationFrame(tick);
renderControls();
});
$("heat-reset").addEventListener("click",()=>{stopPlay();st.tau=0;renderFrame();});
$("heat-time").addEventListener("input",(e)=>{
stopPlay();
st.tau=Math.max(0,Math.min(1,Number(e.target.value) / 1000));
renderFrame();
});
for(const[id,v]of[["heat-preset-c","center"],["heat-preset-k","corner"]]){
$(id).addEventListener("click",()=>{
if(!st.geo)return;
for(const di of[0,1])placePreset(di,v);
computeLocal();renderFrame();
});
}
for(const[id,v]of[["heat-bc-d","dirichlet"],["heat-bc-n","neumann"]]){
$(id).addEventListener("click",()=>{
if(st.bc===v)return;
stopPlay();
st.bc=v;
st.cmp=null;
render();
});
}
}
export function renderHeat(){return render();}
export function refreshHeatLang(){renderTexts();if(!deps.isActive())return;if(renderObstruction())return;if(st.geo)renderAll();}
export function resizeHeat(){if(!deps.isActive()||(deps.isObstruction&&deps.isObstruction()))return;if(st.geo&&st.cmp)renderFrame();}
export function leaveHeat(){if(st.playing){stopPlay();if(st.built)renderControls();}}
export function getHeatState(){
return{
pairId:st.pairId,bc:st.bc,tau:st.tau,t:tNow(),playing:st.playing,
obstruction:$("view-heat")?$("view-heat").dataset.obstruction==="true":false,
preset:st.preset.slice(),
src:st.src.map((s)=>s&&{x:s.x,y:s.y,idx:s.idx}),
srcTemp:st.fields.map((f)=>(f?f.sourceTemp:null)),
peak:st.fields.map((f)=>(f?f.peakTemp:null)),
localA:st.local[0]?st.local[0].uNorm.slice():null,
localB:st.local[1]?st.local[1].uNorm.slice():null,
maxAbsDiffZ:st.cmp?st.cmp.maxAbsDiffZ:null,
maxAbsDiffZeta:st.zeta?st.zeta.maxAbsDiff:null,
fit:st.cmp&&st.cmp.fitA?{area:st.cmp.fitA.areaHat,perimeter:st.cmp.fitA.perimeterHat,cornerC:st.cmp.fitA.cornerCHat}:null,
traceSig:st.cmp?st.cmp.traceA.H.reduce((s,v,i)=>s + v*(i + 1),0):null,
zeroMode:st.drums.map((d)=>(d?d.lambdas[0]:null)),
nModes:st.drums.map((d)=>(d?d.modes.length:0)),
};
}
