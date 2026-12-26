(function(){
  'use strict';
  const q=id=>document.getElementById(id),clone=value=>structuredClone(value),text=value=>String(value??'').trim();
  const scoped=new Set(['world','character','user','npc','ensemble','story']);
  const names={world:'世界观',character:'角色',user:'USER',npc:'NPC',ensemble:'群像',story:'剧情',integrated:'综合',novel:'小说',stylegen:'文风',beauty:'美化',htmlgen:'HTML',greeting:'开场白',regex:'正则'};
  const state=()=>window.state;
  function options(app){return (state().generatorContentOptions||={})[app]||={minWords:'',maxWords:'',disabledLayers:[],payoffEnabled:true,payoffNeed:''}}
  function layerKey(box){return box.dataset.tagGroup||box.id}
  function enabled(app,key){return !(options(app).disabledLayers||[]).includes(key)}
  function label(app,key){return window.qingliTagLabel?.(key)||window.LABELS?.[app]?.[key]||key}
  function rows(){return [...document.querySelectorAll('#appContent .tags[id][data-tag-group]')]}
  function wordRange(app){
    const settings=options(app),read=value=>text(value)===''?0:Number(value),min=read(settings.minWords),max=read(settings.maxWords);
    if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<0||max<0)throw Error('字数区间请填写非负整数，留空表示不限');
    if(min&&max&&min>max)throw Error('最少字数不能大于最多字数');
    return {min,max};
  }
  function constraint(app){
    if(!names[app])return '';
    const {min,max}=wordRange(app);
    return min||max?'【本次总字数区间】\n最终完整成稿'+(min?'至少 '+min+' 字':'不设最低字数')+'，'+(max?'最多 '+max+' 字':'不设最高字数')+'。此范围针对所有调用合并后的正文，不是每次调用各生成一份。按范围分配各部分篇幅，保留必要信息；不能用重复内容凑字数。':'';
  }
  function apply(app,prompt){const rule=constraint(app);return !rule||prompt.includes('【本次总字数区间】')?prompt:prompt+'\n\n'+rule}
  function save(){window.saveState();window.qingliProjectStore?.enqueue().catch(error=>console.warn(error))}
  function update(app,key,value){
    if(['minWords','maxWords','payoffNeed'].includes(key))options(app)[key]=value;
    else if(key==='payoffEnabled')options(app)[key]=!!value;
    else return;
    for(const field of document.querySelectorAll('#generationOptions input[type=number]'))field.setCustomValidity('');
    try{wordRange(app);q('generationRangeHint').textContent='按所有调用合并后的完整正文计算；留空表示不限。'}catch(error){q('generationRangeHint').textContent=error.message;q('generationMaxWords')?.setCustomValidity(error.message)}
    save();
  }
  function setLayer(app,key,on){
    const list=new Set(options(app).disabledLayers||[]);on?list.delete(key):list.add(key);options(app).disabledLayers=[...list];refreshLayers(app);save();
  }
  function setAllLayers(app,on){options(app).disabledLayers=on?[]:[...new Set(rows().map(layerKey))];refreshLayers(app);save()}
  function refreshLayers(app){
    const disabled=new Set(options(app).disabledLayers||[]);
    for(const box of rows()){
      const details=box.closest('details');if(!details)continue;
      const key=layerKey(box),off=disabled.has(key);details.classList.toggle('generationLayerDisabled',off);details.dataset.generationLayer=key;
      for(const node of details.querySelectorAll('textarea,input:not([data-layer-enabled]),button,select')){
        if(off&&!node.disabled){node.disabled=true;node.dataset.disabledByLayer='true'}
        else if(!off&&node.dataset.disabledByLayer){node.disabled=false;delete node.dataset.disabledByLayer}
      }
      let toggle=details.querySelector(':scope > summary [data-layer-enabled]');
      if(!toggle){
        const control=document.createElement('label');control.className='generationLayerSwitch';control.title='关闭后跳过此分层的 AI 匹配和正文生成，原有标签保留';
        toggle=document.createElement('input');toggle.type='checkbox';toggle.dataset.layerEnabled=key;toggle.setAttribute('aria-label','启用分层 '+label(app,key));
        const caption=document.createElement('span');caption.textContent='参与生成';control.append(toggle,caption);control.onclick=event=>event.stopPropagation();toggle.onchange=()=>setLayer(app,key,toggle.checked);details.querySelector('summary')?.append(control);
      }
      toggle.checked=!off;
    }
    for(const control of document.querySelectorAll('#generationLayerList input'))control.checked=!disabled.has(control.dataset.layerKey);
    const count=q('generationLayerCount');if(count){const unique=[...new Set(rows().map(layerKey))];count.textContent=unique.filter(key=>!disabled.has(key)).length+'/'+unique.length+' 类已开启'}
  }
  function render(app){
    if(state().currentApp!==app||!names[app])return;
    const root=q('appContent');if(!root)return;
    if(!q('generationOptions')){
      const panel=document.createElement('section');panel.id='generationOptions';panel.className='card generationOptions';
      panel.innerHTML='<header><b>生成范围</b><span>先选范围，再填写需求</span></header><div class="generationWordFields"><label>最少字数<input id="generationMinWords" type="number" min="0" step="1" inputmode="numeric" placeholder="不限"></label><i>—</i><label>最多字数<input id="generationMaxWords" type="number" min="0" step="1" inputmode="numeric" placeholder="不限"></label></div><p id="generationRangeHint" class="small">按所有调用合并后的完整正文计算；留空表示不限。</p>';
      const settings=options(app);
      if(app==='stylegen')panel.querySelector('#generationRangeHint').textContent='字数区间用于融合终稿；全文提取按原文逐段读取，不因结果字数而跳过原文。';
      for(const [id,key]of [['generationMinWords','minWords'],['generationMaxWords','maxWords']]){const field=panel.querySelector('#'+id);field.value=settings[key]||'';field.onchange=()=>update(app,key,field.value)}
      if(scoped.has(app)){
        const details=document.createElement('details'),summary=document.createElement('summary'),title=document.createElement('b'),count=document.createElement('small');title.textContent='选择参与生成的分层';count.id='generationLayerCount';summary.append(title,count);details.append(summary);
        const hint=document.createElement('p');hint.className='small';hint.textContent='关闭的分层不参与 AI 标签匹配，也不会展开成正文；原标签与自定义补充保留。群像同类分层同时应用到各成员。';details.append(hint);
        const tools=document.createElement('div');tools.className='generationLayerTools';for(const [caption,on]of [['全部开启',true],['全部关闭',false]]){const button=document.createElement('button');button.type='button';button.textContent=caption;button.onclick=()=>setAllLayers(app,on);tools.append(button)}details.append(tools);
        const list=document.createElement('div');list.id='generationLayerList';list.className='generationLayerList';details.append(list);panel.append(details);
      }
      const toolbar=q('pwGeneratorToolbar');if(toolbar)toolbar.after(panel);else root.prepend(panel);
    }
    if(scoped.has(app)){
      const list=q('generationLayerList'),existing=new Set([...list.querySelectorAll('input')].map(field=>field.dataset.layerKey));
      for(const box of rows()){const key=layerKey(box);if(existing.has(key))continue;existing.add(key);const item=document.createElement('label'),field=document.createElement('input'),caption=document.createElement('span');field.type='checkbox';field.dataset.layerKey=key;caption.textContent=label(app,key);field.onchange=()=>setLayer(app,key,field.checked);item.append(field,caption);list.append(item)}
      refreshLayers(app);
    }
    if(app==='story'&&!q('storyPayoffBlock')){
      const panel=document.createElement('section');panel.id='storyPayoffBlock';panel.className='card blue generationPayoff';
      panel.innerHTML='<div class="title">剧情爽点与情绪回报</div><label class="generationCheck"><input id="storyPayoffEnabled" type="checkbox">结合主支线设计爽点</label><p class="small">把压抑、期待、选择、付出和回报连进剧情因果，安排兑现、反转与余波，避免独立堆砌打脸桥段。</p><label>爽点偏好 / 需要避免的安排<textarea id="storyPayoffNeed" placeholder="例如：靠准备与选择赢得认可；感情回报循序渐进，不要强行降智或无代价逆转。"></textarea></label>';
      const settings=options(app);panel.querySelector('input').checked=settings.payoffEnabled!==false;panel.querySelector('textarea').value=settings.payoffNeed||'';
      panel.querySelector('input').onchange=event=>update(app,'payoffEnabled',event.target.checked);panel.querySelector('textarea').onchange=event=>update(app,'payoffNeed',event.target.value);
      q('generationOptions').after(panel);
    }
  }
  function sync(app=state().currentApp){
    if(!q('generationOptions')||!names[app])return;
    for(const [id,key]of [['generationMinWords','minWords'],['generationMaxWords','maxWords']])if(q(id))options(app)[key]=q(id).value;
    if(app==='story'&&q('storyPayoffNeed')){options(app).payoffNeed=q('storyPayoffNeed').value;options(app).payoffEnabled=q('storyPayoffEnabled').checked}
  }
  function selected(app){
    return rows().filter(box=>enabled(app,layerKey(box))).map(box=>{
      const key=layerKey(box),role=box.dataset.roleIndex,custom=role!==''&&role!==undefined?q('tagCustom_role_'+role+'_'+key):q('tagCustom_'+app+'_'+key);
      const picked=[...box.querySelectorAll('.tag.on')].map(node=>text(node.textContent));
      return '【'+(role!==''&&role!==undefined?'成员 '+(Number(role)+1)+' · ':'')+label(app,key)+'】'+(picked.join('、')||'按需求与资料判断')+(custom?.value?'\n本层补充：'+custom.value:'');
    }).join('\n\n');
  }
  const previousBuild=window.buildPrompt;
  function buildPrompt(){
    const app=state().currentApp;sync(app);
    if(!scoped.has(app))return apply(app,previousBuild.apply(this,arguments));
    const cfg=APPS[app],settings=state().settings,all=[...new Set(rows().map(layerKey))],included=all.filter(key=>enabled(app,key)),excluded=all.filter(key=>!enabled(app,key));
    const fields=cfg.fields.map(([id,caption])=>caption+'：'+(q(id)?.value||''));
    const purpose={world:'生成纯世界设定与可复用世界书素材，不生成角色卡或小说正文。',character:'生成完整、具体、有生活逻辑的角色资料，保留用户指定的人设、关系和边界。',user:'生成 USER 自身的代入人设，身份与关系服从挂载世界。',npc:'生成服务当前故事缺口的 NPC 资料。数量和详略按用户要求；身份、信息、出场与回收要有因果，不擅自创造世界之外的能力。',ensemble:'生成有独立动机、差异和关系网的群像资料。人数按表单要求，每位成员分别展开当前开启的分层，不把成员写成工具。',story:'生成能支撑后续写作的剧情规划，人物选择推动事件，冲突与转折有铺垫，主支线、伏笔和关系变化相互关联。'}[app];
    const sections=[
      '【当前工具】'+names[app]+'生成器\n'+purpose,
      '【全局世界书】\n'+[settings.globalWorldBook,...(settings.worldBooks||[]).map(book=>book.content)].filter(Boolean).join('\n\n'),
      '【默认生成偏好】\n'+(settings.defaultPrefs||'无'),
      '【主要信息与用户需求】\n'+fields.join('\n'),
      '【五个引用资料槽｜完整读取】\n'+(window.refsAutoText?.()||'无'),
      '【本轮分层范围】\n只展开已开启的内容分层：'+(included.map(key=>label(app,key)).join('、')||'无；仅按主要需求生成基础资料')+'。\n已关闭：'+(excluded.map(key=>label(app,key)).join('、')||'无')+'。关闭项不生成标题、详情或补充，不因旧默认写法重新补回。已引用的事实仍用于一致性校验，不等于要求展开关闭项。',
      '【已开启分层与标签】\n'+selected(app),
      app==='ensemble'?'【成员独立要求】\n'+window.roleSlotsText():'',
      app==='story'&&options(app).payoffEnabled!==false?'【爽点设计必须融入剧情因果】\n'+(options(app).payoffNeed||'按需求和人物处境选择合适的情绪回报。')+'\n围绕主线阶段标出：此前期待/压抑、人物目标和选择、铺垫/资源与代价、兑现事件、读者情绪变化、关系或世界状态的后果、下一阶段的新问题。标明对应剧情节点，短中长期回报错落安排。不要孤立罗列套路，不靠无铺垫外挂或对手降智兑现。':'',
      '【输出要求】\n开头单独写“资料名称：具体名称”。按需求、引用资料和已开启分层组织清晰的正文，避免重复标签、空话和同质人物。只输出当前工具的产物，不用聊天说明冒充结果。信息不足时保留合理不确定性；用户未要求的额外板块不强行追加。多次调用承接同一篇正文。'
    ];
    return apply(app,sections.filter(Boolean).join('\n\n'));
  }
  window.buildPrompt=buildPrompt;
  document.addEventListener('click',event=>{if(event.target.closest?.('.generationLayerDisabled .tag')){event.preventDefault();event.stopImmediatePropagation()}},true);
  window.qingliGenerationOptions={options,enabled,layerKey,wordRange,constraint,apply,render,refreshLayers,sync,update,setLayer,setAllLayers,buildPrompt,
    capture:app=>clone(options(app)),restore(app,value){(state().generatorContentOptions||={})[app]=clone(value||{minWords:'',maxWords:'',disabledLayers:[]})},reset(app){delete state().generatorContentOptions?.[app]}};
})();
