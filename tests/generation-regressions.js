(async()=>{
  const P=qingliProjects,R=qingliGeneratorRuntime,q=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms)),check=(value,label)=>{if(!value)throw Error(label)};
  await qingliWaitForState();await P.initialize();closeAnnouncement();window.confirm=()=>true;
  const api=qingliV86.robustCallApi,originalSettings=structuredClone(state.settings),assistant=JSON.stringify(state.assistantData),results=[];
  const project=P.makeProject('社区生成回归');
  const addTask=target=>{const task={id:crypto.randomUUID(),target,label:target+'回归',prompt:'在山间书店的世界中创作，保持角色独立行动',status:'pending'};project.tasks.push(task);return task};
  const bundle={schema:'qingli.regex-bundle/v1',regex_scripts:[{id:'status',scriptName:'行程状态',findRegex:'/<status>\\s*<time>([\\s\\S]*?)<\\/time>\\s*<place>([\\s\\S]*?)<\\/place>\\s*<\\/status>/g',replaceString:'<details class="travel-panel" style="box-sizing:border-box;max-width:100%;overflow-wrap:anywhere"><summary>行程</summary><p>$1</p><p>$2</p></details>',placement:[2],disabled:false,markdownOnly:true,promptOnly:false,runOnEdit:true,trimStrings:[],substituteRegex:0,minDepth:null,maxDepth:null}],worldbook_entries:[{comment:'行程输出格式',script_ids:['status'],content:'正文后按实际剧情输出 <status><time>当前时间</time><place>当前地点</place></status>，保持两个字段顺序。',keys:[],constant:true,enabled:true}],examples:[{script_id:'status',text:'<status>\n<time>清晨</time>\n<place>山间书店</place>\n</status>'}]};
  try{
    state.settings.generatorCalls={...state.settings.generatorCalls,world:{genMin:1,genMax:1},greeting:{genMin:1,genMax:1},regex:{genMin:1,genMax:1}};
    // Older cached runtimes may not expose presetText; a normal API call must still work.
    const fetchBefore=window.fetch,presetBefore=R.presetText;
    Object.assign(state.settings,{apiBase:'https://test.invalid/v1',apiKey:'test',model:'test'});
    window.fetch=async()=>Response.json({choices:[{message:{content:'兼容旧运行时'},finish_reason:'stop'}]});
    R.presetText=undefined;
    try{check(await api('融合格式测试',{singleRequest:true,writingRules:true})==='兼容旧运行时','missing presetText still crashes API')}finally{window.fetch=fetchBefore;R.presetText=presetBefore}
    results.push('missing preset method compatibility');

    const matchResults=[];
    for(const app of Object.keys(R.names)){
      R.setPolicy(app,'tagMax',9);R.setPolicy(app,'tagMin',8);openApp(app);await wait(150);
      check(R.policy(app).tagMin===8&&R.policy(app).tagMax===9,app+' policy ignores settings');
      const need=q('pwGenNeed');if(need)need.value='山间书店的角色、任务和世界规则，写两个独立开场';
      let requests=0;
      qingliV86.robustCallApi=async(prompt,options={})=>{
        requests++;if(options.requestBudget){check(options.requestBudget.used<options.requestBudget.limit,'matching budget exceeded');options.requestBudget.used++}
        let tags={};
        if(prompt.includes('【每层候选标签】\n')){
          const sections=JSON.parse(prompt.split('【每层候选标签】\n')[1]),customs={};for(const[id,section]of Object.entries(sections)){tags[id]=section.options.slice(0,section.min);customs[id]='这间山中书店保留读者借阅登记，掌柜在每晚闭店前核对归还记录，未归还的书会单独记在账簿内。'}return JSON.stringify({tags,customs});
        }
        if(prompt.includes('【候选分层】\n')){const sections=JSON.parse(prompt.split('【候选分层】\n')[1].split('【允许填写的参数字段】')[0].trim());tags=Object.fromEntries(sections.map(row=>[row.key,row.options.slice(0,1)]));return JSON.stringify({tags,fields:{}})}
        const sections=JSON.parse(prompt.split('【候选】')[1]);tags=Object.fromEntries(Object.entries(sections).map(([key,values])=>[key,values.slice(0,1)]));return JSON.stringify({tags,trigger:'行程',format:bundle.worldbook_entries[0].content,greeting_count:2});
      };
      if(['greeting','regex'].includes(app))await P.matchSpecialTags(app);
      else if(app==='htmlgen')await autoAssignHtmlGenTags();
      else if(app==='beauty')await autoMatchBeautyTagsColors();
      else try{await autoPickTags(app)}catch(error){throw Error(app+' match failed: '+error.message+'; current='+state.currentApp+'; header='+q('appTitle')?.textContent+'; DOM='+q('appContent')?.textContent.slice(0,160))}
      check(requests>=8&&requests<=9,app+' configured 8–9 requests but sent '+requests);
      if(app==='greeting')check(q('pwGreetingCount').value==='2','AI did not fill opening count from requirement');
      const matchButton=[...document.querySelectorAll('#appContent button')].find(button=>/AI.*匹配/.test(button.textContent));
      check(matchButton?.textContent.includes('9'),app+' UI still advertises hardcoded limit: '+matchButton?.textContent+' currentApp='+state.currentApp);
      matchResults.push({app,requests});
    }
    openApp('settings');check([...q('generatorCallSettings').querySelectorAll('input')].every(input=>input.max==='20'),'settings retain a hidden seven-call input ceiling');
    results.push('all '+matchResults.length+' matchers honor configured 8–9 calls: '+JSON.stringify(matchResults));
    for(const app of ['greeting','regex']){
      R.setPolicy(app,'tagMax',20);R.setPolicy(app,'tagMin',20);openApp(app);q('pwGenNeed').value='书店的开场与状态面板';let requests=0;
      qingliV86.robustCallApi=async(prompt,options)=>{requests++;options.requestBudget.used++;const sections=JSON.parse(prompt.split('【候选】')[1]),tags=Object.fromEntries(Object.entries(sections).map(([key,values])=>[key,values.slice(0,1)]));return JSON.stringify({tags,trigger:'行程',format:bundle.worldbook_entries[0].content,greeting_count:1})};
      await P.matchSpecialTags(app);check(requests===20,app+' does not honor a configured minimum above layer count');
      R.setPolicy(app,'tagMin',10);R.setPolicy(app,'tagMax',12);requests=0;
      qingliV86.robustCallApi=async(prompt,options)=>{requests++;options.requestBudget.used++;throw Error('模拟接口失败')};
      const before=[...document.querySelectorAll('#pwSpecial .tag.on')].map(node=>node.dataset.value).join('|');await P.matchSpecialTags(app);
      check(requests===12&&before===[...document.querySelectorAll('#pwSpecial .tag.on')].map(node=>node.dataset.value).join('|'),app+' exceeded custom retry budget or lost selected tags');
    }
    results.push('special matchers honor 20-call minimum and 12-call failure ceiling');

    const worldTask=addTask('world');await P.openTask(worldTask.id);
    state.generatorContentOptions.world??={};state.generatorContentOptions.world.minWords='0';state.generatorContentOptions.world.maxWords='10000';
    qingliV86.robustCallApi=async()=> '世界规则：书店每晚关门。 [[QL_MORE]]';
    await R.generate('world');check(state.generatorSessions.world.complete===false,'partial state not retained');
    await P.saveBack();await wait(100);
    check(state.currentApp==='creation','partial world cannot save and return');
    const saved=state.library.find(row=>row.projectTaskId===worldTask.id);
    check(saved?.generationStatus==='partial'&&worldTask.status==='active','partial artifact falsely marked complete');
    check((await qingliLibraryPersistenceV26.getAll()).some(row=>row.id===saved.id&&row.fullContent.includes('每晚关门')),'partial body not durably saved');
    await P.openTask(worldTask.id);check(state.currentOutput.includes('每晚关门'),'reopening partial task lost body');
    qingliV86.robustCallApi=async()=> '访客可在次日清晨回来。 [[QL_DONE]]';
    await R.generate('world',true);await P.saveBack();await wait(100);
    check(worldTask.status==='done'&&project.materialIds.filter(id=>state.library.find(row=>row.id===id)?.projectTaskId===worldTask.id).length===1,'continuation created duplicate archive');
    check(state.library.find(row=>row.id===saved.id).fullContent.includes('每晚关门')&&state.library.find(row=>row.id===saved.id).fullContent.includes('次日清晨'),'continuation replaced partial body');
    results.push('partial save/back, task continuation, durable upsert');

    // Checkpoint queue retains only latest state when writes are temporarily busy.
    await qingliProjectStore.flush();const nativePut=IDBObjectStore.prototype.put;let puts=0;
    IDBObjectStore.prototype.put=function(...args){if(this.name==='state')puts++;return nativePut.apply(this,args)};
    try{for(let i=0;i<500;i++){project.need='latest '+i;qingliProjectStore.enqueue()}await qingliProjectStore.flush();check(puts<=3,'unbounded project write queue '+puts)}finally{IDBObjectStore.prototype.put=nativePut}
    results.push('500 checkpoint requests coalesced to '+puts+' writes');

    for(const app of ['greeting','regex']){
      const task=addTask(app);await P.openTask(task.id);const root=q('pwSpecial'),save=window.saveState;let saves=0,calls=0;
      window.saveState=function(...args){saves++;return save.apply(this,args)};
      qingliV86.robustCallApi=async(prompt,options)=>{
        calls++;const output=app==='regex'?JSON.stringify(bundle):'{{char}}抱着一摞书，从柜台后探出头。\n“你在找哪一本？”\n'+('雨声落在窗外。'.repeat(800));
        for(let i=1;i<=2000;i++)options.onPartial?.(output.slice(0,Math.ceil(output.length*i/2000)));
        await wait(60);return output+' [[QL_DONE]]';
      };
      try{
        const generating=P.generateSpecial(app);await P.generateSpecial(app);await generating;
        check(calls===1,'duplicate '+app+' request');check(q('pwSpecial')===root&&state.currentApp===app,app+' navigated or recreated the screen');
        check(saves<25,app+' persists entire state per token: '+saves);
        check(project.tasks.find(t=>t.id===task.id).status==='done',app+' autosave did not complete task: '+q('pwGenStatus').textContent);
        if(app==='regex'){
          check(q('pwRegexTest').value.includes('山间书店'),'generated example not auto-filled');
          check(q('pwRegexTestResult').textContent.includes('匹配成功'),'generated regex did not match test example');
          check(q('pwRegexPreview').srcdoc.includes('清晨')&&q('pwRegexPreview').getAttribute('sandbox')==='allow-scripts','isolated regex preview missing');
          q('pwGenOutput').value=JSON.stringify({...bundle,regex_scripts:[{...bundle.regex_scripts[0],replaceString:'<p>$3</p>'}]});
          await P.testRegex();check(q('pwRegexTestResult').textContent.includes('没有对应捕获字段'),'bad capture index not detected');
          q('pwGenOutput').value=JSON.stringify(bundle);
        }
        await P.saveBack();await wait(100);check(state.currentApp==='creation',app+' save back failed');
        results.push(app+': 2000 stream updates, '+saves+' full saves, one request, stable UI');
      }finally{window.saveState=save}
    }

    const multiTask=addTask('greeting');await P.openTask(multiTask.id);q('pwGreetingCount').value='3';
    const greetings={schema:'qingli.greetings/v1',first_mes:'{{char}}推开书店的门，向{{user}}询问来意。',alternate_greetings:['{{char}}在山路上拾起一张书签，停下来等{{user}}。','{{char}}把一封未署名的信放到桌边，望向{{user}}。']};
    qingliV86.robustCallApi=async prompt=>{check(prompt.includes('备用数量为 2'),'multi opening prompt contract missing');return JSON.stringify(greetings)+' [[QL_DONE]]'};
    await P.generateSpecial('greeting');check(q('pwGreetingPreview')?.textContent.includes('备用开场 2'),'multi opening preview missing');
    await P.saveBack();await wait(100);check(multiTask.status==='done','multi greeting task not saved');
    const greetingItem=state.library.find(row=>row.projectTaskId===multiTask.id),worldItem=state.library.find(row=>row.id===saved.id);
    const combined=P.composePackage(project,[worldItem,greetingItem],[{},{},{},{},{},{fields:{}},{fields:{}}]);
    check(combined.card.data.first_mes===greetings.first_mes&&combined.card.data.alternate_greetings.length===2,'default and alternate openings do not export to card fields');
    results.push('three distinct openings -> default and alternate card fields');

    const regexTask=addTask('regex');await P.openTask(regexTask.id);qingliV86.robustCallApi=async()=>'{"schema":"qingli.regex-bundle/v1", [[QL_MORE]]';
    await P.generateSpecial('regex');await P.saveBack();await wait(100);
    check(state.currentApp==='creation'&&regexTask.status==='active','incomplete regex cannot return as task draft');
    check(!state.library.some(row=>row.projectTaskId===regexTask.id),'invalid partial regex saved as usable library item');
    await P.openTask(regexTask.id);check(q('pwGenOutput').value.includes('qingli.regex-bundle'),'partial regex draft lost');P.returnProject();await wait(100);
    results.push('incomplete regex task draft preserved without exporting broken scripts');

    // Independent generators can be left and reopened during the same stream.
    openApp('greeting');q('pwGenNeed').value='书店初遇';let releaseStream;
    qingliV86.robustCallApi=async(prompt,options)=>{options.onPartial('{{char}}走到门边。');await new Promise(r=>releaseStream=r);options.onPartial('{{char}}走到门边。\n“你在找谁？”');return '{{char}}走到门边。\n“你在找谁？” [[QL_DONE]]'};
    const stream=P.generateSpecial('greeting');await wait(20);openApp('settings');openApp('greeting');releaseStream();await stream;
    check(q('pwGenOutput').value.includes('你在找谁')&&state.generatorSessions.greeting.complete,'reopening an active stream lost final text');
    results.push('leave/reopen during independent generation preserves final stream');
    const openingTask=addTask('regex');P.store().activeId=project.id;await P.openTask(openingTask.id);P.switchRegexMode('opening');
    q('pwGenNeed').value='山间书店的静态开场导览，原生折叠栏目';
    qingliV86.robustCallApi=async()=>'<details class="bookshop"><summary>山间书店</summary><p>从雨后的门廊开始探索。</p></details> [[QL_DONE]]';
    await P.generateSpecial('regex');await P.saveBack();await wait(100);
    const openingItem=state.library.find(row=>row.projectTaskId===openingTask.id),openingBundle=JSON.parse(openingItem.fullContent);
    const withOpening=P.composePackage(project,[worldItem,greetingItem,openingItem],[{},{},{},{},{},{fields:{}},{fields:{}}]);
    check(withOpening.card.data.first_mes.includes(openingBundle.opening_marker)&&withOpening.card.data.extensions.regex_scripts.some(row=>row.id===openingBundle.regex_scripts[0].id),'opening marker is not connected to card greeting and regex');
    check(!withOpening.card.data.character_book.entries.some(row=>row.content.includes(openingBundle.opening_marker)),'opening marker wrongly required on each turn');
    results.push('opening homepage marker binds greeting and regex without recurring rule');

    const savedFetch=window.fetch,savedPreset=R.presetText;let fusionCalls=0;
    qingliV86.robustCallApi=api;R.presetText=undefined;state.settings.tavernWritingPreset={enabled:true,prompts:[{name:'保留规则',content:'只整理设定，不改写来源事实'}]};P.render();
    window.fetch=async(url,options)=>{const request=JSON.parse(options.body),prompt=request.messages.map(row=>row.content).join('\n');check(prompt.includes('只整理设定，不改写来源事实'),'missing method dropped configured preset');fusionCalls++;return Response.json({choices:[{message:{content:JSON.stringify(prompt.includes('卡面字段')||prompt.includes('检查下面角色卡字段')?{fields:{name:project.name,description:'山间书店的故事',first_mes:'{{char}}在柜台边等候{{user}}。'}}:{entries:[]})},finish_reason:'stop'}]})};
    try{const fused=await P.fuse();check(fused.ok&&fusionCalls===7,'seven-step fusion still fails with older runtime: '+JSON.stringify(fused))}finally{window.fetch=savedFetch;R.presetText=savedPreset}
    results.push('all seven fusion steps with missing preset method and preserved configured preset');
    check(JSON.stringify(state.assistantData)===assistant,'assistant chats or personas changed');
    window.__communityGenerationIds={projectId:project.id,worldId:saved.id,multiId:greetingItem.id,regexTaskId:regexTask.id};
    return {results,ids:window.__communityGenerationIds};
  }finally{qingliV86.robustCallApi=api;state.settings=originalSettings;saveState();await qingliProjectStore.flush()}
})()
