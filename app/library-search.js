(function(){
  'use strict';
  const clean=value=>String(value??'').trim();
  const name=item=>clean(item?.title||item?.name);
  const body=item=>clean(item?.fullContent||item?.content||item?.snapshot?.output||item?.summary||item?.description);
  const norm=value=>clean(value).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
  const kind=item=>clean(item?.type).toLowerCase().replace(/[\s_-]/g,'');
  function category(request){
    const source=clean(request).replace(/[《“"「『][^》”"」』]*[》”"」』]/g,'');
    if(/项目组合包/.test(source))return ['projectpack'];
    if(/开场白/.test(source))return ['greeting'];
    if(/正则/.test(source))return ['regex'];
    if(/记忆/.test(source))return ['memory'];
    if(/地图|地域图|区域图|路线图/.test(source))return ['map'];
    if(/skills?|技能|能力包/i.test(source))return ['skill','skills','capability','capabilities','workflow','workflows'];
    if(/世界书|世界观|背景设定|设定集/.test(source))return ['world','worldbook','worldbooks','worldview','setting'];
    if(/\buser\b|用户资料/i.test(source))return ['user'];
    if(/npc/i.test(source))return ['npc'];
    if(/角色|人物|人设/.test(source))return ['character','user','npc','ensemble'];
    if(/剧情/.test(source))return ['story'];
    return [];
  }
  function subject(value){
    let query=clean(value).replace(/[。！!？?]+$/g,'');
    const prefixes=[/^(?:请|麻烦|劳驾|帮我|替我|你|给我|再|重新)+\s*/,/^(?:搜索|检索|查找|查询|查阅|查看|读取|打开|查一下|查一查|看一下|找一下|列出|列一下|显示|看看|查查|找找|查|找|看)\s*/,/^(?:一下|一遍)\s*/,/^(?:我的|我|这个|这份|那个|那份)\s*/,/^(?:资料库|素材库|资料中心|档案库)(?:里|中|内)?(?:面)?(?:的)?\s*/,/^(?:中|里|内)(?:面)?的?\s*/,/^(?:角色|人物|人设|NPC|USER|世界书|世界观|资料|素材|文件|档案|skills?|技能|能力包)(?:资料|文件|档案|设定)?(?:中|里)?(?:的|叫做|叫|名为|名称为|：|:)?\s*/i];
    prefixes.push(/^(?:项目组合包|开场白|正则|记忆)(?:资料|文件|档案)?(?:中|里)?(?:的|叫做|叫|名为|名称为|：|:)?\s*/);
    for(let pass=0;pass<8;pass++){const before=query;for(const pattern of prefixes)query=query.replace(pattern,'');if(query===before)break}
    query=query.replace(/^(?:所有|全部|当前|最近|最新)(?:的)?(?:项目组合包|开场白|正则|记忆)(?:资料|文件)?$/,'');
    query=query.replace(/(?:的)?(?:资料|档案|人设|设定|详细信息|信息|全文|正文|内容)(?:给我|发给我|看看)?$/,'').trim();
    const detail=query.match(/^(.+?)的(?:经历|性格|外貌|能力|关系|背景|设定|资料|信息)/);if(detail)query=detail[1];
    if(/^(?:有哪些|有什么|所有|全部|目录|清单|列表|角色|人物|资料|文件|世界书|世界观|技能|skills?|最近|最新|现在)(?:的)?(?:角色|人物|资料|文件|世界书|世界观|技能|skills?)?$/i.test(query))return '';
    return query;
  }
  function search({request='',plan={},items=[]}={}){
    const source=clean(request),types=category(source),all=items.filter(item=>item&&name(item)),pool=types.length?all.filter(item=>types.includes(kind(item))):all;
    const quoted=[...source.matchAll(/[《“"「『]([^》”"」』]{1,120})[》”"」』]/g)].map(match=>clean(match[1]));
    const raw=subject(source),planTitle=subject(plan.title),planQuery=subject(plan.query);
    const explicitList=/(?:有哪些|有什么|目录|清单|列表|所有|全部|列出)/.test(source);
    const deictic=/(?:把|将|查看|读取|打开|发给我|发送)?\s*(?:这份|那份|这个|那个|刚才那份|上面的资料)/.test(source);
    const explicitName=!!raw&&!deictic&&!/^(?:他|她|它|这|那|刚才|之前|上面|最近)/.test(raw);
    const semanticHints=[planTitle,planQuery].filter(hint=>hint&&(!explicitName||norm(raw).includes(norm(hint))||norm(hint).includes(norm(raw))));
    const queries=[...new Set((quoted.length?quoted:[raw,...semanticHints]).filter(Boolean))];
    const broad=explicitList&&!raw&&!quoted.length;
    if(broad)return {items:pool,mode:'list',query:'',match:'category',types};
    if(!queries.length)return {items:[],mode:'clarify',query:'',match:'none',types};
    // Exact titles outrank title fragments. No token from a type label can select a file.
    let matches=[];let matchedQuery=queries[0],match='none';
    for(const query of queries){const exact=pool.filter(item=>norm(name(item))===norm(query));if(exact.length){matches=exact;matchedQuery=query;match='exact';break}}
    if(!matches.length){for(const query of queries){const partial=pool.filter(item=>norm(name(item)).includes(norm(query)));if(partial.length){matches=partial;matchedQuery=query;match='title';break}}}
    if(!matches.length){const direct=pool.filter(item=>norm(name(item)).length>=2&&norm(source).includes(norm(name(item))));if(direct.length){const longest=Math.max(...direct.map(item=>norm(name(item)).length));matches=direct.filter(item=>norm(name(item)).length===longest);matchedQuery=name(matches[0]);match='title'}}
    if(!matches.length){for(const query of queries){if(norm(query).length<2)continue;const hit=pool.filter(item=>norm(body(item)).includes(norm(query)));if(hit.length){matches=hit;matchedQuery=query;match='content';break}}}
    matches.sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
    return {items:matches,mode:matches.length===1?'read':matches.length?'candidates':'not_found',query:matchedQuery,match,types};
  }
  function present(result){
    const rows=result.items;
    if(result.mode==='not_found')return {text:'没有找到与“'+result.query+'”匹配的资料。请核对名称，或给我一个更具体的关键词。',operation:'search',status:'not_found',count:0};
    if(result.mode==='clarify')return {text:'你想查看哪份资料？告诉我名称或关键词，也可以明确让我列出某一类资料。',operation:'search',status:'needs_clarification',count:0};
    if(result.mode==='read'){
      const item=rows[0],content=body(item);
      return {text:'找到《'+name(item)+'》，已读取完整正文（'+content.length+' 字）。你可以查看下方文件，或继续问我这份资料的具体内容。',
        libraryRefs:[{id:item.id,title:name(item),type:kind(item)}],operation:'read',status:'succeeded',count:1,libraryId:item.id,title:name(item)};
    }
    const limit=result.mode==='candidates'?8:30,visible=rows.slice(0,limit);
    return {text:(result.mode==='candidates'?'找到 '+rows.length+' 份与“'+result.query+'”相关的资料，请从下方卡片选定一份。':'找到 '+rows.length+' 份符合分类的资料，已放在下方卡片中。')+(rows.length>limit?'\n还有 '+(rows.length-limit)+' 份，请缩小范围。':''),libraryRefs:visible.map(item=>({id:item.id,title:name(item),type:kind(item)})),operation:result.mode==='candidates'?'search':'list',status:result.mode==='candidates'?'needs_clarification':'succeeded',count:rows.length};
  }
  function index(items){return items.filter(item=>item&&name(item)).map(item=>({id:item.id,title:name(item),type:kind(item),updatedAt:item.updatedAt||item.createdAt||''}))}
  const esc=value=>clean(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  window.qingliRenderLibraryIndex=()=>{
    const rows=index(window.state?.library||[]),labels={projectpack:'项目组合包',greeting:'开场白',regex:'正则',memory:'记忆',map:'地图',worldbook:'世界书',world:'世界书',character:'角色',user:'USER',npc:'NPC',ensemble:'群像',story:'剧情',novel:'小说',style:'文风',integrated:'综合',skill:'Skills',beauty:'美化'},groups=new Map();
    rows.forEach(item=>{const category=labels[item.type]||item.type||'其他';if(!groups.has(category))groups.set(category,[]);groups.get(category).push(item)});
    return '<details class="libraryDirectory"><summary>目录索引 · '+rows.length+' 份资料</summary><div class="libraryDirectoryScroll">'+[...groups].map(([label,items])=>'<details><summary>'+esc(label)+' · '+items.length+'</summary>'+items.slice().sort((a,b)=>a.title.localeCompare(b.title,'zh-CN')).map(item=>'<button type="button" onclick="qingliOpenLibraryDocument(\''+esc(item.id)+'\')"><b>'+esc(item.title)+'</b><small>'+esc(item.updatedAt?new Date(item.updatedAt).toLocaleDateString():'')+'</small></button>').join('')+'</details>').join('')+'</div></details>';
  };
  window.qingliOpenLibraryDocument=(id,edit=false)=>{id=window.qingliCardLibrary?.resolveId(id)||id;const item=(window.state?.library||[]).find(item=>item.id===id);if(!item)return window.toast?.('这份资料已删除或尚未加载，无法打开。');if(window.qingliCardLibrary?.open(id))return;if(typeof window.libraryDialog==='function')window.libraryDialog(id,edit)};
  window.qingliLibrarySearch={search,present,subject,index};
})();
