import {scoreBatch} from './infer.mjs';
import {summarize,concerns} from './summary.mjs';
let photos=Promise.resolve(),reviews=Promise.resolve(),jobs=0,idle;
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id || sender.tab)return;
  const text=msg?.type==='diagonal:extract'&&typeof msg.text==='string'&&msg.text.length<=1200;
  const vision=msg?.type==='diagonal:infer'&&Array.isArray(msg.urls)&&msg.urls.length<=9;
  const tips=msg?.type==='diagonal:issues'&&Array.isArray(msg.rows)&&msg.rows.length<=20;
  if(!text&&!vision&&!tips)return;
  clearTimeout(idle);
  jobs++;
  function done(){
    if(!--jobs)idle=setTimeout(()=>window.close(),90000);
  }
  // A short review shouldn't wait for an entire batch of CDN images.
  if(tips){
    reviews=reviews.then(()=>concerns(msg.rows)).then(indices=>reply({indices}),()=>reply({indices:[]})).catch(()=>{}).finally(done);
  }else if(text){
    reviews=reviews.then(()=>summarize(msg.text)).then(line=>reply({line}),()=>reply({line:''})).catch(()=>{}).finally(done);
  }else{
    photos=photos.then(()=>scoreBatch(msg.urls)).then(scores=>reply({scores}),()=>reply({error:'模型启动失败'})).catch(()=>{}).finally(done);
  }
  return true;
});
