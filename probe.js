// Adapted from ShopPrism source/core/rate.js (MIT). See LICENSE-ShopPrism.txt.
// This function is serialized by chrome.scripting. It has no external dependencies.
export async function probe(item,limit=16) {
  if (location.origin !== 'https://s.taobao.com' || location.pathname !== '/search' ||
      !/^\d{8,22}$/.test(item)) return {error:'仅支持淘宝搜索结果页'};
  const client = window.lib?.mtop;
  if (typeof client?.request !== 'function') return {error:'搜索页没有加载评价请求组件'};
  function reason(obj) {
    const ret = Array.isArray(obj?.ret) ? obj.ret[0] : obj?.ret;
    const code = String(ret || obj?.code || '').split('::')[0];
    return /^(?:FAIL|ERROR|ILLEGAL|USER|SESSION|SUCCESS)[A-Z_0-9]{0,64}$/.test(code) ? code : '';
  }
  let timer;
  try {
    const r = await Promise.race([
      client.request({
        api:'mtop.taobao.rate.detaillist.get', v:'6.0', timeout:6500,
        data:{ auctionNumId:item, pageNo:1, pageSize:20, showTrueCount:false, expression:'', hasMedia:true }
      }),
      new Promise(resolve => { timer = setTimeout(()=>resolve(null),7200); })
    ]);
    if (!r) return {error:'未收到响应或请求超时'};
    const code = reason(r);
    if (code && code !== 'SUCCESS') return {error:code};
    const list = r.data?.rateList ?? r.rateList;
    if (!Array.isArray(list)) return {error:'响应中没有评价列表'};
    // A review type or a buyer's reputation level isn't a five-star item rating.
    function starsOf(review) {
      for(const key of ['itemStar','itemStars','productStars','auctionStar','itemStarRating','starRating','reviewStars','ratingStar','rateStar']) {
        const value=review?.[key];
        if((typeof value==='number'||typeof value==='string') && /^[1-5](?:\.0)?$/.test(String(value).trim())) return Number(value);
      }
      const label=String(review?.ratingText??review?.starText??'').trim();
      const m=label.match(/^([1-5])\s*(?:星|颗星|\/\s*5)$/);
      return m?Number(m[1]):null;
    }
    const detailed=/穿了|用了|背了|上身|实物|实拍|色差|自然光|洗过|尺码|容量|通勤|到手|身高|体重|做工|手感|装得下|试穿|细节|尺寸|肩带|拉链|掉色|起球|磨脚|勒肩|退货|偏大|偏小|透气|异味|褪色|缩水|开线|面料|口袋|线头|\d+天/;
    const personal=/我|本人|亲测|自己|买回来|用了|穿过|洗过|背了|试了|穿了|收到后|到手后|入手|实测/;
    const boilerplate=/默认好评|系统默认|未填写|此用户没有|买家没有填写|用户未及时|评价方未及时|此评价为系统|系统自动评价/;
    const advert=/好评返|返现|晒单有礼|复制这段|加微信|五星好评送|评价有礼|好评有礼|扫码领|集赞|刷单模板/;
    // Extractive summary, constrained to adjacent original clauses. No paraphrase.
    function excerpt(text) {
      if(!text || boilerplate.test(text) || advert.test(text))return '';
      if(Array.from(text).length<=28)return text;
      const parts=Array.from(text.matchAll(/[^，,。！？!?；;\n…]+[，,。！？!?；;\n…]*/gu)).slice(0,48);
      if(!parts.length)return '';
      const neg=/但是|可是|不过|只是|可惜|唯一|不足|缺点|不太|容易|偏[大小长短]|有点|不好|不够|不舒服|磨脚|没法|实际|反而|却|还是会|掉色|开线|起球|色差|褪色|勒肩|但是|缩水|异味|破损/;
      const details=/能装|装不下|能放|装下|放不下|塞得下|显瘦|内衬|重量|背带|偏重|太沉|防水|色偏|光泽|偏差|偏硬|松紧|不透气|\d+\s*(?:cm|寸|斤|码|公里|小时|个月|周)/i;
      const focus=parts.map(([p])=>(personal.test(p)?1.2:0)+(detailed.test(p)||details.test(p)?2.2:0)+(neg.test(p)?2.4:0)+(/好评|赞赞|物流|回购|下次再来|卖家服务|客服态度|五星/.test(p)?-3:0));
      // TextRank with character bigrams and short, experience-focused priors.
      const grams=parts.map(([p])=>{
        const c=Array.from(p.replace(/[\s\p{P}\p{S}]/gu,''));
        return new Set(c.slice(1).map((x,i)=>c[i]+x));
      });
      const edges=grams.map((a,i)=>grams.map((b,j)=>{
        if(i===j||!a.size||!b.size)return 0;
        let same=0;for(const key of a)if(b.has(key))same++;
        return same/Math.sqrt(a.size*b.size);
      }));
      const sums=edges.map(r=>r.reduce((a,b)=>a+b,0));
      const seed=focus.map(v=>Math.max(.1,1+v*.4));
      let rank=seed;
      for(let k=0;k<7;k++)rank=seed.map((v,i)=>v*.25+.75*edges[i].reduce((a,e,j)=>a+(e?e*rank[j]/sums[j]:0),0));
      let best=-Infinity,out='';
      for(let i=0;i<parts.length;i++){
        let score=0;
        for(let j=i;j<Math.min(i+3,parts.length);j++){
          const start=parts[i].index,end=parts[j].index+parts[j][0].length;
          const piece=text.slice(start,end).trim().replace(/[，,；;]$/,'');
          const length=Array.from(piece).length;
          if(length>32)break;
          score+=focus[j]+Math.min(rank[j],2);
          // Preserve qualifications that immediately follow the positive clause.
          const cutBeforeContrast=/^(?:但|不过|可是|只是|唯[一独]|然而)/.test(parts[j+1]?.[0]||'');
          const value=score-(j-i)*.9-(length<6?2:0)-(length>25?(length-25)*.18:0)-(cutBeforeContrast?4:0)
            +(/^(?:但是|不过|可是)/.test(piece) ? 0.3 : 0)+Math.min(length,16)*.035;
          if(value>best){best=value;out=(start?'…':'')+piece+(end<text.length?'…':'');}
        }
      }
      if(out&&best>0)return out;
      const longest=parts[focus.indexOf(Math.max(...focus))];
      const p=longest[0],idx=p.search(neg);
      const offset=idx>20?Math.max(0,Array.from(p.slice(0,idx)).length-8):0;
      const head=Array.from(p).slice(offset,offset+32).join('');
      return (longest.index||offset?'…':'')+head+(text.endsWith(head)?'':'…');
    }
  function borrowedPhoto(text){
    return text.split(/[，。！；,;!?？\n]/u).some(part=>{
      if(/没有|没用|没拿|不用|不能用|像是|如同|好像|对比|谁用|没盗|不借|不盗|别借|并非|不是|并未|不要|不许|别盗|勿盗|禁止|拒绝|非网图|非借图|非盗图|别用|没借|别拿|不准|防止|不让|请勿|别人的图比|比别人/.test(part))return false;
      return /(?:用|借用|拿|盗用)(?:了|的是|的)?(?:个|张|一下|一张|几张|两张|下|一幅)?(?:别人|其他买家|其他人|别家|卖家|商家|评论区|网友|网上)的?(?:配图|图|照片)|(?:图|图片|照片)是(?:借来|借用|盗来|盗用|别人|网上找|网上拿|网上下载)的|^(?:我)?(?:借图|盗图)(?:评价|发评|凑数|一张|了|一下|侵删|$)/.test(part.trim());
    });
  }
    const groups = [];
    const repeated=new Map();
    let raw = 0;
    let borrowed=0;
    for (const review of list.slice(0,20)) {
      if (review?.auctionNumId && String(review.auctionNumId)!==item) return {error:'评价中的商品编号不一致'};
      const group = new Map();
      for (const key of ['feedPicList','feedPicPathList']) {
        if (!Array.isArray(review?.[key])) continue;
        for (const p of review[key]) {
          const u = typeof p === 'string' ? p : p?.thumbnail || p?.picPath || p?.url;
          if (typeof u !== 'string' || !u.trim()) continue;
          raw++;
          try {
            const url = new URL(u.trim().replace(/^http:/i,'https:'),'https://s.taobao.com/');
            if (url.protocol!=='https:' || !url.hostname.endsWith('.alicdn.com') || url.username ||
                url.password || url.port || url.href.length>2048) continue;
            const imageKey = url.pathname.replace(/(\.(?:jpe?g|png|webp))_.+$/i,'$1');
            if (!group.has(imageKey)) group.set(imageKey,url.href);
          } catch {}
        }
        if (group.size) break;
      }
      if (!group.size) continue;
      const input=review?.feedback || review?.content;
      const words=typeof input==='string' ? input.slice(0,1600).replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim() : '';
      if(borrowedPhoto(words)){borrowed+=group.size;continue;}
      const stars=starsOf(review), short=excerpt(words);
      let score=(detailed.test(words)?3:0)+(personal.test(words)?3:0)+(words.length>=12?1:0);
      if(short && stars!==null) score+=stars<=4 ? 10 : -2;
      if(!short && words) score-=12;
      const fingerprint=words.replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase();
      if(fingerprint.length>=10) repeated.set(fingerprint,1+(repeated.get(fingerprint)||0));
      groups.push({score,photos:[...group],short,stars,fingerprint,source:short&&Array.from(words).length>28?words.slice(0,1200):null});
    }
    for(const g of groups) if(repeated.get(g.fingerprint)>1) g.score-=9;
    groups.sort((a,b)=>b.score-a.score);
    const unique=new Map();
    for (const pool of [groups.filter(g=>g.score>=0), groups.filter(g=>g.score<0)]) {
      for (let n=0; n<Math.max(0,...pool.map(g=>g.photos.length)) && unique.size<limit; n++) {
        for (const g of pool) {
          const pair=g.photos[n];
          if (pair && !unique.has(pair[0])) unique.set(pair[0],{url:pair[1],excerpt:g.short,stars:g.stars,...(g.source?{source:g.source}:{})});
          if (unique.size===limit) break;
        }
      }
    }
    const entries=[...unique.values()];
    // Preserve all eligible reviews independently of how many photos we display.
    const feedback=groups.filter(g=>g.short).map(g=>({text:g.source||g.short,stars:g.stars}));
    return {count:list.length,raw,...(limit>16?{feedback}:{}),...(borrowed?{borrowed}:{}),urls:entries.map(row=>row.url),entries};
  } catch(e) {
    return {error:reason(e) || '评价请求失败，未取得可识别的状态码'};
  } finally {clearTimeout(timer);}
}
