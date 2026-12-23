// A conservative colour mask for a single leaf. Keep interior lesions regardless of hue.
function prepareLeaf(image){
 const scale=512/Math.max(image.width,image.height);
 const src=document.createElement('canvas');
 const w=src.width=Math.max(1,Math.round(image.width*scale));
 const h=src.height=Math.max(1,Math.round(image.height*scale));
 if(Math.min(w,h)<64)return null;
 const c=src.getContext('2d');
 c.drawImage(image,0,0,w,h);
 const pixels=c.getImageData(0,0,w,h),data=pixels.data,n=w*h;
 const mask=new Uint8Array(n),queue=new Int32Array(n);
 // On a near-black backdrop, keep pale and brown edges connected to the leaf.
 let dark=0;
 for(let x=0;x<w;x++){
  for(const i of [x,n-w+x])if(Math.max(...data.subarray(i*4,i*4+3))<32)dark++;
 }
 const blackBackdrop=dark>w*1.6;
 for(let i=0;i<n;i++){
  const j=4*i,r=data[j],g=data[j+1],b=data[j+2];
  if(data[j+3]<=128)continue;
  const green=g>35 && g>b+10 && g>r*.82 && g-b>g*.11;
  if(blackBackdrop?Math.max(r,g,b)>45:green)mask[i]=1;
 }
 // Flood-fill without crossing row boundaries. A second pass marks exterior background.
 function fill(start,from,to){
  let end=0;
  function push(i){if(mask[i]===from){mask[i]=to;queue[end++]=i}}
  push(start);
  for(let k=0;k<end;k++){
   const i=queue[k],x=i%w;
   if(x)push(i-1);
   if(x<w-1)push(i+1);
   if(i>=w)push(i-w);
   if(i<n-w)push(i+w);
  }
  return end;
 }
 let best=0,runner=0,leaf;
 for(let i=0;i<n;i++){
  if(mask[i]!==1)continue;
  const size=fill(i,1,2);
  if(size<n*.025)continue;
  let sx=0,sy=0;
  for(let k=0;k<size;k++){sx+=queue[k]%w;sy+=Math.floor(queue[k]/w)}
  const distance=Math.hypot(sx/size/w-.5,sy/size/h-.5);
  const rank=size/(1+6*distance);
  if(rank>best){runner=best;best=rank;leaf=queue.slice(0,size)}
  else runner=Math.max(runner,rank);
 }
 if(!leaf||runner>best*.7||leaf.length>n*.84)return null;
 mask.fill(0);
 let left=w,right=0,top=h,bottom=0,border=0;
 for(const i of leaf){
  const x=i%w,y=Math.floor(i/w);
  if(!x||x===w-1||!y||y===h-1)border++;
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y);bottom=Math.max(bottom,y);
  mask[i]=1;
 }
 const width=right-left+1,height=bottom-top+1;
 if(border>(w+h)*.12||leaf.length<width*height*.25||Math.min(width,height)<40)return null;
 for(let x=0;x<w;x++){fill(x,0,2);fill(n-w+x,0,2)}
 for(let y=0;y<h;y++){fill(y*w,0,2);fill(y*w+w-1,0,2)}
 for(let i=0;i<n;i++)if(mask[i]===2)data[i*4+3]=0;
 c.putImageData(pixels,0,0);
 const out=document.createElement('canvas');
 out.width=out.height=256;
 const dest=out.getContext('2d'),s=232/Math.max(width,height);
 dest.fillStyle='#99989b';dest.fillRect(0,0,256,256);
 dest.drawImage(src,left,top,width,height,(256-width*s)/2,(256-height*s)/2,width*s,height*s);
 return out;
}
