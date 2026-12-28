// BGE-small-zh-v1.5. Only return a contiguous span of the original Chinese review.
import * as ort from './ort.wasm.min.mjs';
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href;
let init;
import {candidates} from './evidence.mjs';
function tokenize(vocab,text){
  const ids=[vocab.get('[CLS]')];
  const pieces=text.match(/[\p{Script=Han}\p{P}\p{S}]|[^\s\p{Script=Han}\p{P}\p{S}]+/gu)||[];
  for(const piece of pieces){
    const word=Array.from(piece),part=[];
    for(let lo=0;lo<word.length;){
      let hi=word.length,id;
      for(;hi>lo;hi--){
        id=vocab.get((lo?'##':'')+word.slice(lo,hi).join(''));
        if(id!==undefined)break;
      }
      if(hi===lo){part.length=0;part.push(vocab.get('[UNK]'));break;}
      part.push(id);lo=hi;
    }
    ids.push(...part);
  }
  return [...ids.slice(0,64),vocab.get('[SEP]')];
}
async function encode(runtime,lines){
  const seq=lines.map(t=>tokenize(runtime.vocab,t)),w=Math.max(...seq.map(a=>a.length));
  const shape=[seq.length,w],ids=new BigInt64Array(w*seq.length),mask=new BigInt64Array(ids.length);
  seq.forEach((row,i)=>row.forEach((id,j)=>{ids[i*w+j]=BigInt(id);mask[i*w+j]=1n;}));
  const tensor=data=>new ort.Tensor('int64',data,shape);
  const {last_hidden_state:y}=await runtime.model.run({
    input_ids:tensor(ids),attention_mask:tensor(mask),token_type_ids:tensor(new BigInt64Array(ids.length))
  });
  try{
    return seq.map((_,i)=>{
      const vec=y.data.slice(i*w*512,i*w*512+512),norm=Math.hypot(...vec);
      if(!Number.isFinite(norm)||norm===0)throw Error('invalid embedding');
      return vec.map(x=>x/norm);
    });
  }finally{y.dispose();}
}
export async function buildEngine(bytes,vocabText){
  const model=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
  const vocab=new Map(vocabText.split(/\r?\n/).map((token,i)=>[token,i]));
  const runtime={model,vocab};
  const anchors=await encode(runtime,[
    '背了一周肩带开线，装满以后勒肩，拉链卡住了。',
    '洗了两次没有掉色，穿了一天脚后跟磨破了，实测发现了问题。',
    '实际能装下多大电脑，尺寸、重量和尺码适不适合我？',
    '用过之后发现实物的材质、接缝、颜色和照片有什么差别？',
    '在日常使用时遇到故障，影响使用的限制，具体的缺点。',
    '很有高级感，使用效果也很好，喜欢，满意，推荐，好看，百搭。',
    '五星好评，回购，物流很快，客服态度非常满意。'
  ]);
  const choose=async text=>{
    const options=candidates(text);
    if(!options.length)return '';
    const vectors=await encode(runtime,options.map(o=>o.line));
    for(const [i,v] of vectors.entries()){
      const sim=anchors.map(ref=>ref.reduce((sum,x,k)=>sum+x*v[k],0));
      // Let BGE choose among similarly specific passages. Keep concrete observations ahead of praise.
      options[i].score+=4*(Math.max(...sim.slice(0,5))-.65*Math.max(sim[5],sim[6]));
    }
    const best=options.sort((a,b)=>b.score-a.score)[0].line;
    return text.includes(best)?best:'';
  };
  // Score only observed problems. The model can reorder existing evidence,
  // never add a topic or invent a claim.
  let warningRefs;
  choose.concerns=async rows=>{
    if(!rows.length)return [];
    warningRefs ||= await encode(runtime,[
      '我实际用过之后才发现这个问题，影响了正常使用。',
      '用了几次，带子断了，开线了，拉链卡住，做工有瑕疵。',
      '尺寸和容量有限制，套上保护套后就放不下电脑。',
      '只是担心可能会出问题，实际没有遇到。满意，很好用。'
    ]);
    const vectors=[];
    for(let i=0;i<rows.length;i+=6)
      vectors.push(...await encode(runtime,rows.slice(i,i+6).map(x=>x.excerpt)));
    const ranked=vectors.map((v,i)=>{
      const sim=warningRefs.map(ref=>ref.reduce((a,x,k)=>a+x*v[k],0));
      const q=Math.max(...sim.slice(0,3))-.65*sim[3]+rows[i].weight*.065+Math.min(3,rows[i].count-1)*.12;
      return {i,q};
    });
    return ranked.sort((a,b)=>b.q-a.q).map(x=>x.i);
  };
  return choose;
}
export async function concerns(rows){
  const run=await(init ||= setup());
  return run.concerns(rows);
}
async function setup(){
  const read=async name=>{
    const res=await fetch(new URL(name,import.meta.url));
    if(!res.ok)throw Error('asset missing');
    return res;
  };
  const [bytes,vocab]=await Promise.all([read('zh.onnx').then(r=>r.arrayBuffer()),read('vocab.txt').then(r=>r.text())]);
  return buildEngine(bytes,vocab);
}
export async function summarize(text){
  const run=await(init ||=setup());
  return run(text);
}
