(async()=>{
  const R=qingliGeneratorRuntime,P=qingliProjects,q=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m)},api=qingliV86.robustCallApi,settings=structuredClone(state.settings),download=window.blobDownload,results=[];
  await qingliWaitForState();closeAnnouncement();await P.initialize();P.store().handoff=null;
  try{
    const files=[];window.blobDownload=(name,content)=>files.push({name,content});
    for(const app of Object.keys(R.names)){
      openApp(app);R.setPolicy(app,'genMin',2);R.setPolicy(app,'genMax',2);state.generatorContentOptions[app]??={};state.generatorContentOptions[app].minWords='0';state.generatorContentOptions[app].maxWords='10000';if(q('generationMinWords'))q('generationMinWords').value='0';if(q('generationMaxWords'))q('generationMaxWords').value='10000';
      const tail='第二段最终保留验证-'+app;
      let first='资料名称：'+R.names[app]+'完整性验证\n一、首段\n角色在山间书店登记归还图书。\n',second='\n二、后段\n'+tail;
      if(['htmlgen','beauty'].includes(app)){first='<!doctype html><html><head><title>两次生成</title></head><body><main>首段';second='<p>'+tail+'</p></main></body></html>'}
      if(app==='greeting'){q('pwGenNeed').value='写书店雨夜初遇的完整开场';q('pwGreetingCount').value='1'}
      if(app==='regex'){
        P.switchRegexMode('recurring');q('pwGenNeed').value='把书店状态美化成折叠面板';
        const whole=JSON.stringify({schema:'qingli.regex-bundle/v1',regex_scripts:[{id:'all-output',scriptName:'书店状态',findRegex:'/<state>([\\s\\S]*?)<\\/state>/g',replaceString:'<details><summary>状态</summary><p>$1</p><small>'+tail+'</small></details>',placement:[2],disabled:false,markdownOnly:true,promptOnly:false,runOnEdit:true,trimStrings:[],substituteRegex:0,minDepth:null,maxDepth:null}],worldbook_entries:[{comment:'书店状态格式',content:'每轮正文末尾输出 <state>当前时间与位置</state>',script_ids:['all-output'],constant:true,enabled:true,keys:[]}],examples:[{script_id:'all-output',text:'<state>雨夜书店</state>'}]}),at=Math.floor(whole.length/2);first=whole.slice(0,at);second=whole.slice(at);
      }
      let calls=0;qingliV86.robustCallApi=async(prompt,options={})=>{calls++;const piece=calls===1?first:second;options.onPartial?.(piece);options.onResponse?.({finishReason:calls===1?'length':'stop'});return piece+(calls===1?'':'[[QL_DONE]]')};
      if(['greeting','regex'].includes(app))await P.generateSpecial(app);else await R.generate(app);
      check(calls===2,app+' two-call setting not honored');
      const session=state.generatorSessions[app],field=q(['greeting','regex'].includes(app)?'pwGenOutput':app==='htmlgen'?'htmlGenCode':'out'),shown=field.matches('textarea,input')?field.value:field.textContent;
      check(session.complete&&session.parts.join('').includes(tail),app+' session lost final part');
      check(shown.includes(tail)&&state.currentOutput.includes(tail),app+' current output lost final part');
      if(app==='stylegen')check(state.styleWorkspaceOutput.includes(tail),'style workspace holds first part only');
      const fileAt=files.length;exportCurrent('doc');check(files[fileAt]?.content.includes(tail),app+' Word export lost final part');
      let saved;
      if(['greeting','regex'].includes(app))saved=await P.saveSpecial();
      else if(app==='novel')saved=await saveNovelToLibrary();
      else if(app==='stylegen')saved=await saveGeneratedStyleToLibrary();
      else if(app==='htmlgen')saved=await saveHtmlGenArchive();
      else saved=await saveCurrentToLibrary();
      const entries=state.library.filter(item=>String(item.fullContent||'').includes(tail));
      check(entries.length>0,app+' archive lost final part');
      await qingliLibraryPersistenceV26.persistLibrary();
      check((await qingliLibraryPersistenceV26.getAll()).some(item=>String(item.fullContent||'').includes(tail)),app+' durable library lost final part');
      results.push({app,calls,display:true,word:true,saved:true});
    }
    return {results};
  }finally{qingliV86.robustCallApi=api;window.blobDownload=download;state.settings=settings;saveState()}
})()
