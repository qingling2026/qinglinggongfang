(async()=>{
  const P=qingliProjects,check=(v,m)=>{if(!v)throw Error(m)},api=qingliV86.robustCallApi,settings=structuredClone(state.settings),results=[];
  await qingliWaitForState();closeAnnouncement();await P.initialize();
  const raw='下面是整理结果。\n```json\n{"entries":[{"comment":"地点","keys":["书店"],"content":"第一行\n第二行与 C:\\books 路径",},],}\n```\n以上完成。';
  const parsed=P.inspectFusionReply(raw,0);check(parsed.kind==='valid'&&parsed.repaired&&parsed.value.entries[0].content.includes('\n第二行'),'raw newline/trailing comma/fence repair failed');
  const plain=JSON.stringify({entries:[{comment:'原文',content:'保留 "双引号"、\\n 和 <html> 标记。'}]});check(P.inspectFusionReply(plain,0).value.entries[0].content===JSON.parse(plain).entries[0].content,'valid source changed');
  check(P.inspectFusionReply('{"entries":[{"content":"未完',0).kind==='incomplete','real truncation not distinguished');
  check(P.inspectFusionReply('{"entries":[{"content":broken}]}',0).kind==='invalid','malformed complete JSON called incomplete');
  check(P.inspectFusionReply('{"fields":"错误结构"}',5).kind==='invalid','wrong schema accepted');
  const joined=JSON.stringify({entries:[{content:'甲'}]})+'\n'+JSON.stringify({entries:[{content:'乙'}]});check(P.inspectFusionReply(joined,0).value.entries.length===2,'multiple returned documents lose entries');
  results.push('syntax inspection distinguishes complete malformed JSON and truncation, preserves valid text, repairs literal newlines/trailing commas, merges repeated complete documents');
  const make=name=>{const p=P.makeProject(name),item={id:crypto.randomUUID(),type:'worldbook',title:'书店原文',fullContent:'世界书原文必须一直保留。',createdAt:new Date().toISOString()};state.library.push(item);p.materialIds.push(item.id);P.store().activeId=p.id;openApp('creation');return P.project(p.id)};
  const input=p=>JSON.stringify({need:p.need,name:p.name,items:p.materialIds.map(id=>{const item=state.library.find(row=>row.id===id);return {id,body:item.fullContent,type:item.type}})});
  const resultFor=pass=>JSON.stringify(pass<5?{entries:[]}:{fields:{name:'书店',first_mes:'书店的门开了。',description:'雨夜书店'}});
  try{
    let p=make('97849字历史回复恢复'),calls=0;
    const prefixLarge='{"entries":[{"comment":"历史长回复","content":"',suffixLarge='结束标记"}]}',target=97849;
    const large=prefixLarge+('长资料保持原样。\n'.repeat(target).slice(0,target-prefixLarge.length-suffixLarge.length))+suffixLarge;
    check(large.length===97849,'long-response reproduction length differs from screenshot');
    p.fusion={input:input(p),results:[],pending:{pass:0,text:large},startedAt:new Date().toISOString()};
    qingliV86.robustCallApi=async(prompt,options)=>{calls++;check(options.stream,'fusion stream missing');const pass=P.project(p.id).fusion.results.length;check(pass>0,'recoverable pending made another AI call');return resultFor(pass)};
    const recovered=await P.fuse();p=P.project(p.id);check(recovered.ok&&calls===6&&p.fusion.responseBackups[0].text===large,'large historical reply loop or original reply discarded');check(state.library.find(row=>row.id===recovered.libraryId).fullContent.includes('结束标记'),'recovered content missing in package');
    results.push('old approximately 98K response is locally recovered without repeating step 1; exact raw backup and final paragraph retained');
    p=make('格式错误停止反复续写');calls=0;
    qingliV86.robustCallApi=async prompt=>{calls++;return '{"entries":[{"content":broken}]}'};
    const broken=await P.fuse();check(!broken.ok&&calls===1&&p.fusion.pending.mode==='repair','malformed response not routed to repair');
    const failed=await P.fuse();check(!failed.ok&&calls===2&&p.fusion.pending.blocked,'repair failure not blocked');
    for(let i=0;i<12;i++)await P.fuse();check(calls===2,'repeated clicks waste requests on same malformed response');
    const confirmBefore=window.confirm;window.confirm=()=>true;try{P.restartFusionStep()}finally{window.confirm=confirmBefore}
    check(!p.fusion.pending&&p.fusion.responseBackups.length&&state.library.some(row=>row.id===p.materialIds[0]),'restart loses raw response or source material');
    results.push('complete invalid response gets at most one format repair; 12 more clicks make no requests; explicit current-step restart retains source and response backup');
    p=make('续写重新输出完整JSON');calls=0;const prefix='{"entries":[{"content":"中断';p.fusion={input:input(p),results:[],pending:{pass:0,text:prefix},startedAt:new Date().toISOString()};
    qingliV86.robustCallApi=async()=>{calls++;const pass=P.project(p.id).fusion.results.length;return pass===0?JSON.stringify({entries:[{content:'完整替代回复'}]}):resultFor(pass)};
    check((await P.fuse()).ok&&calls===7&&p.fusion.results[0].entries[0].content==='完整替代回复','restarted JSON appended to partial prefix');
    check(p.fusion.responseBackups.some(row=>row.text===prefix),'restart response did not retain interrupted prefix');
    results.push('model returning a fresh complete JSON during continuation replaces the invalid prefix safely, with original raw backup');
    return {results};
  }finally{qingliV86.robustCallApi=api;state.settings=settings;saveState()}
})()
