(async()=>{
  const check=(value,message)=>{if(!value)throw Error(message)},q=id=>document.getElementById(id),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),results=[];
  await qingliWaitForState();closeAnnouncement();window.confirm=()=>true;
  const oldApi=qingliV86.robustCallApi,O=qingliGenerationOptions,C=qingliStoryMapCatalog,M=qingliMapWorkspace;
  if(window.__optimizationResume){
    openApp('map');await pause(550);
    check(q('mapNeed').value.includes('挂载的冰川世界')&&q('generationMinWords').value==='100','map draft/range lost on reload '+JSON.stringify({need:q('mapNeed').value,range:q('generationMinWords').value,options:O.options('map'),draft:qingliProjects.store().independentDrafts?.map?.fields?.mapNeed}));
    check(document.querySelector('#tags_map_mapResources .tag[data-value="只在融雪期出现的蓝矿"]'),'renamed custom tag lost on reload');
    check(!document.querySelector('#tags_map_mapResources .tag[data-value="临时测试资源"]'),'deleted custom tag returned');
    check(!O.enabled('map','mapEnergy'),'disabled map layer lost on reload');
    const saved=state.library.find(item=>item.type==='map'&&item.fullContent.includes('地图验证尾标'));
    check(saved&&M.parse(saved.fullContent).data.nodes.length===3,'saved map lost structured data');
    const svg=document.querySelector('#mapPreviewCanvas svg');check(svg&&svg.querySelectorAll('[data-map-node]').length===3,'map preview did not restore');
    const origin=q('mapNeed').value;qingliV89RestoreTag('map','mapResources');await pause(50);check(q('tags_map_mapResources').children.length===100&&q('mapNeed').value===origin,'restore default tags lost map fields or wrong count '+JSON.stringify({count:q('tags_map_mapResources').children.length,need:q('mapNeed').value,origin,mutation:state.customTagMutations?.full?.map?.mapResources}));
    openApp('library');await pause(250);check([...q('libraryContent').querySelectorAll('.libraryFilters button')].some(node=>/地图/.test(node.textContent)),'missing map library category');check(qingliLibrarySearch.search({request:'查看地图“霜河秘境图”',items:state.library}).items.some(item=>item.id===saved.id),'assistant cannot search saved maps');
    results.push('map needs, ranges, disabled layers, renamed/deleted tags and diagram survive reload; map category/search work; restore defaults preserves inputs');
    return {results,bookId:saved.id,savedMarker:'地图验证尾标'};
  }
  try{
    const report=C.report();check(report.length===20&&report.every(row=>row.count===100),'catalog does not contain 8 story + 12 map layers with 100 distinct tags each');
    for(const layers of [C.story,C.map])for(const row of Object.values(layers))check(!row.tags.some(tag=>/细节补充\d|标签\d+$|选项\d+$/.test(tag)),'numbered filler tag detected');
    openApp('story');await pause(600);check(!q('storyPayoffBlock')&&!q('storyPayoffNeed'),'old payoff-only custom panel still shown');
    for(const key of C.storyKeys)check(q('tags_story_'+key)?.children.length===100&&q('tagCustom_story_'+key),'story layer missing tags/custom note '+key);
    q('tags_story_payoffTypes').querySelector('.tag').classList.add('on');q('tagCustom_story_payoffTypes').value='本作靠经营与合作兑现回报';q('tags_story_plotWave').querySelector('.tag').classList.add('on');
    const plotPrompt=buildPrompt();check(plotPrompt.includes('本作靠经营与合作')&&plotPrompt.includes('剧情节点')&&plotPrompt.includes('状态变化与余波'),'story payoff layers do not reach actual generation prompt');
    O.setLayer('story','payoffTypes',false);check(!buildPrompt().includes('本作靠经营与合作'),'disabled payoff layer leaks custom note');O.setLayer('story','payoffTypes',true);
    results.push('8 real story payoff/wave/reversal/crisis/choice/aftermath layers each expose 100 tags, per-layer notes, selection and exclusion');
    check([...document.querySelectorAll('#appGrid .appCard')].some(card=>/openApp\(['"]map/.test(card.getAttribute('onclick')||'')),'map launcher absent '+[...document.querySelectorAll('#appGrid .appCard')].map(card=>card.getAttribute('onclick')).join('|'));
    openApp('map');await pause(600);check(q('generationOptions')&&q('mapName')&&q('mapNeed')&&q('mapPreviewPanel'),'map generator standard controls absent');
    for(const key of C.mapKeys)check(q('tags_map_'+key)?.children.length===100&&q('tagCustom_map_'+key),'map layer missing '+key);
    for(let slot=0;slot<5;slot++)check(q('refType_'+slot),'missing reference slot '+slot);
    q('mapName').value='霜河秘境图';q('mapNeed').value='按挂载的冰川世界与护送剧情生成秘境地图，不引入火焰魔法';q('mapScope').value='副本 / 秘境 / 遗迹';q('generationMinWords').value='100';q('generationMaxWords').value='5000';O.sync('map');
    const key='mapResources',add=q('v89TagAdd_full_map_'+key);add.value='临时测试资源';qingliV89AddTag('map',key,add.id);await pause(60);
    check(q('mapName').value==='霜河秘境图'&&q('mapNeed').value.includes('挂载的冰川世界'),'adding custom tags erased map fields');
    q('tags_map_'+key).querySelectorAll('.on').forEach(node=>node.classList.remove('on'));let custom=[...q('tags_map_'+key).children].find(node=>node.textContent==='临时测试资源');custom.classList.add('on');
    const oldPrompt=window.prompt;window.prompt=()=> '只在融雪期出现的蓝矿';try{q('tags_map_'+key).closest('details').querySelector('[onclick^="qingliV89RenameTag"]').click()}finally{window.prompt=oldPrompt}
    await pause(50);check(q('tags_map_'+key).querySelector('.tag[data-value="只在融雪期出现的蓝矿"]'),'tag edit button failed');
    q('tags_map_'+key).querySelectorAll('.on').forEach(node=>node.classList.remove('on'));q('tags_map_'+key).querySelector('[data-value="常年淡水源"]').classList.add('on');qingliV89DeleteTag('map',key,'#tags_map_'+key);await pause(50);check(!q('tags_map_'+key).querySelector('[data-value="常年淡水源"]')&&q('mapName').value==='霜河秘境图','deleting a default tag failed or erased map inputs');
    O.setLayer('map','mapEnergy',false);
    const world={id:crypto.randomUUID(),type:'worldbook',title:'冰川世界资料',fullContent:'唯一能量来自冰脉，禁止新增火焰魔法体系。冰川设定全文末尾_世界锚点'},plot={id:crypto.randomUUID(),type:'story',title:'护送剧情',fullContent:'队伍必须在日落前从入口经补给站到古桥撤离。护送剧情末尾_剧情锚点'};state.library.push(world,plot);currentRefs=[world,plot,null,null,null];renderRefViews();
    Object.assign(state.settings,{apiBase:'https://map.invalid/v1',apiKey:'test',model:'test'});state.settings.generatorCalls||={};state.settings.generatorCalls.map={tagMin:2,tagMax:3,genMin:2,genMax:2};
    let tagCalls=0,allOptions=0;qingliV86.robustCallApi=async(prompt,config={})=>{tagCalls++;if(config.requestBudget)config.requestBudget.used++;check(prompt.includes('世界锚点')&&prompt.includes('剧情锚点'),'tag matcher lost mounted world or plot');const payload=JSON.parse(prompt.split('【每层候选标签】\n')[1]);const tags={},customs={};for(const [id,row]of Object.entries(payload)){check(!id.includes('mapEnergy'),'disabled map energy sent to tag matcher');if(id!=='tags_map_mapResources')check(row.options.length===100,'AI candidate shortlist omits part of default 100');allOptions+=row.options.length;tags[id]=[row.options.at(-1)];customs[id]='这层内容依据冰脉体系与护送队伍的撤离目标设计，保持空间路线可行。'}return JSON.stringify({tags,customs})};
    await autoPickTags('map');check(tagCalls>=2&&tagCalls<=3&&allOptions>=1000,'map tag matcher ignores configured budget or misses layers');
    check(q('mapNeed').value.includes('挂载的冰川世界'),'tag matching overwrote map need');
    const mapData={schema:'qingli.map/v1',title:'霜河秘境图',nodes:[{id:'entry',label:'入口',x:12,y:78,kind:'landmark',summary:'队伍进入秘境的登记点'},{id:'supply',label:'补给站',x:45,y:45,kind:'resource',summary:'融雪淡水与干粮补给'},{id:'bridge',label:'古桥出口',x:82,y:18,kind:'site',summary:'日落前可撤离，地图验证尾标'}],edges:[{from:'entry',to:'supply',label:'沿冰河步行两小时'},{from:'supply',to:'bridge',label:'山路一小时',danger:true}],regions:[{label:'冰河谷',x:5,y:5,width:90,height:90,color:'#dcebf4'}],legend:['冰脉能量，不存在火焰魔法']};
    const raw='资料名称：霜河秘境图\n\n一、秘境与护送路线\n按照冰川世界的既定规则，队伍从入口经过补给站到古桥退出。水源与物资各有用途，能量体系不新增。地图验证尾标。\n\n[MAP_DATA]\n'+JSON.stringify(mapData)+'\n[/MAP_DATA]';let genCalls=0;
    qingliV86.robustCallApi=async(prompt,config={})=>{genCalls++;check(prompt.includes('世界锚点')&&prompt.includes('剧情锚点')&&prompt.includes('地图展示数据'),'map actual generation lost context or map format');config.onResponse?.({finishReason:'stop'});return genCalls===1?raw.slice(0,150)+'[[QL_MORE]]':raw.slice(150)+'[[QL_DONE]]'};
    await qingliGeneratorRuntime.generate('map');await pause(200);check(genCalls===2&&state.currentOutput===raw,'map lost one configured generation part');
    check(document.querySelector('#mapPreviewCanvas svg')?.querySelectorAll('[data-map-node]').length===3&&document.querySelector('#mapPreviewCanvas svg').querySelectorAll('line').length===2,'map nodes/routes not rendered '+q('mapPreviewStatus')?.textContent);check(!q('out').textContent.includes('[MAP_DATA]'),'technical map data cluttered narrative view');
    const edited=structuredClone(mapData);edited.nodes[1].label='<img src=x onerror=alert(1)>';q('mapDataEditor').value=JSON.stringify(edited);await M.apply();check(!document.querySelector('#mapPreviewCanvas img')&&q('mapPreviewCanvas').textContent.includes('<img'),'map label interpreted as executable markup');
    q('mapDataEditor').value=JSON.stringify({...edited,edges:[{from:'entry',to:'missing'}]});await M.apply();check(q('mapPreviewStatus').textContent.includes('不存在')&&M.parse(state.currentOutput).data.nodes.length===3,'invalid map edit replaced valid diagram');
    q('mapDataEditor').value=JSON.stringify(mapData);await M.apply();
    const oldSave=window.qingliSaveBlob;let svgText='';window.qingliSaveBlob=async(name,mime,blob)=>{check(name.endsWith('.svg')&&mime==='image/svg+xml','map SVG download parameters wrong');svgText=await blob.text()};try{await M.download()}finally{window.qingliSaveBlob=oldSave}check(svgText.includes('<svg')&&svgText.includes('古桥出口')&&!/<script|foreignObject|onerror=/.test(svgText),'SVG export missing map or includes active content');
    await saveCurrentToLibrary();const saved=state.library.find(item=>item.type==='map'&&item.fullContent.includes('地图验证尾标'));check(saved&&M.parse(saved.fullContent).data.nodes.length===3,'map not saved into its library category');
    const p=qingliProjects.makeProject('地图项目回归');p.tasks.push({id:crypto.randomUUID(),target:'map',label:'地图布局',prompt:'按冰川世界安排任务地点',status:'pending'});await qingliProjects.openTask(p.tasks[0].id);check(q('mapNeed').value.includes('安排任务地点'),'project map task failed to prefill');qingliProjects.returnProject();await pause(100);openApp('map');await pause(150);
    saveState();await qingliLibraryPersistenceV26.persistLibrary();await qingliProjectStore.flush();
    results.push('12 map layers cover resources, structure, scenery, ecology, faction status, rules, energy, routes and dungeon events with 100 editable tags each');
    results.push('map honors references and configured AI call budgets, preserves both generation parts, previews nodes/routes, rejects invalid edits and safely downloads SVG');
    results.push('add/rename/delete/restore tag controls preserve map inputs; map saves to library and opens as a creation-project task');
    return {results,resume:true};
  }finally{qingliV86.robustCallApi=oldApi}
})()
