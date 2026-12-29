(async()=>{
 const q=id=>document.getElementById(id),pause=ms=>new Promise(r=>setTimeout(r,ms)),check=(v,m)=>{if(!v)throw Error(m)},results=[],R=qingliGeneratorRuntime,N=qingliNovelDatabase;
 await qingliWaitForState();closeAnnouncement();window.confirm=()=>true;
 const nativeApi=qingliV86.robustCallApi,nativeFetch=window.fetch,matcher=window.autoPickTags;
 const record=(fact)=>({records:[{kind:'character',key:'人物乙',name:'人物乙',keywords:['人物乙'],facts:[fact,'人物乙拒绝了进入密室的要求。']},{kind:'plot',key:fact,name:fact,keywords:['密室'],facts:['钥匙被留在门外，人物乙据此判断同伴未离开。']},{kind:'payoff',key:fact,name:'铺垫与回报',facts:['钥匙的去向暂未揭晓，不编造回收。']},{kind:'outline',key:fact,name:'章节事件',facts:[fact]},{kind:'style',key:'叙事风格',name:'叙事风格',facts:['用短对白保留信息差。']},{kind:'world',key:'密室',name:'密室规则',facts:['密室在日落后关闭。']}]});
 function mockExtraction(){qingliV86.robustCallApi=async(prompt,options={})=>{
   check(!prompt.includes('排除第一章标记')&&!prompt.includes('排除第四章标记'),'chapter range included unselected source');
   const job=N.current();const pending=job.pending;if(pending?.text){check(prompt.includes(pending.text),'resume lost partial JSON');options.onResponse?.({finishReason:'stop'});return JSON.stringify(record('第二章后半新增事实')).slice(pending.text.length)+'[[QL_DONE]]'}
   options.onResponse?.({finishReason:'stop'});return JSON.stringify(record(job.cursor===2?'第三章独立事实':'第二章开头事实'))+'[[QL_DONE]]';
 }}
 if(window.__decemberResume){
  openApp('stylegen');await pause(350);const job=N.current();check(job?.cursor===1&&job.pending?.text,'novel extraction pending progress missing after refresh');
  check(q('novelDatabaseFrom').value==='2'&&q('novelDatabaseTo').value==='3','chapter selection missing after refresh');mockExtraction();await N.extract();
  check(job.cursor===job.tasks.length&&!job.pending&&job.records.some(r=>r.facts.some(f=>f.text==='第三章独立事实')),'resume did not process all selected chapters');
  const person=job.records.find(row=>row.kind==='character');check(person.facts.some(f=>f.text==='第二章开头事实')&&person.facts.some(f=>f.text==='第二章后半新增事实'),'program merge discarded distinct earlier facts');
  check(new Set(job.records.map(row=>row.kind)).size===6&&person.facts.every(f=>f.sources.length>0),'categories or per-fact chapter sources missing');
  const item=await N.save(),again=await N.save(),book=JSON.parse(item.fullContent);check(again.id===item.id&&state.library.filter(row=>row.id===item.id).length===1,'repeated novel save created duplicate archive');
  check(Object.keys(book.entries).length>1&&Object.values(book.entries).every(row=>Array.isArray(row.key)&&typeof row.content==='string'&&row.disable===false),'worldbook entries incompatible');
  const importable=qingliWorldBookImport.describe(item.fullContent);check(importable&&importable.text.includes('第三章独立事实'),'exported worldbook cannot be read by importer');
  const built=qingliTavern.buildBook([item],item.title);check(Object.keys(built.entries).length===Object.keys(book.entries).length,'Tavern export flattens extraction database');
  results.push('chapter-range resume retains partial JSON and distinct facts in six categories; repeated save upserts one multi-entry Tavern worldbook');
  qingliV86.robustCallApi=nativeApi;await qingliProjectStore.flush();return {results,libraryId:item.id};
 }
 try{
  window.QingliAndroid={getAppVersion:()=> '8.9.23',getUpdateStatus:()=> '尚未检查更新',checkForUpdates(){},getUpdate(){}};
  openApp('settings');await pause(150);const expected=['updates','api','preset','calls','worldbook','image','preferences','backup'];
  const order=()=>[...q('settingsContent').children].map(node=>node.dataset.settingsSection);
  check(JSON.stringify(order())===JSON.stringify(expected),'settings groups not in fixed requested order');check(!!q('apkUpdateSettings'),'native update controls missing');
  state.settings.models=['local-small','local-large','cloud-alpha'];q('set_model').value='local-large';qingliModelConnection.listModels('small');check(q('set_model_select').options.length===2&&q('set_model').value==='local-large','model search alters selected model or fails filtering');
  q('set_apiBase').value='http://127.0.0.1:11434/v1';q('set_apiKey').value='';q('set_model').value='local-small';let called=0;
  window.fetch=async(url,options={})=>{check(!new Headers(options.headers).has('authorization'),'unconfigured local auth must not send Bearer undefined');called++;return String(url).endsWith('/models')?Response.json({data:[{id:'local-small'},{id:'local-large'}]}):Response.json({choices:[{message:{content:'本地模型连接成功'},finish_reason:'stop'}]})};
  await fetchModels();check(called===1&&state.settings.models.length===2&&qingliModelConnection.ready(),'local model list without API Key failed');
  const response=await R.request('请测试本地模型',{writingRules:false});check(response==='本地模型连接成功'&&called===2,'actual local generator request failed without key');
  q('set_apiBase').value='http://127.0.0.1:11434/v1';q('localModelBridge').value='http://127.0.0.1:17896';q('localModelBridgeToken').value='test-code';qingliModelConnection.saveConnection();
  window.fetch=async(url,options)=>{check(String(url)==='http://127.0.0.1:17896/proxy'&&options.headers['X-Qingli-Token']==='test-code','local bridge not selected');check(JSON.parse(options.body).url.endsWith('/models'),'bridge changed target endpoint');return Response.json({data:[{id:'桥接模型'}]})};await fetchModels();check(state.settings.models[0]==='桥接模型','bridge model list lost');
  window.fetch=async()=>new Response('Forbidden',{status:403});await fetchModels();check(state.settings.models[0]==='桥接模型'&&q('modelConnectionStatus').textContent.includes('403'),'403 silently erased models or lacks diagnostics');
  q('localModelBridge').value='';q('localModelBridgeToken').value='';qingliModelConnection.saveConnection();window.fetch=nativeFetch;
  await R.importPreset(new File([JSON.stringify({prompts:[{identifier:'main',name:'测试预设',content:'测试规则'}]})],'fixture.json'));
  R.setPolicy('character','tagMax',2);renderSettings();await pause(150);check(JSON.stringify(order())===JSON.stringify(expected)&&q('apkUpdateSettings')&&q('tavernPresetSettings'),'rerender/import/call settings loses version panel or order');
  check(q('generatorCallSettings').open&&q('generatorCallSettings').querySelector('input'),'generator budget controls inaccessible in fold');
  q('settingsContent').querySelector('[data-settings-section=api]').open=false;await pause(60);renderSettings();await pause(150);check(!q('settingsContent').querySelector('[data-settings-section=api]').open,'fold preference not retained after rerender');
  delete window.QingliAndroid;results.push('stable collapsible settings survive preset/API re-render; model search, no-key local requests, bridge and 403 handling passed');
  if(window.__decemberLocal){
    const local=window.__decemberLocal;q('set_apiBase').value=local.model;q('set_apiKey').value='';q('set_model').value='本机模拟模型';q('localModelBridge').value=local.bridge;q('localModelBridgeToken').value=local.token;qingliModelConnection.saveConnection();
    await fetchModels();check(state.settings.models.includes('本机模拟模型'),'real CORS bridge failed to list local models');
    const reply=await R.request('实际本地网络流式测试',{writingRules:false,stream:true});check(reply==='本地模型流式回复成功','real local network SSE was not decoded through bridge');
    q('localModelBridge').value='';q('localModelBridgeToken').value='';qingliModelConnection.saveConnection();results.push('actual browser-to-loopback bridge removes forbidden Origin, lists models and preserves streamed UTF-8 without auth');
  }
  openApp('character');await pause(350);q('characterName').value='旧角色A';q('goal').value='旧角色A的旧背景';q('out').textContent=state.currentOutput='旧角色A的资料';saveState();
  R.setPolicy('character','genMax',2);R.setPolicy('character','genMin',2);R.setPolicy('character','tagMin',1);R.setPolicy('character','tagMax',1);
  openApp('assistant');qx2OpenChat('default');let generationCalls=0;const layouts=[];
  window.autoPickTags=async()=>{
    check(q('characterName').value==='新角色B'&&!q('goal').value.includes('旧角色A'),'assistant task inherited prior character name or goal');
    check(refsAutoText()==='无。','assistant task inherited old references');
    qingliV92AssistantChatStudio.render();await pause(60);qingliMeasureViewportShell();const r=q('assistantRoot').getBoundingClientRect(),nav=document.querySelector('.tabBar').getBoundingClientRect();layouts.push(r.height>300&&r.bottom<=nav.top+1&&!document.querySelector('.phone').classList.contains('qingliGeneratorScreen'));
    document.querySelector('#appContent .tags .tag')?.classList.add('on');
  };
  qingliV86.robustCallApi=async(prompt,options={})=>{
    if(prompt.includes('Prompt 规划器'))return JSON.stringify({prompt:'新角色B，24岁，喜欢科幻。',title:'新角色B'});
    generationCalls++;check(!prompt.includes('旧角色A')&&prompt.includes('新角色B'),'generation request still includes old character');options.onResponse?.({finishReason:generationCalls%2===1?'length':'stop'});return generationCalls%2===1?'资料名称：新角色B\n身份：24岁科幻爱好者。':'\n第二轮新增关系与经历。[[QL_DONE]]';
  };
  for(const apk of [false,true]){
    document.body.classList.toggle('qingliOfflineApk',apk);await qingliV87.runGeneratorFromAssistant('character','用角色生成器生成新角色B，24岁，喜欢科幻',()=>qingliV92AssistantChatStudio.render());
    check(state.currentApp==='assistant'&&q('assistantRoot')&&!q('qingliAssistantVisibleContent')&&!window.qingliAssistantGeneratorBusy,'assistant not restored after generation');
    const receipt=qingliV87.getLastGeneratorRun(),item=state.library.find(row=>receipt.libraryIds.includes(row.id));check(receipt.saved&&item.fullContent.includes('第二轮新增关系与经历'),'assistant did not save both generated parts');
  }
  check(layouts.every(Boolean),'background generation collapses assistant layout');
  document.body.classList.remove('qingliOfflineApk');window.autoPickTags=async()=>{throw Error('模拟匹配失败')};let failure=false;try{await qingliV87.runGeneratorFromAssistant('character','用角色生成器生成新角色B')}catch{failure=true}check(failure&&q('assistantRoot')&&!q('qingliAssistantVisibleContent')&&!window.qingliAssistantGeneratorBusy,'failed tool leaves hidden or broken assistant surface');
  window.autoPickTags=matcher;results.push('assistant fresh task excludes old names/form/references, keeps chat visible in web/APK, saves both rounds and restores on failure');
  openApp('stylegen');await pause(350);const src='第一章 排除\n排除第一章标记\n第二章 密室\n第二章开始。'+('人物乙调查密室。'.repeat(1600))+'第二章结尾事实。\n第三章 离开\n人物乙决定离开，钥匙留在门外。\n第四章 排除\n排除第四章标记';
  state.styleSourceFullText=src;q('styleSourceText').value=src.slice(0,24000);N.updateRange();q('novelDatabaseName').value='小说总剧情测试';q('novelDatabaseName').dispatchEvent(new Event('change',{bubbles:true}));q('novelDatabaseFrom').value='2';q('novelDatabaseFrom').dispatchEvent(new Event('change',{bubbles:true}));q('novelDatabaseTo').value='3';q('novelDatabaseTo').dispatchEvent(new Event('change',{bubbles:true}));
  check(N.chapters(src).length===4&&N.chapters('没有章节标记的长正文').length===1,'chapter detection failed');
  R.setPolicy('stylegen','genMax',1);R.setPolicy('stylegen','genMin',1);mockExtraction();await N.extract(true);const job=N.current();check(job.cursor===1&&job.records.length>=6,'first chapter segment not recorded');
  qingliV86.robustCallApi=async(prompt,options={})=>{const raw=JSON.stringify(record('第二章后半新增事实'));const error=new Error('接口连接提前结束');error.partialText=raw.slice(0,Math.floor(raw.length/2));throw error};await N.extract(true);
  check(job.cursor===1&&job.pending?.text&&job.records.some(row=>row.facts.some(f=>f.text==='第二章开头事实')),'interruption advances chapter or deletes prior facts');
  await qingliProjectStore.flush();results.push('novel chapter selection excludes unselected chapters; interrupted structured extraction checkpoints without advancing cursor');
  return {results};
 }finally{window.fetch=nativeFetch;qingliV86.robustCallApi=nativeApi;window.autoPickTags=matcher;delete window.QingliAndroid;saveState()}
})()
