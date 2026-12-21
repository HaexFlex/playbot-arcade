import{unpackMask,decodeChladniGrid}from "./decode_chladni.mjs";
export const BESSEL_J0_1=2.4048255576957727;
export const PLEIJEL_LIMIT=4 / (BESSEL_J0_1*BESSEL_J0_1);
export function extractNodalContour(grid,mask,nx,ny,bbox,includeSegments=false){
const[xmin,xmax,ymin,ymax]=bbox||[0,1,0,1];
const dx=nx>1?(xmax - xmin) / (nx - 1):1;
const dy=ny>1?(ymax - ymin) / (ny - 1):1;
let totalLength=0;
const segs=includeSegments?[]:null;
let modeHasPos=false;
let modeHasNeg=false;
for(let i=0;i<grid.length;i++){
if(!mask[i])continue;
if(grid[i]>0)modeHasPos=true;
else if(grid[i]<0)modeHasNeg=true;
if(modeHasPos&&modeHasNeg)break;
}
if(!modeHasPos||!modeHasNeg){
return{nodalLength:0,segments:includeSegments?new Float32Array(0):null};
}
function hasPosNeighbor(idx){
const x=idx%nx;
const y=(idx / nx)|0;
if(x>0&&mask[idx - 1]&&grid[idx - 1]>0)return true;
if(x + 1<nx&&mask[idx + 1]&&grid[idx + 1]>0)return true;
if(y>0&&mask[idx - nx]&&grid[idx - nx]>0)return true;
if(y + 1<ny&&mask[idx + nx]&&grid[idx + nx]>0)return true;
return false;
}
function interp(a,b){
const denom=a - b;
if(Math.abs(denom)<1e-15)return 0.5;
const t=a / denom;
return t<0?0:t>1?1:t;
}
for(let y=0;y<ny - 1;y++){
const row0=y*nx;
const row1=row0 + nx;
for(let x=0;x<nx - 1;x++){
const i00=row0 + x;
const i10=i00 + 1;
const i01=row1 + x;
const i11=i01 + 1;
if(!mask[i00]||!mask[i10]||!mask[i01]||!mask[i11])continue;
const v00=grid[i00];
const v10=grid[i10];
const v01=grid[i01];
const v11=grid[i11];
const cellHasPos=v00>0||v10>0||v01>0||v11>0;
const cellHasNeg=v00<0||v10<0||v01<0||v11<0;
if(!cellHasNeg)continue;
if(!cellHasPos){
const touchesPos=
(v00===0&&hasPosNeighbor(i00))||
(v10===0&&hasPosNeighbor(i10))||
(v01===0&&hasPosNeighbor(i01))||
(v11===0&&hasPosNeighbor(i11));
if(!touchesPos)continue;
}
const p00=v00>=0?1:0;
const p10=v10>=0?1:0;
const p01=v01>=0?1:0;
const p11=v11>=0?1:0;
const code=p00|(p10<<1)|(p11<<2)|(p01<<3);
if(code===0||code===15)continue;
const x0=xmin + x*dx;
const y0=ymin + y*dy;
const ex=new Float64Array(4);
const ey=new Float64Array(4);
if(p00!==p10){ex[0]=x0 + interp(v00,v10)*dx;ey[0]=y0;}
if(p10!==p11){ex[1]=x0 + dx;ey[1]=y0 + interp(v10,v11)*dy;}
if(p01!==p11){ex[2]=x0 + interp(v01,v11)*dx;ey[2]=y0 + dy;}
if(p00!==p01){ex[3]=x0;ey[3]=y0 + interp(v00,v01)*dy;}
const addSeg=(eA,eB)=>{
const ax=ex[eA],ay=ey[eA],bx=ex[eB],by=ey[eB];
totalLength +=Math.hypot(bx - ax,by - ay);
if(segs)segs.push(ax,ay,bx,by);
};
switch(code){
case 1:case 14:addSeg(0,3);break;
case 2:case 13:addSeg(0,1);break;
case 3:case 12:addSeg(1,3);break;
case 4:case 11:addSeg(1,2);break;
case 6:case 9:addSeg(0,2);break;
case 7:case 8:addSeg(2,3);break;
case 5:{
const center=0.25*(v00 + v10 + v01 + v11);
if(center>0){addSeg(0,1);addSeg(2,3);}
else{addSeg(0,3);addSeg(1,2);}
break;
}
case 10:{
const center=0.25*(v00 + v10 + v01 + v11);
if(center>0){addSeg(0,3);addSeg(1,2);}
else{addSeg(0,1);addSeg(2,3);}
break;
}
}
}
}
return{
nodalLength:totalLength,
segments:segs?Float32Array.from(segs):null,
};
}
export function analyzeNodalMode(grid,mask,opts){
const{
nx,
ny,
bbox=[0,1,0,1],
lambda=0,
modeIndex=1,
bc="dirichlet",
minPixels=4,
epsRel=1e-3,
includeLabels=false,
includeSegments=false,
}=opts;
const n=nx*ny;
let maxAbs=0;
let interiorPixels=0;
for(let i=0;i<n;i++){
if(!mask[i])continue;
interiorPixels++;
const a=Math.abs(grid[i]);
if(a>maxAbs)maxAbs=a;
}
const eps=maxAbs*epsRel;
const visited=new Uint8Array(n);
const rawLabels=includeLabels?new Int32Array(n):null;
const queue=new Int32Array(n);
const rawDomains=[];
let droppedTiny=0;
let posPixels=0;
let negPixels=0;
const[xmin,xmax,ymin,ymax]=bbox;
const dx=nx>1?(xmax - xmin) / (nx - 1):1;
const dy=ny>1?(ymax - ymin) / (ny - 1):1;
for(let i=0;i<n;i++){
if(!mask[i]||visited[i])continue;
const v=grid[i];
if(Math.abs(v)<=eps)continue;
const sgn=v>0?1:-1;
let head=0;
let tail=0;
queue[tail++]=i;
visited[i]=1;
let sumX=0;
let sumY=0;
let peak=v;
while(head<tail){
const cur=queue[head++];
const cx=cur%nx;
const cy=(cur / nx)|0;
sumX +=xmin + cx*dx;
sumY +=ymin + cy*dy;
const cv=grid[cur];
if(Math.abs(cv)>Math.abs(peak))peak=cv;
if(cx>0){
const nb=cur - 1;
if(mask[nb]&&!visited[nb]&&((sgn>0&&grid[nb]>eps)||(sgn<0&&grid[nb]<-eps))){
visited[nb]=1;
queue[tail++]=nb;
}
}
if(cx + 1<nx){
const nb=cur + 1;
if(mask[nb]&&!visited[nb]&&((sgn>0&&grid[nb]>eps)||(sgn<0&&grid[nb]<-eps))){
visited[nb]=1;
queue[tail++]=nb;
}
}
if(cy>0){
const nb=cur - nx;
if(mask[nb]&&!visited[nb]&&((sgn>0&&grid[nb]>eps)||(sgn<0&&grid[nb]<-eps))){
visited[nb]=1;
queue[tail++]=nb;
}
}
if(cy + 1<ny){
const nb=cur + nx;
if(mask[nb]&&!visited[nb]&&((sgn>0&&grid[nb]>eps)||(sgn<0&&grid[nb]<-eps))){
visited[nb]=1;
queue[tail++]=nb;
}
}
}
if(tail>=minPixels){
const rawId=rawDomains.length + 1;
if(rawLabels){
for(let q=0;q<tail;q++)rawLabels[queue[q]]=rawId;
}
if(sgn>0)posPixels +=tail;
else negPixels +=tail;
rawDomains.push({
rawId,
sign:sgn,
pixels:tail,
areaFrac:interiorPixels>0?tail / interiorPixels:0,
centroidX:sumX / tail,
centroidY:sumY / tail,
peakVal:peak,
});
}else{
droppedTiny++;
}
}
rawDomains.sort((a,b)=>b.pixels - a.pixels||b.sign - a.sign);
const remap=new Int32Array(rawDomains.length + 1);
const domains=rawDomains.map((d,idx)=>{
const id=idx + 1;
remap[d.rawId]=id;
return{
id,
sign:d.sign,
pixels:d.pixels,
areaFrac:d.areaFrac,
centroidX:d.centroidX,
centroidY:d.centroidY,
peakVal:d.peakVal,
};
});
if(rawLabels){
for(let i=0;i<n;i++){
const r=rawLabels[i];
if(r>0)rawLabels[i]=remap[r];
}
}
const count=domains.length;
let posCount=0;
let negCount=0;
for(const d of domains){
if(d.sign>0)posCount++;
else negCount++;
}
const courantIndex=bc==="neumann"?modeIndex + 1:modeIndex;
const courantRatio=courantIndex>0?count / courantIndex:0;
const courantOk=count<=courantIndex;
const isCourantSharp=count===courantIndex;
const exceedsPleijel=courantRatio>PLEIJEL_LIMIT;
const signedPixels=posPixels + negPixels;
const posAreaFrac=signedPixels>0?posPixels / signedPixels:0.5;
const contour=extractNodalContour(grid,mask,nx,ny,bbox,includeSegments);
const sqrtLam=lambda>0?Math.sqrt(lambda):0;
const nodalLengthOverSqrtLambda=sqrtLam>0?contour.nodalLength / sqrtLam:0;
return{
k:modeIndex,
courantIndex,
lambda,
count,
posCount,
negCount,
droppedTiny,
courantRatio,
courantOk,
isCourantSharp,
exceedsPleijel,
posAreaFrac,
nodalLength:contour.nodalLength,
nodalLengthOverSqrtLambda,
domains,
labels:rawLabels,
segments:contour.segments,
};
}
export function analyzeDrumNodal(drum,opts={}){
const bc=opts.bc==="neumann"?"neumann":"dirichlet";
const cg=drum.chladni_grid;
const nx=cg.grid_nx;
const ny=cg.grid_ny;
const mask=unpackMask(cg.mask_b64,nx,ny);
const chladniModes=drum.modes.filter((m)=>m&&m.chladni);
const modes=[];
let courantViolations=0;
const courantSharpModes=[];
let sumRatio=0;
let sumYau=0;
let yauCount=0;
for(let i=0;i<chladniModes.length;i++){
const m=chladniModes[i];
const k=m.k??i + 1;
const grid=decodeChladniGrid(m.chladni,mask);
const res=analyzeNodalMode(grid,mask,{
nx,
ny,
bbox:cg.bbox,
lambda:m.lambda,
modeIndex:k,
bc,
minPixels:opts.minPixels??4,
epsRel:opts.epsRel??1e-3,
includeLabels:opts.includeLabels??false,
includeSegments:opts.includeSegments??false,
});
if(!res.courantOk)courantViolations++;
if(res.isCourantSharp)courantSharpModes.push(k);
sumRatio +=res.courantRatio;
if(res.nodalLength>1e-9&&res.nodalLengthOverSqrtLambda>0){
sumYau +=res.nodalLengthOverSqrtLambda;
yauCount++;
}
modes.push(res);
}
return{
drumId:drum.id,
bc,
nx,
ny,
bbox:cg.bbox,
modeCount:modes.length,
courantViolations,
courantSharpModes,
meanCourantRatio:modes.length>0?sumRatio / modes.length:0,
lastRatio:modes.length>0?modes[modes.length - 1].courantRatio:0,
meanYauRatio:yauCount>0?sumYau / yauCount:0,
modes,
};
}
export function comparePairNodal(pairJson,opts={}){
const bc=opts.bc==="neumann"?"neumann":"dirichlet";
const drumA=analyzeDrumNodal(pairJson.drums[0],{...opts,bc});
const drumB=analyzeDrumNodal(pairJson.drums[1],{...opts,bc});
const n=Math.min(drumA.modeCount,drumB.modeCount);
const modes=[];
const diffModes=[];
let l1NodalDist=0;
let maxAbsLengthDiff=0;
for(let i=0;i<n;i++){
const a=drumA.modes[i];
const b=drumB.modes[i];
const deltaCount=a.count - b.count;
const differs=deltaCount!==0;
const deltaNodalLength=a.nodalLength - b.nodalLength;
const denom=Math.max(a.nodalLength,b.nodalLength,1e-12);
const relNodalLengthDiff=Math.abs(deltaNodalLength) / denom;
l1NodalDist +=Math.abs(deltaCount);
if(Math.abs(deltaNodalLength)>maxAbsLengthDiff){
maxAbsLengthDiff=Math.abs(deltaNodalLength);
}
const row={
k:a.k,
courantIndex:a.courantIndex,
lambda:a.lambda,
countA:a.count,
countB:b.count,
deltaCount,
differs,
ratioA:a.courantRatio,
ratioB:b.courantRatio,
sharpA:a.isCourantSharp,
sharpB:b.isCourantSharp,
nodalLengthA:a.nodalLength,
nodalLengthB:b.nodalLength,
deltaNodalLength,
relNodalLengthDiff,
};
modes.push(row);
if(differs){
diffModes.push({
k:a.k,
courantIndex:a.courantIndex,
countA:a.count,
countB:b.count,
deltaCount,
});
}
}
return{
pairId:pairJson.pair_id,
bc,
modeCount:n,
resolved:diffModes.length>0,
firstDiffMode:diffModes.length>0?diffModes[0].k:null,
diffCount:diffModes.length,
diffModes,
l1NodalDist,
maxAbsLengthDiff,
courantViolations:drumA.courantViolations + drumB.courantViolations,
drumA,
drumB,
modes,
};
}
export const NODAL_I18N={
en:{
tab:"Nodal Domains",
title:"Counting Nodal Domains: Resolving Isospectral Twins",
lead:"Even when two drums share every eigenvalue, their nodal domain counts nu_n can differ (Gnutzmann, Smilansky & Sondergaard 2005). Every mode obeys Courant's bound nu_n <= n and asymptotically Pleijel's limit 4/j_{0,1}^2 ~= 0.692.",
resolvedYes:"Resolved by nodal count",
resolvedNo:"Tied on available Chladni modes",
firstDiff:"First split",
courantBound:"Courant bound (nu_n <= n)",
pleijelLine:"Pleijel limit (0.692)",
courantSharp:"Courant-sharp",
nodalLength:"Nodal length L",
yauRatio:"Yau ratio L / sqrt(lambda)",
drumA:"Drum A",
drumB:"Drum B",
dirichlet:"Dirichlet",
neumann:"Neumann",
mode:"Mode",
domains:"Domains",
},
de:{
tab:"Knotengebiete",
title:"Knotengebiete zählen: Isospektrale Zwillinge trennen",
lead:"Selbst wenn zwei Trommeln alle Eigenwerte teilen, kann sich die Anzahl ihrer Knotengebiete nu_n unterscheiden (Gnutzmann, Smilansky & Sondergaard 2005). Jede Mode erfüllt Courants Schranke nu_n <= n und asymptotisch Pleijels Grenze 4/j_{0,1}^2 ~= 0,692.",
resolvedYes:"Durch Knotenzahl getrennt",
resolvedNo:"Gleichstand auf verfügbaren Chladni-Moden",
firstDiff:"Erste Trennung",
courantBound:"Courant-Schranke (nu_n <= n)",
pleijelLine:"Pleijel-Grenze (0,692)",
courantSharp:"Courant-scharf",
nodalLength:"Knotenlänge L",
yauRatio:"Yau-Verhältnis L / sqrt(lambda)",
drumA:"Trommel A",
drumB:"Trommel B",
dirichlet:"Dirichlet",
neumann:"Neumann",
mode:"Mode",
domains:"Gebiete",
},
};
