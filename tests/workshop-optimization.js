(async()=>{
  const check=(value,message)=>{if(!value)throw Error(message)},wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),q=id=>document.getElementById(id),results=[];
  await qingliWaitForState();closeAnnouncement();
  const options=qingliGenerationOptions,extract=qingliNovelExtraction,originalApi=qingliV86.robustCallApi;
  Object.assign(state.settings,{apiBase:'https://optimization.invalid/v1',apiKey:'test',model:'test'});
  if(window.__optimizationResume){
    openApp('stylegen');await wait(500);
    const before=extract.current('world');check(before&&before.coveredUntil===0&&before.pending?.text.includes('未完成片段'),'reload lost extraction pending output/source');
    check(extract.source('world').length===46050,'reload used source preview instead of full original');
    const seen=[];
    qingliV86.robustCallApi=async(prompt,config={})=>{
      const match=prompt.match(/【本轮原文开始】\n([\s\S]*?)\n【本轮原文结束】/);check(match,'missing source in extraction request');seen.push(match[1]);
      config.onResponse?.({finishReason:'stop'});return (seen.length===1?'本段继续完成。':seen.length===2?'后续世界规则与中段事实。':'末段世界规则与尾标事实。')+'[[QL_DONE]]';
    };
    await extract.extract('world');
    const job=extract.current('world');check(job.coveredUntil===46050&&!job.pending&&job.rounds.length===3,'extraction did not cover every source segment');
    check(seen.map(part=>part.length).join(',')==='20000,20000,6050','source chunks skipped or preview chopped');
    check(seen[1].includes('中段规则唯一标记')&&seen[2].includes('最后一页世界规则'),'middle or final original never sent to AI');
    check(state.extractedWorldview.includes('未完成片段')&&state.extractedWorldview.includes('末段世界规则'),'first partial or final chunk lost');
    qingliV86.robustCallApi=async(prompt,config={})=>{check(prompt.includes('末段世界规则')&&prompt.includes('未完成片段'),'fusion chopped extraction results');config.onResponse?.({finishReason:'stop'});return '融合后的世界观完整事实，包含中段与尾标。[[QL_DONE]]'};
    await extract.fuse('world');check(state.extractedWorldview.includes('尾标'),'fusion not displayed');const saved=await extract.save('world');check(saved?.type==='worldbook'&&saved.fullContent===state.extractedWorldview,'full extraction not saved to worldbook category');
    check(q('payoffExtractBlock')&&q('payoffExtractExtra'),'payoff extraction block absent');
    const payoffSources=[];qingliV86.robustCallApi=async(prompt,config={})=>{check(prompt.includes('牵动读者情绪')&&prompt.includes('本轮原文开始'),'payoff extraction not tied to source');payoffSources.push(prompt);config.onResponse?.({finishReason:'stop'});return '人物付出、读者期待、兑现事件和后果。[[QL_DONE]]'};
    await extract.extract('payoff');const payoff=await extract.save('payoff');check(payoffSources.length===3&&payoff?.meta.complete,'payoff did not read/save entire original');
    const beforeSource=extract.source('world');window.confirm=()=>true;extract.clear('payoff');check(!state.extractedPayoffs&&extract.source('world')===beforeSource&&!!state.extractedWorldview,'result-only clear touched original or other result');
    qingliV86.robustCallApi=originalApi;saveState();await qingliProjectStore.flush();
    results.push('reload resumes unfinished segment, sends all 46,050 source characters in order including middle and tail, retains partial text and saves full worldbook');
    results.push('fusion reads full extracted results; payoff extraction reads all original segments, saves separately, and clears only its own result');
    return {results,bookId:saved.id};
  }
  try{
    for(const app of ['world','character','user','npc','ensemble','story']){
      openApp(app);await wait(500);check(q('generationOptions')&&q('generationMinWords')&&q('generationLayerList'),'missing generation controls: '+app+' current='+state.currentApp+' '+q('appContent')?.textContent.slice(0,180));
      const boxes=[...document.querySelectorAll('#appContent .tags[data-tag-group]')],box=boxes[0],key=box.dataset.tagGroup,tag=box.querySelector('.tag');
      check(boxes.length&&tag,'no layer tags in '+app);tag.classList.add('on');const original=tag.textContent;
      const custom=box.closest('details').querySelector('textarea');if(custom)custom.value='关闭分层内容不应泄漏_独有标记';
      options.setLayer(app,key,false);q('generationMinWords').value='1200';q('generationMaxWords').value='2400';
      const prompt=buildPrompt();check(!prompt.includes('独有标记')&&prompt.includes('至少 1200 字')&&prompt.includes('最多 2400 字'),'disabled data or word range wrong: '+app);
      let requests=0,seenDisabled=false;state.settings.generatorCalls||={};state.settings.generatorCalls[app]={tagMin:1,tagMax:1,genMin:1,genMax:2};
      qingliV86.robustCallApi=async(input,config={})=>{requests++;const payload=JSON.parse(input.split('【每层候选标签】\n')[1]);for(const id of Object.keys(payload)){const node=q(id);if(node.dataset.tagGroup===key)seenDisabled=true}return JSON.stringify({tags:Object.fromEntries(Object.entries(payload).map(([id,row])=>[id,row.options.slice(0,1)])),customs:Object.fromEntries(Object.keys(payload).map(id=>[id,'依据该层具体含义生成的有效补充内容。']))})};
      await autoPickTags(app);check(requests===1&&!seenDisabled,'disabled layer sent to AI or call budget wrong: '+app);check(tag.classList.contains('on')&&tag.textContent===original,'disabling destroyed original selection');
      options.setLayer(app,key,true);check(!box.closest('details').classList.contains('generationLayerDisabled')&&tag.classList.contains('on'),'reenabling did not restore layer');
      options.setAllLayers(app,false);requests=0;await autoPickTags(app);check(requests===0,'all disabled still calls AI');options.setAllLayers(app,true);
      results.push(app+': manual range, disabled layer excluded from prompt and AI candidates; selections retained; all-disabled makes zero requests');
    }
    openApp('story');await wait(200);q('tagCustom_story_payoffTypes').value='人物凭准备得到认可，感情回报逐步兑现';const plot=buildPrompt();check(plot.includes('凭准备得到认可')&&plot.includes('对应剧情节点')&&plot.includes('余波'),'payoffs not connected to plot');results.push('plot payoff layers supply causal setup, action, cost, payoff and aftermath in the actual generation prompt');
    openApp('character');await wait(100);q('generationMinWords').value='150';q('generationMaxWords').value='300';options.sync('character');state.settings.generatorCalls.character={genMin:1,genMax:2,tagMin:1,tagMax:1};let calls=0;
    qingliV86.robustCallApi=async(prompt,config={})=>{calls++;check(prompt.includes('【本次总字数区间】'),'runtime lost word range');config.onResponse?.({finishReason:'stop'});return (calls===1?'甲'.repeat(80):'乙'.repeat(80))+'[[QL_DONE]]'};
    const generated=await qingliGeneratorRuntime.run('character','生成一份人设测试');check(generated.complete&&calls===2&&generated.text.length===160,'short generation not expanded or lost first part');
    q('generationMinWords').value='500';q('generationMaxWords').value='600';options.sync('character');calls=0;const short=await qingliGeneratorRuntime.run('character','生成一份未达字数测试');check(!short.complete&&short.text.length===160,'short final output incorrectly marked complete or discarded');
    q('generationMinWords').value='';q('generationMaxWords').value='20';options.sync('character');calls=0;const over=await qingliGeneratorRuntime.run('character','生成一份超字数测试');check(over.text.length===80&&over.lengthWarning&&!over.text.includes('乙'),'maximum enforced by truncation or unneeded extra request');
    results.push('runtime continues to minimum within configured budget, marks undersized final output incomplete, and preserves over-limit text instead of cutting');
    const P=qingliProjects;await P.initialize();const project=P.makeProject('范围隔离回归'),tasks=[1,2].map(index=>({id:crypto.randomUUID(),target:'world',label:'世界任务'+index,prompt:'世界任务'+index+'的独立设定',status:'pending'}));project.tasks.push(...tasks);
    await P.openTask(tasks[0].id);await wait(120);const layer=document.querySelector('#appContent .tags[data-tag-group]').dataset.tagGroup;q('generationMinWords').value='1234';q('generationMaxWords').value='2345';options.sync('world');options.setLayer('world',layer,false);
    await P.openTask(tasks[1].id);await wait(120);check(!options.options('world').minWords&&options.enabled('world',layer),'new project task inherited previous range/layer settings');q('generationMinWords').value='3456';options.sync('world');
    await P.openTask(tasks[0].id);await wait(120);check(q('generationMinWords').value==='1234'&&!options.enabled('world',layer),'task did not restore its independent range/layers '+JSON.stringify({value:q('generationMinWords').value,options:options.options('world'),draft:P.store().taskDrafts[tasks[0].id]?.contentOptions,field:P.store().taskDrafts[tasks[0].id]?.fields.generationMinWords}));
    window.confirm=()=>true;q('pwClearGenerator').click();await wait(120);check(!q('generationMinWords').value&&options.enabled('world',layer),'clear-all did not reset generation range/layers');P.returnProject();await wait(150);
    results.push('two project tasks keep independent ranges and disabled layers; one-click clear resets only current task controls');
    openApp('stylegen');await wait(550);
    const chars=Array(46050).fill('原');for(const [start,value]of [[0,'开篇世界事实'],[26000,'中段规则唯一标记'],[45900,'最后一页世界规则']])chars.splice(start,value.length,...value);const full=chars.join('');state.worldviewSourceFullText=full;q('worldviewSourceText').value=full.slice(0,8000);q('worldExtractExtra').value='提取全部世界规则';
    state.settings.generatorCalls.stylegen={tagMin:1,tagMax:1,genMin:1,genMax:1};
    qingliV86.robustCallApi=async(prompt,config={})=>{check(prompt.includes(full.slice(0,20000)),'first request only read preview');config.onPartial?.('未完成片段：开篇世界事实');const error=new Error('接口连接提前结束');error.partialText='未完成片段：开篇世界事实';throw error};
    await extract.extract('world');const job=extract.current('world');check(job.coveredUntil===0&&job.pending?.text.includes('未完成片段'),'disconnect advanced source cursor or discarded text');
    qingliStyleWorkspace.capture();saveState();await qingliProjectStore.flush();
    results.push('46K source retains full original behind 8K preview; disconnect keeps partial result and leaves cursor at current segment');
    return {results,resume:true};
  }finally{qingliV86.robustCallApi=originalApi}
})()
