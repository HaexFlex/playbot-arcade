import{unpackMask,decodeChladniGrid}from "./decode_chladni.mjs";
const FOUR_PI=4*Math.PI;
const EIGHT_SQRT_PI=8*Math.sqrt(Math.PI);
const HALF_SQRT_PI=0.5*Math.sqrt(Math.PI);
export function kacAsymptotic(t,{area,perimeter,cornerC=0,bc="dirichlet"}){
const sigma=bc==="neumann"?1:-1;
const s=Math.sqrt(t);
const Z=area / (FOUR_PI*t)+(sigma*perimeter) / (EIGHT_SQRT_PI*s)+ cornerC;
const H=area + sigma*HALF_SQRT_PI*perimeter*s + FOUR_PI*cornerC*t;
return{Z,H};
}
export function computeHeatTrace(lambdas,opts={}){
const bc=opts.bc==="neumann"?"neumann":"dirichlet";
const includeZeroMode=opts.includeZeroMode??(bc==="neumann");
const pos=[];
for(let i=0;i<lambdas.length;i++){
const v=Number(lambdas[i]);
if(Number.isFinite(v)&&v>1e-12)pos.push(v);
}
if(pos.length===0){
throw new Error("computeHeatTrace requires at least one positive eigenvalue");
}
pos.sort((a,b)=>a - b);
const lamMin=pos[0];
const lamMax=pos[pos.length - 1];
const nPoints=Math.max(16,opts.nPoints??160);
const tMin=opts.tMin??(1.0 / lamMax);
const tMax=opts.tMax??(2.2 / lamMin);
const area=opts.area??null;
const perimeter=opts.perimeter??null;
const cornerC=opts.cornerC??0;
const hasGeom=Number.isFinite(area)&&Number.isFinite(perimeter);
const t=new Array(nPoints);
const sqrtT=new Array(nPoints);
const Z=new Array(nPoints);
const H=new Array(nPoints);
const Z_kac=hasGeom?new Array(nPoints):null;
const H_kac=hasGeom?new Array(nPoints):null;
const tailRatio=hasGeom?new Array(nPoints):null;
const logMin=Math.log(tMin);
const logMax=Math.log(tMax);
const step=(logMax - logMin) / (nPoints - 1);
for(let k=0;k<nPoints;k++){
const tk=Math.exp(logMin + k*step);
const sk=Math.sqrt(tk);
let sum=includeZeroMode?1.0:0.0;
for(let j=0;j<pos.length;j++){
const ex=pos[j]*tk;
if(ex<700)sum +=Math.exp(-ex);
}
t[k]=tk;
sqrtT[k]=sk;
Z[k]=sum;
H[k]=FOUR_PI*tk*sum;
if(hasGeom){
const kac=kacAsymptotic(tk,{area,perimeter,cornerC,bc});
Z_kac[k]=kac.Z;
H_kac[k]=kac.H;
const tail=(area / (FOUR_PI*tk))*Math.exp(-Math.min(700,lamMax*tk));
tailRatio[k]=kac.Z>0?tail / kac.Z:0;
}
}
let tLo=t[0];
let tHi=t[nPoints - 1];
if(hasGeom){
const loIdx=tailRatio.findIndex((r)=>r<=0.02);
if(loIdx>=0)tLo=t[loIdx];
let hiIdx=nPoints - 1;
for(let k=nPoints - 1;k>=0;k--){
if(t[k]<=0.9 / lamMin){hiIdx=k;break;}
}
tHi=Math.max(tLo,t[hiIdx]);
}
return{
bc,
includeZeroMode,
nModes:pos.length,
lamMin,
lamMax,
t,
sqrtT,
Z,
H,
Z_kac,
H_kac,
tailRatio,
validWindow:{tLo,tHi},
geometry:hasGeom?{area,perimeter,cornerC}:null,
};
}
function solve3x3(M,rhs){
const A=M.map((row,i)=>[row[0],row[1],row[2],rhs[i]]);
for(let col=0;col<3;col++){
let piv=col;
for(let r=col + 1;r<3;r++){
if(Math.abs(A[r][col])>Math.abs(A[piv][col]))piv=r;
}
if(Math.abs(A[piv][col])<1e-18)return null;
if(piv!==col){const tmp=A[col];A[col]=A[piv];A[piv]=tmp;}
for(let r=col + 1;r<3;r++){
const f=A[r][col] / A[col][col];
for(let c=col;c<4;c++)A[r][c]-=f*A[col][c];
}
}
const x=[0,0,0];
for(let r=2;r>=0;r--){
let s=A[r][3];
for(let c=r + 1;c<3;c++)s -=A[r][c]*x[c];
x[r]=s / A[r][r];
}
return x;
}
export function fitKacHeatTrace(trace,opts={}){
const bc=opts.bc??trace.bc??"dirichlet";
const sigma=bc==="neumann"?1:-1;
const maxTail=opts.maxTail??0.015;
const maxT=opts.maxT??(0.75 / trace.lamMin);
const idxs=[];
for(let i=0;i<trace.t.length;i++){
const okTail=trace.tailRatio?trace.tailRatio[i]<=maxTail:trace.t[i]*trace.lamMax>=4.2;
if(okTail&&trace.t[i]<=maxT)idxs.push(i);
}
if(idxs.length<8){
idxs.length=0;
const start=Math.floor(trace.t.length*0.35);
const end=Math.min(trace.t.length,Math.floor(trace.t.length*0.8));
for(let i=start;i<end;i++)idxs.push(i);
}
const G=[[0,0,0],[0,0,0],[0,0,0]];
const b=[0,0,0];
for(const i of idxs){
const s=trace.sqrtT[i];
const y=trace.H[i];
const phi=[1,s,s*s];
for(let r=0;r<3;r++){
b[r]+=phi[r]*y;
for(let c=0;c<3;c++)G[r][c]+=phi[r]*phi[c];
}
}
const coef=solve3x3(G,b);
if(!coef)return null;
const[c0,c1,c2]=coef;
let sse=0;
for(const i of idxs){
const s=trace.sqrtT[i];
const pred=c0 + c1*s + c2*s*s;
const d=trace.H[i]- pred;
sse +=d*d;
}
const areaHat=c0;
const perimeterHat=(sigma*c1) / HALF_SQRT_PI;
const cornerCHat=c2 / FOUR_PI;
const geom=trace.geometry;
return{
bc,
nFit:idxs.length,
tLo:trace.t[idxs[0]],
tHi:trace.t[idxs[idxs.length - 1]],
areaHat,
perimeterHat,
cornerCHat,
rmseH:Math.sqrt(sse / idxs.length),
relErrArea:geom&&geom.area?Math.abs(areaHat - geom.area) / geom.area:null,
relErrPerimeter:geom&&geom.perimeter?Math.abs(perimeterHat - geom.perimeter) / geom.perimeter:null,
absErrCornerC:geom?Math.abs(cornerCHat - geom.cornerC):null,
};
}
export function comparePairHeatTraces(lambdasA,lambdasB,opts={}){
const n=Math.min(lambdasA.length,lambdasB.length);
const a=lambdasA.slice(0,n);
const b=lambdasB.slice(0,n);
const traceA=computeHeatTrace(a,opts);
const traceB=computeHeatTrace(b,{...opts,tMin:traceA.t[0],tMax:traceA.t[traceA.t.length - 1],nPoints:traceA.t.length});
let maxAbsDiffZ=0;
let maxRelDiffZ=0;
let maxAbsDiffH=0;
let sumA=0,sumB=0;
const m=traceA.Z.length;
for(let i=0;i<m;i++){
const dZ=Math.abs(traceA.Z[i]- traceB.Z[i]);
const dH=Math.abs(traceA.H[i]- traceB.H[i]);
if(dZ>maxAbsDiffZ)maxAbsDiffZ=dZ;
if(dH>maxAbsDiffH)maxAbsDiffH=dH;
const denom=Math.max(1e-15,Math.abs(traceA.Z[i]),Math.abs(traceB.Z[i]));
if(dZ / denom>maxRelDiffZ)maxRelDiffZ=dZ / denom;
sumA +=traceA.Z[i];
sumB +=traceB.Z[i];
}
const meanA=sumA / m;
const meanB=sumB / m;
let num=0,da2=0,db2=0;
for(let i=0;i<m;i++){
const xa=traceA.Z[i]- meanA;
const xb=traceB.Z[i]- meanB;
num +=xa*xb;
da2 +=xa*xa;
db2 +=xb*xb;
}
const correlationZ=da2>0&&db2>0?num / Math.sqrt(da2*db2):1;
return{
traceA,
traceB,
fitA:fitKacHeatTrace(traceA),
fitB:fitKacHeatTrace(traceB),
maxAbsDiffZ,
maxRelDiffZ,
maxAbsDiffH,
correlationZ,
};
}
export function computeSpectralZeta(lambdas,sValues=[1.5,2.0,2.5,3.0,3.5,4.0]){
const pos=lambdas.filter((v)=>Number.isFinite(v)&&v>1e-12);
const values=sValues.map((s)=>{
let sum=0;
for(let i=0;i<pos.length;i++)sum +=Math.pow(pos[i],-s);
return sum;
});
return{s:sValues.slice(),values,nModes:pos.length};
}
export function compareSpectralZeta(lambdasA,lambdasB,sValues=[1.5,2.0,2.5,3.0,3.5,4.0]){
const zA=computeSpectralZeta(lambdasA,sValues);
const zB=computeSpectralZeta(lambdasB,sValues);
let maxAbsDiff=0;
let maxRelDiff=0;
for(let i=0;i<sValues.length;i++){
const d=Math.abs(zA.values[i]- zB.values[i]);
if(d>maxAbsDiff)maxAbsDiff=d;
const denom=Math.max(1e-15,Math.abs(zA.values[i]),Math.abs(zB.values[i]));
if(d / denom>maxRelDiff)maxRelDiff=d / denom;
}
return{zetaA:zA,zetaB:zB,maxAbsDiff,maxRelDiff};
}
export function prepareHeatDrum(drum,{maxModes=16}={}){
const cg=drum.chladni_grid;
const nx=cg.grid_nx??cg.nx;
const ny=cg.grid_ny??cg.ny;
const[xMin,xMax,yMin,yMax]=cg.bbox??[cg.x_min,cg.x_max,cg.y_min,cg.y_max];
const dx=(xMax - xMin) / (nx - 1);
const dy=(yMax - yMin) / (ny - 1);
const dA=dx*dy;
const modesRaw=(drum.modes||[]).filter((m)=>m&&m.chladni).slice(0,maxModes);
if(modesRaw.length===0){
throw new Error("prepareHeatDrum: drum has no precomputed chladni modes");
}
const mask=unpackMask(cg.mask_b64,nx,ny);
const interiorIdx=[];
for(let i=0;i<mask.length;i++)if(mask[i])interiorIdx.push(i);
const modes=[];
const lambdas=[];
for(let m=0;m<modesRaw.length;m++){
const vals=decodeChladniGrid(modesRaw[m].chladni,mask);
let norm2=0;
for(let k=0;k<interiorIdx.length;k++){
const v=vals[interiorIdx[k]];
norm2 +=v*v*dA;
}
const inv=norm2>1e-18?1 / Math.sqrt(norm2):0;
const phi=new Float32Array(nx*ny);
for(let k=0;k<interiorIdx.length;k++){
const idx=interiorIdx[k];
phi[idx]=vals[idx]*inv;
}
modes.push(phi);
lambdas.push(modesRaw[m].lambda);
}
return{
id:drum.id,
nx,
ny,
xMin,
xMax,
yMin,
yMax,
dx,
dy,
dA,
mask,
interiorIdx:Int32Array.from(interiorIdx),
areaNumeric:interiorIdx.length*dA,
area:drum.area,
lambdas,
modes,
};
}
function cellXY(hd,idx){
const iy=Math.floor(idx / hd.nx);
const ix=idx - iy*hd.nx;
return{
ix,
iy,
x:hd.xMin + ix*hd.dx,
y:hd.yMin + iy*hd.dy,
};
}
export function nearestInteriorCell(heatDrum,x,y){
let bestIdx=heatDrum.interiorIdx[0];
let bestD2=Infinity;
for(let k=0;k<heatDrum.interiorIdx.length;k++){
const idx=heatDrum.interiorIdx[k];
const p=cellXY(heatDrum,idx);
const d2=(p.x - x)*(p.x - x)+(p.y - y)*(p.y - y);
if(d2<bestD2){bestD2=d2;bestIdx=idx;}
}
return{idx:bestIdx,...cellXY(heatDrum,bestIdx)};
}
export function projectHeatSource(heatDrum,{x,y,sigma=0.22}={}){
const anchor=nearestInteriorCell(heatDrum,x,y);
const M=heatDrum.modes.length;
const coeffs=new Float64Array(M);
if(sigma<=0){
for(let m=0;m<M;m++)coeffs[m]=heatDrum.modes[m][anchor.idx];
}else{
const inv2s2=1 / (2*sigma*sigma);
const w=new Float64Array(heatDrum.interiorIdx.length);
let wSum=0;
for(let k=0;k<heatDrum.interiorIdx.length;k++){
const p=cellXY(heatDrum,heatDrum.interiorIdx[k]);
const d2=(p.x - anchor.x)*(p.x - anchor.x)+(p.y - anchor.y)*(p.y - anchor.y);
const val=Math.exp(-d2*inv2s2);
w[k]=val;
wSum +=val*heatDrum.dA;
}
const norm=wSum>1e-18?1 / wSum:0;
for(let m=0;m<M;m++){
const phi=heatDrum.modes[m];
let c=0;
for(let k=0;k<heatDrum.interiorIdx.length;k++){
c +=w[k]*norm*phi[heatDrum.interiorIdx[k]]*heatDrum.dA;
}
coeffs[m]=c;
}
}
let initialEnergy=0;
for(let m=0;m<M;m++)initialEnergy +=coeffs[m]*coeffs[m];
return{
idx:anchor.idx,
ix:anchor.ix,
iy:anchor.iy,
x:anchor.x,
y:anchor.y,
sigma,
coeffs,
initialEnergy,
};
}
export function evalHeatField(heatDrum,source,t){
const tt=Math.max(0,t);
const M=heatDrum.modes.length;
const weights=new Float64Array(M);
let thermalEnergy=0;
for(let m=0;m<M;m++){
const dec=Math.exp(-Math.min(700,heatDrum.lambdas[m]*tt));
const w=source.coeffs[m]*dec;
weights[m]=w;
thermalEnergy +=w*w;
}
const field=new Float32Array(heatDrum.nx*heatDrum.ny);
let peakTemp=-Infinity;
let minTemp=Infinity;
let sumTemp=0;
for(let k=0;k<heatDrum.interiorIdx.length;k++){
const idx=heatDrum.interiorIdx[k];
let u=0;
for(let m=0;m<M;m++)u +=weights[m]*heatDrum.modes[m][idx];
field[idx]=u;
if(u>peakTemp)peakTemp=u;
if(u<minTemp)minTemp=u;
sumTemp +=u;
}
return{
t:tt,
field,
peakTemp:Number.isFinite(peakTemp)?peakTemp:0,
minTemp:Number.isFinite(minTemp)?minTemp:0,
meanTemp:heatDrum.interiorIdx.length?sumTemp / heatDrum.interiorIdx.length:0,
sourceTemp:field[source.idx],
thermalEnergy,
energyRatio:source.initialEnergy>1e-18?thermalEnergy / source.initialEnergy:0,
};
}
export function computeLocalReturnCurve(heatDrum,source,tGrid){
const M=heatDrum.modes.length;
const atSource=new Float64Array(M);
for(let m=0;m<M;m++)atSource[m]=source.coeffs[m]*heatDrum.modes[m][source.idx];
const u0=atSource.reduce((acc,v)=>acc + v,0);
const u=new Array(tGrid.length);
const uNorm=new Array(tGrid.length);
const energyRatio=new Array(tGrid.length);
for(let k=0;k<tGrid.length;k++){
const tk=Math.max(0,tGrid[k]);
let sU=0;
let sE=0;
for(let m=0;m<M;m++){
const dec=Math.exp(-Math.min(700,heatDrum.lambdas[m]*tk));
sU +=atSource[m]*dec;
const w=source.coeffs[m]*dec;
sE +=w*w;
}
u[k]=sU;
uNorm[k]=Math.abs(u0)>1e-15?sU / u0:0;
energyRatio[k]=source.initialEnergy>1e-18?sE / source.initialEnergy:0;
}
return{t:tGrid.slice(),u,uNorm,energyRatio,u0};
}
export const HEAT_I18N={
en:{
tabLabel:"Heat & Kac",
title:"Kac's Heat Trace & Thermal Diffusion",
subtitle:"Mark Kac (1966) proved you can hear a drum's area, perimeter and corners by watching heat escape: Z(t) = ∑ exp(−λ_n t) matches identically on twins A and B, while local cooling depends on where you touch.",
bcDirichlet:"Dirichlet (cold rim)",
bcNeumann:"Neumann (insulated rim)",
drumA:"Drum A — Local Heat Diffusion",
drumB:"Drum B — Local Heat Diffusion",
clickHint:"Click or tap inside either drum to place a hot spot.",
timeLabel:"Diffusion time t",
play:"Play",
pause:"Pause",
reset:"Reset t = 0",
traceTitle:"Scaled Heat Trace 4πt·Z(t) vs √t",
traceNote:"Intercept at t = 0 gives Area A; initial slope gives Perimeter L (− for cold Dirichlet rim, + for insulated Neumann rim); curvature gives Kac's corner invariant C. Shaded left zone marks the {N}-mode truncation limit.",
metricMaxDiffZ:"Max |Z_A − Z_B|",
metricMaxDiffZeta:"Max |ζ_A − ζ_B|",
metricFitArea:"Kac approx. Area A",
metricFitPerim:"Kac approx. Perimeter L",
metricLocalDiff:"Local cooling A vs B",
localTitle:"Local Cooling Curve u(x0, t) / u(x0, 0)",
localNote:"Global heat Z(t) is identical for A and B, yet a hot pin near a sharp corner cools faster than one in the center. (2D field from {M} Chladni modes.)",
},
"de-CH":{
tabLabel:"Wärme & Kac",
title:"Kacs Wärmespur & Wärmediffusion",
subtitle:"Mark Kac (1966) bewies, dass man Fläche, Umfang und Ecken einer Trommel hört, indem man Wärme entweichen lässt: Z(t) = ∑ exp(−λ_n t) ist bei Zwilling A und B identisch, während lokales Abkühlen vom Berührpunkt abhängt.",
bcDirichlet:"Dirichlet (kalter Rand)",
bcNeumann:"Neumann (isolierter Rand)",
drumA:"Trommel A — Lokale Wärmediffusion",
drumB:"Trommel B — Lokale Wärmediffusion",
clickHint:"In eine Trommel klicken oder tippen, um einen Wärmepunkt zu setzen.",
timeLabel:"Diffusionszeit t",
play:"Start",
pause:"Pause",
reset:"t = 0",
traceTitle:"Skalierte Wärmespur 4πt·Z(t) über √t",
traceNote:"Achsenabschnitt bei t = 0 ergibt Fläche A; Anfangssteigung ergibt Umfang L (− für kalten Dirichlet-Rand, + für isolierten Neumann-Rand); Krümmung ergibt Kacs Ecken-Invariante C. Links schattiert: {N}-Moden-Abbruchgrenze.",
metricMaxDiffZ:"Max. |Z_A − Z_B|",
metricMaxDiffZeta:"Max. |ζ_A − ζ_B|",
metricFitArea:"Kac-Näherung Fläche A",
metricFitPerim:"Kac-Näherung Umfang L",
metricLocalDiff:"Lokales Abkühlen A vs. B",
localTitle:"Lokale Abkühlkurve u(x0, t) / u(x0, 0)",
localNote:"Die globale Wärmespur Z(t) ist für A und B identisch, doch ein heisser Punkt nahe einer spitzen Ecke kühlt schneller ab als in der Mitte. (2D-Feld aus {M} Chladni-Moden.)",
},
};
