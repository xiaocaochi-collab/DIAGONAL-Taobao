import {cautionPool} from './cautions.mjs';
// The worker and the BGE model use the same eligibility rules. A star rating,
// sentiment, brand, duration or first-person pronoun alone cannot qualify a quote.
const generic=/高级感|使用效果.{0,5}(?:不错|满意|很好)|很满意|颜值|爱了|绝美|绝绝子|推荐|值得入手|很喜欢|喜欢得不得了|性价比|五星|好评|包邮|客服|快递|物流|发货|回购|下次再|种草|戳我|闭眼入|买它|宝藏|宝贝收到|无脑入|必备|百搭|很棒|完美|惊艳|超值|物超所值/;
const turn=/^(?:但|可是|不过|只是|然而|唯一|缺点|可惜|不足|倒是|实际上|结果|没想到|反而|却|就是有|就是不|后来|其实)/;
const duration=/(?:用|穿|背|洗|戴|跑|走|骑|充|开|拖|坐|睡|试|带|打|刷|拿|提|放|吃|喝|通勤|出差|旅行|使用|下水|机洗|实测|撑)(?:了|过|完|着|到|不到|第|才|有|上|后|快|还没|将近|近|差不多|已经|大概){0,3}(?:[半一二两三四五六七八九十百几\d.多]+(?:个)?(?:多)?(?:天|月|周|星期|年|小时|分钟|公里|次|趟|回|遍|晚|里|步|个月)|后|完)|(?:第|不到|才)[一二两三四五六七八九十\d]+(?:天|次|周|个月)|下雨天|淋了雨|装满后|装上后|洗完后|下水后/;
const measure=/(?:长|短|宽|大|小|瘦|重|缩水|轻)了?[一两二三四五六七八九十半几]+(?:厘米|公斤|公分|斤|码)|\d+(?:\.\d+)?\s*(?:厘米|毫米|公斤|毫升|英寸|寸|斤|码|克|升|度|瓦|公里|块电池|cm|mm|kg|ml|mah|gb|tb|[glw](?![a-z]))|(?:身高|体重|净重|腰围|胸围|脚长|肩宽)\s*\d+|[一两二三四五六七八九十\d]+(?:个|层|瓶|本|套|件|双|格|台|支|把)(?:水|衣服|书|课本|电脑|平板|瓶|隔层|口袋|内袋|拉链|雨伞|鞋|夹层|分区)/i;
const flaw=/(?:拿|取|装|放|背|穿|收纳|清洗|操作|使用|开关|拧|换).{0,5}不(?:太)?方便|太浅|会掉出来|会滑落|有点[紧松窄挤勒]|(?:短|长|宽)了[一两二三四五六七八九十几\d]+(?:厘米|公分)|(?:只能用|用不到|撑不到|续航只有|充满电.{0,6}用)\d+个?小时|开线|脱线|开胶|掉皮|掉漆|掉毛|断裂|脱胶|脱落|磨损|拉链.{0,4}(?:卡|涩|坏|不顺|拉不上)|卡住|漏水|渗水|进水|染色|褪色|掉色|掉绒|缩水|变形|变松|发黄|起球|起毛|扎人|扎皮肤|磨脚|磨肩|磨脖|硌|夹脚|压脚|勒肩|勒得|肩膀.{0,4}(?:痛|疼|酸)|腰疼|不透气|闷汗|闷脚|闷热|偏[大小长短紧松窄硬软薄厚重]|太[紧松窄沉重硬薄厚短长小大]|不防水|不太防水|不耐磨|异响|有异味|味道.{0,3}(?:大|重|刺鼻)|刺鼻|有色差|色差.{0,3}(?:大|明显|严重)|线头.{0,4}(?:多|乱)|走线.{0,5}(?:歪|乱|松)|不合身|不跟脚|打滑|漏音|断连|发烫|死机|卡顿|掉电|漏电|续航.{0,4}(?:短|差)|充不进|起雾|掉链子|没[有做]*(?:侧袋|内袋|隔层|拉链|口袋|背带|防水层)|(?:就|已经|居然|开始|直接|容易|竟然|还是|老是|总是|很快就)(?:坏|破|断|裂|烂|松|掉|散|卡|倒|歪|滑落|滑下来|漏)|(?:装|塞|放|拉|扣|关|穿|背|套|拧|插)(?:不下|不进|不上|不了|不开|不动|不住)/;
const fit=/(?:装|放|塞|容纳)(?:得下|下|进|了|满|得进|不下|不进|不了|进去)|(?:可以|刚好|还能|能|只能|不能|可)(?:放|装|塞)(?:下|进|满|入|得下|.{0,8}(?:本|杯|伞|水|书|电脑|衣|平板|手机|鞋|相机|充电|瓶))|(?:电脑|笔记本|水杯|手机|衣服|平板|雨伞|书本).{0,6}(?:放|装|塞|刚好|刚刚好|合适|太挤)|(?:身高|体重|脚长|腰围|胸围).{0,12}(?:穿|选|买|拍|合适|合身)|(?:尺码|尺寸|码数).{0,4}(?:标准|正常|合适|准确)|(?:大|小)了?[一两二半\d]码|大小刚刚好/;
const observation=/(?:前面|背面|两边|侧边|里面|外面|底部|后面|侧面|顶部|后背|正面).{0,5}(?:拉链|袋子|开口|网兜|分层|暗袋|隔层|扣子)|(?:续航|电池|充电|充满|待机|亮屏).{0,8}\d+(?:小时|分钟)|色差|颜色.{0,6}(?:偏差|不一样|偏[红蓝黄绿深浅黑灰紫粉]|有差别|偏暗|偏亮)|比.{0,6}(?:深|浅|暗|亮|小|大|沉|重|轻|硬|薄|厚|短|长)|刺鼻异味|异味|气味|防水|线头|毛边|隔层|分区|内袋|侧袋|夹层|透气|起皱|防滑|速干|不粘锅|不勒|吸汗|显瘦|显胖|不磨|不闷|不掉|不缩水|不沾|耐脏|不压肩|不晃|不塌|塌陷|软塌|不重|很轻|轻便|自重|能装|耐磨|有点紧|有点松|有点沉|有点重|有点薄|有点硬|(?:面料|材质|布料|手感|摸着|摸起来|内衬|袖口|背带|肩带|鞋底|鞋面|腰部|鞋头|包底|背部|海绵|皮质|边角|拉链|走线|背着|穿上|穿着|戴着|口袋|背面|容量|重量|声音|噪音|电池|按键|屏幕|刺绣).{0,8}(?:厚|薄|滑|软|硬|顺|松|紧|浅|深|宽|窄|凉|扎|轻|沉|长|短|重|粗|细|密|整齐|舒服|舒适|绵|弹性|棉|涤纶|尼龙|磨砂|金属|塑料|网眼|绒|真皮|背面|前面|侧面|后面|内侧|外侧|大|小|清晰|响)|(?:通勤|背着|穿着|戴着|走路|跑步|骑车).{0,8}(?:不累|累|疼|痛|方便|出汗|贴身|稳|闷)/;
const experience=/我|本人|亲测|实测|试穿|通勤|上脚|上身|上班|上学|出差|下雨|骑车|洗过|用过|背过|装过|穿过|穿着|背着|走路|装上|洗了|用了|跑步|健身/;
const context=/(?:担心|害怕|就怕|怕会|怕有|会不会|不知道|还没|没试|待验证|希望|如果|据说|听说|是否|能否|看起来会|以为)/;
const reversal=/^(?:结果|其实|但|没想到|实际|却|并没|根本没|还好|后来|发现|完全没|事实)/;
function facts(t){
  const time=duration.test(t),size=measure.test(t),problem=flaw.test(t.replace(/(?:不再|没(?:有)?|不|并未|无)(?:怎么|再|发现|出现|发生|会|任何|一点)?(?:漏水|掉色|褪色|勒肩|开胶|开线|起球|断裂|磨脚|变形|缩水|异味|掉皮|掉漆|卡住|有色差)/g,'')),load=fit.test(t),observed=observation.test(t);
  const specific=problem||flaw.test(t)||load||observed||size;
  const hypothetical=context.test(t)&&!/(?:不知道为什么|结果|实际|没想到|发现|却|并没)/.test(t);
  return {specific,time,size,problem,load,observed,hypothetical};
}
function slices(text){
  // Split before contrasts in unpunctuated reviews, while retaining the original indexes.
  const parts=[];
  for(const m of text.matchAll(/[^，,。！？!?；;\n…]+[，,。！？!?；;\n…]*/gu)){
    const start=m.index;
    const edges=[0];
    for(const b of m[0].matchAll(/(?:但是|不过|没想到|唯一的缺点|结果|可是|\s+)/gu)){
      if(b.index-edges.at(-1)>=5&&m[0].length-b.index>=4)edges.push(b.index);
    }
    edges.push(m[0].length);
    for(let i=1;i<edges.length;i++){
      const at=start+edges[i-1],end=start+edges[i],s=text.slice(at,end).trim();
      if(s)parts.push({at,end,s,f:facts(s)});
    }
    if(parts.length>=70)break;
  }
  return parts;
}
export function candidates(text){
  if(typeof text!=='string'||!text.trim())return [];
  const parts=slices(text),pool=[];
  for(let i=0;i<parts.length;i++){
    const first=parts[i];
    for(let j=i;j<Math.min(i+2,parts.length);j++){
      const last=parts[j],next=parts[j+1];
      const line=text.slice(first.at,last.end).trim().replace(/[，,；;]+$/u,'');
      const n=Array.from(line).length;
      if(n>34)break;
      if(n<2)continue;
      const f=facts(line);
      if(!f.specific||f.hypothetical)continue;
      // Never quote an expectation as the outcome or end before its correction.
      if(next&&(turn.test(next.s)||reversal.test(next.s))&&(next.f.specific||first.f.hypothetical||reversal.test(next.s)))continue;
      if(first.f.hypothetical&&i!==j&&!last.f.specific)continue;
      if(i!==j&&((!first.f.specific&&!first.f.time&&!first.f.size&&generic.test(first.s))||
         (!last.f.specific&&!last.f.time&&generic.test(last.s))))continue;
      const hasContext=f.time||f.size||experience.test(line);
      const level=f.problem&&hasContext?5:f.problem||f.load&&hasContext?4:
        f.load||f.time||f.size&&f.observed?3:f.observed||flaw.test(line)?2:1;
      const score=level*2+(i!==j&&last.f.problem ? .55 : 0)+(f.time?1:0)+(f.size ? 0.65 : 0)+(f.load ? 0.6 : 0)+(experience.test(line) ? 0.32 : 0)
        +(i!==j&&first.f.specific&&last.f.specific ? 0.47 : 0)-(generic.test(line) ? 0.8 : 0)
        -(i!==j&&!first.f.specific&&!first.f.time&&!first.f.size ? 0.5 : 0)
        -(i!==j&&!last.f.specific&&!last.f.time ? 0.55 : 0)-(n>29 ? 0.18 : 0);
      pool.push({line,score,level});
    }
  }
  return pool.sort((a,b)=>b.score-a.score).slice(0,10);
}

