(async()=>{
  const P=qingliProjects,R=qingliGeneratorRuntime,check=(v,m)=>{if(!v)throw Error(m)},api=qingliV86.robustCallApi,nativeFetch=window.fetch,settings=structuredClone(state.settings),results=[];
  await qingliWaitForState();closeAnnouncement();await P.initialize();
  let fixture=window.__fusionResumeFixture;
  if(!fixture){
    const p=P.makeProject('书店流式融合回归'),item={id:crypto.randomUUID(),type:'worldbook',title:'夜间书店',fullContent:'# 世界规则\n书店在雨夜接待读者，修复师 Lena 负责登记。',createdAt:new Date().toISOString()};state.library.push(item);p.materialIds.push(item.id);P.store().activeId=p.id;
    const prior={id:crypto.randomUUID(),type:'projectpack',title:'旧组合包',fullContent:JSON.stringify({schema:'qingli.project-package/v1',card:{spec:'chara_card_v3',spec_version:'3.0',data:{name:p.name,description:'旧组合包有效内容',first_mes:'原开场',extensions:{},character_book:{entries:[{id:0,content:'原世界事实'}]}}}})};state.library.push(prior);p.packageId=prior.id;
    fixture={projectId:p.id,itemId:item.id,priorId:prior.id,priorBody:prior.fullContent,fragment:'{"entries":[{"comment":"人物关系","keys":["Lena"],"content":"Lena 在雨夜书店',phase:1};
  }
  P.store().activeId=fixture.projectId;openApp('creation');Object.assign(state.settings,{apiBase:'https://fusion-stream.invalid/v1',apiKey:'test',model:'test'});state.settings.tavernWritingPreset={enabled:true,prompts:[{name:'融合规则',content:'FUSION_PRESET 全文读取并保留来源事实'}]};qingliV86.robustCallApi=api;
  let requests=0;const progress=[];
  const event=value=>'data: '+JSON.stringify(value)+'\n\n';
  window.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://fusion-stream.invalid/'))return nativeFetch(url,options);
    const payload=JSON.parse(options.body),prompt=payload.messages.map(row=>row.content).join('\n');requests++;
    check(payload.stream===true,'fusion still requests a non-streamed JSON response');check(prompt.includes('FUSION_PRESET'),'fusion dropped mounted preset');
    const p=P.project(fixture.projectId),pass=p.fusion.results.length;
    if(fixture.phase===1&&pass===1){return new Response(event({choices:[{delta:{content:fixture.fragment}}]}),{headers:{'Content-Type':'text/event-stream'}})}
    let value;
    if(fixture.phase===2&&pass===1){check(prompt.includes('只从最后一个字符继续')&&prompt.includes(fixture.fragment),'resume did not include exact saved partial JSON');value='里协助读者寻找归还记录。"}]}'}
    else value=JSON.stringify(pass<5?{entries:[{comment:'融合步骤'+(pass+1),keys:['书店'],content:'雨夜书店的第 '+(pass+1)+' 步关系与规则。'}]}:{fields:{name:'书店流式融合回归',description:'雨夜书店的故事',first_mes:'{{char}}合上账簿，等{{user}}走进书店。'}});
    return new Response(event({choices:[{delta:{content:value.slice(0,12)}}]})+event({choices:[{delta:{content:value.slice(12)},finish_reason:'stop'}]})+'data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
  };
  try{
    if(fixture.phase===1){
      const result=await P.fuse({onProgress:value=>progress.push(value)}),p=P.project(fixture.projectId);
      check(!result.ok&&result.completed===1&&requests===2,'fusion disconnect retried silently or lost completed step');
      check(p.fusion.pending.pass===1&&p.fusion.pending.text===fixture.fragment,'fusion discarded incomplete streamed JSON');
      check(state.library.find(row=>row.id===fixture.priorId).fullContent===fixture.priorBody,'failed fusion overwrote old package');
      await qingliProjectStore.flush();
      const stored=await new Promise((resolve,reject)=>{const r=indexedDB.open('qingli_workshop_project_runtime_v1',1);r.onsuccess=()=>{const db=r.result,read=db.transaction('state').objectStore('state').get('current');read.onsuccess=()=>{resolve(read.result);db.close()};read.onerror=()=>reject(read.error)};r.onerror=()=>reject(r.error)});
      check(stored.projects.projects.find(row=>row.id===fixture.projectId).fusion.pending.text===fixture.fragment,'fusion partial not durable');
      results.push('real SSE disconnect saves exact partial JSON and first completed step; no hidden retry; old package remains intact');
      fixture.phase=2;window.__fusionResumeFixture=fixture;
      if(window.__fusionPauseForReload)return {results,fixture};
      requests=0;
    }
    const result=await P.fuse({onProgress:value=>progress.push(value)}),p=P.project(fixture.projectId);
    check(result.ok&&requests===6&&p.fusion.results.length===7&&!p.fusion.pending,'resume re-ran completed steps or did not finish all seven');
    check(p.fusion.results[1].entries[0].content==='Lena 在雨夜书店里协助读者寻找归还记录。','resumed JSON lost or repeated source prefix');
    const pack=state.library.find(row=>row.id===result.libraryId);check(pack.fullContent.includes('协助读者寻找归还记录')&&pack.fullContent.includes('书店在雨夜接待读者'),'fusion export omitted accumulated or original content');
    check(progress.some(value=>value.includes('已接收')),'fusion does not report streamed character progress');
    results.push('resume continues partial step then remaining steps in six requests; seven-step package preserves original and streamed content');
    window.__fusionResumeFixture=null;return {results};
  }finally{window.fetch=nativeFetch;qingliV86.robustCallApi=api;state.settings=settings;saveState()}
})()
