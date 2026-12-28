// Only explicit observations qualify. Group within one product, never by star
// rating alone. Labels describe what a buyer mentioned, not a verified rate.
const rules=[
  ['durability',/(?:用|穿|背|洗|买|拿到|到手).{0,10}(?:就|已经|开始)(?:坏了|破了|裂了|不能用了|散架|松了|坏掉)/,'使用后出现损坏',4],
  ['design',/(?:侧袋|夹层|背带|口袋|肩带|拉链|拿东西|取东西|开口).{0,7}(?:不方便|不合理|难用|很难用|不实用|太窄|过短|太短)/,'使用不便',2],
  ['finishQuality',/(?:做工|质量).{0,3}(?:太差|很差|不行|不好|糟糕)|(?:收到|到手).{0,4}(?:有破损|有污渍|破了)/,'质量或品控问题',2],
  ['strength',/((?:肩带|背带|侧边带子|带子|提手|挂绳|侧带|背绳|包带|袋子|手柄|把手)).{0,7}(?:断了|断裂|断掉|裂开|断开)/,m=>m[1]+'断裂',4],
  ['seam',/(?:开线|脱线|爆线|缝线裂开)/,m=>(m.input.match(/肩带|背带|侧袋|袖口|裤裆|鞋面|包底|提手|鞋底/)?.[0]||'接缝')+'开线',4],
  ['bond',/开胶|脱胶/, '出现开胶',4],
  ['zip',/拉[链锁].{0,7}(?:卡住|卡顿|卡布|卡壳|老卡|很卡|难拉|不顺|不太顺|不好拉|拉不上|坏了|裂开)/,m=>/坏了|裂开/.test(m[0])?'拉链损坏':'拉链卡顿或难拉',3],
  ['fit',/(?:内胆包|保护套|电脑套|带套).{0,10}(?:装|塞|放)(?:不下|不进|不了)/,'带保护套后可能放不下',4],
  ['fit',/(?:装|放|塞)(?:不下|不进|不了).{0,6}(?:内胆包|保护套|电脑套)/,'带保护套后可能放不下',4],
  ['fit',/(?:电脑|笔记本|平板|笔电|ipad|寸).{0,10}(?:装|塞|放)(?:不下|不进)|(?:装|放|塞)(?:不下|不进).{0,10}(?:电脑|笔记本|平板|笔电|ipad|寸)/i,'电脑或平板尺寸受限',3],
  ['pocket',/(?:侧袋|口袋|水杯袋|外袋).{0,6}(?:太浅|有点浅|容易掉|太小|太窄)/,m=>m[0].match(/侧袋|口袋|水杯袋|外袋/)[0]+'空间有限',2],
  ['water',/不太防水|不防水|防水性(?:能)?差|渗水|漏水|进水了/,'防水性不足',3],
  ['carry',/勒肩|压肩|磨肩|肩膀.{0,4}(?:痛|疼|酸)|肩带.{0,4}(?:勒人|勒得|硌人|太窄)/,'背负时肩部不适',3],
  ['chafe',/磨脚|夹脚|挤脚|压脚背|脚后跟.{0,3}(?:磨破|起泡)/,m=>/夹|挤|压/.test(m[0])?'穿着挤脚':'穿着磨脚',3],
  ['shrink',/缩水|缩了一截|洗后变短/,'出现缩水',3],
  ['fabric',/起球|起毛球/,'面料起球',3],
  ['fade',/掉色|褪色|脱色/,'出现掉色',3],
  ['finish',/掉皮|脱皮|掉漆/,'表面脱落',3],
  ['cut',/(?:码数|尺码|版型|鞋子|裤子|衣服|尺寸).{0,5}(偏大|偏小|偏长|偏短)|^(偏大|偏小)(?:一|半|两)码/,m=>'尺码'+(m[1]||m[2]),2],
  ['colour',/有(?:点|些|一点|一点点|点儿|明显|很大)?色差|色差(?:比较|非常|很|有点|太)?(?:大|明显|严重)/,'实物有色差',2],
  ['odour',/有(?:点|些|一点|一股|股|较大|很大)?(?:异味|刺鼻的?味道|刺鼻气味)|味道(?:有点|很|挺|特别|太|比较)(?:重|大|刺鼻)/,'气味偏重',2],
  ['work',/走线.{0,5}(?:歪|乱|松|不齐)|线头.{0,3}(?:多|乱)|做工.{0,4}(?:粗糙|瑕疵)/,'做工有瑕疵',2],
  ['heat',/发烫|过热|烫手/,'使用时发热明显',3],
  ['battery',/续航.{0,5}(?:太短|很差|不够用)|掉电(?:太|很|特别)快/,'续航不足',3],
  ['connect',/频繁断连|经常断连|老是断连|连接不稳定/,'连接不稳定',3],
  ['buckle',/(?:卡扣|插扣|搭扣|调节扣)(?:也|就|总是|经常|老是|特别|很|太|容易|会|自己|自动|往下){0,5}(?:掉|脱落|松开|断了|坏了)/,'扣件容易松脱或损坏',3],
  ['slip',/(?:肩带|背带|包带)(?:也|就|总是|经常|老是|特别|很|太|容易|会|自己|自动|往下|一直){1,5}(?:滑落|滑下来|滑掉|下滑|滑$)/,'背带容易滑落',2],
  ['weight',/(?:空包|包身|包本身|自重|背起来|背着)(?:也|就|还是|实在|真的|感觉|有点|有些|偏|太|很|特别|比较){1,4}(?:重了?|沉了?)(?:$|[啊呀呢的])/,'买家觉得偏重',2],
  ['lining',/(?:内衬|里布|内里|内胆|里子).{0,4}(?:破了|破洞|裂开|开裂|烂了)/,'内层破损',3],
  ['comfort',/(?:背着|背起来|穿着|穿起来|戴着|上脚|上身)(?:还是|很|有点|特别|真|太|实在|感觉|挺){0,3}(?:不舒服|不透气|闷热|扎人|硌得慌)/,'穿戴或背负不适',2],
  ['zip',/拉[链锁](?:有点|特别|太|很|老是|容易|一直|经常|总是){0,3}(?:卡$|夹布|拉不动)|拉[链锁](?:不太|不)好用/,'拉链使用不便',2],
];
const uncertain=/[?？]|怕买|怕穿|朋友说|(?:他们|她们|有人|大家|人家|其他人|网上|评论区|评论里|评价里|其他买家)(?:都|也)?说|同事|别人买|朋友买|之前那个|之前那款|原来那个|原来那款|之前用的|之前买的|旧包|上个包|旧款|担心|就怕|害怕|怕会|怕有|以为|会不会|能不能|有没有|据说|听说|听人说|看评论|看评价|别人的|别人说|怕它|本来怕|是否|如果|不知道|希望|还没试|没试过|没有试|没测试|待验证|未验证|不确定|万一|之前的|以前的|之前买的|上一款|上一只|旧的|原来的|上一个|别家|其他牌子|其他品牌|买错|选错/;
const negated=/没|无|并未|从未|未见|未发现|未出现|并非|不是|不再|不会|不至于|不怎么|不觉得|不感觉|不认为|不担心|不怕|不需要|不必|从不|不易|不容易|不用怕|不用担心|难以|毫不|一点不|丝毫不|一点也不|从来不|并不/;
const correction=/^(?:反正我|结果|实测|实际上?|后来|却|并|但|不过|反而|其实|完全|根本|一点|好在|还好|现在|已经|换了|更正|发现).{0,7}(?:没有|不再|没事|没问题|不会|没|不|好了|正常|解决|误会|多虑|能装下|放得下|能放下)|^(?:没问题|并不是|是我搞错|之前看错|是我弄错|已解决|已经好了|后来好了)/;
function topicHits(text){
  const parts=text.split(/[。！!；;，,\n]+|(?=但是|然而|不过|可是|实际上)/u).map(s=>s.trim()).filter(Boolean);
  const found=new Map();
  for(const [i,s] of parts.entries()){
    const prior=parts[i-1]||'',next=parts[i+1]||'';
    // A buyer may be unsure about the cause of an observed fault. Keep
    // uncertainty about whether the fault exists, and keep the quote intact.
    const observation=s.replace(/^(?:我也?|也)?不知道(?:为什么|为啥|怎么回事)(?!会有|会不|有没|是不是)/,'');
    if(uncertain.test(observation)||negated.test(s.replace(/(?:没用|没穿|没背|没洗|没买)(?:几|两|三|一|半|多|到|多久){1,4}(?:个)?(?:天|次|周|月)?(?=.{0,6}(?:就|已经|开始))/g,''))||correction.test(next)||/并非|也不算|不算|不至于|不明显|不严重|不存在|不存在的|不成立|是假|别担心|解决了|修好了|可以接受的误差/.test(s))continue;
    if(/(?:担心|以为|害怕|别人说|听说|如果|会不会|不知道|我之前的|上一个|旧的)$/.test(prior))continue;
    for(const [topic,rx,label,weight] of rules){
      const m=s.match(rx);
      if(!m||found.has(topic))continue;
      // Don't strip negations out of the original text. Negative limitations
      // like "放不下" are themselves the evidence, unlike "不会放不下".
      const head=s.slice(0,m.index);
      if(/(?:不|未|防|免|怕|避免|防止|告别|拒绝|不曾|不易|不怕|不太|从不|不容易|无|零|不必|别|防止出现|不怎么|杜绝|解决|没出现过|哪有)$/.test(head)||
        /不(?:怎么|容易|会|太|再|易|曾|爱|是|怕|用|需要|至于|在)?(?:有色差|开线|勒肩|掉色|变色|褪色|缩水|磨脚|卡顿|卡住|卡壳|卡布|夹布|渗水|进水|漏水|起球|断裂|发烫|起毛|磨肩|肩膀疼|夹脚|挤脚)|(?:掉色|色差|开线|起球|缩水|掉皮|断裂|发烫|磨脚).{0,4}(?:不存在|不明显|不严重|不可能|完全不|倒是不)|不(?:会|是).{0,4}不(?:下|进|太防水|防水|顺)/.test(s))continue;
      if(topic==='fit'&&/尺寸受限/.test(label)&&!/(?:电脑|笔记本|笔电|平板|ipad)/i.test(s+prior))continue;
      let title=typeof label==='function'?label(m):label;
      if(topic==='fit'){
        const unit=/[1-9]\d?(?:\.\d+)?\s*(?:英寸|寸)/g;
        const sizes=s.match(unit)||(/电脑|笔记本|平板|ipad/i.test(prior)?prior.match(unit):null);
        const device=sizes?.length===1?sizes[0]:'';
        if(device&&/内胆包|保护套|电脑套|带套/.test(s))title=device+(/电脑|笔记本/.test(prior+s)?'电脑':'')+(/内胆包/.test(s)?'加内胆包':'加保护套')+'放不下';
        else if(device)title=device+'放不下';
      }
      const start=Math.max(0,Array.from(s.slice(0,m.index)).length-18);
      const excerpt=Array.from(s).slice(start,start+64).join('');
      if(!excerpt.includes(m[0]))continue;
      found.set(topic,{topic,title,excerpt,weight});
    }
  }
  return found;
}
export function cautionPool(texts){
  const rows=[],counts=new Map(),seen=new Set();
  for(const raw of texts){
    const value=typeof raw==='string'?raw:raw?.text;
    if(typeof value!=='string')continue;
    const text=value.trim().slice(0,1200),key=text.replace(/[\p{P}\s\p{S}]/gu,'');
    if(!key||seen.has(key))continue;
    seen.add(key);
    const hits=[...topicHits(text).values()].sort((a,b)=>b.weight-a.weight);
    const stars=Number.isInteger(raw?.stars)&&raw.stars>=1&&raw.stars<=5?raw.stars:null;
    if(!hits.length&&stars&&stars<=2)
      hits.push({topic:'low',title:stars+' 星评价',weight:1,excerpt:Array.from(text).slice(0,64).join('')});
    if(!hits.length)continue;
    const titles=[...new Set(hits.map(h=>h.title))];
    for(const title of titles)counts.set(title,(counts.get(title)||0)+1);
    // Keep distinct accounts of the same problem. Multiple pictures attached to
    // a single review must not inflate the number of reports.
    rows.push({...hits[0],titles,text,stars});
  }
  for(const row of rows)row.count=counts.get(row.title);
  return rows.sort((a,b)=>b.weight-a.weight||b.count-a.count);
}
