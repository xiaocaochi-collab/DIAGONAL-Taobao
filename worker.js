import {rankReviews} from './ai/evidence.mjs';
import {probe} from './probe.js';

const isSearch = url => /^https:\/\/s\.taobao\.com\/search(?:[?#]|$)/.test(url || '');
chrome.action.onClicked.addListener(async tab => {
  const tabId = tab.id;
  if (!tabId) return;
  const badge = text => chrome.action.setBadgeText({tabId, text});
  try {
    if (!isSearch(tab.url)) return await badge('搜索页');
    await chrome.scripting.executeScript({target:{tabId}, files:['view.js']});
    await badge('');
  } catch {
    await badge('!').catch(()=>{});
  }
});

// Only messages from our isolated script in a top-level search document.
// The documentId prevents a delayed reply from being applied after navigation.
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !sender.tab?.id || sender.frameId !== 0 ||
      !sender.documentId || !isSearch(sender.url) ||
      typeof msg?.item !== 'string' || !/^\d{8,22}$/.test(msg.item)) return;
  if(msg.type==='diagonal:cautions'){
    if(!Array.isArray(msg.rows)||!msg.rows.length||msg.rows.length>20||msg.rows.some(r=>
      typeof r?.excerpt!=='string'||r.excerpt.length>128||!Number.isInteger(r.weight)||r.weight<1||r.weight>5||
      !Number.isInteger(r.count)||r.count<1||r.count>24))return;
    const rows=msg.rows.map(({excerpt,weight,count})=>({excerpt,weight,count}));
    backgroundTask({type:'diagonal:issues',rows}).then(reply,()=>reply({indices:[]}));
    return true;
  }
  if(msg.type==='diagonal:summary'){
    if(typeof msg.text!=='string'||!msg.text.length||msg.text.length>1200)return;
    backgroundTask({type:'diagonal:extract',text:msg.text}).then(reply,()=>reply({line:''}));
    return true;
  }
  if(msg.type==='diagonal:vision'){
    if(!Array.isArray(msg.urls)||msg.urls.length<2||msg.urls.length>9||
       msg.urls.some(u=>typeof u!=='string'||u.length>2048||!/^https:\/\/[a-z0-9.-]+\.alicdn\.com\//i.test(u)))return;
    backgroundTask({type:'diagonal:infer',urls:msg.urls}).then(reply,()=>reply({error:'请重新加载扩展'}));
    return true;
  }
  if(msg.type!=='diagonal:review')return;
  const target = {tabId:sender.tab.id, documentIds:[sender.documentId]};
  chrome.scripting.executeScript({target,world:'MAIN',func:probe,args:[msg.item,24]})
    .then(([row])=>reply(rankReviews(row?.result) || {error:'未收到评价结果'}))
    .catch(()=>reply({error:'无法连接搜索页，请刷新页面'}));
  return true;
});

let creating;
async function backgroundTask(payload){
  const path='ai/offscreen.html';
  if(!creating) creating=(async()=>{
    const contexts=await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[chrome.runtime.getURL(path)]});
    if(!contexts.length)await chrome.offscreen.createDocument({
      url:path,reasons:['BLOBS'],justification:'在本机解码图片及模型文件，用 TinyCLIP 选图和 BGE 提取短评'
    });
  })().finally(()=>{creating=null;});
  await creating;
  return chrome.runtime.sendMessage(payload);
}
