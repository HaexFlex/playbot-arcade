import{PLEIJEL_LIMIT,comparePairNodal}from "./nodal_lab.mjs";
const $=(id)=>document.getElementById(id);
const COL=["#c2410c","#1d4ed8"];
const POS=["#f97316","#f59e0b","#ef4444","#fb923c","#eab308","#e11d48","#d97706","#fb7185"];
const NEG=["#2563eb","#0891b2","#4f46e5","#0284c7","#0d9488","#6366f1","#0369a1","#14b8a6"];
const I18N={
"de-CH":{
tab:"Knotengebiete",
title:"Knotengebiete zählen: Isospektrale Zwillinge trennen",
lead:"Selbst bei identischem Spektrum können sich die Knotengebiete ν_n zweier Zwillinge unterscheiden (Gnutzmann, Smilansky & Sondergaard 2005). Jede Mode erfüllt Courants Schranke ν_n ≤ n und asymptotisch Pleijels Grenze 4/j₀,₁² ≈ 0,692.",
pair:"Aktives Zwillingspaar",bc:"Randbedingung",dir:"Dirichlet",neu:"Neumann",
mode:"Mode",jmp:"Erste Trennung",yes:"Durch Knotenzahl getrennt",
no:"Gleichstand auf verfügbaren Chladni-Moden",fd:"Erste Trennung",dm:"Getrennte Moden",
l1:"L₁-Knotenabstand ∑|Δν|",cv:"Courant-Verletzungen",none:"keine",
dA:"Trommel A",dB:"Trommel B",sharp:"Courant-scharf",
ct:"Courant- & Pleijel-Diagramm (ν_n / n über Mode n)",
ch:"Klicke einen Punkt im Diagramm oder eine Zeile in der Tabelle, um die Mode zu wechseln.",
lA:"Trommel A (ν_n / n)",lB:"Trommel B (ν_n / n)",lC:"Courant-Schranke (1,00)",
lP:"Pleijel-Grenze (0,692)",lS:"Trennung (ν_A ≠ ν_B)",tt:"GSS-Vergleich aller Chladni-Moden",
nn:"Neumann: die konstante Nullmode λ₀ = 0 ist Eigenfunktion n = 1, daher hat Mode k den Courant-Index n = k + 1.",
lp:"Positive Gebiete (+)",ln:"Negative Gebiete (−)",lz:"Knotenlinie (u = 0)",
},
en:{
tab:"Nodal Domains",
title:"Counting Nodal Domains: Resolving Isospectral Twins",
lead:"Even with identical spectra, two isospectral twins can differ in their nodal domain count ν_n (Gnutzmann, Smilansky & Sondergaard 2005). Every mode obeys Courant's bound ν_n ≤ n and asymptotically Pleijel's limit 4/j₀,₁² ≈ 0.692.",
pair:"Active twin pair",bc:"Boundary condition",dir:"Dirichlet",neu:"Neumann",
mode:"Mode",jmp:"First split",yes:"Resolved by nodal count",
no:"Tied on available Chladni modes",fd:"First split",dm:"Split modes",
l1:"L₁ nodal distance ∑|Δν|",cv:"Courant violations",none:"none",
dA:"Drum A",dB:"Drum B",sharp:"Courant-sharp",
ct:"Courant & Pleijel Chart (ν_n / n vs. mode n)",
ch:"Click any point on the chart or row in the table to jump to that mode.",
lA:"Drum A (ν_n / n)",lB:"Drum B (ν_n / n)",lC:"Courant bound (1.00)",
lP:"Pleijel limit (0.692)",lS:"Split (ν_A ≠ ν_B)",tt:"GSS Mode-by-Mode Comparison",
nn:"Neumann: the constant zero mode λ₀ = 0 is eigenfunction n = 1, so mode k has Courant index n = k + 1.",
lp:"Positive domains (+)",ln:"Negative domains (−)",lz:"Nodal contour (u = 0)",
},
};
const MAP=[
["tab-nodal","tab"],["nd-title","title"],["nd-lead","lead"],["nd-pair-lbl","pair"],
["nd-bc-lbl","bc"],["nd-bc-dir","dir"],["nd-bc-neu","neu"],["nd-mode-lbl","mode"],
["nd-drum-a-lbl","dA"],["nd-drum-b-lbl","dB"],["nd-leg-pos","lp"],["nd-leg-neg","ln"],
["nd-leg-zero","lz"],["nd-chart-title","ct"],["nd-chart-hint","ch"],["nd-leg-a","lA"],
["nd-leg-b","lB"],["nd-leg-courant","lC"],["nd-leg-pleijel","lP"],["nd-leg-split","lS"],
["nd-tbl-title","tt"],
];
let deps=null;
const st={pairId:null,geo:null,neu:null,bc:"dirichlet",cmp:null,idx:0,pts:[],badges:[[],[]]};
const lang=()=>(deps.getLang()==="en"?"en":"de-CH");
const T=(k)=>I18N[lang()][k];
const num=(v,d)=>(!Number.isFinite(v)?"—":lang()==="de-CH"?v.toFixed(d).replace(".",","):v.toFixed(d));
function fit(c,hc){
const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.max(120,Math.round(c.getBoundingClientRect().width||c.width||300)),h=hc||w;
c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
const ctx=c.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
return{ctx,w,h};
}
function tfBox(b,w,h,p){
const dx=Math.max(b[1]- b[0],1e-6),dy=Math.max(b[3]- b[2],1e-6);
const s=Math.min((w - 2*p) / dx,(h - 2*p) / dy);
const ox=(w - dx*s) / 2 - b[0]*s,oy=(h + dy*s) / 2 + b[2]*s;
return{s,toS:(x,y)=>[ox + x*s,oy - y*s]};
}
function tracePoly(ctx,poly,tf){
ctx.beginPath();
poly.forEach(([x,y],i)=>{const[sx,sy]=tf.toS(x,y);if(i)ctx.lineTo(sx,sy);else ctx.moveTo(sx,sy);});
ctx.closePath();
}
function rebuild(){
const pj=st.bc==="neumann"&&st.neu?st.neu:st.geo;
if(!pj){st.cmp=null;return;}
st.cmp=comparePairNodal(pj,{bc:st.bc,includeLabels:true,includeSegments:true});
if(st.idx>=st.cmp.modeCount)st.idx=Math.max(0,st.cmp.modeCount - 1);
const sl=$("nd-mode-slider");
if(sl){sl.min="1";sl.max=String(Math.max(1,st.cmp.modeCount));sl.value=String(st.idx + 1);}
}
function computeBadges(m,dr,tf,w,h){
if(!m||!m.domains||!m.domains.length)return[];
const r=w<220?7:8.5,pad=r + 2,[x0,x1,y0,y1]=dr.bbox;
const nx=dr.nx,ny=dr.ny,N=nx*ny,lbl=m.labels;
const dx=nx>1?(x1 - x0) / (nx - 1):1,dy=ny>1?(y1 - y0) / (ny - 1):1;
const anchors=new Map();
if(lbl&&lbl.length===N){
const dist=new Uint16Array(N),q=new Int32Array(N);
let qh=0,qt=0;
for(let y=0;y<ny;y++){
const row=y*nx;
for(let x=0;x<nx;x++){
const i=row + x,id=lbl[i];
if(!id)continue;
if(x===0||x===nx - 1||y===0||y===ny - 1||
lbl[i - 1]!==id||lbl[i + 1]!==id||lbl[i - nx]!==id||lbl[i + nx]!==id){
dist[i]=1;q[qt++]=i;
}
}
}
while(qh<qt){
const u=q[qh++],id=lbl[u],nd=dist[u]+ 1,ux=u%nx,uy=(u - ux) / nx;
if(ux>0&&lbl[u - 1]===id&&!dist[u - 1]){dist[u - 1]=nd;q[qt++]=u - 1;}
if(ux + 1<nx&&lbl[u + 1]===id&&!dist[u + 1]){dist[u + 1]=nd;q[qt++]=u + 1;}
if(uy>0&&lbl[u - nx]===id&&!dist[u - nx]){dist[u - nx]=nd;q[qt++]=u - nx;}
if(uy + 1<ny&&lbl[u + nx]===id&&!dist[u + nx]){dist[u + nx]=nd;q[qt++]=u + nx;}
}
const domById=new Map(m.domains.map((d)=>[d.id,d]));
for(let y=0;y<ny;y++){
const wy=y0 + y*dy,row=y*nx;
for(let x=0;x<nx;x++){
const i=row + x,id=lbl[i];
if(!id)continue;
const d=domById.get(id);
if(!d||d.pixels<8)continue;
const wx=x0 + x*dx,c2=(wx - d.centroidX)**2 +(wy - d.centroidY)**2;
const prev=anchors.get(id);
if(!prev||dist[i]>prev.d||(dist[i]===prev.d&&c2<prev.c2)){
anchors.set(id,{d:dist[i],c2,wx,wy});
}
}
}
}
const list=[];
for(const d of m.domains){
if(d.pixels<8)continue;
const a=anchors.get(d.id);
const[ax,ay]=tf.toS(a?a.wx:d.centroidX,a?a.wy:d.centroidY);
list.push({id:d.id,ax,ay,x:Math.max(pad,Math.min(w - pad,ax)),y:Math.max(pad,Math.min(h - pad,ay)),r});
}
const minD=2*r + 2.5;
for(let it=0;it<40;it++){
let moved=false;
for(let i=0;i<list.length;i++){
for(let j=i + 1;j<list.length;j++){
const a=list[i],b=list[j];
let vx=b.x - a.x,vy=b.y - a.y,dd=Math.hypot(vx,vy);
if(dd<minD){
if(dd<1e-3){const ang=((a.id*1.618 + b.id)%6.2832);vx=Math.cos(ang);vy=Math.sin(ang);dd=1;}
const push=(minD - dd)*0.52,px=(vx / dd)*push,py=(vy / dd)*push;
a.x -=px;a.y -=py;b.x +=px;b.y +=py;moved=true;
}
}
}
for(const b of list){
b.x=Math.max(pad,Math.min(w - pad,b.x));
b.y=Math.max(pad,Math.min(h - pad,b.y));
}
if(!moved)break;
}
return list;
}
function drawDrum(di){
const c=$(di?"nd-canvas-b":"nd-canvas-a");
if(!c||!st.cmp||!st.geo)return;
const dr=di?st.cmp.drumB:st.cmp.drumA,m=dr.modes[st.idx],poly=st.geo.drums[di].polygon;
const{ctx,w,h}=fit(c),tf=tfBox(dr.bbox,w,h,12);
ctx.save();
tracePoly(ctx,poly,tf);
ctx.fillStyle="#fbf7ec";ctx.fill();ctx.clip();
if(m&&m.labels){
const[x0,x1,y0,y1]=dr.bbox;
const dx=dr.nx>1?(x1 - x0) / (dr.nx - 1):1,dy=dr.ny>1?(y1 - y0) / (dr.ny - 1):1;
const cw=Math.max(1,dx*tf.s)+ 0.8,ch=Math.max(1,dy*tf.s)+ 0.8;
const cm=new Map();
let pi=0,ni=0;
for(const d of m.domains)cm.set(d.id,d.sign>0?POS[pi++%8]:NEG[ni++%8]);
ctx.globalAlpha=0.82;
for(let y=0;y<dr.ny;y++){
const wy=y0 + y*dy,row=y*dr.nx;
for(let x=0;x<dr.nx;x++){
const id=m.labels[row + x];
if(!id)continue;
const[sx,sy]=tf.toS(x0 + x*dx,wy);
ctx.fillStyle=cm.get(id)||"#94a3b8";
ctx.fillRect(sx - cw / 2,sy - ch / 2,cw,ch);
}
}
ctx.globalAlpha=1;
}
if(m&&m.segments&&m.segments.length>=4){
ctx.strokeStyle="#18202c";ctx.lineWidth=1.6;ctx.beginPath();
const s=m.segments;
for(let i=0;i<s.length;i +=4){
const[a,b]=tf.toS(s[i],s[i + 1]),[e,f]=tf.toS(s[i + 2],s[i + 3]);
ctx.moveTo(a,b);ctx.lineTo(e,f);
}
ctx.stroke();
}
ctx.restore();
tracePoly(ctx,poly,tf);
ctx.lineWidth=st.bc==="neumann"?3:2;
ctx.strokeStyle=st.bc==="neumann"?"#7c5cbf":"#18202c";
ctx.setLineDash(st.bc==="neumann"?[6,3]:[]);ctx.stroke();ctx.setLineDash([]);
const badges=computeBadges(m,dr,tf,w,h);
st.badges[di]=badges;
if(badges.length){
const r=badges[0].r;
ctx.font=(r<8?"700 9.5px":"700 11px")+ " system-ui, sans-serif";
ctx.textAlign="center";ctx.textBaseline="middle";
for(const b of badges){
if(Math.hypot(b.x - b.ax,b.y - b.ay)>r*1.3){
ctx.strokeStyle="rgba(24,32,44,0.65)";ctx.lineWidth=1.2;
ctx.beginPath();ctx.moveTo(b.ax,b.ay);ctx.lineTo(b.x,b.y);ctx.stroke();
}
ctx.fillStyle="rgba(24,32,44,0.86)";ctx.beginPath();ctx.arc(b.x,b.y,r,0,6.2832);ctx.fill();
ctx.fillStyle="#fff";ctx.fillText(String(b.id),b.x,b.y + 0.5);
}
}
const el=$(di?"nd-stats-b":"nd-stats-a");
if(el&&m){
el.textContent="ν = " + m.count + " (+" + m.posCount + "/−" + m.negCount + ") · ν/n = " + num(m.courantRatio,2)+
" · L = " + num(m.nodalLength,2)+ " · L/√λ = " + num(m.nodalLengthOverSqrtLambda,2)+(m.isCourantSharp?" · " + T("sharp"):"");
}
}
function drawChart(){
const c=$("nd-chart");
if(!c||!st.cmp||!st.cmp.modes.length)return;
const W=Math.round(c.getBoundingClientRect().width||600);
const{ctx,w,h}=fit(c,W<520?210:250);
const rows=st.cmp.modes,p={l:42,r:16,t:18,b:28},pw=w - p.l - p.r,ph=h - p.t - p.b;
const n0=rows[0].courantIndex,n1=Math.max(n0 + 1,rows[rows.length - 1].courantIndex);
const X=(n)=>p.l +((n - n0) / (n1 - n0))*pw;
const Y=(y)=>p.t + ph - Math.min(1.08,Math.max(0,y)) / 1.08*ph;
ctx.font="11px system-ui, sans-serif";ctx.strokeStyle="#e3dccb";ctx.fillStyle="#5a6475";ctx.lineWidth=1;
for(const yv of[0,0.25,0.5,0.75,1]){
const sy=Y(yv);ctx.beginPath();ctx.moveTo(p.l,sy);ctx.lineTo(p.l + pw,sy);ctx.stroke();
ctx.textAlign="right";ctx.fillText(num(yv,2),p.l - 5,sy + 4);
}
const sxStep=rows.length>10?2:1;
for(let i=0;i<rows.length;i +=sxStep){
const sx=X(rows[i].courantIndex);ctx.beginPath();ctx.moveTo(sx,p.t);ctx.lineTo(sx,p.t + ph);ctx.stroke();
ctx.textAlign="center";ctx.fillText(String(rows[i].courantIndex),sx,h - 8);
}
ctx.textAlign="left";ctx.fillText("ν_n / n",4,p.t - 5);
st.pts=rows.map((r,i)=>{
const sx=X(r.courantIndex);
if(r.differs){ctx.fillStyle="rgba(217,119,6,0.14)";ctx.fillRect(sx - 7,p.t,14,ph);}
if(i===st.idx){ctx.strokeStyle="rgba(24,32,44,0.45)";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(sx,p.t);ctx.lineTo(sx,p.t + ph);ctx.stroke();}
return{idx:i,x:sx};
});
for(const[yv,col,d]of[[1,"#18202c",[5,4]],[PLEIJEL_LIMIT,"#15803d",[3,3]]]){
const sy=Y(yv);ctx.save();ctx.strokeStyle=col;ctx.lineWidth=1.6;ctx.setLineDash(d);
ctx.beginPath();ctx.moveTo(p.l,sy);ctx.lineTo(p.l + pw,sy);ctx.stroke();ctx.restore();
}
for(const[k,col,d]of[["ratioA",COL[0],[]],["ratioB",COL[1],[5,3]]]){
ctx.save();ctx.strokeStyle=col;ctx.lineWidth=2;ctx.setLineDash(d);ctx.beginPath();
rows.forEach((r,i)=>{const a=X(r.courantIndex),b=Y(r[k]);if(i)ctx.lineTo(a,b);else ctx.moveTo(a,b);});
ctx.stroke();ctx.restore();
rows.forEach((r,i)=>{ctx.fillStyle=col;ctx.beginPath();ctx.arc(X(r.courantIndex),Y(r[k]),i===st.idx?5:3.2,0,6.2832);ctx.fill();});
}
}
function renderMeta(){
const c=st.cmp,cur=c.modes[st.idx];
const ro=$("nd-mode-readout");
if(ro&&cur)ro.textContent="k = " + cur.k + " (n = " + cur.courantIndex + ", λ = " + num(cur.lambda,2)+ ")";
const bg=$("nd-verdict-badge");
if(bg){bg.textContent=c.resolved?T("yes"):T("no");bg.className="badge " +(c.resolved?"ok":"");}
const jb=$("nd-jump-split");
if(jb){jb.disabled=!c.resolved;jb.textContent=T("jmp")+(c.firstDiffMode?" (k = " + c.firstDiffMode + ")":"");}
const nn=$("nd-neu-note");
if(nn){nn.hidden=st.bc!=="neumann";nn.textContent=T("nn");}
const f=c.diffModes[0];
const kpis=[
[T("fd"),f?"k = " + f.k + " (" + f.countA + " vs. " + f.countB + ")":T("none")],
[T("dm"),c.diffCount + " / " + c.modeCount],
[T("l1"),String(c.l1NodalDist)],
[T("cv"),c.courantViolations + " / " +(2*c.modeCount)],
];
const met=$("nd-metrics");
if(met)met.innerHTML=kpis.map(([k,v])=>'<div class="bil-kpi"><span>' + k + '</span><strong>' + v + '</strong></div>').join("");
const tb=$("nd-tbody");
if(tb)tb.innerHTML=c.modes.map((r,i)=>{
const cls=(i===st.idx?"nd-row-active ":"")+(r.differs?"nd-row-split":"");
return '<tr class="' + cls.trim()+ '" data-idx="' + i + '"><td>' + r.k + ' (' + r.courantIndex + ')</td><td>' +
num(r.lambda,2)+ '</td><td>' + r.countA + '</td><td>' + r.countB + '</td><td><strong>' +(r.deltaCount>0?"+":"")+ r.deltaCount +
'</strong></td><td>' + num(r.nodalLengthA,2)+ '</td><td>' + num(r.nodalLengthB,2)+ '</td></tr>';
}).join("");
}
function paint(){if(!st.cmp)return;drawDrum(0);drawDrum(1);drawChart();renderMeta();}
function setIdx(i){
if(!st.cmp||!st.cmp.modeCount)return;
st.idx=Math.max(0,Math.min(st.cmp.modeCount - 1,i));
const sl=$("nd-mode-slider");if(sl)sl.value=String(st.idx + 1);
paint();
}
function setBc(bc){
if((bc!=="dirichlet"&&bc!=="neumann")||(st.bc===bc&&st.cmp))return;
st.bc=bc;
document.querySelectorAll("#view-nodal [data-nd-bc]").forEach((b)=>{
const on=b.dataset.ndBc===bc;b.classList.toggle("active",on);b.setAttribute("aria-checked",String(on));
});
rebuild();paint();
}
export function refreshNodalLang(){
if(!deps)return;
for(const[id,k]of MAP){const el=$(id);if(el)el.textContent=T(k);}
if(deps.isObstruction()){
const o=deps.getObstructionTexts();
for(const[id,v]of[["nd-obs-title",o.title],["nd-obs-badge",o.badge],["nd-obs-body",o.body],["nd-obs-alg",o.algebra],["nd-obs-back",o.back]]){
const el=$(id);if(el)el.textContent=v;
}
}
if(deps.isActive()&&st.cmp)paint();
}
export async function renderNodal(){
if(!deps)return;
const obs=deps.isObstruction(),oe=$("nd-obstruction"),be=$("nd-body");
if(oe)oe.hidden=!obs;
if(be)be.hidden=obs;
refreshNodalLang();
if(obs)return;
const pid=deps.getPairId();
if(!pid)return;
if(st.pairId!==pid||!st.geo){
st.pairId=pid;
const[geo,neu]=await Promise.all([deps.fetchDirichlet(pid),deps.fetchNeumann(pid).catch(()=>null)]);
if(st.pairId!==pid)return;
st.geo=geo;st.neu=neu;st.idx=0;
const nb=$("nd-bc-neu");if(nb)nb.disabled=!neu;
if(!neu&&st.bc==="neumann")st.bc="dirichlet";
const pn=$("nd-pair-name");if(pn)pn.textContent=geo.pair_id +(geo.family?" (" + geo.family + ")":"");
rebuild();
if(st.cmp&&st.cmp.firstDiffMode){
const i=st.cmp.modes.findIndex((m)=>m.k===st.cmp.firstDiffMode);
if(i>=0)st.idx=i;
}
const sl=$("nd-mode-slider");if(sl)sl.value=String(st.idx + 1);
}
paint();
}
export function resizeNodal(){if(deps&&deps.isActive()&&st.cmp&&!deps.isObstruction())paint();}
export function getNodalState(){
return{
pairId:st.pairId,bc:st.bc,modeIdx:st.idx,
modeCount:st.cmp?st.cmp.modeCount:0,resolved:st.cmp?st.cmp.resolved:false,
firstDiffMode:st.cmp?st.cmp.firstDiffMode:null,diffCount:st.cmp?st.cmp.diffCount:0,
l1NodalDist:st.cmp?st.cmp.l1NodalDist:0,courantViolations:st.cmp?st.cmp.courantViolations:0,
currentMode:st.cmp&&st.cmp.modes[st.idx]?st.cmp.modes[st.idx]:null,
badges:st.badges,
};
}
export function initNodalView(d){
deps=d;
document.querySelectorAll("#view-nodal [data-nd-bc]").forEach((b)=>b.addEventListener("click",()=>setBc(b.dataset.ndBc)));
const sl=$("nd-mode-slider");if(sl)sl.addEventListener("input",()=>setIdx(Number(sl.value)- 1));
const p=$("nd-mode-prev"),n=$("nd-mode-next");
if(p)p.addEventListener("click",()=>setIdx(st.idx - 1));
if(n)n.addEventListener("click",()=>setIdx(st.idx + 1));
const j=$("nd-jump-split");
if(j)j.addEventListener("click",()=>{if(st.cmp&&st.cmp.firstDiffMode){const i=st.cmp.modes.findIndex((m)=>m.k===st.cmp.firstDiffMode);if(i>=0)setIdx(i);}});
const tb=$("nd-tbody");
if(tb)tb.addEventListener("click",(e)=>{const tr=e.target.closest("tr[data-idx]");if(tr)setIdx(Number(tr.dataset.idx));});
const ch=$("nd-chart");
if(ch)ch.addEventListener("click",(e)=>{
if(!st.pts.length)return;
const x=e.clientX - ch.getBoundingClientRect().left;
let best=st.pts[0],bd=Infinity;
for(const pt of st.pts){const dd=Math.abs(pt.x - x);if(dd<bd){bd=dd;best=pt;}}
setIdx(best.idx);
});
refreshNodalLang();
}
