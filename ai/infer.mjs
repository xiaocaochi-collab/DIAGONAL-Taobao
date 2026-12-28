// Local inference only. The CLIP text encoder was run at build time on fixed prompts.
import * as ort from './ort.wasm.min.mjs';
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href;
const cache=new Map();
let resources;
async function init() {
  const read=async f=>{
    const res=await fetch(new URL(f,import.meta.url));
    if(!res.ok)throw Error('missing resource');
    return res;
  };
  const [model,{direction}]=await Promise.all([
    read('vision.onnx').then(r=>r.arrayBuffer()).then(b=>ort.InferenceSession.create(b,{executionProviders:['wasm']})),
    read('style.json').then(r=>r.json())
  ]);
  if(direction.length!==512 || !direction.every(Number.isFinite))throw Error('style');
  return {model,direction};
}
const size=224, n=size*size;
const mean=[0.48145466,0.4578275,0.40821073], sd=[0.26862954,0.26130258,0.27577711];
export async function embed(blob,{model,direction}) {
  const image=await createImageBitmap(blob);
  const canvas=new OffscreenCanvas(size,size), ctx=canvas.getContext('2d',{alpha:false});
  try {
    const {width:w,height:h}=image, a=Math.min(w,h);
    if(a<32||w*h>32000000) throw Error('size');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,(w-a)/2,(h-a)/2,a,a,0,0,size,size);
  } finally {image.close();}
  const data=ctx.getImageData(0,0,size,size).data;
  const px=new Float32Array(n*3);
  for(let c=0;c<3;c++) for(let i=0;i<n;i++) px[c*n+i]=(data[4*i+c]/255-mean[c])/sd[c];
  const result=await model.run({pixel_values:new ort.Tensor('float32',px,[1,3,size,size])});
  const vec=result.image_embeds.data.slice();
  result.image_embeds.dispose();
  const score=dot(vec,direction);
  if(!Number.isFinite(score)||vec.length!==512)throw Error('inference');
  return {score,vec};
}
function dot(a,b){let sum=0;for(let i=0;i<a.length;i++)sum+=a[i]*b[i];return sum}
export function allowed(raw){
  try{
    const u=new URL(raw);
    return typeof raw==='string'&&raw.length<=2048&&u.protocol==='https:'&&
      !u.username&&!u.password&&!u.port&&u.hostname.endsWith('.alicdn.com')&&
      /\.(?:jpg|jpeg|png|webp|avif|heic)(?:[_.]|$)/i.test(u.pathname);
  }catch{return false}
}
async function photo(raw){
  if(!allowed(raw))throw Error('invalid');
  const res=await fetch(raw,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(4500)});
  if(!res.ok||!/^image\/(?:jpe?g|png|webp|avif|heic)/i.test(res.headers.get('content-type')||'')||Number(res.headers.get('content-length'))>6000000)throw Error('photo');
  const blob=await res.blob();
  if(blob.size>6000000)throw Error('image too large');
  return blob;
}
export async function scoreBatch(urls,loader=photo) {
  const runtime=await (resources ||= init());
  const results=[];
  // Fetch at most two thumbnails at a time, keep model execution serial.
  for(let i=0;i<urls.length;i+=2){
    const pair=urls.slice(i,i+2);
    const blobs=await Promise.all(pair.map(async url=>{
      if(cache.has(url))return null;
      try{return await loader(url);}catch{return null;}
    }));
    for(const [j,url] of pair.entries()){
      let value=cache.get(url);
      if(!value&&blobs[j]){
        try{value=await embed(blobs[j],runtime);}catch{results.push(null);continue;}
        cache.set(url,value);
        if(cache.size>320)cache.delete(cache.keys().next().value);
      }
      results.push(value||null);
    }
  }
  return results.map((a,i)=>a?{score:a.score,similar:results.map((b,j)=>b&&i!==j&&dot(a.vec,b.vec)>.965?j:-1).filter(j=>j>=0)}:null);
}
