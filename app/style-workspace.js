(function(){
  'use strict';
  const keys=['styleWorkspaceDraft','stylePersonaDrafts','styleSourceFullText','worldviewSourceFullText','styleWorkspaceOutput','extractedWorldview','extractedCharacterProfile','extractedPlotline','extractedPayoffs','novelExtractionJobs','focusedExtractSessions','styleMultiExtract','batchCharacterSessions'];
  const q=id=>document.getElementById(id),state=()=>window.state;
  let timer,lastPersona='',restoring=false;
  function capture(){
    if(!q('styleSourceText')||state().currentApp!=='stylegen'||restoring)return;
    const draft=state().styleWorkspaceDraft||={form:{},tags:{}};
    for(const el of document.querySelectorAll('.styleWorkshop input[id],.styleWorkshop textarea[id],.styleWorkshop select[id]'))if(el.type!=='file')draft.form[el.id]=el.type==='checkbox'?el.checked:el.value;
    for(const el of document.querySelectorAll('.styleWorkshop .tags[id]'))draft.tags[el.id]=[...el.querySelectorAll('.tag.on')].map(node=>node.textContent.trim());
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(()=>{capture();window.saveState()},250)}
  function restore(){
    const draft=state().styleWorkspaceDraft;restoring=true;
    try{if(draft){for(const [id,value]of Object.entries(draft.form||{})){const el=q(id);if(el&&el.type!=='file'){if(el.type==='checkbox')el.checked=!!value;else el.value=value}}for(const [id,values]of Object.entries(draft.tags||{}))q(id)?.querySelectorAll('.tag').forEach(node=>node.classList.toggle('on',values.includes(node.textContent.trim())))}lastPersona=q('characterExtractName')?.value.trim()||'';renderBatch()}finally{restoring=false}
  }
  function changePersona(name){
    if(name===lastPersona)return;
    const s=state();s.stylePersonaDrafts||={};
    if(lastPersona)s.stylePersonaDrafts[lastPersona]={output:s.extractedCharacterProfile||'',session:structuredClone(s.focusedExtractSessions?.persona||null)};
    const previous=s.stylePersonaDrafts[name];s.extractedCharacterProfile=previous?.output||'';s.focusedExtractSessions||={};
    if(previous?.session)s.focusedExtractSessions.persona=structuredClone(previous.session);else delete s.focusedExtractSessions.persona;
    const output=q('characterExtractOutput');if(output){output.textContent=s.extractedCharacterProfile||'输入角色名字后开始提取，结果会显示在这里。';output.classList.toggle('placeholder',!s.extractedCharacterProfile)}lastPersona=name;
  }
  document.addEventListener('input',event=>{
    const el=event.target;if(!el.closest?.('.styleWorkshop'))return;
    if(el.id==='styleSourceText')state().styleSourceFullText=el.value;
    if(el.id==='worldviewSourceText')state().worldviewSourceFullText=el.value;
    if(el.id==='styleSourceText'||el.id==='worldviewSourceText')renderBatch();
    if(el.id==='characterExtractName')changePersona(el.value.trim());capture();schedule();
  });
  document.addEventListener('change',event=>{if(event.target.closest?.('.styleWorkshop')&&event.target.type!=='file'){capture();schedule()}});
  document.addEventListener('click',()=>{capture();if(state().currentApp==='stylegen')schedule()},true);
  window.addEventListener('pagehide',()=>{capture();window.saveState()});
  for(const name of ['handleStyleFileUpload','handleWorldviewFileUpload','clearStyleSourceTextOnly','clearWorldviewSourceTextOnly']){const original=window[name];if(typeof original==='function')window[name]=async function(){const result=await original.apply(this,arguments);capture();window.saveState();return result}}
  let batchBusy=false;
  const batchSource=()=>String(state().worldviewSourceFullText||q('worldviewSourceText')?.value||state().styleSourceFullText||q('styleSourceText')?.value||'').trim();
  const personKey=name=>name.normalize('NFKC').trim().toLowerCase();
  function batchKey(source){
    let hash=2166136261;
    for(let i=0;i<source.length;i++)hash=Math.imul(hash^source.charCodeAt(i),16777619);
    return source.length+'_'+(hash>>>0).toString(36);
  }
  function renderBatch(message){
    const list=q('batchCharacterList'),out=q('batchCharacterExtractOutput');
    if(!list||!out)return;
    const source=batchSource(),session=state().batchCharacterSessions?.[batchKey(source)];
    const people=session?.people||[];
    list.textContent=message||(session?people.length+' 位角色 · 已扫描 '+session.offset+'/'+source.length+' 字':'尚未扫描当前原文');
    out.textContent='';out.classList.toggle('placeholder',!people.length);
    for(const person of people){
      const row=document.createElement('details'),name=document.createElement('summary'),editor=document.createElement('textarea'),save=document.createElement('button');
      name.textContent=person.name;editor.setAttribute('aria-label',person.name+'档案');editor.value=person.content;
      editor.oninput=()=>{person.content=editor.value;schedule()};
      save.type='button';save.className='action';save.textContent='保存角色';save.onclick=()=>saveBatch(person.id);
      row.append(name,editor,save);out.append(row);
    }
  }
  async function extractBatch(fuse=false){
    if(batchBusy)return;
    const source=batchSource(),key=batchKey(source),sessions=state().batchCharacterSessions||={};
    if(!source)return window.toast('请先上传或粘贴小说原文');
    const session=sessions[key]||={offset:0,people:[]};
    if(fuse&&!session.people.length)return window.toast('请先扫描原文');
    if(!fuse&&session.offset>=source.length)return window.toast('当前原文已扫描完毕');
    batchBusy=true;renderBatch(fuse?'正在整合角色档案…':'正在扫描下一段原文…');
    try{
      const runtime=window.qingliGeneratorRuntime;
      const start=session.offset,end=Math.min(source.length,start+10000);
      const prompt=fuse
        ? '逐一融合下列角色的档案并保留事实及各自的 id，不合并不同人物。返回完整 JSON {"people":[{"id":"原ID","name":"姓名","content":"完整档案"}]}。\n'+JSON.stringify(session.people)
        : ['从本段小说原文识别主要角色和重要配角。区分本名与别称，只提取原文支持的身份、性格、经历、关系与人物弧。已有角色使用名单中原 id，content 只写本段新增事实。新角色省略 id。只返回完整 JSON {"people":[{"id":"已有ID","name":"姓名","aliases":["别名"],"content":"档案"}]}。',
          '提取重点 '+(q('batchCharacterExtractExtra')?.value||''),
          '已有名单 '+JSON.stringify(session.people.map(({id,name,aliases})=>({id,name,aliases}))),
          '本段原文\n'+source.slice(start,end)].join('\n\n');
      let finish='';const raw=await runtime.request(prompt,{writingRules:true,onResponse:meta=>{finish=meta.finishReason}});
      const rows=runtime.parse(raw).people;
      if(finish==='length'||!Array.isArray(rows)||rows.some(row=>typeof row?.name!=='string'||!row.name.trim()||typeof row.content!=='string'||!row.content.trim()))throw Error('角色档案返回不完整，请重试本轮');
      if(fuse&&(rows.length!==session.people.length||new Set(rows.map(row=>row.id)).size!==rows.length||rows.some(row=>!session.people.some(person=>person.id===row.id))))throw Error('整合结果遗漏或重复角色，已保留原档案');
      const next=structuredClone(session.people);
      for(const row of rows){
        const aliases=(Array.isArray(row.aliases)?row.aliases:[]).filter(value=>typeof value==='string'&&value.trim());
        const names=[row.name,...aliases].map(personKey);
        const matches=next.filter(person=>[person.name,...person.aliases].some(name=>names.includes(personKey(name))));
        const person=next.find(item=>item.id===row.id)||(matches.length===1?matches[0]:null);
        if(person){
          person.aliases=[...new Set([...person.aliases,...aliases,...(person.name===row.name?[]:[row.name])])];
          if(fuse)person.content=row.content;
          else if(!person.content.includes(row.content))person.content+='\n\n'+row.content;
        }else next.push({id:globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'_'+Math.random().toString(36).slice(2),name:row.name.trim(),aliases,content:row.content});
      }
      session.people=next;if(!fuse)session.offset=end;
      window.saveState();await window.qingliProjectStore.flush();renderBatch();
    }catch(error){renderBatch('本轮未完成，已保留已有档案。'+error.message)}
    finally{batchBusy=false}
  }
  async function saveBatch(personId){
    if(batchBusy)return;
    const key=batchKey(batchSource()),people=state().batchCharacterSessions?.[key]?.people.filter(person=>!personId||person.id===personId)||[];
    if(!people.length)return window.toast('没有可保存的角色档案');
    batchBusy=true;
    try{
      const storage=window.qingliLibraryPersistenceV26;
      if(!storage?.persistLibrary||!storage?.getAll)throw Error('资料库保存服务未加载');
      for(const person of people){
        const id='batch_character_'+key+'_'+person.id,library=state().library||=[];
        let item=library.find(row=>row.id===id);
        if(!item){item={id,type:'character',createdAt:new Date().toISOString()};library.unshift(item)}
        Object.assign(item,{title:person.name+'｜小说角色档案',summary:person.content.slice(0,150),fullContent:person.content,sourceApp:'文风生成器',updatedAt:new Date().toISOString()});
        await storage.persistLibrary(id);
      }
      const stored=await storage.getAll();
      if(people.some(person=>!stored.some(row=>row.id==='batch_character_'+key+'_'+person.id&&row.fullContent===person.content)))throw Error('资料库回读不一致');
      window.saveState();window.toast('已保存 '+people.length+' 份角色档案');
    }catch(error){window.toast('角色档案保存未完成。'+error.message)}
    finally{batchBusy=false}
  }
  window.extractMajorCharactersBatch=window.continueMajorCharactersBatch=()=>extractBatch();
  window.fuseMajorCharactersBatch=()=>extractBatch(true);
  window.saveMajorCharactersBatch=()=>saveBatch();
  window.clearMajorCharactersBatch=()=>{
    if(batchBusy||!confirm('清空当前小说的提取进度和未保存档案？'))return;
    const sessions=state().batchCharacterSessions;if(sessions)delete sessions[batchKey(batchSource())];
    window.saveState();renderBatch();
  };
  window.clearStyleMainResult=()=>{
    if(!confirm('清空当前文风提取结果？已保存到资料库的素材不会删除。'))return;
    const s=state();s.styleWorkspaceOutput='';s.currentOutput='';
    if(s.focusedExtractSessions)delete s.focusedExtractSessions.style;
    delete s.styleMultiExtract;
    const out=q('out');if(out){out.textContent='提取后的文风规则会显示在这里。';out.classList.add('placeholder')}
    window.saveState();
  };
  window.qingliStyleWorkspace={keys,capture,restore};
})();
