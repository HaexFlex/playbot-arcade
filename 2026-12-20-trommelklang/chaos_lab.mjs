import{unpackMask,decodeChladniGrid}from "./decode_chladni.mjs";
export const R_POISSON=2*Math.LN2 - 1;
export const R_GOE_WIGNER=4 - 2*Math.sqrt(3);
export const R_GOE_LARGE_N=0.5307;
export const BERRY_RANDOM_WAVE_IPR=3.0;
export const SINE_2D_IPR=2.25;
const LANCZOS_G=7;
const LANCZOS_P=[
0.99999999999980993,
676.5203681218851,
-1259.1392167224028,
771.32342877765313,
-176.61502916214059,
12.507343278686905,
-0.13857109526572012,
9.9843695780195716e-6,
1.5056327351493116e-7,
];
export function gamma(z){
if(z<0.5){
return Math.PI / (Math.sin(Math.PI*z)*gamma(1 - z));
}
const zm1=z - 1;
let x=LANCZOS_P[0];
for(let i=1;i<LANCZOS_P.length;i++){
x +=LANCZOS_P[i] / (zm1 + i);
}
const t=zm1 + LANCZOS_G + 0.5;
return Math.sqrt(2*Math.PI)*Math.pow(t,zm1 + 0.5)*Math.exp(-t)*x;
}
export function weylCount(lambda,area,perimeter,C=0,bc="dirichlet"){
const sign=bc==="neumann"?1:-1;
const lam=Math.max(0,lambda);
return(area / (4*Math.PI))*lam + sign*(perimeter / (4*Math.PI))*Math.sqrt(lam)+ C;
}
export function analyzeWeyl(eigenvalues,invariants,bc="dirichlet"){
const area=invariants.area;
const perimeter=invariants.perimeter;
const C=invariants.corner_invariant_C??invariants.C??0;
const n=eigenvalues.length;
const constantModeOffset=bc==="neumann"&&n>0&&eigenvalues[0]>1e-9?1:0;
const points=new Array(n);
let sumFluct=0;
let sumSq=0;
let maxAbs=0;
for(let i=0;i<n;i++){
const k=i + 1;
const N=k + constantModeOffset;
const lambda=eigenvalues[i];
const weyl=weylCount(lambda,area,perimeter,C,bc);
const fluctuation=(N - 0.5)- weyl;
points[i]={k,N,lambda,weyl,fluctuation};
sumFluct +=fluctuation;
sumSq +=fluctuation*fluctuation;
const absF=Math.abs(fluctuation);
if(absF>maxAbs)maxAbs=absF;
}
return{
bc,
constantModeOffset,
count:n,
points,
meanFluctuation:n>0?sumFluct / n:0,
rmsFluctuation:n>0?Math.sqrt(sumSq / n):0,
maxAbsFluctuation:maxAbs,
};
}
export function poissonPdf(s){
return s<0?0:Math.exp(-s);
}
export function poissonCdf(s){
return s<=0?0:1 - Math.exp(-s);
}
export function goePdf(s){
if(s<0)return 0;
return(Math.PI / 2)*s*Math.exp(-(Math.PI / 4)*s*s);
}
export function goeCdf(s){
if(s<=0)return 0;
return 1 - Math.exp(-(Math.PI / 4)*s*s);
}
function brodyAlpha(beta){
const b=Math.max(0,beta);
return Math.pow(gamma((b + 2) / (b + 1)),b + 1);
}
export function brodyPdf(s,beta){
if(s<0)return 0;
const b=Math.max(0,beta);
if(s===0)return b===0?1:0;
const a=brodyAlpha(b);
return(b + 1)*a*Math.pow(s,b)*Math.exp(-a*Math.pow(s,b + 1));
}
export function brodyCdf(s,beta){
if(s<=0)return 0;
const b=Math.max(0,beta);
const a=brodyAlpha(b);
return 1 - Math.exp(-a*Math.pow(s,b + 1));
}
function ksDistance(sortedValues,cdfFn){
const n=sortedValues.length;
if(n===0)return 0;
let maxD=0;
for(let i=0;i<n;i++){
const f=cdfFn(sortedValues[i]);
const d1=Math.abs((i + 1) / n - f);
const d2=Math.abs(f - i / n);
if(d1>maxD)maxD=d1;
if(d2>maxD)maxD=d2;
}
return maxD;
}
export function fitBrodyBeta(spacings){
const vals=[];
let minPos=Infinity;
for(let i=0;i<spacings.length;i++){
const s=spacings[i];
if(Number.isFinite(s)&&s>=0){
vals.push(s);
if(s<minPos)minPos=s;
}
}
const n=vals.length;
if(n===0)return 0;
let objective;
if(minPos>1e-9){
let sumLogS=0;
for(let i=0;i<n;i++)sumLogS +=Math.log(vals[i]);
objective=(b)=>{
const a=brodyAlpha(b);
let sumPow=0;
const bp1=b + 1;
for(let i=0;i<n;i++)sumPow +=Math.pow(vals[i],bp1);
const ll=n*(Math.log(bp1)+ Math.log(a))+ b*sumLogS - a*sumPow;
return -ll;
};
}else{
const sorted=[...vals].sort((a,b)=>a - b);
objective=(b)=>{
let cvm=0;
for(let i=0;i<n;i++){
const diff=brodyCdf(sorted[i],b)-(i + 0.5) / n;
cvm +=diff*diff;
}
return cvm;
};
}
const steps=50;
let bestB=0;
let bestVal=Infinity;
for(let k=0;k<=steps;k++){
const b=k / steps;
const v=objective(b);
if(v<bestVal){
bestVal=v;
bestB=b;
}
}
let lo=Math.max(0,bestB - 1 / steps);
let hi=Math.min(1,bestB + 1 / steps);
const phi=(Math.sqrt(5)- 1) / 2;
let c=hi - phi*(hi - lo);
let d=lo + phi*(hi - lo);
let fc=objective(c);
let fd=objective(d);
for(let iter=0;iter<40&&hi - lo>1e-7;iter++){
if(fc<fd){
hi=d;
d=c;
fd=fc;
c=hi - phi*(hi - lo);
fc=objective(c);
}else{
lo=c;
c=d;
fc=fd;
d=lo + phi*(hi - lo);
fd=objective(d);
}
}
const mid=0.5*(lo + hi);
const fMid=objective(mid);
return fMid<bestVal?mid:bestB;
}
export function analyzeLevelSpacings(eigenvalues,invariants,bc="dirichlet"){
const area=invariants.area;
const perimeter=invariants.perimeter;
const C=invariants.corner_invariant_C??invariants.C??0;
const m=eigenvalues.length;
const unfolded=new Array(m);
for(let i=0;i<m;i++){
unfolded[i]=weylCount(eigenvalues[i],area,perimeter,C,bc);
}
const rawSpacings=[];
let sumRaw=0;
for(let i=0;i<m - 1;i++){
const ds=Math.max(0,unfolded[i + 1]- unfolded[i]);
rawSpacings.push(ds);
sumRaw +=ds;
}
const meanRaw=rawSpacings.length>0?sumRaw / rawSpacings.length:1;
const spacings=rawSpacings.map((ds)=>(meanRaw>0?ds / meanRaw:0));
const ratios=[];
let sumR=0;
for(let i=0;i<m - 2;i++){
const d1=Math.max(0,eigenvalues[i + 1]- eigenvalues[i]);
const d2=Math.max(0,eigenvalues[i + 2]- eigenvalues[i + 1]);
const denom=Math.max(d1,d2);
const r=denom>0?Math.min(d1,d2) / denom:0;
ratios.push(r);
sumR +=r;
}
const nR=ratios.length;
const meanR=nR>0?sumR / nR:0;
const sortedR=[...ratios].sort((a,b)=>a - b);
const medianR=
nR===0
?0
:nR%2===1
?sortedR[(nR - 1)>>1]
:0.5*(sortedR[nR / 2 - 1]+ sortedR[nR / 2]);
let varR=0;
if(nR>1){
for(let i=0;i<nR;i++){
const diff=ratios[i]- meanR;
varR +=diff*diff;
}
varR /=nR - 1;
}
const stdErrR=nR>1?Math.sqrt(varR / nR):0;
const brodyBeta=fitBrodyBeta(spacings);
const sortedSpacings=[...spacings].sort((a,b)=>a - b);
const ksPoisson=ksDistance(sortedSpacings,poissonCdf);
const ksGoe=ksDistance(sortedSpacings,goeCdf);
const ksBrody=ksDistance(sortedSpacings,(s)=>brodyCdf(s,brodyBeta));
const binCount=12;
const maxS=3.0;
const binWidth=maxS / binCount;
const counts=new Int32Array(binCount);
let overflowCount=0;
for(let i=0;i<spacings.length;i++){
const idx=Math.floor(spacings[i] / binWidth);
if(idx>=0&&idx<binCount){
counts[idx]++;
}else if(idx>=binCount){
overflowCount++;
}
}
const histogram=new Array(binCount);
const totalS=spacings.length||1;
for(let b=0;b<binCount;b++){
const x0=b*binWidth;
const x1=(b + 1)*binWidth;
histogram[b]={
x0,
x1,
center:0.5*(x0 + x1),
count:counts[b],
density:counts[b] / (totalS*binWidth),
};
}
let regime="intermediate";
if(meanR<0.43)regime="poisson-like";
else if(meanR>0.49)regime="goe-like";
return{
bc,
unfolded,
spacings,
ratios,
meanR,
medianR,
stdErrR,
brodyBeta,
ksPoisson,
ksGoe,
ksBrody,
histogram,
overflowCount,
regime,
};
}
export function analyzeModeLocalization(grid,mask,nx,ny,bbox,area){
void bbox;
void area;
const n=nx*ny;
let interiorCount=0;
let sum2=0;
let sum4=0;
let maxAbs=0;
for(let i=0;i<n;i++){
if(!mask[i])continue;
interiorCount++;
const v=grid[i];
const v2=v*v;
sum2 +=v2;
sum4 +=v2*v2;
const av=Math.abs(v);
if(av>maxAbs)maxAbs=av;
}
if(interiorCount===0||sum2<=0){
return{
ipr:0,
entropyFrac:0,
peakToRms:0,
boundaryWeight:0,
interiorCount,
};
}
const ipr=(interiorCount*sum4) / (sum2*sum2);
const rms=Math.sqrt(sum2 / interiorCount);
const peakToRms=maxAbs / rms;
let entropy=0;
let boundarySum2=0;
for(let y=0;y<ny;y++){
const rowOff=y*nx;
for(let x=0;x<nx;x++){
const idx=rowOff + x;
if(!mask[idx])continue;
const v=grid[idx];
const v2=v*v;
const p=v2 / sum2;
if(p>0)entropy -=p*Math.log(p);
let nearBoundary=x<2||y<2||x>=nx - 2||y>=ny - 2;
if(!nearBoundary){
if(
!mask[idx - 1]||
!mask[idx + 1]||
!mask[idx - nx]||
!mask[idx + nx]||
!mask[idx - 2]||
!mask[idx + 2]||
!mask[idx - 2*nx]||
!mask[idx + 2*nx]||
!mask[idx - nx - 1]||
!mask[idx - nx + 1]||
!mask[idx + nx - 1]||
!mask[idx + nx + 1]
){
nearBoundary=true;
}
}
if(nearBoundary)boundarySum2 +=v2;
}
}
const entropyFrac=Math.exp(entropy) / interiorCount;
const boundaryWeight=boundarySum2 / sum2;
return{
ipr,
entropyFrac,
peakToRms,
boundaryWeight,
interiorCount,
};
}
function analyzeSingleDrumChaos(drumData,invariants,bc){
const weyl=analyzeWeyl(drumData.eigenvalues,invariants,bc);
const spacings=analyzeLevelSpacings(drumData.eigenvalues,invariants,bc);
const cg=drumData.chladni_grid;
const nx=cg.grid_nx;
const ny=cg.grid_ny;
const mask=unpackMask(cg.mask_b64,nx,ny);
const modes=[];
let sumIpr=0;
let sumEntropy=0;
let sumBoundary=0;
let mostScarred=null;
for(const m of drumData.modes){
if(!m.chladni)continue;
const grid=decodeChladniGrid(m.chladni,mask);
const loc=analyzeModeLocalization(grid,mask,nx,ny,cg.bbox,invariants.area);
const entry={
k:m.k,
lambda:m.lambda,
...loc,
};
modes.push(entry);
sumIpr +=loc.ipr;
sumEntropy +=loc.entropyFrac;
sumBoundary +=loc.boundaryWeight;
if(!mostScarred||loc.ipr>mostScarred.ipr){
mostScarred=entry;
}
}
const count=modes.length;
return{
id:drumData.id,
weyl,
spacings,
modes,
modeCount:count,
meanIpr:count>0?sumIpr / count:0,
meanEntropyFrac:count>0?sumEntropy / count:0,
meanBoundaryWeight:count>0?sumBoundary / count:0,
mostScarred,
};
}
export function analyzePairChaos(pairJson,neumannJson=null,bc="dirichlet"){
if(bc==="neumann"&&!neumannJson){
throw new Error("neumannJson is required when bc === 'neumann'");
}
const geomA=pairJson.drums[0];
const geomB=pairJson.drums[1];
const invA={
area:geomA.area,
perimeter:geomA.perimeter,
corner_invariant_C:geomA.corner_invariant_C,
};
const invB={
area:geomB.area,
perimeter:geomB.perimeter,
corner_invariant_C:geomB.corner_invariant_C,
};
const srcA=bc==="neumann"?neumannJson.drums[0]:geomA;
const srcB=bc==="neumann"?neumannJson.drums[1]:geomB;
const drumA=analyzeSingleDrumChaos(srcA,invA,bc);
const drumB=analyzeSingleDrumChaos(srcB,invB,bc);
const nWeyl=Math.min(drumA.weyl.points.length,drumB.weyl.points.length);
let maxWeylDiff=0;
for(let i=0;i<nWeyl;i++){
const diff=Math.abs(drumA.weyl.points[i].weyl - drumB.weyl.points[i].weyl);
if(diff>maxWeylDiff)maxWeylDiff=diff;
}
const deltaMeanR=drumA.spacings.meanR - drumB.spacings.meanR;
const deltaBrodyBeta=drumA.spacings.brodyBeta - drumB.spacings.brodyBeta;
const modeCount=Math.min(drumA.modes.length,drumB.modes.length);
const modeComparisons=new Array(modeCount);
let maxAbsDeltaIpr=0;
let sumAbsDeltaIpr=0;
let bestSeparatorMode=null;
for(let i=0;i<modeCount;i++){
const mA=drumA.modes[i];
const mB=drumB.modes[i];
const deltaIpr=mA.ipr - mB.ipr;
const absDeltaIpr=Math.abs(deltaIpr);
const deltaEntropyFrac=mA.entropyFrac - mB.entropyFrac;
const row={
k:mA.k,
lambdaA:mA.lambda,
lambdaB:mB.lambda,
iprA:mA.ipr,
iprB:mB.ipr,
deltaIpr,
absDeltaIpr,
entropyFracA:mA.entropyFrac,
entropyFracB:mB.entropyFrac,
deltaEntropyFrac,
peakToRmsA:mA.peakToRms,
peakToRmsB:mB.peakToRms,
boundaryWeightA:mA.boundaryWeight,
boundaryWeightB:mB.boundaryWeight,
};
modeComparisons[i]=row;
sumAbsDeltaIpr +=absDeltaIpr;
if(absDeltaIpr>maxAbsDeltaIpr){
maxAbsDeltaIpr=absDeltaIpr;
bestSeparatorMode=row;
}
}
return{
pairId:pairJson.pair_id,
bc,
drumA,
drumB,
modeCount,
modeComparisons,
maxWeylDiff,
deltaMeanR,
deltaBrodyBeta,
maxAbsDeltaIpr,
meanAbsDeltaIpr:modeCount>0?sumAbsDeltaIpr / modeCount:0,
bestSeparatorMode,
mostScarredA:drumA.mostScarred,
mostScarredB:drumB.mostScarred,
meanIprA:drumA.meanIpr,
meanIprB:drumB.meanIpr,
meanBoundaryWeightA:drumA.meanBoundaryWeight,
meanBoundaryWeightB:drumB.meanBoundaryWeight,
};
}
