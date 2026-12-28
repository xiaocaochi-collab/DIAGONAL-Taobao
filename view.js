// Isolated world. A second click tears down the entire view, including its queue.
(() => {
  'use strict';
  if (globalThis.diagonalGrid) { globalThis.diagonalGrid.stop(); return; }
  globalThis.diagonalView?.remove?.();
  if (location.origin !== 'https://s.taobao.com' || location.pathname !== '/search') return;
  const grid = new Map(), cache = new Map();
  const cardSelector = 'a[id^="item_id_"],a[class*="doubleCardWrapper"],a[data-item-id],a[data-nid],a[data-auction-id],a[href*="item.htm?id="]';
  const titleSelector = '[class*="title--"],[class*="titleText--"],[class*="itemTitle--"],[class*="titleWrapper--"]';
  const picSelector = '[class*="mainPicAdaptWrapper"],[class*="mainPicWrapper"],img[class*="mainPic--"],img[class*="mainImg--"],[class*="imageSwitch--"]';
  let stopped=false, paused=false, original=false, blocked='', failures=0;
  const active=new Map(), pending=new Map(), recovered=new Set();
  const MAX_ACTIVE=2, START_GAP=900, SLOW_GAP=1400, RETRY_GAP=1100, RETRY_WAIT=1700;
  const MESSAGE_TIMEOUT=9000, PHOTO_TIMEOUT=4800;
  const rotationOptions=[['3','每 3 秒'],['5','每 5 秒'],['10','每 10 秒'],['off','关闭']];
  const startedAt=performance.now();
  let elapsed='',afterVerification=false;
  const verifyNotice='淘宝要求验证，已暂停。请在淘宝完成验证后再继续。';
  let nextAt=0, tick=0, scanFrame=0;
  const cleanups=[];
  function node(parent, tag, text, css) {
    const el=document.createElement(tag);
    if(text) el.textContent=text;
    if(css) el.style.cssText=css;
    parent.append(el);
    return el;
  }
  function button(parent,text,label,fn) {
    const el=node(parent,'button',text);
    el.type='button';
    el.title=label;
    el.setAttribute('aria-label',label);
    for(const ev of ['pointerdown','mousedown','touchstart','keydown','keyup','dblclick']) el.addEventListener(ev,e=>e.stopPropagation());
    el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();fn();});
    return el;
  }
  function productId(card) {
    const attr=card.id?.match(/^item_id_(\d{8,22})$/)?.[1];
    if(attr) return attr;
    for(const name of ['data-item-id','data-nid','data-auction-id']) {
      const value=card.getAttribute(name);
      if(/^\d{8,22}$/.test(value)) return value;
    }
    try {
      const url=new URL(card.href);
      if(!/^(?:item\.taobao|detail\.tmall)\.com$/.test(url.hostname)) return;
      const id=url.searchParams.get('id');
      if(/^\d{8,22}$/.test(id)) return id;
    }catch{}
  }
  const categories=[
    [/手机壳|保护壳/,'手机壳'],[/钢化膜|手机膜/,'手机膜'],[/电脑包内胆|内胆包/,'内胆包'],
    [/包挂件|包挂饰|书包挂件/,'挂件'],[/防雨罩|背包雨罩/,'防雨罩'],
    [/收纳袋|收纳包/,'收纳包'],[/腰带|皮带/,'腰带'],[/裤架|衣架/,'衣架'],
    [/连衣裙|长裙|短裙|半身裙|裙子|百褶裙|吊带裙|包臀裙|蓬蓬裙/,'裙子'],
    [/连体裤|牛仔裤|休闲裤|卫裤|西裤|短裤|长裤|打底裤|阔腿裤|直筒裤|工装裤|运动裤|瑜伽裤|裤子|裤装|裤/,'裤子'],
    [/内衣|文胸/,'内衣'],[/睡衣|家居服/,'睡衣'],[/套装|两件套/,'套装'],
    [/双肩包|双肩背包|登山包|书包|背包|双肩.*包/,'双肩包'],[/单肩包|斜挎包|挎包/,'挎包'],
    [/手提包|托特包|手拎包/,'手提包'],[/电脑包/,'电脑包'],[/箱包|旅行箱|行李箱|拉杆箱/,'行李箱'],
    [/钱包|卡包/,'钱包'],[/女包|男包|包包|旅行包/,'包'],
    [/上衣|T恤|T[- ]?shirt|衬衫|衬衣|卫衣|毛衣|针织衫|雪纺衫|打底衫|短袖|长袖|背心|POLO衫|外套|大衣|风衣|棉衣|夹克|羽绒服|冲锋衣|西装|马甲|衣服|女装|男装|棒球服/i,'上衣'],
    [/袜/,'袜子'],[/鞋架/,'鞋架'],[/鞋柜/,'鞋柜'],[/鞋垫/,'鞋垫'],[/鞋带/,'鞋带'],
    [/鞋(?!仓|位|隔层|舱|格|兜|袋|套|盒|包|刷|油|底|柜|架|垫|带)|靴/,'鞋子'],[/帽子|棒球帽|遮阳帽|鸭舌帽/,'帽子'],
    [/围巾/,'围巾'],[/眼镜|墨镜/,'眼镜'],[/耳机/,'耳机'],[/充电宝|移动电源/,'充电宝'],
    [/数据线|充电线/,'数据线'],[/充电器|充电头/,'充电器'],[/手机/,'手机'],
    [/键盘/,'键盘'],[/鼠标/,'鼠标'],[/显示器/,'显示器'],[/平板电脑/,'平板电脑'],
    [/笔记本电脑|游戏本/,'笔记本电脑'],[/手表/,'手表'],[/水杯|保温杯|马克杯/,'杯子'],
    [/床单/,'床单'],[/枕头|枕芯/,'枕头'],[/沙发/,'沙发'],[/椅子|电脑椅/,'椅子']
  ];
  function shorten(title) {
    // Identify the container first, without turning a compartment into the product.
    const bag=title.replace(/(?:独立|分离式|干湿分离)?鞋(?:仓|位|舱|格|隔层|兜)/g,'');
    const racketBag=/(?:球拍|匹克球|网球|羽毛球|乒乓球|板式网球)(?:运动|收纳|训练|装备|专用)?[包袋]|(?:匹克球|网球|羽毛球).*收纳[包袋]/.test(bag);
    if (racketBag) return /双肩包|双肩背包|背包|书包/.test(bag)?'双肩包':'球拍包';
    if (/健身包|训练包|运动包|瑜伽包|游泳包|球包/.test(bag) && !/双肩|背包|书包|登山包/.test(bag)) return '运动包';
    if (/鞋袋|鞋包|鞋收纳袋/.test(bag) && !/背包|双肩|旅行包|书包/.test(bag)) return '鞋袋';
    if (/球拍/.test(bag) && !/包|袋|套|胶带|手胶|保护贴/.test(bag)) return '球拍';
    if (/套装|两件套|三件套/.test(title) && /衣裤|衣.{0,12}裤|长袖.{0,10}裤|短袖.{0,10}裤/.test(title)) return '套装';
    // Ignore an included pouch when the product itself is a backpack.
    if (/(?:双肩包|双肩背包|书包|背包)/.test(title)) {
      title=title.replace(/(?:带有?|含|配有?|附赠?|自带|赠送?|送)\s*(?:PC|电脑|笔记本|独立|内置|便携)?\s*收纳[袋包]/gi,'');
    }
    if (/内裤/.test(title)) return '内裤';
    if (/(?:卫衣|上衣|T恤|衬衫).*裤.*(?:套装|两件套)|(?:套装|两件套).*(?:衫|上衣|卫衣).*裤/i.test(title)) return '套装';
    for(const [re,label] of categories) if(re.test(title)) return label;
    const cleaned=title.replace(/【[^】]*】|\[[^\]]*\]|官方旗舰店|旗舰店|正品|正宗|爆款|新款|包邮|热销|同款|限时|特价|20\d\d年?/g,'').trim();
    const q=new URL(location.href).searchParams.get('q')?.trim();
    if(q && q.length<=6 && cleaned.includes(q)) return q;
    const chars=Array.from(cleaned || title);
    return chars.slice(0,10).join('')+(chars.length>10?'…':'');
  }
  // Prefer the product's brand over storefront names. Aliases collapse to one display name.
  const brands = [
    ['耐克','Nike'],['匹克','Peak'],['阿迪达斯','Adidas','阿迪'],['安踏','Anta'],['李宁','Li-Ning','Li Ning','Lining'],
    ['特步','Xtep'],['361°','361度'],['鸿星尔克','Erke'],['彪马','Puma'],['斐乐','Fila'],['新百伦','New Balance'],
    ['亚瑟士','Asics'],['安德玛','Under Armour'],['斯凯奇','Skechers'],['锐步','Reebok'],['迪卡侬','Decathlon'],
    ['匡威','Converse'],['万斯','Vans'],['回力','Warrior'],['骆驼','Camel'],['北面','The North Face'],
    ['哥伦比亚','Columbia'],['始祖鸟','Arc’teryx',"Arc'teryx",'Arcteryx'],['探路者','Toread'],
    ['蕉下','Beneunder'],['热风','Hotwind'],['新秀丽','Samsonite'],['无印良品','MUJI'],['优衣库','Uniqlo'],
    ['波斯丹顿','Bostanten'],['雅调'],['粹鸟','Core Bird'],['三喜鸟'],['圣霏亚'],['胡子鸡仔'],
    ['Jeep','吉普'],['Lee'],['GOLF'],['Yome'],['Teenie Weenie','TeenieWeenie'],['Matin Kim'],['lululemon'],
    ['ZARA'],['GUCCI'],['迪桑特','Descente'],['波司登','Bosideng'],['森马','Semir'],['美特斯邦威'],
    ['真维斯','Jeanswest'],['班尼路','Baleno'],['猫人','MiiOW'],['雪中飞'],['康博'],['悟空有货'],
    ['名创优品','Miniso'],['乔丹','Qiaodan'],['大嘴猴','Paul Frank','PaulFrank'],['南北家'],['AENE'],['稻草人'],['AO澳网'],
    ['JOOLA'],['浦锐'],['JUCIAO'],['KLIPOK'],['BENZKI'],['CPASKLIOSS'],['IOCSS TERRA'],
    ['华为','Huawei'],['小米','Xiaomi'],['荣耀','Honor'],['苹果','Apple'],['三星','Samsung'],['索尼','Sony'],
    ['漫步者','Edifier'],['罗技','Logitech'],['联想','Lenovo'],['戴尔','Dell'],['华硕','Asus'],['惠普','HP']
  ];
  const foldName = s=>s.normalize('NFKC').toLowerCase().replace(/[\s-]/g,'');
  const aliases=new Map(brands.flatMap(([brand,...rest])=>[brand,...rest].map(n=>[foldName(n),brand])));
  const names=new RegExp(brands.flat().sort((a,b)=>b.length-a.length).join('|'),'giu');
  const emptyBrand=/^(无|无牌|无品牌|其他|其它|通用|不详|未知|国产|自主品牌|品牌|品牌直销|品牌优选|白牌|贴牌|none|other|no brand)$/i;
  // Keep a separate PEAK token or an explicit brand attribute, but never infer
  // a sportswear brand from the sport's name or from the search query.
  const sportTerm=/奥林\s*匹克|匹克[\s·-]*球|pickle[\s-]*ball/gi;
  function brandOf(title, shop, specs, explicit) {
    const norm=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ');
    const clean=s=>norm(s).replace(/^品牌\s*[:：]\s*/,'');
    const valid=s=>s.length>=2 && s.length<=28 && !emptyBrand.test(s) && /[\p{L}°]/u.test(s)
      && !/官方|专营店|旗舰店|专卖店|品牌店|直营店|同款|热销|包邮|正品|原装|新款|授权|推荐|爆款|全新|奥林匹克|匹克[\s·-]*球|pickle[\s-]*ball/i.test(s);
    const canonical=s=>aliases.get(foldName(s)) || s;
    function readBrand(s) {
      const parts=clean(s).split(/[/／]/).map(clean).filter(valid);
      return parts.map(p=>aliases.get(foldName(p))).find(Boolean) || parts.find(p=>/\p{Script=Han}/u.test(p)) || parts[0] || '';
    }
    if(explicit) {
      if(emptyBrand.test(clean(explicit))) return '';
      const brand=readBrand(explicit);
      if(brand) return brand;
    }
    const text=norm(title).replace(/男女同款|情侣同款|亲子同款/g,'').replace(sportTerm,' ');
    const seller=foldName(shop);
    const candidates=new Set();
    if (/^361(?=运动|休闲|男|女|鞋|短袖|卫衣|背包|双肩|书包|长裤|卫裤)/.test(text) &&
        (/^361[°度]/.test(seller) || specs.some(p=>/^361[°度]$/.test(p)))) candidates.add('361°');
    // Avoid treating device compatibility or comparison text as a brand claim.
    if(!/同款|平替|同版|替代|代替|媲美|非原装|非正品|仿款|无品牌|无牌/.test(text)){
      for(const m of text.matchAll(names)){
        const part=m[0],before=text.slice(0,m.index),after=text.slice(m.index+part.length);
        if(/[a-z]/i.test(part) && (/[a-z0-9]$/i.test(before)||/^[a-z]/i.test(after))) continue;
        if(/(?:非|仿|像|比|赠|送|搭配|对标|适配|适用于?|兼容|适合|可装)\s*$/.test(before) ||
           /^\s*(?:专用|适用|推荐|同款|平替)/.test(after)) continue;
        const purpose=after.replace(/(?:运动|竞赛|比赛|训练|通勤|跑步|健身|户外|学生|上学|男女|儿童|旅行)专用/g,'');
        if (/适配|适用|兼容|适合|可装/.test(before) || (/专用/.test(purpose) && !seller.includes(foldName(part)))) continue;
        if(/^(?:苹果|Apple|小米|荣耀|Honor|Camel|Warrior|热风)$/i.test(part) &&
           !seller.includes(foldName(part)) && !specs.some(s=>foldName(s).includes(foldName(part))) &&
           !/手机|平板|电脑|耳机|手表|充电|键盘|显示器|音箱|电视/.test(text)) continue;
        candidates.add(canonical(part));
      }
    }
    for (const value of specs) {
      const s=clean(value);
      if(/^品牌\s*[:：]/.test(value.trim())) return emptyBrand.test(s)?'':readBrand(s);
      if(!valid(s) || /^(?:中国|美国|日本|韩国|德国|意大利|法国|英国|青年|中年|青少年|中性|男女通用|男女|儿童|学生|女士|男士|女款|男款|户外|运动|旅行|休闲|通勤|轻便|简约|时尚|商务|大容量|双肩包|背包|书包|真皮|尼龙|帆布|牛津布|防水|透气|双根|单根)$/.test(s)) continue;
      const key=foldName(s);
      if (aliases.has(key)) return aliases.get(key);
      const parts=s.split('/').map(clean);
      const confirmed=parts.some(p=>valid(p) && seller.includes(foldName(p)));
      const bilingual=parts.length===2 && parts.some(p=>/[a-z]/i.test(p)) && parts.some(p=>/[\u4e00-\u9fff]/.test(p));
      if (confirmed || bilingual) {
        const brand=readBrand(s);
        if(brand) return brand;
      }
    }
    if(candidates.size===1) return candidates.values().next().value;
    if(candidates.size>1 || /同款|平替|适配|适用|兼容|无品牌|无牌|推荐|对标/.test(text)) return '';
    // Unknown brands must appear both in the title and in a store or product attribute.
    const prefix=text.replace(/^(?:【[^】]+】|「[^」]+」|\[[^\]]+\]|官方|正版|正品|官网|特价|清仓|免税|\s)+/g,'');
    const multi=prefix.match(/^[A-Za-z]{2,12}(?:[ &-]+[A-Za-z]{2,12}){1,2}(?![a-z])/i)?.[0];
    if(multi && seller.startsWith(foldName(multi)) && !/^(NEW|SPORTS?|BEST|HOT|FASHION)\b/i.test(multi)) return multi;
    const latin=prefix.match(/^[A-Za-z][A-Za-z&.'-]{1,18}(?![a-z])/i)?.[0];
    if(latin && !/^(PC|USB|LED|HD|PVC|PU|IP|UV|INS|DIY|XXL|PLUS|PRO|MAX|NEW|BAG|SPORT|SPORTS|OEM|VIP|MINI|T-SHIRT)$/i.test(latin)
       && (seller.startsWith(foldName(latin)) || specs.some(p=>foldName(p)===foldName(latin)))) return latin;
    // Short independent labels sometimes repeat the store name without the possessive 的.
    // Require both fields and a non-generic store name. Never use a shop name alone.
    if (/^[\u4e00-\u9fff]{4,7}$/.test(shop) && valid(shop) &&
        !/店|馆|批发|直销|专营|工厂|品牌|服装|衣服|运动服|通勤|旅行|户外|男女|背包|女装|男装|收纳|推荐|同款|大码|时尚|休闲|宽松|时装|上衣|裤子|鞋子|套装/.test(shop)) {
      if (prefix.startsWith(shop)) return shop;
      if (/^..的..$/.test(shop) && prefix.startsWith(shop.replace('的',''))) return shop;
    }
    const store=shop.match(/^(?:[a-zA-Z]+\s*)?([\u4e00-\u9fff]{2,7}?)(?:箱包|服饰|户外|运动|服装|鞋类|男装|女装|内衣|潮流){0,2}(?:官方)?(?:旗舰店|品牌店|专卖店|原创设计师品牌)$/)?.[1];
    if (store && valid(store) && prefix.startsWith(store) && !/轻便|大容量|通勤|旅行|运动|休闲|户外|简约|时尚|男女|服饰|背包|双肩|书包|女装|男装|潮流|进口|直销/.test(store)) return store;
    return '';
  }
  function compactName(title,shop='',specs=[],explicit='') {
    const category=shorten(title);
    const brand=brandOf(title,shop,specs,explicit);
    if(!brand || foldName(category).includes(foldName(brand))) return category;
    const categoryBrand=brandOf(category,'',[],'');
    if(categoryBrand===brand) return category;
    return brand+category;
  }
  const panel=node(document.documentElement,'div',null,'all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483646;max-width:calc(100vw - 36px);');
  panel.id='diagonal-grid';
  panel.dataset.dgVersion='0.3.8';
  panel.dataset.dgRules='brand-context-2';
  const ui=panel.attachShadow({mode:'open'});
  node(ui,'style', `
    *{box-sizing:border-box;font:13px/1.45 system-ui,sans-serif}
    dialog{color:#eff7f2;background:#142320;border:1px solid #fff2;border-radius:20px;padding:0;margin:auto;width:min(480px,94vw);box-shadow:0 24px 95px #0005;max-height:90vh;overflow:hidden;text-align:left}
    dialog[open]{display:flex;flex-direction:column}
    dialog::backdrop{background:#0c161578}
    dialog header,dialog footer{padding:15px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px}
    dialog header{border-bottom:1px solid #ffffff17}
    dialog header button{width:32px;height:32px;background:#ffffff13}
    dialog h2{font-size:16px;font-weight:700;margin:0;overflow-wrap:anywhere}
    dialog h2 em{font-style:normal;color:#baff8a;display:block;font-size:11px;margin-bottom:4px;letter-spacing:.6px}
    dialog ol{flex:auto;overflow-y:auto;max-height:55vh;overscroll-behavior:contain;padding:12px 16px;margin:0;list-style:none;scroll-padding:12px}
    dialog li{padding:12px 14px;background:#20322e;border:1px solid transparent;border-radius:12px;overflow-wrap:anywhere}
    dialog li+li{margin-top:9px}
    dialog li[aria-current=true]{border-color:#c7ec925e;background:#263e35}
    dialog li b{display:block;color:#ffd092;font-weight:600;font-size:13px}
    dialog li p{font-size:14px;line-height:1.65;margin:6px 0 0;white-space:pre-wrap}
    dialog footer{border-top:1px solid #ffffff17;flex-wrap:wrap}
    dialog footer div{font-size:11px;color:#c1d3cb;flex-basis:100%}
    dialog footer button{padding:6px 12px}
    dialog footer span{margin:0;font-variant-numeric:tabular-nums;color:#c6f6a0}
    .settings{display:grid;gap:7px;margin:10px 0 7px}
    label{display:flex;justify-content:space-between;align-items:center;gap:18px;color:#e3eeeb}
    select{background:#32413e;color:white;cursor:pointer;border:1px solid #ffffff27;border-radius:8px;padding:4px 7px;min-width:100px;outline-offset:2px;color-scheme:dark}
    .hint{color:#becdc6;font-size:11px;max-width:220px;margin-bottom:10px}
    section{padding:12px 15px;border:1px solid #ffffff2b;background:#152221f7;border-radius:16px;color:#fff;box-shadow:0 5px 24px #102b2730;max-width:300px}
    header,nav{display:flex;gap:7px;align-items:center} header{justify-content:space-between}
    strong{font-size:12px;letter-spacing:1.2px;color:#bdff89;font-weight:750}
    button{border:0;border-radius:8px;background:#374543;color:white;cursor:pointer;padding:5px 9px;font-weight:550}
    header button{padding:0 5px;background:none;color:#d9e8e4;font-size:17px}
    nav button:first-child{background:#bdff89;color:#11281d}
    button:hover{filter:brightness(1.2)}button:disabled{opacity:.55;cursor:default}
    output{display:block;margin:7px 0;max-width:255px;overflow-wrap:anywhere}small{display:block;color:#ffd296;max-width:244px;overflow-wrap:anywhere;margin:5px 0}
    [hidden]{display:none}
  `);
  const sheet=node(ui,'dialog');
  sheet.setAttribute('aria-label','同款买家反馈');
  const sheetHead=node(sheet,'header'),sheetTitle=node(sheetHead,'h2');
  node(sheetTitle,'em','DIAGONAL　/　同款买家反馈');
  const sheetName=node(sheetTitle,'span');
  button(sheetHead,'×','关闭买家反馈',()=>sheet.close());
  const list=node(sheet,'ol'),bar=node(sheet,'footer');
  list.tabIndex=0;list.setAttribute('aria-label','相关评价原文');
  let currentReview=0,sheetOwner=null;
  const previous=button(bar,'‹ 上一条','上一条买家反馈',()=>focusReview(currentReview-1));
  const counter=node(bar,'span');counter.setAttribute('aria-live','polite');
  const following=button(bar,'下一条 ›','下一条买家反馈',()=>focusReview(currentReview+1));
  const sheetScope=node(bar,'div');
  function focusReview(index,scroll=true){
    if(index<0||index>=list.children.length)return;
    list.children[currentReview]?.removeAttribute('aria-current');
    currentReview=index;
    const el=list.children[index];el.setAttribute('aria-current','true');
    previous.disabled=index===0;following.disabled=index===list.children.length-1;
    counter.textContent=(index+1)+' / '+list.children.length;
    if(scroll)list.scrollTop=el.getBoundingClientRect().top-list.getBoundingClientRect().top+list.scrollTop-12;
  }
  function openReviews(s){
    if(!valid(s)||!s.pool.length||sheet.open)return;
    sheetOwner=s;
    const rows=s.ordered||s.pool;
    sheetName.textContent=(s.simple||'本商品')+' · '+rows.length+' 条';
    sheetScope.textContent=(s.reviewCount?'本次筛查了 '+s.reviewCount+' 条有图原评。':'')+'只列提到具体问题或明确标注低星的原评，不代表商品的全部差评。';
    list.replaceChildren();
    rows.forEach((row,i)=>{
      const li=node(list,'li');
      node(li,'b',String(i+1).padStart(2,'0')+'　'+row.titles.join(' · '));
      node(li,'p',row.text);
      li.addEventListener('click',()=>focusReview(i,false));
    });
    sheet.showModal();syncRotations();
    focusReview(0);list.focus({preventScroll:true});
  }
  sheet.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();e.stopPropagation();focusReview(currentReview+(e.key==='ArrowLeft'?-1:1));
    }
  });
  sheet.addEventListener('click',e=>{
    if(e.target!==sheet)return;
    const r=sheet.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();
  });
  sheet.addEventListener('close',()=>{if(!sheet.open){sheetOwner=null;list.replaceChildren();syncRotations();}});
  const box=node(ui,'section'), header=node(box,'header');
  ui.append(sheet);
  node(header,'strong','DIAGONAL　/　买家秀');
  const opts=node(header,'div');
  const fold=button(opts,'−','收起或展开面板',()=>{
    details.hidden=!details.hidden;
    fold.textContent=details.hidden?'+':'−';
  });
  button(opts,'×','关闭并还原页面',()=>stop());
  const details=node(box,'div'),summary=node(details,'output'),note=node(details,'small'),nav=node(details,'nav');
  const prefs=globalThis.diagonalPrefs ||= {limit:3,mode:'hover'};
  prefs.ai ??= 'on';
  if(!rotationOptions.some(([id])=>id===prefs.autoplay))prefs.autoplay='5';
  const settings=node(details,'div');
  settings.className='settings';
  details.insertBefore(settings,nav);
  function setting(name,pairs,value,apply) {
    const row=node(settings,'label',name), select=node(row,'select');
    select.setAttribute('aria-label',name);
    for(const [id,text] of pairs) {const opt=node(select,'option',text);opt.value=id;}
    select.value=String(value);
    select.addEventListener('change',()=>apply(select.value));
    return select;
  }
  const limitSelect=setting('每件最多',Array.from({length:9},(_,i)=>[i+1,(i+1)+' 张']),prefs.limit,value=>{
    prefs.limit=Number(value);
    for(const s of grid.values()) {
      if(!s.loaded)continue;
      s.jump=null;
      display(s,Math.min(s.index,prefs.limit-1));
      if(s.aiResult && s.aiResult.length<Math.min(s.source.length,prefs.limit))s.aiResult=null;
      loadPhoto(s);
    }
    queueVision();
  });
  limitSelect.title='以实际有图评价为准，手动切换和轮播共用这个上限';
  setting('买家短评',[['hover','悬停显示'],['always','始终显示'],['off','关闭']],prefs.mode,value=>{
    prefs.mode=value;
    for(const s of grid.values()){s.pinned=false;resetHover(s);showReview(s);if(s.deferred)reorder(s);}
    update();syncRotations();
  });
  // One visible card at a time. Never attach a result to a recycled search cell.
  let visionBusy=false, visionFrame=0, visionError='', epoch=0;
  const aiLine=node(settings,'div');
  aiLine.className='hint';
  aiLine.style.margin='0';
  const aiSelect=setting('本地选图',[['on','随拍优先'],['off','关闭']],prefs.ai,value=>{
    prefs.ai=value;
    epoch++;visionError='';
    for(const s of grid.values()){
      s.manual=false;
      s.aiSkipped=false;
      if(s.aiResult)reorder(s);
    }
    update();queueVision();
  });
  setting('自动轮播',rotationOptions,prefs.autoplay,value=>{
    prefs.autoplay=value;
    for(const s of grid.values())cancelRotation(s);
    syncRotations();
  });
  settings.append(aiLine);
  aiSelect.title='TinyCLIP 在本机比较日常随拍与广告棚拍风格，不能鉴定刷单。只处理可见商品的候选图。';
  function aiStatus(){
    aiLine.hidden=prefs.ai!=='on';
    if(aiLine.hidden)return;
    let done=0,skipped=0;
    for(const s of grid.values()){
      if(s.aiResult)done++;
      if(s.aiSkipped)skipped++;
    }
    aiLine.textContent=visionError||('TinyCLIP · 已选 '+done+' 件'+(visionBusy?' · 选图中':'')+(skipped?' · '+skipped+' 件沿用原排序':''));
  }
  function queueVision(){
    if(stopped||visionBusy||visionFrame||visionError||prefs.ai!=='on'||original||paused||blocked||document.hidden)return;
    visionFrame=requestAnimationFrame(processVision);
  }
  async function processVision(){
    visionFrame=0;
    if(stopped||visionBusy||prefs.ai!=='on'||original||paused||blocked||document.hidden)return;
    const s=[...grid.values()].find(s=>valid(s)&&s.finished&&s.loaded&&!s.aiResult&&!s.aiSkipped&&s.source?.length>1&&priority(s)===0);
    if(!s)return;
    const rows=s.source.slice(0,Math.max(6,prefs.limit)),token=epoch;
    visionBusy=true;aiStatus();
    let timer;
    try{
      const result=await Promise.race([
        chrome.runtime.sendMessage({type:'diagonal:vision',item:s.id,urls:rows.map(r=>r.url)}),
        new Promise(resolve=>{timer=setTimeout(()=>resolve({error:'图片处理超时'}),28000);})
      ]);
      if(token!==epoch||!valid(s))return;
      if(!Array.isArray(result?.scores)||result.scores.length!==rows.length){
        if(result?.error==='图片处理超时'){s.aiSkipped=true;return;}
        visionError='选图暂停 · '+(result?.error||'请重新加载扩展');
        return;
      }
      if(result.scores.filter(v=>Number.isFinite(v?.score)).length<2){s.aiSkipped=true;return;}
      s.aiResult=result.scores;
      reorder(s);
    }catch{if(token===epoch)visionError='选图暂停 · 请重新加载扩展';}
    finally{clearTimeout(timer);visionBusy=false;if(!stopped){aiStatus();queueVision();}}
  }
  function reorder(s){
    if(!valid(s)||!s.aiResult)return;
    // Freeze the picture being read or manually selected, including its quote.
    if(s.hovered||s.pinned||s.jump!==null||s.loading||s.manual){s.deferred=true;return;}
    s.deferred=false;
    const candidates=s.source.filter(r=>!s.failed.has(r));
    const order=candidates.slice();
    if(prefs.ai==='on'){
      const scored=[];
      for(const [i,v] of s.aiResult.entries()){
        const r=s.source[i];
        if(!Number.isFinite(v?.score)||s.failed.has(r))continue;
        // Preserve the review preference as a tie-breaker and demote near duplicates.
        const q=v.score-i*.003+r.quality*.018+(r.stars&&r.excerpt?(r.stars<5 ? 0.035 : -0.025):0)+(r.excerpt ? 0.012 : 0);
        scored.push({i,r,q,similar:v.similar||[]});
      }
      scored.sort((a,b)=>b.q-a.q);
      const keep=[],later=[];
      for(const a of scored)(keep.some(b=>a.similar.includes(b.i))?later:keep).push(a);
      const ranked=[...keep,...later],eligible=new Set(ranked.map(x=>x.r));
      let j=0;
      for(let i=0;i<order.length;i++)if(eligible.has(order[i]))order[i]=ranked[j++].r;
    }
    if(!order.length)return;
    const revision=s.revision=(s.revision||0)+1;
    const commit=()=>{
      if(!valid(s)||revision!==s.revision)return;
      if(s.hovered||s.pinned||s.manual||s.loading||s.jump!==null){s.deferred=true;return;}
      const existing=new Map(s.meta.map((row,i)=>[row,s.photos[i]]));
      const wanted=order.filter(row=>!s.failed.has(row));
      if(!wanted.length)return;
      s.meta=[];s.photos=[];s.remaining=wanted;s.index=0;
      for(const [row,img] of existing){
        if(row===wanted[0]){s.photos=[img];s.meta=[row];s.remaining.shift();}
        else img.remove();
      }
      if(!s.photos.length){
        const first=s.remaining.shift();
        s.meta=[first];s.photos=[preview];s.sh.prepend(preview);
      }
      display(s,0);loadPhoto(s);
    };
    if(s.meta.includes(order[0])){commit();return;}
    const preview=document.createElement('img');
    preview.alt='商品评价配图';preview.decoding='async';
    preview.onload=()=>{if(preview.naturalWidth>=32 && preview.naturalHeight>=32)commit();};
    preview.src=order[0].url;
  }
  const hint=node(details,'div','');
  hint.className='hint';
  details.insertBefore(hint,nav);
  const issueInfo=node(details,'div');
  issueInfo.style.cssText='color:#ffd296;font-size:12px;margin:0 0 9px;';
  details.insertBefore(issueInfo,nav);
  const compare=button(nav,'看原页','切换原图和完整商品名',()=>{
    original=!original;
    compare.textContent=original?'看买家秀':'看原页';
    for(const s of grid.values()) {resetHover(s);s.host.hidden=original; label(s);}
    update();wake();syncRotations();
  });
  const pause=button(nav,'暂停','暂停或继续读取评价',()=>{
    paused=!paused; pause.textContent=paused?'继续':'暂停';update();wake();syncRotations();
  });
  const resumeButton=button(details,'已完成验证，继续加载','已完成验证，继续加载',()=>{
    if(blocked!==verifyNotice||active.size||challengeVisible())return;
    blocked='';paused=false;pause.textContent='暂停';afterVerification=true;
    nextAt=Date.now()+SLOW_GAP;
    for(const s of grid.values())if(!s.started)s.tag.textContent=pending.has(s.id)?'等待补试…':'待加载';
    update();wake();syncRotations();
  });
  resumeButton.hidden=true;
  const retryButton=button(details,'仅重试失败项','只重新加载失败的商品',retryFailed);
  retryButton.hidden=true;
  const css=node(document.documentElement,'style',`
    [data-dg-static]{position:relative!important}
    [data-dg-short]{font-size:0!important;line-height:0!important;overflow:hidden!important;display:block!important}
    [data-dg-short]>*{display:none!important}
    [data-dg-short]::before{content:attr(data-dg-short)!important;display:block!important;color:#182322!important;font:600 16px/1.6 system-ui,sans-serif!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  `);
  function label(s) {
    if (!s.title) return;
    if (original) {s.title.removeAttribute('data-dg-short');return;}
    const title=s.title.getAttribute('title')||s.title.textContent.trim();
    const shop=s.card.querySelector('[class*="shopNameText--"]')?.textContent.trim() || '';
    const specs=[...s.card.querySelectorAll('[class*="abstractInnerWrapper--"] [class*="descBox--"]')].map(el=>el.textContent.trim());
    const explicit=s.card.getAttribute('data-brand') || s.card.querySelector('[itemprop="brand"],[class*="brandName--"]')?.textContent.trim() || '';
    const signature=JSON.stringify([title,shop,specs,explicit]);
    if(s.labelKey!==signature) {
      s.simple=compactName(title,shop,specs,explicit);
      s.labelKey=signature;
    }
    if(s.title.getAttribute('data-dg-short')!==s.simple) s.title.setAttribute('data-dg-short',s.simple);
  }
  function update() {
    let shown=0,done=0,waiting=0,retrying=0,fixed=0,failed=0;
    for(const s of grid.values()){
      if(s.loaded)shown++;
      if(s.finished)done++;
      if(s.imagePending||pending.has(s.id))waiting++;
      if(active.get(s.id)||s.imageRetry||(!s.loaded&&s.reviewRetry&&s.loading))retrying++;
      if(s.loaded&&recovered.has(s.id))fixed++;
      if(s.imageFailed||s.requestFailed)failed++;
    }
    const complete=grid.size>0&&done===grid.size;
    if(!complete)elapsed='';
    else if(!elapsed)elapsed=((performance.now()-startedAt)/1000).toFixed(1);
    summary.textContent=grid.size ? '买家秀 '+shown+' / '+grid.size+' 件　·　'+(complete?'已完成 · '+elapsed+' 秒':'已处理 '+done+' 件') : '等待搜索结果…';
    const status=[];
    if(waiting)status.push(waiting+' 件待补试');
    if(retrying)status.push('正在补试 '+retrying+' 件');
    if(fixed)status.push('已补回 '+fixed+' 件');
    if(failed)status.push(failed+' 件加载失败');
    resumeButton.hidden=blocked!==verifyNotice||original;
    resumeButton.disabled=active.size>0;
    retryButton.hidden=!complete||!failed||!!blocked||original||paused;
    note.textContent=blocked || (paused?'已暂停，保留当前结果':original?'原图和完整标题已恢复，加载暂停':status.join(' · '));
    note.hidden=!note.textContent;
    let stars=false,legacy=false,borrowed=0,filtered=0,checked=0,flagged=0,issues=0;const ids=new Set();
    for(const s of grid.values()){
      stars ||= !!s.hasStars;legacy ||= !!s.legacy;
      if(ids.has(s.id))continue;
      ids.add(s.id);
      borrowed+=s.borrowed||0;filtered+=s.filtered||0;
      if(s.pool){
        checked++;
        if(s.pool.length){flagged++;issues+=s.pool.length;}
      }
    }
    issueInfo.hidden=original||prefs.mode==='off'||!checked;
    issueInfo.textContent='已查 '+checked+' 件 · '+(flagged?flagged+' 件有提醒，共 '+issues+' 条':'当前样本未识别到问题');
    hint.textContent=legacy?'请重新加载扩展，启用买家短评':(stars?'优先 1–4 星及亲身体验 · 仅摘原文':'使用细节优先 · 暂无可用星级')+(filtered?' · 已略过 '+filtered+' 条泛评':'')+(borrowed?' · 已略过 '+borrowed+' 张自述借图':'');
    aiStatus();queueVision();
    pause.disabled=!!blocked||original||(!paused&&complete);
  }
  function place(s) {
    const box=s.card.getBoundingClientRect(), b=s.pic.getBoundingClientRect();
    const sx=box.width/s.card.offsetWidth || 1, sy=box.height/s.card.offsetHeight || 1;
    const width=b.width/sx || s.card.clientWidth, height=b.height/sy || width;
    Object.assign(s.host.style,{top:((b.top-box.top)/sy-s.card.clientTop)+'px',left:((b.left-box.left)/sx-s.card.clientLeft)+'px',width:width+'px',height:height+'px'});
  }
  function valid(s) {
    return !stopped && grid.get(s.card)===s && s.card.isConnected && s.host.parentNode===s.card && productId(s.card)===s.id;
  }
  function resetHover(s) {
    clearTimeout(s.hoverTimer);s.hoverTimer=0;
    const refresh=s.reading||s.overNext;
    s.reading=false;s.overNext=false;
    if(refresh)showReview(s);
  }
  // The image has pointer-events:none to preserve the original product link.
  // Hit test the pixels inside object-fit:contain, not the whole card.
  function reviewHit(s,x,y){
    const img=s.photos[s.index];
    if(!img||!img.naturalWidth||s.host.hidden||prefs.mode!=='hover')return '';
    for(const button of [s.next,s.pin,s.tag,s.badge]){
      if(button.hidden)continue;
      const b=button.getBoundingClientRect();
      if(x>=b.left-6&&x<=b.right+6&&y>=b.top-6&&y<=b.bottom+6)return button===s.next?'next':'';
    }
    if(!s.review.hidden&&!s.warning.hidden){
      const r=s.warning.getBoundingClientRect();
      if(x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom)return 'image';
    }
    const b=img.getBoundingClientRect();
    const scale=Math.min(b.width/img.naturalWidth,b.height/img.naturalHeight);
    const dx=Math.abs(x-(b.left+b.width/2)),dy=Math.abs(y-(b.top+b.height/2));
    return dx<img.naturalWidth*scale/2&&dy<img.naturalHeight*scale/2?'image':'';
  }
  function hoverAt(s,event) {
    if(event.pointerType==='touch')return;
    if(!s.hovered)cancelRotation(s);
    s.hovered=true;
    s.x=event.clientX;s.y=event.clientY;
    const where=reviewHit(s,s.x,s.y);
    const next=where==='next', changed=s.overNext!==next;
    s.overNext=next;
    if(where!=='image'){
      clearTimeout(s.hoverTimer);s.hoverTimer=0;
      if(s.reading||changed){s.reading=false;showReview(s);}
      return;
    }
    if(changed)showReview(s);
    if(s.reading||s.hoverTimer||s.jump!==null)return;
    s.hoverTimer=setTimeout(()=>{
      s.hoverTimer=0;
      if(!valid(s)||!s.hovered||s.jump!==null||reviewHit(s,s.x,s.y)!=='image')return;
      s.reading=true;showReview(s);
    },200);
  }
  function mount(card,id,pic,title) {
    if(getComputedStyle(card).position==='static') card.setAttribute('data-dg-static','');
    const host=node(card,'div',null,'position:absolute;z-index:20;pointer-events:none;overflow:hidden;border-radius:10px;');
    host.setAttribute('data-diagonal-item',id);
    host.hidden=original;
    const sh=host.attachShadow({mode:'open'});
    node(sh,'style',`
      *{box-sizing:border-box;font:500 12px/1.4 system-ui,sans-serif}
      img{display:block;width:100%;height:100%;object-fit:contain;background:#f4f4f1}
      span,button{position:absolute;border:0;background:#14211eef;color:white;border-radius:8px;padding:4px 8px;bottom:7px;white-space:nowrap;z-index:3}
      span,.tag{left:7px}span[data-live],.tag{color:#bcff88}
      button{right:7px;pointer-events:auto;cursor:pointer;min-height:26px}
      button.tag{right:auto}
      button.issueCount{inset:7px auto auto 7px;min-height:24px;padding:3px 8px;background:#302515ed;color:#ffda97;font-weight:650;box-shadow:0 1px 4px #0002}
      button.issueCount:hover,button.issueCount:focus-visible{background:#593e18}
      :host{container-type:size}
      @container (max-height:225px){.warnings.withQuote~p{-webkit-line-clamp:2}}
      @container (max-height:185px){.warnings.withQuote~p{-webkit-line-clamp:1}.warnings div{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}}
      button:hover,button:focus-visible,button[aria-pressed=true]{background:#334d38}
      button:focus-visible{outline:2px solid #bcff88;outline-offset:1px}
      aside{pointer-events:none;position:absolute;z-index:2;bottom:39px;left:6px;right:6px;padding:8px 10px;color:#fff;background:#14211eef;border-radius:10px;text-align:left;box-shadow:0 2px 10px #0002}
      .warnings{color:#ffe1ac;display:block;font:550 12px/1.4 system-ui,sans-serif;white-space:normal;overflow-wrap:anywhere}
      .warnings.withQuote{padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid #fff3}
      button.more{position:static;display:flex;align-items:center;justify-content:space-between;gap:2px;width:100%;min-height:23px;background:none;color:#ffc46f;font:650 11px/1.4 system-ui,sans-serif;padding:1px 0 3px;border-radius:4px;white-space:normal;text-align:left}
      button.more:hover,button.more:focus-visible{background:#ffffff13;color:#ffe2b9}
      button.more em{font-size:11px;white-space:nowrap;font-style:normal;font-weight:600;border-bottom:1px solid #ffc46f76}
      .warnings div{font:550 12px/1.4 system-ui,sans-serif}
      b{color:#bcff88;display:block;font-size:11px;line-height:1.3;margin-bottom:3px;font-weight:650}
      p{margin:0;font:13px/1.45 system-ui,sans-serif;white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
      [hidden]{display:none!important}
    `);
    const tag=node(sh,'span','待加载');
    const s={card,id,pic,title,host,tag,sh,index:0,photos:[],loaded:false,finished:false,started:false,
      meta:[],remaining:[],jump:null,loading:false,pinned:false,hovered:false};
    grid.set(card,s);
    s.next=button(sh,'','查看这件商品的下一张评价图片',()=>{
      if(!valid(s) || !s.photos.length || s.jump!==null)return;
      clearTimeout(s.hoverTimer);s.hoverTimer=0;s.reading=false;showReview(s);
      cancelRotation(s);s.manual=true;
      const target=(s.index+1)%available(s);
      if(target<s.photos.length)display(s,target);
      else {s.jump=target;s.next.textContent='加载…';loadPhoto(s);}
    });
    s.next.hidden=true;
    s.review=node(sh,'aside');
    s.review.hidden=true;
    s.warning=node(s.review,'div');s.warning.className='warnings';s.warning.hidden=true;
    s.more=button(s.warning,'同款提醒','查看全部同款买家反馈',()=>openReviews(s));
    s.more.className='more';s.more.setAttribute('aria-haspopup','dialog');
    s.moreLabel=node(s.more,'em');
    s.tips=node(s.warning,'div');
    s.head=node(s.review,'b');s.body=node(s.review,'p');
    s.pin=button(sh,'买家秀 · 评','固定或收起这张图的买家短评',()=>{
      if(!valid(s))return;
      s.pinned=!s.pinned;showReview(s);if(s.deferred&&!s.pinned)reorder(s);
      syncRotation(s);
    });
    s.pin.className='tag';s.pin.hidden=true;
    s.badge=button(sh,'','查看同款问题原评',()=>openReviews(s));
    s.badge.className='issueCount';s.badge.hidden=true;
    s.badge.setAttribute('aria-haspopup','dialog');
    s.enter=event=>hoverAt(s,event);
    s.leave=()=>{s.hovered=false;resetHover(s);if(s.deferred&&!s.manual)reorder(s);syncRotation(s);};
    card.addEventListener('pointerenter',s.enter);
    card.addEventListener('pointermove',s.enter,true);
    card.addEventListener('pointerleave',s.leave);
    s.next.addEventListener('pointerenter',s.enter);
    s.resize=new ResizeObserver(()=>{if(valid(s)) place(s);});
    s.resize.observe(pic);s.resize.observe(card);previews.observe(card);visibleCards.observe(card);
    place(s);label(s);
    if(cache.has(id))render(s,cache.get(id));
    else if(pending.has(id))s.tag.textContent='原图 · 等待补试';
  }
  function dispose(s) {
    if(sheetOwner===s&&sheet.open)sheet.close();
    cancelRotation(s);visibleCards.unobserve(s.card);
    clearTimeout(s.hoverTimer);
    s.card.removeEventListener('pointerenter',s.enter);
    s.card.removeEventListener('pointermove',s.enter,true);
    s.card.removeEventListener('pointerleave',s.leave);
    s.cancel?.();
    grid.delete(s.card);previews.unobserve(s.card);s.resize.disconnect();s.host.remove();
    s.title?.removeAttribute('data-dg-short');s.card.removeAttribute('data-dg-static');
  }
  const summaries=new Map();
  let summarizing=false, summaryFrame=0;
  function queueText(){
    if(!stopped&&!summarizing&&!summaryFrame&&!original&&prefs.mode!=='off'&&!document.hidden)
      summaryFrame=requestAnimationFrame(runText);
  }
  async function rankCautions(s){
    const rows=s.pool.map(({excerpt,weight,count})=>({excerpt,weight,count}));
    let timer;
    try{
      const result=await Promise.race([
        chrome.runtime.sendMessage({type:'diagonal:cautions',item:s.id,rows}),
        new Promise(resolve=>{timer=setTimeout(()=>resolve(null),10000);})
      ]);
      if(!valid(s)||!Array.isArray(result?.indices))return;
      // The model only ranks. Keep every distinct source review, even if it
      // reports an issue that was already mentioned in the compact preview.
      const picks=[...new Set([...result.indices,...s.pool.keys()])].filter(i=>Number.isInteger(i)&&s.pool[i]);
      s.ordered=picks.map(i=>s.pool[i]);
      s.concerns=[...new Set(s.ordered.flatMap(r=>r.titles))].slice(0,2);
    }catch{}finally{
      clearTimeout(timer);s.checked=true;summarizing=false;
      if(valid(s))showReview(s);
      queueText();
    }
  }
  function runText(){
    summaryFrame=0;
    if(stopped||summarizing||original||prefs.mode==='off'||document.hidden)return;
    const ready=s=>s.wantsReview&&valid(s)&&priority(s)===0;
    const warning=[...grid.values()].find(s=>s.pool?.length&&!s.checked&&ready(s));
    if(warning){summarizing=true;return rankCautions(warning);}
    return runQuote();
  }
  async function runQuote(){
    summaryFrame=0;
    if(stopped||summarizing||original||prefs.mode==='off'||document.hidden)return;
    const s=[...grid.values()].find(s=>{
      const r=s.meta[s.index];
      return r?.source&&!r.aiDone&&!s.review.hidden&&valid(s)&&priority(s)===0;
    });
    if(!s)return;
    const row=s.meta[s.index],text=row.source;
    summarizing=true;
    let timer;
    try{
      let line=summaries.get(text);
      if(line===undefined){
        const result=await Promise.race([
          chrome.runtime.sendMessage({type:'diagonal:summary',item:s.id,text}),
          new Promise(resolve=>{timer=setTimeout(()=>resolve({}),10000);})
        ]);
        line=result?.line;
        if(typeof line!=='string'||!text.includes(line)||Array.from(line).length>34)line='';
        if(line&&!stopped){
          summaries.set(text,line);
          if(summaries.size>120)summaries.delete(summaries.keys().next().value);
        }
      }
      if(line)row.selected=line;
    }catch{}finally{
      clearTimeout(timer);
      row.aiDone=true;summarizing=false;
      if(valid(s)&&s.meta[s.index]===row)showReview(s);
      queueText();
    }
  }
  function showBadge(s){
    const count=s.pool?.length||0;
    s.badge.hidden=!count||prefs.mode==='off';
    if(!count)return;
    s.badge.textContent='提醒 '+count+' 条 ›';
    s.badge.title='查看这件商品的 '+count+' 条问题反馈';
    s.badge.setAttribute('aria-label',s.badge.title);
  }
  function showReview(s) {
    showBadge(s);
    const row=s.meta[s.index];
    const present=!!row?.excerpt && prefs.mode!=='off';
    const hasTips=!!s.concerns?.length&&prefs.mode!=='off';
    const possible=!!row&&prefs.mode!=='off'&&(present||hasTips||(!s.checked&&s.pool?.length));
    s.pin.hidden=!possible || prefs.mode==='always';
    s.pin.textContent=s.pinned?'已固定 · 评':present?'买家秀 · 评':'买家秀 · 提醒';
    s.pin.setAttribute('aria-pressed',String(s.pinned));
    s.tag.hidden=!s.pin.hidden;
    s.wantsReview=!!possible&&(prefs.mode==='always'||(!s.overNext&&(s.reading||s.pinned)));
    s.review.hidden=!s.wantsReview||(!present&&!hasTips);
    s.warning.hidden=!hasTips;
    s.warning.classList.toggle('withQuote',present);
    s.moreLabel.textContent=hasTips?'查看全部 '+s.pool.length+' 条 ›':'';
    s.tips.textContent=hasTips?s.concerns.join(' · '):'';
    s.head.hidden=s.body.hidden=!present;
    s.head.textContent=(row?.selected?'AI 选句 · 买家原文':'买家原评摘录')+(row?.stars?'  ·  '+row.stars+' 星':'');
    s.body.textContent=present?(row.selected||row.excerpt):'';
    if(s.wantsReview&&((s.pool?.length&&!s.checked)||(row?.source&&!row.aiDone)))queueText();
  }
  function available(s) {
    return Math.min(prefs.limit,s.photos.length+s.remaining.length+Number(s.loading));
  }
  function canRotate(s){
    return prefs.autoplay!=='off'&&s.visible&&s.loaded&&!s.hovered&&!s.pinned&&
      !sheet.open&&!suspended()&&s.jump===null&&available(s)>1&&valid(s);
  }
  function cancelRotation(s){
    clearTimeout(s.rotationTimer);
    s.rotationTimer=0;s.rotateAt=0;
  }
  function syncRotations(){
    for(const s of grid.values())syncRotation(s);
  }
  function syncRotation(s){
    if(!canRotate(s)){cancelRotation(s);return;}
    // Only start a new clock for a new photo, not each time a preview arrives.
    if(!s.rotateAt)s.rotateAt=performance.now()+Number(prefs.autoplay)*1000;
    const target=(s.index+1)%available(s);
    if(target>=s.photos.length){
      // Keep the existing image visible until the next one is ready.
      if(!s.loading)loadPhoto(s);
      return;
    }
    if(s.rotationTimer)return;
    s.rotationTimer=setTimeout(()=>{
      s.rotationTimer=0;
      if(!canRotate(s)){cancelRotation(s);return;}
      const next=(s.index+1)%available(s);
      if(next<s.photos.length)display(s,next);
      else syncRotation(s);
    },Math.max(0,s.rotateAt-performance.now()));
  }
  function display(s,i) {
    if(!s.photos.length) return;
    if(s.shownPhoto!==s.photos[i]){
      cancelRotation(s);s.shownPhoto=s.photos[i];
    }
    s.index=i;
    s.photos.forEach((p,j)=>{p.hidden=i!==j;});
    const total=available(s);
    s.next.hidden=total<2;
    s.next.textContent=s.jump!==null?'加载…':(i+1)+' / '+total+' ›';
    s.tag.textContent='买家秀';s.tag.setAttribute('data-live','');
    showReview(s);syncRotation(s);
  }
  function finish(s,message) {
    if(message) s.tag.textContent=message;
    s.finished=true;update();wake();
  }
  // Only explicit admissions in the same excerpt. A mention of someone else's
  // photo, a comparison or a warning against copying does not suffice.
  function borrowedPhoto(text){
    return text.split(/[，。！；,;!?？\n]/u).some(part=>{
      if(/没有|没用|没拿|不用|不能用|像是|如同|好像|对比|谁用|没盗|不借|不盗|别借|并非|不是|并未|不要|不许|别盗|勿盗|禁止|拒绝|非网图|非借图|非盗图|别用|没借|别拿|不准|防止|不让|请勿|别人的图比|比别人/.test(part))return false;
      return /(?:用|借用|拿|盗用)(?:了|的是|的)?(?:个|张|一下|一张|几张|两张|下|一幅)?(?:别人|其他买家|其他人|别家|卖家|商家|评论区|网友|网上)的?(?:配图|图|照片)|(?:图|图片|照片)是(?:借来|借用|盗来|盗用|别人|网上找|网上拿|网上下载)的|^(?:我)?(?:借图|盗图)(?:评价|发评|凑数|一张|了|一下|侵删|$)/.test(part.trim());
    });
  }
  function render(s,data) {
    if (!valid(s) || s.started) return;
    s.started=true;
    if (data.error) {s.requestFailed=!!data.retryable;s.tag.title=data.error;finish(s,'原图 · 获取失败');return;}
    s.pool=Array.isArray(data.cautions)?data.cautions.slice(0,20).filter(r=>typeof r?.title==='string'&&r.title.length<=28&&typeof r.excerpt==='string')
      .map(r=>({...r,text:typeof r.text==='string'?r.text.slice(0,1200):r.excerpt,titles:Array.isArray(r.titles)?r.titles.filter(t=>typeof t==='string'&&t.length<=28):[r.title]})):[];
    // Show the evidence immediately, even when local inference is unavailable.
    s.concerns=[...new Set(s.pool.flatMap(r=>r.titles))].slice(0,2);
    s.reviewCount=Number.isInteger(data.reviewCount)&&data.reviewCount>=s.pool.length&&data.reviewCount<=20?data.reviewCount:0;
    showBadge(s);
    s.filtered=Number.isInteger(data.filtered)?data.filtered:0;
    s.borrowed=Number.isInteger(data.borrowed)?data.borrowed:0;
    const known=new Set();
    const entries=Array.isArray(data.entries)?data.entries:data.urls.map(url=>({url}));
    if(!Array.isArray(data.entries))s.legacy=true;
    for(const row of entries.slice(0,16)) {
      if(typeof row?.url!=='string'||row.url.length>2048)continue;
      try{
        const u=new URL(row.url);
        if(u.protocol!=='https:' || !u.hostname.endsWith('.alicdn.com') || u.username || u.password || u.port || known.has(u.href))continue;
        known.add(u.href);
        const excerpt=typeof row.excerpt==='string'?Array.from(row.excerpt).slice(0,42).join(''):'';
        if(borrowedPhoto(excerpt)){s.borrowed=(s.borrowed||0)+1;continue;}
        const stars=Number.isInteger(row.stars)&&row.stars>=1&&row.stars<=5?row.stars:null;
        if(stars)s.hasStars=true;
        const source=typeof row.source==='string'?row.source.slice(0,1200):'';
        s.remaining.push({url:u.href,excerpt,stars,source,quality:Number.isInteger(row.quality)?Math.max(0,Math.min(5,row.quality)):0});
      }catch{}
    }
    if(!s.remaining.length){finish(s,s.borrowed?'原图 · 已略过借图':'原图 · 暂无配图');return;}
    s.source=s.remaining.slice();s.failed=new Set();
    s.tag.textContent='加载图片…';
    loadPhoto(s);
  }
  function loadPhoto(s) {
    if(!valid(s)||s.loading||s.imagePending||s.imageFailed)return;
    if(!s.loaded&&(!s.remaining.length||s.attempts>=3)){
      if(!s.imageRetry){
        s.imagePending=true;s.tag.textContent='原图 · 等待补试';update();wake();
      }else{
        s.imageRetry=false;s.imageFailed=true;finish(s,'原图 · 图片加载失败');
      }
      return;
    }
    // Fetch only the cover for distant results. Preload near the viewport.
    const near=priority(s)<=201;
    const previewCount=Math.max(near?3:1,canRotate(s)?s.index+2:1);
    const need=Math.min(prefs.limit,s.jump===null?previewCount:s.jump+1);
    if(s.photos.length>=need || !s.remaining.length){
      if(s.jump!==null){s.jump=null;display(s,0);}
      else if(s.loaded)display(s,s.index);
      if(s.deferred&&!s.manual&&!s.pinned&&!s.hovered){reorder(s);return;}
      if(!s.finished)finish(s,s.loaded?'':'原图 · 加载失败');
      return;
    }
    const row=s.remaining.shift(),img=document.createElement('img');
    img.alt='商品评价配图';img.decoding='async';img.hidden=true;
    s.loading=true;
    if(!s.loaded)s.attempts=(s.attempts||0)+1;
    img.fetchPriority=!near?'low':s.loaded?'auto':'high';
    const timer=setTimeout(()=>settle(false,true),PHOTO_TIMEOUT);
    let settled=false;
    function clear(){
      settled=true;clearTimeout(timer);img.onload=img.onerror=null;s.loading=false;s.cancel=null;
    }
    s.cancel=()=>{clear();img.removeAttribute('src');};
    function settle(ok,timedOut=false) {
      if(settled)return;
      clear();
      if(!valid(s))return;
      if(!ok){
        img.removeAttribute('src');s.failed.add(row);
        if(timedOut&&!s.loaded&&!s.imageRetry)s.attempts=3;
      }
      if(ok){
        if(!s.loaded&&(s.imageRetry||s.reviewRetry))recovered.add(s.id);
        s.imageRetry=s.reviewRetry=false;
        s.photos.push(img);s.meta.push(row);s.sh.prepend(img);s.loaded=true;
        const target=s.jump;
        if(target!==null && target<s.photos.length && target<prefs.limit){
          s.jump=null;display(s,target);
        } else display(s,s.index);
        if(!s.finished)finish(s);else update();
      }
      loadPhoto(s);
    }
    img.onload=()=>settle(img.naturalWidth>=32 && img.naturalHeight>=32);
    img.onerror=()=>settle(false);
    img.src=row.url;
  }
  function scan() {
    scanFrame=0;
    if(stopped) return;
    if(location.pathname!=='/search') {stop();return;}
    const found=new Set();
    for (const card of document.querySelectorAll(cardSelector)) {
      const id=productId(card);
      if(!id || card.parentElement?.closest('a[id^="item_id_"]')) continue;
      const pic=card.querySelector(picSelector) || [...card.querySelectorAll('img')].find(i=>i.offsetWidth>=90);
      const title=card.querySelector(titleSelector);
      if(!pic || (!title && !card.id?.startsWith('item_id_'))) continue;
      found.add(card);
      const prior=grid.get(card);
      if(prior && (prior.id!==id || prior.pic!==pic || prior.title!==title || !prior.host.isConnected)) dispose(prior);
      if(!grid.has(card)) mount(card,id,pic,title);
      else label(grid.get(card));
    }
    for (const [card,s] of grid) if(!found.has(card)) dispose(s);
    update(); wake();
  }
  function rescan() {
    if(!stopped && !scanFrame) scanFrame=requestAnimationFrame(scan);
  }
  function suspended(){
    return stopped||paused||!!blocked||original||document.hidden;
  }
  function wake(){
    if(suspended()||active.size>=MAX_ACTIVE||tick)return;
    tick=setTimeout(run,Math.max(0,nextAt-Date.now()));
  }
  function priority(s) {
    const b=s.card.getBoundingClientRect();
    if(b.height===0||b.width===0)return Infinity;
    if(b.bottom>0&&b.top<innerHeight)return 0;
    return 1+Math.min(Math.abs(b.bottom),Math.abs(b.top-innerHeight));
  }
  function challengeVisible(){
    for(const el of document.querySelectorAll('iframe[src*="punish"],iframe[src*="captcha"],#baxia-dialog-content,#nocaptcha,.nc-container,[id^="nocaptcha-"]')){
      const rect=el.getBoundingClientRect();
      if(rect.height>30&&rect.width>30&&rect.bottom>0&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth&&
         el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return true;
    }
    return false;
  }
  function blockReason(error){
    if(/LOGIN|SESSION|TOKEN|登录/i.test(error))return '请先登录淘宝，再刷新页面并开启插件。';
    if(/USER_VALIDATE|USER_VERIFY|CAPTCHA|需要验证/i.test(error))return verifyNotice;
    if(/VALIDATE|VERIFY|FREQUENT|LIMIT|TRAFFIC|RISK|DENIED|FORBIDDEN|ILLEGAL|SECURITY|FLOOD|BLOCK|USER_CHECK|BUSY|ACCESS|验证|限流|^429$/i.test(error))
      return '淘宝要求验证或限制了访问，已停止请求。';
    if(/组件|扩展连接已失效|连接搜索页|仅支持淘宝/.test(error))return '已停止读取 · '+error;
    return '';
  }
  function remember(id,result){
    cache.set(id,result);
    if(cache.size>300){
      const shown=new Set([...grid.values()].map(s=>s.id));
      for(const key of cache.keys())if(!shown.has(key)){cache.delete(key);break;}
    }
  }
  function run(){
    tick=0;
    if(suspended()||active.size>=MAX_ACTIVE)return;
    if(Date.now()<nextAt){wake();return;}
    if(challengeVisible()){
      blocked=verifyNotice;
      update();return;
    }
    let best=Infinity,id,repeat=false;
    const cards=[...grid.values()].filter(valid);
    for(const s of cards){
      if(cache.has(s.id)||active.has(s.id)||pending.has(s.id))continue;
      const p=priority(s);
      if(p<best){best=p;id=s.id;}
      if(!best)break;
    }
    if(!id){
      // Never retry a failed product while other first-pass requests are pending.
      if(active.size||cards.some(s=>s.loading&&!s.loaded&&!s.imageRetry&&!s.reviewRetry))return;
      const ids=new Set(cards.map(s=>s.id));
      for(const key of pending.keys())if(!ids.has(key))pending.delete(key);
      const now=Date.now();
      let ready=Infinity;
      for(const [key,time] of pending){
        if(time<=now){id=key;repeat=true;break;}
        ready=Math.min(ready,time);
      }
      if(!id){
        // Failed pictures use the existing review response. Never refetch a
        // product's reviews just because its image CDN did not respond.
        const s=!cards.some(s=>s.imageRetry)&&cards.find(s=>s.imagePending&&!s.loading);
        if(s){retryImages(s);wake();return;}
        if(ready<Infinity)tick=setTimeout(run,Math.max(1,ready-now));
        return;
      }
    }
    if(repeat)pending.delete(id);
    active.set(id,repeat);
    const interval=afterVerification||failures>=2?SLOW_GAP:repeat?RETRY_GAP:START_GAP;
    nextAt=Date.now()+interval;
    for(const s of cards)if(s.id===id){
      s.tag.textContent=repeat?'补试评价…':'读取评价…';s.tag.title='';
    }
    update();wake();
    readOne(id,repeat);
  }
  async function readOne(id,repeat){
    let result,timer;
    try{
      result=await Promise.race([
        chrome.runtime.sendMessage({type:'diagonal:review',item:id}),
        new Promise(resolve=>{timer=setTimeout(()=>resolve({error:'评价响应超时'}),MESSAGE_TIMEOUT);})
      ]);
      if(!result||(!result.error&&!Array.isArray(result.urls)))result={error:'扩展未响应'};
    }catch(e){
      result={error:/context invalidated|context has been invalidated/i.test(String(e))?'扩展连接已失效，请刷新页面':'未收到评价结果'};
    }finally{clearTimeout(timer);active.delete(id);}
    if(stopped)return;
    const error=String(result.error||'');
    const stopReason=blockReason(error);
    failures=error?failures+1:0;
    if(stopReason&&(!blocked||blocked===verifyNotice))blocked=stopReason;
    if(stopReason===verifyNotice){
      // Preserve first-pass and retry positions until the user confirms verification.
      if(repeat)pending.set(id,Date.now());
      for(const s of grid.values())if(!s.started&&!active.has(s.id))s.tag.textContent='原图 · 已暂停';
      update();return;
    }
    if(failures>=2)nextAt=Math.max(nextAt,Date.now()+SLOW_GAP);
    const retryable=error&&!stopReason&&!/编号不一致|参数无效/.test(error);
    const later=retryable&&!repeat;
    if(later){
      pending.set(id,Date.now()+RETRY_WAIT);
    }else{
      remember(id,error?{...result,retryable:!!retryable}:result);
    }
    for(const s of grid.values()){
      if(!valid(s))continue;
      if(s.id===id){
        if(later){s.tag.title=error;s.tag.textContent='原图 · 等待补试';}
        else{
          s.reviewRetry=repeat&&!error;
          render(s,cache.get(id));
        }
      }else if(blocked&&!s.started&&!active.has(s.id))s.tag.textContent='原图 · 已暂停';
    }
    update();wake();
  }
  function retryImages(s){
    if(!valid(s)||s.loaded||s.loading||!s.source?.length)return;
    s.imagePending=false;s.imageRetry=true;s.imageFailed=false;s.finished=false;
    s.tag.textContent='补试图片…';
    const unused=s.source.filter(r=>!s.failed.has(r));
    s.remaining=unused.concat([...s.failed]);
    s.failed.clear();s.attempts=0;
    loadPhoto(s);
    update();
  }
  function retryFailed(){
    if(suspended()||active.size)return;
    for(const s of grid.values()){
      if(!valid(s)||s.loaded)continue;
      if(s.requestFailed){
        cache.delete(s.id);pending.set(s.id,Date.now());
        s.started=s.finished=s.requestFailed=false;
        s.tag.textContent='等待补试…';
      }else if(s.imageFailed){
        s.finished=s.imageFailed=false;s.imagePending=true;
        s.tag.textContent='等待补试…';
      }
    }
    update();wake();
  }
  const visibleCards=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const s=grid.get(entry.target);
      if(!s)continue;
      s.visible=entry.isIntersecting;
      syncRotation(s);
    }
  });
  const previews=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const s=grid.get(entry.target);
      if(entry.isIntersecting&&s?.loaded&&s.photos.length<Math.min(3,prefs.limit)&&s.remaining.length)loadPhoto(s);
    }
  },{rootMargin:'200px 0px'});
  const observer=new MutationObserver(rescan);
  function listen(target,event,fn) {
    target.addEventListener(event,fn,{passive:true});
    cleanups.push(()=>target.removeEventListener(event,fn));
  }
  function stop() {
    stopped=true;
    observer.disconnect();previews.disconnect();visibleCards.disconnect();active.clear();pending.clear();recovered.clear();
    cancelAnimationFrame(summaryFrame);summaries.clear();cancelAnimationFrame(visionFrame);clearTimeout(tick);cancelAnimationFrame(scanFrame);
    for(const cleanup of cleanups) cleanup();
    for(const s of grid.values()) dispose(s);
    if(sheet.open)sheet.close();
    panel.remove();css.remove();cache.clear();
    delete globalThis.diagonalGrid;
  }
  globalThis.diagonalGrid={stop};
  listen(document,'visibilitychange',()=>{syncRotations();rescan();queueText();});
  listen(window,'resize',rescan);
  function clearReading(){for(const s of grid.values())if(s.hovered||s.hoverTimer)s.leave();}
  listen(window,'scroll',()=>{clearReading();wake();queueVision();queueText();});
  listen(window,'blur',clearReading);
  listen(window,'pagehide',stop);
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['id','data-item-id','data-nid','data-auction-id','href','title','data-brand']});
  scan();
})();