// Keep the photo even when its own text is unhelpful. The first pass is also
// what users see before BGE finishes, or if the model cannot load.
export function rankReviews(result){
  if(!Array.isArray(result?.entries))return result;
  const checked=new Map(),skipped=new Set(),previews=[];
  for(const [index,row] of result.entries.slice(0,24).entries()){
    let text=typeof row?.source==='string'?row.source:row?.excerpt;
    if(typeof text!=='string')text='';
    text=text.slice(0,1200);
    if(!checked.has(text))checked.set(text,candidates(text)[0]);
    const pick=checked.get(text);
    if(!pick&&text)skipped.add(text);
    const line=pick?.line||'';
    const item={url:row.url,stars:row.stars,excerpt:line,quality:pick?.level||0};
    if(line&&text!==line&&text.length>line.length)item.source=text;
    const score=(pick?.score||0)+(line&&row.stars?(row.stars<=4?3:-.7):0);
    previews.push({item,score,index,group:text||row.url});
  }
  previews.sort((a,b)=>b.score-a.score||a.index-b.index);
  const seen=new Set(),keep=[],extra=[],silent=[];
  for(const p of previews){
    (!p.item.excerpt?silent:seen.has(p.group)?extra:keep).push(p.item);
    seen.add(p.group);
  }
  const entries=keep.concat(extra,silent).slice(0,16);
  const {feedback,...rest}=result;
  const reviews=Array.isArray(feedback)?feedback.slice(0,20):[...checked.keys()];
  return {...rest,entries,reviewCount:reviews.length,cautions:cautionPool(reviews),urls:entries.map(r=>r.url),filtered:skipped.size};
}
