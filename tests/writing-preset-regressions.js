(async()=>{
  const R=qingliGeneratorRuntime,P=qingliProjects,q=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m)},settings=structuredClone(state.settings),nativeFetch=window.fetch,results=[];
  await qingliWaitForState();closeAnnouncement();await P.initialize();P.store().handoff=null;
  const fixture={prompts:[{identifier:'main',name:'表达规则',role:'system',content:'PRESET_MAIN_RULE 完整保留细节，使用克制的表达。'},{identifier:'off',name:'关闭条目',content:'PRESET_DISABLED_RULE'},{identifier:'later',name:'附加规则',role:'user',content:'PRESET_USER_RULE 词语与行为要具体。'},{identifier:'marker',name:'空占位',marker:true,content:''},{identifier:'unlisted',name:'未排入',content:'PRESET_UNLISTED_RULE'}],prompt_order:[{character_id:100001,order:[{identifier:'later',enabled:true},{identifier:'main',enabled:true},{identifier:'off',enabled:false},{identifier:'marker',enabled:true}]}]};
  try{
    openApp('settings');await R.importPreset(new File([JSON.stringify(fixture)],'条目预设测试.json',{type:'application/json'}));
    const preset=state.settings.tavernWritingPreset;
    check(preset.prompts.length===5&&preset.prompts.map(row=>row.identifier).join(',')==='later,main,off,marker,unlisted','import discarded disabled/unlisted/marker entries or order');
    check(!preset.prompts[2].enabled&&!preset.prompts[4].enabled&&preset.prompts[0].role==='user','import altered effective enable flags or roles');
    check(document.querySelectorAll('[data-preset-entry]').length===5,'preset entries not visible');
    const row=q('tavernPresetSettings').querySelector('[data-preset-entry="1"]'),field=row.querySelector('[data-preset-field="content"]'),name=row.querySelector('[data-preset-field="name"]');
    field.value='PRESET_EDITED_RULE 完整执行这条规则，正文保留 <tag> 格式和换行。\n后续生成必须读取此行。';field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
    name.value='编辑后的条目 <img src=x onerror=alert(1)>';name.dispatchEvent(new Event('input',{bubbles:true}));name.dispatchEvent(new Event('change',{bubbles:true}));
    check(preset.prompts[1].content===field.value&&!row.querySelector('img'),'editing loses exact text or injects markup');
    const off=q('tavernPresetSettings').querySelector('[data-preset-entry="2"] input[type=checkbox]');off.checked=true;off.dispatchEvent(new Event('change',{bubbles:true}));check(R.presetText().includes('PRESET_DISABLED_RULE'),'individual enable not applied');off.checked=false;off.dispatchEvent(new Event('change',{bubbles:true}));
    check(!R.presetText().includes('PRESET_DISABLED_RULE')&&!R.presetText().includes('PRESET_UNLISTED_RULE'),'disabled entries leak into active preset');
    const stored=JSON.parse(localStorage.getItem(STORAGE_KEY)).settings.tavernWritingPreset;
    check(stored.prompts.length===5&&stored.prompts[1].content===field.value&&!stored.prompts[2].enabled,'preset edits or enable flags not persisted');
    window.__writingPresetFixture=structuredClone(state.settings.tavernWritingPreset);
    results.push('all imported entries remain visible; order, roles, exact edits and individual enable flags persist without HTML injection');
    Object.assign(state.settings,{apiBase:'https://preset-test.invalid/v1',apiKey:'test',model:'test'});
    let app='',requests=0;const observed=[];
    window.fetch=async(url,options)=>{
      if(!String(url).startsWith('https://preset-test.invalid/'))return nativeFetch(url,options);
      const body=JSON.parse(options.body),messages=body.messages,joined=messages.map(row=>row.content).join('\n');requests++;
      check(joined.includes('PRESET_EDITED_RULE')&&joined.includes('PRESET_USER_RULE'),'preset missing from real request: '+app);
      check(!joined.includes('PRESET_DISABLED_RULE')&&!joined.includes('PRESET_UNLISTED_RULE'),'disabled preset sent: '+app);
      check(messages[0].role==='system'&&messages[0].content.includes('预设优先于工坊内置')&&messages[0].content.includes('产物类型'),'preset priority or format contract missing: '+app);
      check(messages[1].role==='user'&&messages[1].content.includes('PRESET_USER_RULE')&&messages[2].role==='system','preset entry role/order lost: '+app);
      observed.push(app);
      let content='资料名称：预设验证\n本次 '+app+' 的完整生成内容。';
      if(app==='regex')content=JSON.stringify({regex_scripts:[{id:'preset',scriptName:'预设验证',findRegex:'/<state>(.*?)<\\/state>/g',replaceString:'<div>$1</div>',placement:[2],markdownOnly:true,promptOnly:false,disabled:false}]});
      if(app==='htmlgen')content='<!doctype html><html><body><main>预设验证</main></body></html>';
      if(app==='illustration')content=JSON.stringify({positive:'quiet bookshop, original scene',negative:'blurry',cnSummary:'书店场景'});
      return Response.json({choices:[{message:{content:content+'[[QL_DONE]]'},finish_reason:'stop'}]});
    };
    for(app of Object.keys(R.names)){
      openApp(app);R.setPolicy(app,'genMax',1);R.setPolicy(app,'genMin',1);
      if(['greeting','regex'].includes(app)){if(app==='regex')P.switchRegexMode('recurring');q('pwGenNeed').value='生成适合雨夜书店的完整内容';if(app==='greeting')q('pwGreetingCount').value='1';await P.generateSpecial(app)}else await R.generate(app);
    }
    check(requests===Object.keys(R.names).length&&new Set(observed).size===Object.keys(R.names).length,'some generator did not make a real preset-bearing request');
    results.push('all '+Object.keys(R.names).length+' generator HTTP requests carry full enabled preset text in original roles/order plus the narrow output-format contract');
    app='illustration';openApp(app);const imagePlan=await qingliExtractIllustrationPrompt();check(imagePlan.positive==='quiet bookshop, original scene','illustration text planning dropped preset or fell back locally');
    results.push('illustration text planning also receives mounted writing rules while preserving its JSON prompt format');
    app='stylegen';openApp(app);await R.request('提取当前原文中可以确认的角色资料');
    results.push('extraction-style request without an explicit writingRules flag also receives mounted preset');
    openApp('settings');q('tavernPresetSettings').querySelector('[data-toggle]').click();
    check(!R.presetText()&&R.requestMessages('测试',{writingRules:true}).length===1,'global disable still sends preset');
    q('tavernPresetSettings').querySelector('[data-toggle]').click();
    check(R.requestMessages('技术探测',{writingRules:false}).length===1,'explicit technical request cannot exclude writing preset');
    results.push('global and per-entry toggles change effective request text immediately; explicit non-writing tasks keep their schema');
    return {results};
  }finally{window.fetch=nativeFetch;state.settings=settings;saveState()}
})()
