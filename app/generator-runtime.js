(function(){
  'use strict';
  document.documentElement.classList.add('qingliGeneratorRuntime');
  const text=v=>String(v??'').trim(),q=id=>document.getElementById(id);
  const names={world:'世界观',character:'角色',user:'USER',npc:'NPC',ensemble:'群像',story:'剧情',integrated:'综合',novel:'小说',stylegen:'文风',beauty:'美化',htmlgen:'HTML',greeting:'开场白',regex:'正则'};
  let running=false;
  function policy(app){
    const stored=window.state.settings.generatorCalls?.[app]||{},single=['character','beauty','htmlgen','regex','greeting'].includes(app);
    const bounded=(v,d)=>Math.max(1,Math.min(20,Math.floor(Number(v)||d)));
    const tagMax=bounded(stored.tagMax,7),genMax=bounded(stored.genMax,single?1:3);
    return {tagMin:Math.min(tagMax,bounded(stored.tagMin,5)),tagMax,genMin:Math.min(genMax,bounded(stored.genMin,single?1:3)),genMax};
  }
  function parse(raw){const source=text(raw).replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');return JSON.parse(source)}
  function responseText(raw){return typeof raw==='string'?raw:text(raw?.choices?.[0]?.message?.content||raw?.content||raw?.text)}
  function context(){const s=window.state.settings;return [s.globalWorldBook,...(s.worldBooks||[]).map(b=>b.content),s.defaultPrefs].filter(Boolean).join('\n\n')}
  async function request(prompt,options={}){
    const api=window.qingliV86?.robustCallApi;if(typeof api!=='function')throw Error('文本生成服务未加载');
    return responseText(await api(prompt,{temperature:.45,timeout:180000,retries:0,singleRequest:true,...options}));
  }
  function save(){window.saveState()}
  const signature=value=>{let hash=2166136261;for(const c of value){hash^=c.charCodeAt(0);hash=Math.imul(hash,16777619)}return (hash>>>0).toString(36)+':'+value.length};
  async function run(app,prompt,{onProgress=()=>{},onPartial=()=>{},signal,resume=false,sessionKey=app}={}){
    if(running)throw Error('已有内容生成任务正在执行');
    const p=policy(app),key=signature(prompt);window.state.generatorSessions||={};
    let session=window.state.generatorSessions[sessionKey];
    if(!resume||session?.key!==key)session={key,prompt,parts:[],complete:false,createdAt:new Date().toISOString()};
    // saveState migrates/clones the root state. Never retain that root across a
    // request or save: publish the running session into the current owner.
    const publish=()=>{(window.state.generatorSessions||={})[sessionKey]=session};
    publish();
    running=true;let lastFinish='',count=0;
    try{
      session.complete=false;session.error='';
      for(let index=0;index<p.genMax;index++){
        if(signal?.aborted)throw new DOMException('已停止','AbortError');
        const previous=session.parts.join('');
        onProgress('正在生成第 '+(index+1)+'/'+p.genMax+' 次'+(resume?'（继续）':''));
        const instruction=[prompt,'【完整性协议】本轮允许 '+p.genMin+' 至 '+p.genMax+' 次调用。当前为本轮第 '+(index+1)+' 次。不要受旧模板的单次字数上限约束；按需求完整展开。',
          '程序会直接拼接各次正文。前文未完成时，从中断处原样继续，勿重复前文、勿加续写标题。若仍需继续，在末尾单独写 [[QL_MORE]]；已完成则写 [[QL_DONE]]。标记不属于正文。',
          index+1<p.genMin?'至少还要后续调用，请按逻辑分工逐段输出，保留待补内容给下一次，不要重复改写全文。':'完成所有必要部分后停止，不要为了凑次数编造。',
          previous?'【已有正文，完整保留且不得复述】\n'+previous:''].filter(Boolean).join('\n\n');
        let finish='',slot=-1,lastCheckpoint=0,lastPaint=0,pendingPartial='';count++;
        const publishPartial=()=>{
          const value=pendingPartial;
          const piece=value.replace(/\[\[QL_(?:MORE|DONE)\]\]/g,'');if(!piece)return;
          if(slot<0){slot=session.parts.length;session.parts.push(piece)}else session.parts[slot]=piece;
          publish();
          session.updatedAt=new Date().toISOString();onPartial(session.parts.join(''));
          lastPaint=performance.now();
          // Checkpoint only generation/project data, never rewrite the entire library per token.
          if(Date.now()-lastCheckpoint>800){lastCheckpoint=Date.now();window.qingliProjectStore.enqueue().catch(error=>console.warn('生成进度保存失败',error))}
        };
        const partial=value=>{pendingPartial=value;if(performance.now()-lastPaint>=80)publishPartial()};
        let raw;
        try{raw=await request(instruction,{writingRules:true,signal,stream:true,onPartial:partial,onResponse:meta=>{finish=meta.finishReason||''}})}
        catch(error){
          if(typeof error.partialText==='string')pendingPartial=error.partialText;
          publishPartial();
          session.complete=false;session.updatedAt=new Date().toISOString();publish();save();await window.qingliProjectStore.flush();
          const cancelled=signal?.aborted||error.name==='AbortError'&&!/signal is aborted|without reason/i.test(error.message||'');
          const transient=error.name==='TimeoutError'||/timeout|超时|未返回数据|连接提前结束|network|fetch|terminated|signal is aborted|without reason|429|50[0234]/i.test(error.message||'');
          if(!cancelled&&transient&&index+1<p.genMax){onProgress('接口中断，保留正文并使用第 '+(index+2)+'/'+p.genMax+' 次继续生成');continue}
          if(error.name==='AbortError'&&/without reason/i.test(error.message||''))throw Error('接口连接中断，已保留收到的正文，可继续生成');
          throw error;
        }
        // A final DONE overrides old/quoted markers; an actual provider length limit never does.
        const ending=raw.trim().match(/\[\[QL_(MORE|DONE)\]\]$/)?.[1];
        const more=ending==='MORE'||finish==='length',done=ending==='DONE';
        const piece=raw.replace(/\[\[QL_(?:MORE|DONE)\]\]/g,'');
        if(!piece.trim()){
          // A forced minimum can ask an already finished document to continue.
          // DONE without more prose acknowledges the accumulated document; it
          // must not erase it or turn a successful opening into an empty error.
          if(!done||!session.parts.join('').trim())throw Error('本次没有有效正文');
          if(slot>=0)session.parts.splice(slot,1);
          session.updatedAt=new Date().toISOString();session.complete=index+1>=p.genMin&&!more;lastFinish=finish;
          publish();onPartial(session.parts.join(''));save();await window.qingliProjectStore.flush();
          if(session.complete)break;
          continue;
        }
        if(slot<0)session.parts.push(piece);else session.parts[slot]=piece;
        publish();
        session.updatedAt=new Date().toISOString();session.complete=index+1>=p.genMin&&!more&&(done||finish!=='length');lastFinish=finish;
        onPartial(session.parts.join(''));save();await window.qingliProjectStore.flush();
        if(session.complete)break;
      }
      session.calls=(session.calls||0)+count;session.finishReason=lastFinish;publish();save();await window.qingliProjectStore.flush();
      return {text:session.parts.join(''),complete:session.complete,calls:count};
    }catch(error){session.error=error.message;session.calls=(session.calls||0)+count;publish();save();throw error}
    finally{running=false}
  }
  function generationPrompt(app){
    if(app==='novel')return window.buildNovelPrompt();
    if(app==='stylegen')return window.buildStyleGeneratorPrompt();
    if(app==='beauty'&&window.buildBeautyPrompt)return window.buildBeautyPrompt();
    if(app==='htmlgen')return ['按当前表单要求生成完整可运行的 HTML，仅输出代码，不要代码围栏。',context(),...Array.from(document.querySelectorAll('#appContent input,#appContent textarea,#appContent select')).filter(el=>el.type!=='file'&&el.id!=='htmlGenCode').map(el=>(el.id||el.name)+'：'+el.value),...(window.__htmlGenRefs||[]).map(ref=>ref.text)].join('\n\n');
    return window.buildPrompt();
  }
  async function generate(app,resume=false){
    if(!names[app])throw Error('不支持的生成器');
    const prompt=resume&&window.state.generatorSessions?.[app]?.prompt||generationPrompt(app).replace(/每次(?:续写|生成)字数[：:]\s*[^\n]*字以内/g,'本次正文按情节需要完整展开，不设单次字数上限');
    const field=app==='htmlgen'?q('htmlGenCode'):q('out');window.state.currentPrompt=prompt;
    const show=value=>{const output=app==='htmlgen'?q('htmlGenCode'):q('out');if(window.state.currentApp===app&&output){if(output.matches('textarea,input'))output.value=value;else{output.className='output';output.textContent=value}}};
    try{
      const result=await run(app,prompt,{resume,onProgress:value=>{if(window.state.currentApp!==app)return;q('generatorRunStatus')?.remove();const s=document.createElement('p');s.id='generatorRunStatus';s.textContent=value;field?.before(s)},onPartial:value=>{if(window.state.currentApp===app){window.state.currentOutput=value;show(value)}}});
      if(window.state.currentApp===app)window.state.currentOutput=result.text;
      if(app==='stylegen')window.state.styleWorkspaceOutput=result.text;
      if(app==='htmlgen'&&window.state.currentApp===app){window.saveHtmlGenDraft?.();window.refreshHtmlGenPreview?.()}
      save();if(window.state.currentApp===app)show(result.text);status(app,result.complete?'生成完成，调用 '+result.calls+' 次':'内容已保留，仍有未完成部分，可继续生成。');
      if(result.complete)await window.qingliProjects?.autoSave(app);
      if(window.state.currentApp===app&&app==='novel'&&window.state.settings.novelGraphs?.enabled&&window.state.settings.novelGraphs.autoUpdate)await window.qingliUpdateNovelGraphs?.(true);
      return result.text;
    }catch(error){status(app,'生成未完成：'+error.message+'。已返回的正文已保留。');throw error}
  }
  function status(app,value){
    if(window.state.currentApp!==app)return;
    let box=q('generatorRunStatus');if(!box){box=document.createElement('div');box.id='generatorRunStatus';q('out')?.before(box)}
    if(!box)return;box.textContent=value;
    if(window.state.generatorSessions?.[app]?.complete===false){const b=document.createElement('button');b.type='button';b.className='action';b.textContent='继续未完成内容';b.onclick=()=>generate(app,true).catch(e=>window.toast(e.message));box.append(b)}
  }
  function settingsHtml(){return `<details class="card blue" id="generatorCallSettings"><summary><b>各生成器 AI 调用次数</b></summary><p class="small">标签匹配默认 5–7 次，可为每个生成器分别设置 1–20 次；页面显示和实际调用以此处的最少、最多次数为准。次数包含本轮请求，不做隐藏重试。文本输出不设置单次字数上限，接口本身的长度限制仍可能需要继续生成。</p><div class="generatorCallGrid">${Object.entries(names).map(([app,name])=>{const p=policy(app);return `<fieldset><legend>${name}</legend>${[['tagMin','标签最少'],['tagMax','标签最多'],['genMin','生成最少'],['genMax','生成最多']].map(([key,label])=>`<label>${label}<input type="number" min="1" max="20" value="${p[key]}" aria-label="${name}${label}" onchange="qingliGeneratorRuntime.setPolicy('${app}','${key}',this.value)"></label>`).join('')}</fieldset>`}).join('')}</div></details>`}
  function setPolicy(app,key,value){
    const settings=window.state.settings;settings.generatorCalls||={};const p=policy(app);p[key]=Math.max(1,Math.min(20,Math.floor(Number(value)||1)));
    if(key.endsWith('Min'))p[key.replace('Min','Max')]=Math.max(p[key],p[key.replace('Min','Max')]);else p[key.replace('Max','Min')]=Math.min(p[key],p[key.replace('Max','Min')]);
    settings.generatorCalls[app]=p;save();const panel=q('generatorCallSettings');if(panel){const open=panel.open;panel.outerHTML=settingsHtml();q('generatorCallSettings').open=open}
  }
  let matching=false;
  async function matchDecorative(app){
    if(matching)return window.toast('标签正在匹配');
    const selector=app==='beauty'?'.beautyTag[data-layer],.beautySectionTag[data-section]':'.htmlGenTag[data-group]',groups=new Map();
    for(const node of document.querySelectorAll('#appContent '+selector.split(',').join(',#appContent '))){const key=node.dataset.layer||node.dataset.section||node.dataset.group;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(node)}
    if(!groups.size)throw Error('没有找到标签分层');
    const p=policy(app),count=Math.min(p.tagMax,Math.max(p.tagMin,Math.ceil(groups.size/8))),batches=Array.from({length:count},()=>[]),rows=[...groups].map(([key,nodes])=>({key,options:[...new Set(nodes.map(n=>n.dataset.value||text(n.textContent)))]}));
    rows.forEach((row,index)=>batches[index%count].push(row));for(let i=0;i<batches.length;i++)if(!batches[i].length)batches[i].push(rows[i%rows.length]);
    const inputs=[...document.querySelectorAll('#appContent input,#appContent textarea,#appContent select')].filter(el=>el.type!=='file'),source=inputs.map(el=>el.id+'：'+el.value).join('\n'),fieldIds=inputs.filter(el=>/^beauty.*(?:color|radius|font|width|height|gap|opacity)|^htmlGenCustom_/i.test(el.id)).map(el=>el.id);
    const budget={limit:p.tagMax,used:0};let next=0,completed=0,failed=0;matching=true;
    const button=[...document.querySelectorAll('#appContent button')].find(el=>/AI.*匹配|AI.*分配/.test(el.textContent)),old=button?.textContent;if(button)button.disabled=true;
    try{
      await Promise.all(Array.from({length:Math.min(3,count)},async()=>{while(next<batches.length){const batch=batches[next++];try{
        const prompt=['按用户需求为本批 UI 分层选择准确标签，按每层含义补充具体参数。只输出完整 JSON：{"tags":{"分层key":["候选标签"]},"fields":{"允许的字段ID":"具体值"}}。不改变用户的需求或参考正文；标签只能来自候选。','【用户表单】\n'+source,'【引用资料】\n'+(window.refsAutoText?.()||''),'【候选分层】\n'+JSON.stringify(batch),'【允许填写的参数字段】\n'+JSON.stringify(fieldIds)].join('\n\n');
        const data=parse(await request(prompt,{requestBudget:budget}));for(const row of batch){const chosen=Array.isArray(data.tags?.[row.key])?data.tags[row.key].filter(v=>row.options.includes(v)):[];if(chosen.length)for(const node of groups.get(row.key))node.classList.toggle('on',chosen.includes(node.dataset.value||text(node.textContent)))}
        for(const [id,value]of Object.entries(data.fields||{}))if(fieldIds.includes(id)&&q(id)){q(id).value=text(value);q(id).dispatchEvent(new Event('input',{bubbles:true}))}
      }catch(error){failed++;console.warn('标签匹配批次未完成',error)}finally{completed++;if(button)button.textContent='AI 匹配 '+completed+'/'+count}}}));
      window.qingliLastTagMatch={app,requests:budget.used,batches:count,completed,successfulBatches:count-failed,limit:p.tagMax};save();window.toast('匹配已完成 '+(count-failed)+'/'+count+' 批，调用 '+budget.used+' 次'+(failed?'；失败批次保留原标签':''));
    }finally{matching=false;if(button){button.disabled=false;button.textContent=old}refreshMatchingControls(app)}
  }
  window.autoMatchBeautyTagsColors=()=>matchDecorative('beauty').catch(error=>window.toast(error.message));
  window.autoAssignHtmlGenTags=()=>matchDecorative('htmlgen').catch(error=>window.toast(error.message));
  window.autoPickNovelTags=()=>window.autoPickTags('novel').catch(error=>window.toast(error.message));
  window.qingliContinueGeneration=()=>generate(window.state.currentApp,true).catch(error=>window.toast(error.message));
  function presetText(){
    const preset=window.state.settings.tavernWritingPreset;
    return preset?.enabled===false?'':(preset?.prompts||[]).map(row=>'【'+row.name+'】\n'+row.content).join('\n\n');
  }
  function parsePreset(value){
    const prompts=new Map((Array.isArray(value?.prompts)?value.prompts:[]).filter(row=>row?.identifier!=null).map(row=>[String(row.identifier),row]));
    const orders=Array.isArray(value.prompt_order)?value.prompt_order:[];
    const valid=orders.filter(row=>Array.isArray(row?.order));
    const order=(valid.find(row=>Number(row.character_id)===100001)||valid.find(row=>Number(row.character_id)===100000)||valid[0])?.order;
    const rows=order?order.filter(row=>row&&row.enabled!==false).map(row=>prompts.get(String(row.identifier))):[...prompts.values()].filter(row=>row.enabled!==false);
    return rows.filter(row=>row&&!row.marker&&typeof row.content==='string'&&text(row.content)).map(row=>({name:text(row.name||row.identifier)||'预设提示',content:text(row.content)}));
  }
  async function importPreset(file){
    if(!file)return;
    try{
      const prompts=parsePreset(JSON.parse(await file.text()));
      if(!prompts.length)throw Error('预设里没有启用的提示词');
      window.state.settings.tavernWritingPreset={name:file.name,prompts,enabled:true};save();renderPreset();
    }catch(error){window.toast('无法导入酒馆预设：'+error.message)}
  }
  function managePreset(remove=false){
    const settings=window.state.settings,preset=settings.tavernWritingPreset;
    if(!preset)return;
    if(remove)delete settings.tavernWritingPreset;else preset.enabled=preset.enabled===false;
    save();renderPreset();
  }
  function renderPreset(){
    q('tavernPresetSettings')?.remove();
    const anchor=q('generatorCallSettings');if(!anchor)return;
    anchor.insertAdjacentHTML('afterend','<section class="card blue" id="tavernPresetSettings"><div class="title">酒馆写作预设</div><p id="tavernPresetInfo" class="small"></p><label>导入酒馆预设 JSON<input type="file" accept=".json,application/json"></label><div class="btns"><button type="button" class="action" data-toggle></button><button type="button" class="action" data-remove>移除预设</button></div></section>');
    const panel=q('tavernPresetSettings'),preset=window.state.settings.tavernWritingPreset;
    q('tavernPresetInfo').textContent=preset?preset.name+' · '+preset.prompts.length+' 条提示 · '+(preset.enabled===false?'已停用':'已启用'):'导入后，正文生成会先读取预设，输出仍按所选工具的格式组织。';
    panel.querySelector('input').onchange=event=>importPreset(event.target.files[0]);
    const toggle=panel.querySelector('[data-toggle]'),remove=panel.querySelector('[data-remove]');
    toggle.textContent=preset?.enabled===false?'启用':'停用';toggle.hidden=remove.hidden=!preset;
    toggle.onclick=()=>managePreset();remove.onclick=()=>managePreset(true);
  }
  const oldSettings=window.renderSettings;window.renderSettings=function(){const r=oldSettings.apply(this,arguments);q('generatorCallSettings')?.remove();q('settingsContent')?.insertAdjacentHTML('beforeend',settingsHtml());if(!q('generatorCallSettings'))q('appContent')?.insertAdjacentHTML('beforeend',settingsHtml());renderPreset();return r};
  window.generateCurrent=()=>generate(window.state.currentApp).catch(error=>window.toast(error.message));
  window.generateNovelCurrent=()=>generate('novel').catch(error=>window.toast(error.message));
  window.generateStyleCurrent=()=>generate('stylegen').catch(error=>window.toast(error.message));
  window.generateBeauty=()=>generate('beauty').catch(error=>window.toast(error.message));
  window.generateHtmlGenByAI=()=>generate('htmlgen').catch(error=>window.toast(error.message));
  const oldRender=window.openApp;
  function refreshReferences(){
    const types=[...new Set(['projectpack','worldbook','character','user','npc','story','greeting','regex','memory',...(window.state.library||[]).map(item=>item.type)])];
    for(let i=0;i<5;i++){const field=q('refType_'+i);if(!field)continue;for(const type of types)if(![...field.options].some(option=>option.value===type)){const option=document.createElement('option');option.value=type;option.textContent=window.typeName(type);field.appendChild(option)}}
  }
  function refreshMatchingControls(app){
    if(window.state.currentApp!==app||!names[app])return;
    const p=policy(app);
    for(const button of document.querySelectorAll('#appContent button')){
      if(button.disabled||!(/AI.*匹配|AI.*分配|智能.*标签/.test(button.textContent)||/autoPickTags|autoMatchBeautyTagsColors|autoAssignHtmlGenTags/.test(button.getAttribute('onclick')||'')))continue;
      button.textContent='AI 智能匹配标签 · '+p.tagMin+'–'+p.tagMax+' 次';button.title='按设置执行，失败请求也计入最多 '+p.tagMax+' 次的上限';
    }
  }
  window.openApp=function(app){
    const result=oldRender.apply(this,arguments),words=q('novelMaxWords');if(words)words.innerHTML='<option value="不限">按内容需要，不设单次上限</option>';
    refreshReferences();
    if(['novel','stylegen'].includes(app)&&!q('runtimeMatchTags')){const b=document.createElement('button');b.id='runtimeMatchTags';b.className='action pink';b.textContent='AI 智能匹配标签';b.onclick=()=>window.autoPickTags(app).catch(error=>window.toast(error.message));q('appContent').prepend(b)}
    refreshMatchingControls(app);
    const session=window.state.generatorSessions?.[app],field=app==='htmlgen'?q('htmlGenCode'):q('out');
    if(session?.parts?.length&&field){const value=session.parts.join('');window.state.currentOutput=value;window.state.currentPrompt=session.prompt;if(field.matches('textarea,input'))field.value=value;else{field.className='output';field.textContent=value}status(app,session.complete?'已恢复上次生成结果':running?'正在生成，已恢复当前内容':'已恢复未完成内容，可继续生成')}
    setTimeout(()=>{if(window.state.currentApp===app){refreshReferences();refreshMatchingControls(app)}},300);return result;
  };
  window.qingliGeneratorRuntime={policy,setPolicy,run,request,parse,context,generate,names,presetText,parsePreset,refreshMatchingControls,get busy(){return running}};
})();
