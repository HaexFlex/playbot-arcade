/* WW5R v1 decoder (docs/W5-recording.md). Browser: window.WW5R.decode(u8) ; node: require('./ww5r.js').decode(u8). */
(function(root){
function b64ToU8(s){if(typeof atob==='function'){var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}return new Uint8Array(Buffer.from(s,'base64'));}
function decode(u){
  if(u[0]!==87||u[1]!==87||u[2]!==53||u[3]!==82)throw new Error('not WW5R');
  var dv=new DataView(u.buffer,u.byteOffset,u.byteLength),p=4,R={plants:[],pops:[],frames:[]},prev=null;
  function runs(o,n){var v=new Uint8Array(n),k=0,e=o.p+o.len;while(o.p<e){var c=u[o.p++],x=u[o.p++];for(var j=0;j<c&&k<n;j++)v[k++]=x;}if(k!==n)throw new Error('rle size '+k+'/'+n);return v;}
  while(p<u.length){
    var tag=String.fromCharCode(u[p]),len=dv.getUint32(p+1,true),q=p+5,end=q+len;p=end;
    if(end>u.length)throw new Error('truncated chunk '+tag);
    if(tag==='H'){var f=[];for(var i=0;i<7;i++)f.push(dv.getUint16(q+2*i,true));
      R.v=f[0];R.w=f[1];R.h=f[2];R.bw=f[3];R.bh=f[4];R.pw=f[5];R.ph=f[6];R.nreg=u[q+14];R.nkinds=u[q+15];R.fpd=u[q+16];R.thr=u[q+17];
      R.maxDots=dv.getUint16(q+18,true);R.kfEvery=dv.getUint16(q+20,true);R.qmax=dv.getUint32(q+22,true);prev=new Uint8Array(R.pw*R.ph);
      if(R.v!==1)throw new Error('version '+R.v);}
    else if(tag==='B'){var np=u[q],pal=[];for(var i=0;i<np;i++)pal.push([u[q+1+3*i],u[q+2+3*i],u[q+3+3*i]]);R.palette=pal;var o={p:q+1+3*np};
      o.len=dv.getUint32(o.p,true);o.p+=4;R.biome=runs(o,R.bw*R.bh);o.len=dv.getUint32(o.p,true);o.p+=4;R.region=runs(o,R.bw*R.bh);}
    else if(tag==='P'){var day=dv.getUint16(q,true),key=u[q+2],r=q+3,k=0,n=R.pw*R.ph,cur=new Uint8Array(key?n:prev);
      if(key)cur.fill(0);
      while(r<end){var t=u[r++];if(t<128){for(var j=0;j<=t;j++){cur[k]=(cur[k]+u[r++])&255;k++;}}else k+=t-127;}
      if(k!==n)throw new Error('plant size '+k+'/'+n+' day '+day);prev=cur;R.plants.push({day:day,key:!!key,f:cur});}
    else if(tag==='N'){var day=dv.getUint16(q,true),c=[];for(var r=q+2;r<end;r+=4)c.push(dv.getUint32(r,true));R.pops.push({day:day,c:c});}
    else if(tag==='C'){var day=dv.getUint16(q,true),sub=u[q+2],n=dv.getUint16(q+3,true),b=q+5,xs=new Uint16Array(n),ys=new Uint16Array(n),ks=new Uint8Array(n);
      for(var i=0;i<n;i++){xs[i]=dv.getUint16(b+2*i,true);ys[i]=dv.getUint16(b+2*n+2*i,true);ks[i]=u[b+4*n+i];}
      R.frames.push({day:day,sub:sub,t:day-1+sub/R.fpd,x:xs,y:ys,k:ks});}
    else if(tag==='E'){R.endDays=dv.getUint32(q,true);R.endFrames=dv.getUint32(q+4,true);}
    /* unknown tags are skipped (forward compatible) */
  }
  if(R.endDays!==R.plants.length||R.endFrames!==R.frames.length)throw new Error('end counts mismatch');
  return R;
}
var api={decode:decode,b64ToU8:b64ToU8};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WW5R=api;
})(this);
