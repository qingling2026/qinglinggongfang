(async()=>{
  const R=qingliGeneratorRuntime,q=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m)};
  await qingliWaitForState();closeAnnouncement();await qingliProjects.initialize();
  const api=qingliV86.robustCallApi,settings=structuredClone(state.settings),download=window.blobDownload,results=[];
  const first='资料名称：Lena\n一、身份与经历\nLena 在山间书店做修复师，每天核对借阅记录。\n';
  const second='\n二、关系与行动\n她在雨天把归还的旧书分开晾干，与同事一起修补破损书脊。\n第二次调用末尾验证：完整保留到这里。';
  try{
    Object.assign(state.settings,{apiBase:'https://output-test.invalid/v1',apiKey:'test',model:'test'});
    R.setPolicy('character','genMin',2);R.setPolicy('character','genMax',2);
    openApp('character');let calls=0;
    qingliV86.robustCallApi=async(prompt,options={})=>{calls++;const piece=calls===1?first:second;options.onPartial?.(piece);options.onResponse?.({finishReason:calls===1?'length':'stop'});return piece+(calls===1?'':'[[QL_DONE]]')};
    await R.generate('character');
    check(calls===2,'manual generator did not execute configured two calls');
    check(q('out').textContent===first+second,'display lost second call');
    check(state.currentOutput===first+second,'live currentOutput lost second call after save replaced state');
    check(state.generatorSessions.character.parts.join('')===first+second,'live generation session lost second call');
    check(collectCurrentState().output===first+second,'export snapshot contains first call only');
    const files=[];window.blobDownload=(name,content,type)=>files.push({name,content,type});
    exportCurrent('doc');exportCurrent('md');exportCurrent('json');
    check(files.length===3&&files.every(file=>file.content.includes('第二次调用末尾验证')),'Word/Markdown/JSON export drops second call');
    saveState();await qingliProjectStore.flush();
    const persisted=await new Promise((resolve,reject)=>{const request=indexedDB.open('qingli_workshop_project_runtime_v1',1);request.onsuccess=()=>{const db=request.result,read=db.transaction('state').objectStore('state').get('current');read.onsuccess=()=>{resolve(read.result);db.close()};read.onerror=()=>reject(read.error)};request.onerror=()=>reject(request.error)});
    check(persisted.sessions.character.parts.join('')===first+second,'durable session drops second call');
    results.push('manual two-call output agrees across screen, live state, export snapshot, Word/MD/JSON and IndexedDB');
    openApp('assistant');qx2OpenChat('default');calls=0;
    let matched=0;
    qingliV86.robustCallApi=async(prompt,options={})=>{
      if(prompt.includes('Prompt 规划器'))return JSON.stringify({prompt:'补全 Lena 的身份经历、修复师日常、关系行为和完整对话示例，保留山间书店设定。',title:'Lena'});
      if(prompt.includes('【每层候选标签】\n')){matched++;if(options.requestBudget)options.requestBudget.used++;const candidates=JSON.parse(prompt.split('【每层候选标签】\n')[1]),tags={},customs={};for(const [id,row]of Object.entries(candidates)){tags[id]=row.options.slice(0,row.min);customs[id]='Lena 在山间书店负责修复旧书，雨天检查湿度并记录待修书籍，与同事核对每本书的借阅归还情况。'}return JSON.stringify({tags,customs})}
      calls++;const piece=calls===1?first:second;options.onPartial?.(piece);options.onResponse?.({finishReason:calls===1?'length':'stop'});return piece+(calls===1?'':'[[QL_DONE]]');
    };
    const oldBeginAssistantRun=qingliProjects.beginAssistantRun;qingliProjects.beginAssistantRun=app=>{oldBeginAssistantRun(app);state.generatorContentOptions.character.minWords='0';state.generatorContentOptions.character.maxWords='10000';q('generationMinWords').value='0';q('generationMaxWords').value='10000';};
    const value=await qingliV87.runGeneratorFromAssistant('character','用角色生成器完整补全 Lena 的人设与关系，不要摘要',()=>qingliV92AssistantChatStudio.render());
    qingliProjects.beginAssistantRun=oldBeginAssistantRun;
    const receipt=qingliV87.getLastGeneratorRun(),saved=state.library.filter(item=>receipt.libraryIds.includes(item.id));
    check(calls===2&&matched>0&&receipt.ok,'assistant did not use matching and configured generation rounds');
    check(value===first+second&&receipt.resultLength===(first+second).length,'assistant result read a stale or brief output');
    check(saved.length>0&&saved.every(item=>item.fullContent.includes('第二次调用末尾验证')),'assistant saved only first generation');
    check(state.currentApp==='assistant'&&!q('qingliAssistantVisibleContent'),'assistant working surface not restored');
    results.push('assistant uses configured rounds, saves both parts and returns a verified full-length library receipt');
    const savedIds=new Set(state.library.map(item=>item.id));calls=0;
    const completeApi=qingliV86.robustCallApi;
    qingliV86.robustCallApi=async(prompt,options={})=>{
      if(prompt.includes('Prompt 规划器')||prompt.includes('【每层候选标签】\n'))return completeApi(prompt,options);
      calls++;const piece=calls===1?first:second;options.onPartial?.(piece);options.onResponse?.({finishReason:'length'});return piece;
    };
    let incomplete='';try{await qingliV87.runGeneratorFromAssistant('character','完整补全 Lena 的角色，不要摘要')}catch(error){incomplete=error.message}
    check(calls===2&&incomplete.includes('尚未完整')&&!qingliV87.getLastGeneratorRun().ok,'truncated second call reported as a completed assistant result');
    check(state.library.every(item=>savedIds.has(item.id)),'incomplete assistant result saved as a new complete document');
    check(state.generatorSessions.character.parts.join('')===first+second&&!state.generatorSessions.character.complete,'incomplete assistant draft lost accumulated text');
    results.push('provider truncation at budget limit retains both parts and is not reported or archived as successful');
    openApp('greeting');q('pwGenNeed').value='写一段雨夜书店初遇的完整开场，最后留给用户回应';q('pwGreetingCount').value='1';
    R.setPolicy('greeting','genMin',2);R.setPolicy('greeting','genMax',3);calls=0;
    const opening='门铃在雨声里轻轻响了一下。{{char}}放下书，朝门口挪开一张椅子。\n“{{user}}，要不要先坐下擦擦雨水？”';
    qingliV86.robustCallApi=async(prompt,options={})=>{calls++;options.onResponse?.({finishReason:'stop'});return calls===1?opening+'\n[[QL_DONE]]':'[[QL_DONE]]'};
    await qingliProjects.generateSpecial('greeting');
    check(calls===2&&state.generatorSessions.greeting.complete,'completion-only second response treated as generation failure');
    check(q('pwGenOutput').value.trim()===opening&&q('pwGenStatus').textContent.includes('生成完成'),'opening lost or UI reports no valid text after completion acknowledgement');
    check(state.generatorSessions.greeting.calls===2,'completion acknowledgement not counted in call budget');
    qingliV86.robustCallApi=async()=> '[[QL_DONE]]';
    let empty='';try{await R.run('greeting','完全空白结果验证',{sessionKey:'empty-output-test'})}catch(error){empty=error.message}
    check(empty.includes('没有有效正文')&&!state.generatorSessions['empty-output-test'].complete,'no initial prose falsely treated as a complete opening');
    results.push('greeting configured for 2–3 calls accepts a completion-only second response, preserves full opening and still rejects an empty first response');
    return {results};
  }finally{qingliV86.robustCallApi=api;window.blobDownload=download;state.settings=settings;saveState()}
})()
