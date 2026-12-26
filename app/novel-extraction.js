(function(){
  'use strict';
  const q=id=>document.getElementById(id),text=value=>String(value??'').trim(),state=()=>window.state;
  const CHUNK=20000;
  const kinds={
    style:{name:'文风',field:'styleWorkspaceOutput',out:'out',status:'styleExtractionStatus',type:'style',need:'styleExtra',rule:'提取叙述基调、句式节奏、叙述距离、对白、心理与动作、场景氛围、转场、修辞规律和禁用套路。总结可执行的写作规则，不整理角色卡或续写。'},
    world:{name:'世界观',field:'extractedWorldview',out:'worldviewExtractOutput',status:'worldExtractionStatus',type:'worldbook',need:'worldExtractExtra',rule:'只提取时代地理、社会制度、势力、世界规则、能力机制及限制、资源、种族、地点、术语、历史暗线和禁忌。角色事件只作为世界事实的证据，不输出独立人设卡。'},
    persona:{name:'角色人设',field:'extractedCharacterProfile',out:'characterExtractOutput',status:'personaExtractionStatus',type:'character',need:'characterExtractExtra',rule:'仅提取指定人物的身份、外貌、性格、欲望、弱点、能力限制、关系、经历、说话方式和人物弧线。区分别名与同名人物，不编造原文没有的设定。'},
    plot:{name:'剧情线',field:'extractedPlotline',out:'plotlineExtractOutput',status:'plotlineExtractStatus',type:'story',need:'plotlineExtractExtra',rule:'提取主支线因果、人物目标与选择、事件时间线、关系变化、转折、冲突升级、暗线、伏笔铺垫与回收、未解决的问题。不要续写。'},
    payoff:{name:'爽点与情绪安排',field:'extractedPayoffs',out:'payoffExtractOutput',status:'payoffExtractionStatus',type:'story',need:'payoffExtractExtra',rule:'分析牵动读者情绪的真实剧情安排：期待/压抑如何建立，人物采取什么行动、承担什么代价，铺垫与信息差如何运作，在哪个事件兑现认可/成长/关系/反转/解谜/释放，情绪如何变化，结果带来什么余波和新问题。逐项关联人物、事件和原文区段，区分已兑现与待兑现；跨段铺垫未读到回报时不得编造。不把所有事件都套成打脸或升级模板。最后提炼可以迁移的叙事方法，不照抄原文。'}
  };
  let active=null;
  const hash=value=>{let h=2166136261;for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619);return value.length+'_'+(h>>>0).toString(36)};
  function source(kind){
    const s=state(),full=kind==='style'?'styleSourceFullText':'worldviewSourceFullText',field=kind==='style'?'styleSourceText':'worldviewSourceText';
    return text(s[full])||text(q(field)?.value)||text(s.styleSourceFullText)||text(q('styleSourceText')?.value)||text(s.worldviewSourceFullText)||text(q('worldviewSourceText')?.value);
  }
  function identity(kind){const cfg=kinds[kind];return kind+':'+hash(source(kind))+(kind==='persona'?':'+hash(q('characterExtractName')?.value||''):'')+':'+hash(q(cfg.need)?.value||'')}
  function current(kind,create=false){
    const key=identity(kind),jobs=state().novelExtractionJobs||={};
    if(!jobs[key]&&create)jobs[key]={key,kind,sourceHash:hash(source(kind)),total:source(kind).length,coveredUntil:0,rounds:[],pending:null,output:'',calls:0,priorOutput:state()[kinds[kind].field]||'',name:q('styleGenName')?.value||'小说提取',createdAt:new Date().toISOString()};
    return jobs[key];
  }
  function publish(job){(state().novelExtractionJobs||={})[job.key]=job;job.updatedAt=new Date().toISOString()}
  async function checkpoint(job){publish(job);window.saveState();await window.qingliProjectStore.flush()}
  function combined(job,partial=''){
    const pieces=job.rounds.map(round=>'【原文 '+(round.start+1)+'–'+round.end+' 字】\n'+round.output);
    if(partial)pieces.push('【原文 '+(job.pending.start+1)+'–'+job.pending.end+' 字 · 本段尚未完成】\n'+partial);
    return pieces.join('\n\n');
  }
  function visible(job){return state().currentApp==='stylegen'&&identity(job.kind)===job.key}
  function display(job,value){
    publish(job);state()[kinds[job.kind].field]=value;if(job.kind==='style')state().currentOutput=value;
    if(!visible(job))return;
    const out=q(kinds[job.kind].out);if(out){out.textContent=value||'尚无提取结果。';out.classList.toggle('placeholder',!value)}
  }
  function status(job,message){
    if(!visible(job))return;
    const cfg=kinds[job.kind],node=q(cfg.status);if(node)node.textContent=message||'已读取 '+job.coveredUntil.toLocaleString()+' / '+job.total.toLocaleString()+' 字（'+Math.round(job.coveredUntil/Math.max(1,job.total)*100)+'%） · '+job.rounds.length+' 段 · 已调用 '+job.calls+' 次'+(job.pending?' · 本段未完成，可继续':job.coveredUntil<job.total?' · 可继续读取后文':' · 全文读取完成');
  }
  function prompt(kind,job,src,start,end){
    const cfg=kinds[kind],need=q(cfg.need)?.value||'',person=kind==='persona'?q('characterExtractName')?.value||'':'';
    return ['你是小说原文分段提取助手。'+cfg.rule,
      '【本次提取对象】'+cfg.name+(person?'；指定人物：'+person:''),
      '【用户重点】\n'+need,
      kind==='style'?'【文风维度】\n'+(window.styleSelectedAxesText?.()||''):'',
      '【读取进度】原文共 '+src.length+' 字，本轮严格读取第 '+(start+1)+'–'+end+' 字。后续区段会由程序继续读取，不把本段称为全文。',
      '【已提取事实，用于跨段衔接与纠错】\n'+(job.output||'暂无'),
      '【前段结尾，仅用于衔接】\n'+(start?src.slice(Math.max(0,start-600),start):'这是第一段'),
      '【本轮原文开始】\n'+src.slice(start,end)+'\n【本轮原文结束】',
      '【输出要求】只输出本段发现的新增事实、修正和分析；标明关键事件或短证据及其原文区段。区分明示、推断与未确认，不复制长篇原文。先前事实只做衔接，不反复重写全部。没有相关证据时明确说明；不杜撰未读取的后文。'
    ].filter(Boolean).join('\n\n');
  }
  async function extract(kind='style',one=false){
    if(!kinds[kind])return;
    if(active||window.qingliGeneratorRuntime.busy)return window.toast('已有生成或提取任务正在执行');
    const src=source(kind);if(!src)return window.toast('请先上传或粘贴小说原文');
    if(kind==='persona'&&!text(q('characterExtractName')?.value))return window.toast('请先填写要提取的人物姓名');
    const job=current(kind,true);if(job.coveredUntil>=src.length&&!job.pending){status(job);return window.toast('全文已读取完，可融合整理或先清空本区结果重新提取')}
    active={key:job.key,pause:false};let processed=0;
    try{
      while(job.coveredUntil<src.length){
        const start=job.coveredUntil,end=Math.min(src.length,start+CHUNK),sessionKey='extract:'+job.key+':'+start;
        if(!job.pending)job.pending={start,end,prompt:prompt(kind,job,src,start,end),sessionKey,text:''};
        const pending=job.pending;
        status(job,'正在读取 '+(start+1)+'–'+end+' / '+src.length+' 字；全文会按顺序读取，可在当前段结束后暂停。');
        let result;
        try{
          result=await window.qingliGeneratorRuntime.run('stylegen',pending.prompt,{minCalls:1,extraction:true,sessionKey,resume:!!state().generatorSessions?.[sessionKey]?.parts?.length,
            onProgress:message=>status(job,'读取 '+(start+1)+'–'+end+' / '+src.length+' 字 · '+message),
            onPartial:value=>{pending.text=value;display(job,combined(job,value))}});
        }catch(error){const session=state().generatorSessions?.[sessionKey];job.calls+=(session?.calls||0)-(pending.accountedCalls||0);pending.accountedCalls=session?.calls||0;pending.text=session?.parts?.join('')||pending.text;display(job,combined(job,pending.text));throw error}
        job.calls+=result.calls;pending.text=result.text;
        if(!result.complete){display(job,combined(job,result.text));await checkpoint(job);status(job,'本段输出尚未完成，已保留正文；点击继续提取续接本段，不会跳过未读区段。');return result}
        job.rounds.push({start,end,output:result.text});job.coveredUntil=end;job.pending=null;job.output=combined(job);display(job,job.output);await checkpoint(job);status(job);processed++;
        if(active.pause||one&&processed>=1)break;
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      status(job);if(visible(job))window.toast(job.coveredUntil===job.total?'全文提取完成，可融合整理':'已暂停，继续提取会从原位置接着读取');
      return {complete:job.coveredUntil===job.total,text:job.output,coveredUntil:job.coveredUntil};
    }catch(error){await checkpoint(job);status(job,'提取未完成：'+error.message+'。已保留结果和准确进度，可继续提取。');window.toast('提取未完成：'+error.message);return {complete:false,error:error.message}}
    finally{active=null}
  }
  async function fuse(kind='style'){
    if(active||window.qingliGeneratorRuntime.busy)return window.toast('请等待当前任务结束');
    const job=current(kind),cfg=kinds[kind],before=state()[cfg.field]||'';
    if(!job?.rounds.length)return window.toast('请先提取至少一段原文');
    if(job.pending)return window.toast('当前段尚未完成，请先继续提取，避免融合遗漏半段内容');
    active={key:job.key,pause:false};
    try{
      const prompt=['你是小说资料编辑。将以下全部分段提取结果融合为一份可复用的'+cfg.name+'资料。',cfg.rule,window.qingliGenerationOptions.constraint('stylegen'),
        '合并重复事实，保留重要细节、因果与证据。冲突要标明待确认，不编造。移除过程性的第几轮补充标记。只输出资料正文，不附整理说明。',
        '【读取范围】已读取原文 '+job.coveredUntil+'/'+job.total+' 字。'+(job.coveredUntil<job.total?'尚未覆盖全文，不得宣称全部提取完成。':'所有区段均已读取。'),
        '【待融合完整结果】\n'+combined(job)].join('\n\n');
      const sessionKey='extract-fuse:'+job.key+':'+hash(combined(job));
      const result=await window.qingliGeneratorRuntime.run('stylegen',prompt,{minCalls:1,extraction:true,sessionKey,resume:!!state().generatorSessions?.[sessionKey]?.parts?.length,onProgress:message=>status(job,'融合整理 · '+message)});
      job.calls+=result.calls;
      if(!result.complete){job.fusionPartial=result.text;await checkpoint(job);status(job,'融合输出未完成，已保留原提取结果；再次点击融合整理可续接。');return result}
      (job.fusions||=[]).push({text:result.text,coveredUntil:job.coveredUntil,createdAt:new Date().toISOString()});job.output=result.text;job.fusedAt=new Date().toISOString();display(job,result.text);await checkpoint(job);status(job);return result;
    }catch(error){display(job,before);status(job,'融合失败，原提取结果保留：'+error.message);window.toast(error.message)}finally{active=null}
  }
  async function save(kind){
    if(active)return window.toast('请等当前提取结束或暂停后保存');
    const job=current(kind),cfg=kinds[kind],body=state()[cfg.field]||'';if(!body)return window.toast('没有可保存的结果');
    const id=job?.libraryId||'extraction_'+(job?.key||kind+Date.now()),title=(kind==='persona'?q('characterExtractName')?.value:q('styleGenName')?.value)||'小说提取';
    let item=state().library.find(row=>row.id===id);if(!item){item={id,createdAt:new Date().toISOString()};state().library.unshift(item)}
    Object.assign(item,{type:cfg.type,title:title+'｜'+cfg.name,summary:body.slice(0,180),fullContent:body,sourceApp:'文风提取器',updatedAt:new Date().toISOString(),meta:{extractKind:kind,coveredUntil:job?.coveredUntil,total:job?.total,complete:!!job&&job.coveredUntil===job.total&&!job.pending}});
    try{await window.qingliLibraryPersistenceV26.persistLibrary(id);const stored=await window.qingliLibraryPersistenceV26.getAll();if(!stored.some(row=>row.id===id&&row.fullContent===body))throw Error('保存回读不一致');if(job){job.libraryId=id;await checkpoint(job)}window.toast('已保存到资料库：'+item.title);return item}catch(error){window.toast('保存失败：'+error.message)}
  }
  function clear(kind){
    if(active||window.qingliGeneratorRuntime.busy)return window.toast('请等待当前任务结束再清空');
    if(!confirm('只清空本区提取结果与进度？原文、其他区块和已保存资料都会保留。'))return;
    const job=current(kind);if(job){delete state().novelExtractionJobs[job.key];for(const key of Object.keys(state().generatorSessions||{}))if(key.startsWith('extract:'+job.key+':')||key.startsWith('extract-fuse:'+job.key+':'))delete state().generatorSessions[key]}
    state()[kinds[kind].field]='';if(kind==='style'){state().currentOutput='';delete state().generatorSessions?.stylegen;delete state().styleMultiExtract}
    delete state().focusedExtractSessions?.[kind];const out=q(kinds[kind].out);if(out){out.className='output placeholder';out.textContent='提取结果会显示在这里。'}
    if(q(kinds[kind].status))q(kinds[kind].status).textContent='尚未开始';window.saveState();
  }
  function render(){
    if(state().currentApp!=='stylegen'||!q('styleExtractBlock'))return;
    const workshop=document.querySelector('.styleWorkshop');
    if(!q('payoffExtractBlock')){
      const block=document.createElement('section');block.id='payoffExtractBlock';block.className='card styleFunctionBlock';
      block.innerHTML='<header class="styleBlockHead"><span>06</span><div><h3>爽点与情绪安排提取</h3><p>分析铺垫、期待、兑现、反转和余波如何牵动读者。</p></div></header><label>提取重点 / 偏好<textarea id="payoffExtractExtra" placeholder="例如：分析成长回报与关系推进如何交错，哪些悬念让读者期待下一章。"></textarea></label><div class="btns stylePrimaryActions"><button class="action pink" data-extract-payoff>提取全文爽点</button><button class="action" data-continue-payoff>继续提取</button><button class="action green" data-fuse-payoff>融合整理</button></div><div id="payoffExtractionStatus" class="styleImportNote">尚未开始</div><h4 class="styleResultLabel">爽点提取结果</h4><div id="payoffExtractOutput" class="output placeholder"></div><div class="btns styleResultActions"><button class="action green" data-save-payoff>保存到资料库</button><button class="action soft" data-copy-payoff>复制结果</button><button class="action danger" data-clear-payoff>清空结果</button></div>';
      workshop.append(block);for(const [key,handler]of [['extract',()=>extract('payoff')],['continue',()=>extract('payoff')],['fuse',()=>fuse('payoff')],['save',()=>save('payoff')],['clear',()=>clear('payoff')],['copy',()=>navigator.clipboard.writeText(state().extractedPayoffs||'')]])block.querySelector('[data-'+key+'-payoff]').onclick=handler;
      block.querySelector('textarea').value=state().styleWorkspaceDraft?.form?.payoffExtractExtra||'';
      const output=q('payoffExtractOutput');output.textContent=state().extractedPayoffs||'提取后会按剧情节点显示情绪铺垫、兑现与后果。';output.classList.toggle('placeholder',!state().extractedPayoffs);
      const link=document.createElement('a');link.href='#payoffExtractBlock';link.textContent='爽点安排';document.querySelector('.styleSectionLinks').append(link);
    }
    if(!q('worldExtractExtra')){const label=document.createElement('label');label.textContent='世界观提取重点';const input=document.createElement('textarea');input.id='worldExtractExtra';input.placeholder='例如：重点提取势力制度、能力限制和后半本出现的新地点。';input.value=state().styleWorkspaceDraft?.form?.worldExtractExtra||'';label.append(input);q('worldExtractBlock').querySelector('.stylePrimaryActions').before(label)}
    for(const [kind,cfg]of Object.entries(kinds)){
      const out=q(cfg.out);if(!out)continue;
      if(!q(cfg.status)){const note=document.createElement('div');note.id=cfg.status;note.className='styleImportNote';out.before(note)}
      if(!out.parentElement.querySelector('[data-pause-extract="'+kind+'"]')){const button=document.createElement('button');button.type='button';button.className='action soft extractionPause';button.dataset.pauseExtract=kind;button.textContent='本段结束后暂停';button.onclick=()=>{if(active)active.pause=true};q(cfg.status).after(button)}
      const job=current(kind);if(job)status(job);else q(cfg.status).textContent='按原文顺序读取全部区段，每段 '+CHUNK.toLocaleString()+' 字；不会只使用输入框预览。';
    }
    for(const [id,key]of [['styleSourceText','styleSourceFullText'],['worldviewSourceText','worldviewSourceFullText']]){
      const field=q(id),full=text(state()[key]);if(!field||!full)continue;
      if(!q(id+'Coverage')){const note=document.createElement('p');note.id=id+'Coverage';note.className='styleImportNote';field.after(note)}
      q(id+'Coverage').textContent='已保存完整原文 '+full.length.toLocaleString()+' 字。'+(full.length>field.value.length?'输入框仅为显示预览；提取读取完整原文。手动改写输入框会替换原文。':'提取会按顺序读取全文。');
    }
  }
  for(const [name,kind]of [['extractWorldviewFromNovel','world'],['extractCharacterProfileFromNovel','persona'],['extractPlotlineFromNovel','plot'],['generateStyleCurrent','style'],['startStyleMultiExtract','style']])window[name]=()=>extract(kind);
  window.focusedContinueExtract=kind=>extract(kind||'style');window.qingliFuseExtraction=fuse;
  window.inlineContinueExtract=window.focusedContinueExtract;window.finalizeStyleMultiExtract=window.inlineFinalizeExtract=()=>fuse('style');window.inlineResetExtract=()=>clear('style');
  for(const [name,kind]of [['saveExtractedWorldviewToLibrary','world'],['saveExtractedCharacterProfileToLibrary','persona'],['saveExtractedPlotlineToLibrary','plot'],['saveGeneratedStyleToLibrary','style']])window[name]=()=>save(kind);
  for(const [name,kind]of [['clearWorldviewExtractor','world'],['clearCharacterProfileExtractor','persona'],['clearExtractedPlotline','plot'],['clearStyleMainResult','style']])window[name]=()=>clear(kind);
  const open=window.openApp;window.openApp=function(app){const result=open.apply(this,arguments);if(state().currentApp===app){window.qingliGenerationOptions.render(app);if(app==='stylegen')render();requestAnimationFrame(()=>window.qingliMeasureViewportShell?.())}return result};
  const roleSlots=window.renderRoleSlots;window.renderRoleSlots=function(){const result=roleSlots.apply(this,arguments);if(!q('generationOptions'))window.qingliGenerationOptions.render('ensemble');else window.qingliGenerationOptions.refreshLayers('ensemble');return result};
  window.qingliNovelExtraction={extract,fuse,save,clear,render,source,current,hash,kinds,chunkSize:CHUNK,get busy(){return !!active},pause(){if(active)active.pause=true}};
})();
