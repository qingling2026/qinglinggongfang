(function(){
  'use strict';
  const clone=v=>structuredClone(v),text=v=>String(v??''),esc=v=>text(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const library=()=>window.state.library||=[],now=()=>new Date().toISOString(),uid=()=>crypto.randomUUID();
  const parse=item=>{try{return JSON.parse(item.fullContent)}catch{return null}};
  const isBook=value=>value&&typeof value==='object'&&!Array.isArray(value)&&value.entries&&typeof value.entries==='object';
  let session=null,migrating=null;
  function resolveId(id){return window.state.workshopProjects?.cardMaterialAliases?.[id]||id}
  async function persist(item){
    const changed=[];
    try{
      for(const pack of library().filter(row=>row.type==='projectpack')){
        const payload=parse(pack);if(!payload?.imported||!Object.values(payload.materialGroups||{}).includes(item.id))continue;
        changed.push([pack,pack.fullContent,pack.updatedAt]);pack.fullContent=JSON.stringify(window.qingliCardData.packageData(pack),null,2);pack.updatedAt=now();
      }
      window.saveState();await window.qingliLibraryPersistenceV26.persistLibrary(item.id);
      const saved=await window.qingliLibraryPersistenceV26.getAll();
      if(!saved.some(row=>row.id===item.id&&row.fullContent===item.fullContent))throw Error('资料保存回读不一致');
      await window.qingliProjectStore.flush();
    }catch(error){for(const [pack,body,date]of changed){pack.fullContent=body;pack.updatedAt=date}throw error}
  }
  // Originals stay archived inside the grouped document, so regrouping never discards edits.
  function remap(value,aliases,seen=new WeakSet()){
    if(!value||typeof value!=='object'||seen.has(value))return;seen.add(value);
    if(aliases[value.id]&&('fullContent'in value||'mode'in value)){const target=library().find(row=>row.id===aliases[value.id]);if(target)Object.assign(value,{title:target.title,type:target.type,fullContent:target.fullContent,summary:target.summary||''})}
    for(const key of Object.keys(value)){
      if(['library','groupedSourceMaterials','sourceOriginalFile','cardMaterialAliases'].includes(key))continue;
      if(typeof value[key]==='string'&&aliases[value[key]])value[key]=aliases[value[key]];
      else remap(value[key],aliases,seen);
    }
    if(Array.isArray(value)&&value.every(row=>typeof row==='string'))value.splice(0,value.length,...new Set(value));
  }
  async function migrate(){
    if(migrating)return migrating;
    migrating=(async()=>{
      const state=window.state,store=state.workshopProjects||={version:1,activeId:'',projects:[],handoff:null,migrated:false,drafts:{}},aliases=store.cardMaterialAliases||{},remove=new Set();let changed=false;
      for(const p of store.projects||[]){
        if(p.cardMaterialVersion===2)continue;
        const pack=library().find(row=>row.id===p.packageId),payload=pack&&parse(pack);if(!payload?.imported||!payload.card?.data)continue;
        const old=library().filter(row=>row.sourceCardId===p.id&&!row.rawTranscript&&row.type!=='memory'&&p.materialIds.includes(row.id));
        if(!old.length)continue;
        // A malformed hand-edited regex remains untouched for manual repair.
        const c=window.qingliCardData.card(payload.card),d=c.data,entries=old.filter(row=>row.worldbookEntry).sort((a,b)=>(a.entryIndex??1e9)-(b.entryIndex??1e9));
        if(d.character_book){d.character_book={...d.character_book,entries:entries.map(row=>({...clone(row.worldbookEntry),content:text(row.fullContent)}))};
          for(const e of Object.values(payload.card.data.character_book?.entries||{}))if(e.extensions?.qingli_memory_library_id&&!d.character_book.entries.some(row=>row.extensions?.qingli_memory_library_id===e.extensions.qingli_memory_library_id))d.character_book.entries.push(clone(e));}
        const character=old.find(row=>row.cardFields);
        if(character){const fields=character.cardFields,expected=[['角色描述',fields.description],['性格',fields.personality],['场景',fields.scenario],['示例对话',fields.mes_example]].filter(([,body])=>text(body).trim()).map(([label,body])=>'## '+label+'\n'+body).join('\n\n');if(character.fullContent!==expected)d.description=text(character.fullContent)}
        const greetings=old.filter(row=>row.type==='greeting').sort((a,b)=>(a.greetingIndex||0)-(b.greetingIndex||0));
        d.first_mes=text(greetings.find(row=>!row.greetingIndex)?.fullContent);d.alternate_greetings=greetings.filter(row=>row.greetingIndex>0).map(row=>text(row.fullContent));
        const scripts=old.filter(row=>row.type==='regex').sort((a,b)=>(a.regexIndex||0)-(b.regexIndex||0));let invalid=false;
        try{d.extensions.regex_scripts=scripts.flatMap(row=>{const parsed=JSON.parse(row.fullContent);if(!parsed||typeof parsed!=='object')throw Error('正则格式错误');return Array.isArray(parsed)?parsed:[parsed]})}catch{invalid=true}
        if(invalid)continue;
        const rows=window.qingliCardData.parts(c).map(row=>({id:'card-group-'+p.id+'-'+row.category,type:row.category,title:p.name+'-'+({worldbook:'世界书',greeting:'开场白',regex:'正则'}[row.category])+'-'+row.name,fullContent:row.content,projectOriginalTitle:row.name,projectId:p.id,sourceCardId:p.id,sourceApp:'酒馆角色卡导入',groupedCardMaterial:true,cardFields:row.cardFields,createdAt:now(),updatedAt:now()}));
        const book=rows[0];book.groupedSourceMaterials=clone(old);
        for(const row of rows)if(!library().some(item=>item.id===row.id))library().push(row);
        const groups=Object.fromEntries(rows.map(row=>[row.type,row.id]));
        for(const row of old){aliases[row.id]=groups[row.type==='greeting'?'greeting':row.type==='regex'?'regex':'worldbook'];remove.add(row.id)}
        p.materialIds=[...new Set([...p.materialIds.map(id=>aliases[id]||id),...rows.map(row=>row.id)])];
        for(const row of old)if(p.materialKinds)delete p.materialKinds[row.id];
        p.cardMaterialVersion=2;payload.card=c;payload.materialGroups=groups;payload.materialIds=[...p.materialIds];pack.fullContent=JSON.stringify(payload,null,2);pack.updatedAt=now();changed=true;
      }
      // Earlier console imports also emitted one library file per worldbook entry.
      for(const book of library().filter(row=>row.stSource?.kind==='worldbook')){
        const children=library().filter(row=>row.sourceBookId===book.id&&row.stSource?.kind==='worldbook-entry'),data=parse(book);if(!children.length||!isBook(data))continue;
        book.groupedSourceMaterials=[...(book.groupedSourceMaterials||[]),...clone(children)];
        for(const child of children){const key=child.stSource.entryKey;if(data.entries[key])data.entries[key]={...clone(child.worldbookEntry||data.entries[key]),content:text(child.fullContent)};else if(Array.isArray(data.entries))data.entries.push({...clone(child.worldbookEntry),content:text(child.fullContent)});else data.entries[key]={...clone(child.worldbookEntry),content:text(child.fullContent)};aliases[child.id]=book.id;remove.add(child.id)}
        book.fullContent=JSON.stringify(data,null,2);book.updatedAt=now();changed=true;
      }
      if(changed){store.cardMaterialAliases=aliases;remap(state,aliases);try{if(typeof currentRefs!=='undefined')remap(currentRefs,aliases)}catch{}
        // Persist and verify the combined copy before retiring any individual records.
        window.saveState();await window.qingliLibraryPersistenceV26.persistLibrary();await window.qingliProjectStore.flush();
        const saved=await window.qingliLibraryPersistenceV26.getAll();
        for(const target of new Set([...remove].map(id=>aliases[id])))if(!saved.some(row=>row.id===target&&row.fullContent===library().find(item=>item.id===target)?.fullContent))throw Error('合并资料回读失败，原条目仍保留');
      }
      // Finish interrupted cleanup too. Aliases retain old chat links and mounts.
      for(const [oldId,target]of Object.entries(aliases))if(library().some(row=>row.id===target)&&library().some(row=>row.id===oldId))remove.add(oldId);
      if(remove.size){window.state.library=library().filter(row=>!remove.has(row.id));for(const id of remove)await window.qingliLibraryPersistenceV26.deleteOne(id);window.saveState();await window.qingliProjectStore.flush()}
      return window.state;
    })();
    try{return await migrating}finally{migrating=null}
  }
  function entryRows(){return Object.entries(session.draft.entries||{})}
  const entryTitle=(raw,key)=>text(raw.comment||raw.name||'条目 '+key);
  function close(){if(session?.dirty&&!confirm('还有未保存的修改，确定关闭？'))return;document.getElementById('cardLibraryEditor')?.remove();session=null}
  function entryList(){
    const host=document.getElementById('bookEntries');if(!host)return;const query=text(document.getElementById('bookSearch')?.value).trim().toLowerCase();
    host.innerHTML=entryRows().filter(([key,row])=>(entryTitle(row,key)+'\n'+text(row.content)).toLowerCase().includes(query)).map(([key,row])=>`<button type="button" data-action="select" data-entry="${esc(key)}" class="${key===session.key?'active':''}"><b>${esc(entryTitle(row,key))}</b><small>${row.disable===true||row.enabled===false?'已停用':'启用'} · ${text(row.content).length} 字</small></button>`).join('')||'<p class="pwEmpty">没有符合条件的条目</p>';
  }
  function entryEditor(){
    const host=document.getElementById('bookEntryEditor'),row=session.draft.entries[session.key];if(!host)return;
    session.rawDirty=false;
    if(!row){host.innerHTML='<p class="pwEmpty">选择左侧条目，或新增一个条目。</p>';return}
    host.innerHTML=`<label>条目名称<input id="bookEntryName" value="${esc(entryTitle(row,session.key))}"></label><label>正文<textarea id="bookEntryContent" class="bookEntryContent">${esc(row.content)}</textarea></label><div class="bookEntryOptions"><label>触发关键词（逗号分隔）<input id="bookEntryKeys" value="${esc((row.keys||row.key||[]).join('，'))}"></label><label class="bookCheck"><input type="checkbox" id="bookEntryEnabled" ${row.disable!==true&&row.enabled!==false?'checked':''}>启用条目</label><label class="bookCheck"><input type="checkbox" id="bookEntryConstant" ${row.constant?'checked':''}>常驻条目</label></div><details><summary>其他触发设置（高级）</summary><p class="pwHint">保留原始字段。需要调整深度、概率或其他设置时，可编辑这里的完整条目。</p><textarea id="bookEntryRaw" spellcheck="false">${esc(JSON.stringify(row,null,2))}</textarea><button type="button" class="pwButton" data-action="applyRaw">应用条目设置</button></details><section class="bookCopy"><b>将这个条目单独另存</b><p class="pwHint">另存为独立资料，当前世界书仍保持完整。</p><label>资料名称<input id="bookCopyTitle" value="${esc(entryTitle(row,session.key))}"></label><label>保存到分类<select id="bookCopyType">${Object.entries({character:'角色',npc:'NPC',user:'USER',worldbook:'世界书',story:'剧情',integrated:'综合'}).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label><button type="button" class="pwButton" data-action="copy">另存到资料库</button><button type="button" class="pwButton" data-action="remove">移除当前条目</button></section>`;
  }
  function captureEntry(){
    if(!session||session.kind!=='book')return;if(session.rawDirty)throw Error('请先点击“应用条目设置”，再保存或切换条目');const raw=session.draft.entries[session.key];if(!raw||!document.getElementById('bookEntryName'))return;
    const row=clone(raw),q=id=>document.getElementById(id);
    row.comment=q('bookEntryName').value;row.content=q('bookEntryContent').value;
    const words=q('bookEntryKeys').value.split(/[,，\n]/).map(v=>v.trim()).filter(Boolean),old=raw.keys||raw.key||[];
    if(JSON.stringify(words)!==JSON.stringify(old)){if('key'in row)row.key=words;if('keys'in row||!('key'in row))row.keys=words}
    const enabled=q('bookEntryEnabled').checked;
    if(enabled!==(raw.disable!==true&&raw.enabled!==false)){if('disable'in row)row.disable=!enabled;if('enabled'in row||!('disable'in row))row.enabled=enabled}
    if(q('bookEntryConstant').checked!==!!raw.constant)row.constant=q('bookEntryConstant').checked;
    session.draft.entries[session.key]=row;
  }
  function capture(){
    if(!session)return;captureEntry();session.title=document.getElementById('bookDocumentTitle').value.trim();
    if(session.kind==='greeting'){session.draft.first_mes=document.getElementById('bookFirstGreeting').value;session.draft.alternate_greetings=[...document.querySelectorAll('[data-alternate-greeting]')].map(node=>node.value)}
    if(session.fields)for(const input of document.querySelectorAll('[data-card-field]'))if(input.value||input.dataset.cardField in session.fields)session.fields[input.dataset.cardField]=input.value;
  }
  function status(message){const out=document.getElementById('bookStatus');if(out)out.textContent=message}
  async function save(){
    capture();if(!session.title)throw Error('资料名称不能为空');const active=session,item=library().find(row=>row.id===active.id);if(!item)throw Error('原资料已删除');if(item.fullContent!==active.baseline)throw Error('资料已被其他操作修改，请重新打开后编辑');
    const previous=clone(item);item.title=active.title;item.fullContent=JSON.stringify(active.draft,null,2);item.updatedAt=now();if(active.fields)item.cardFields=clone(active.fields);
    try{await persist(item);active.baseline=item.fullContent;active.dirty=false;status('整份资料已保存，关联组合包已同步。')}catch(error){Object.assign(item,previous);await window.qingliLibraryPersistenceV26.persistLibrary(item.id);throw error}
  }
  async function saveCopy(){
    captureEntry();const raw=session.draft.entries[session.key];if(!raw)throw Error('请先选择条目');const title=document.getElementById('bookCopyTitle').value.trim();if(!title)throw Error('请填写另存资料名称');
    const item={id:'entry-copy-'+uid(),type:document.getElementById('bookCopyType').value,title,fullContent:text(raw.content),worldbookEntry:clone(raw),copiedFromBookId:session.id,copiedFromEntryKey:session.key,sourceApp:'世界书条目另存',createdAt:now(),updatedAt:now()};
    library().unshift(item);try{await persist(item);status('已另存《'+title+'》，原世界书条目保留。')}catch(error){window.state.library=library().filter(row=>row.id!==item.id);await window.qingliLibraryPersistenceV26.deleteOne(item.id);throw error}
  }
  function greetingHtml(){return `<label>默认开场白<textarea id="bookFirstGreeting">${esc(session.draft.first_mes)}</textarea></label><div id="bookAlternateGreetings">${session.draft.alternate_greetings.map((value,index)=>`<label>备选开场白 ${index+1}<textarea data-alternate-greeting>${esc(value)}</textarea><button type="button" class="pwButton" data-action="removeGreeting" data-index="${index}">移除此备选开场白</button></label>`).join('')}</div><button type="button" class="pwButton" data-action="addGreeting">增加备选开场白</button>`}
  function open(id){
    const item=library().find(row=>row.id===resolveId(id)),data=item&&parse(item),kind=isBook(data)?'book':data?.schema==='qingli.greetings/v1'?'greeting':null;if(!kind)return false;
    if(session&&!confirm('关闭当前编辑窗口并打开另一份资料？'))return true;
    document.getElementById('cardLibraryEditor')?.remove();document.querySelector('.libraryViewer')?.remove();
    session={id:item.id,kind,draft:clone(data),fields:item.cardFields&&clone(item.cardFields),baseline:item.fullContent,title:item.title,key:Object.keys(data.entries||{})[0],dirty:false};
    const overlay=document.createElement('section');overlay.id='cardLibraryEditor';overlay.className='bookOverlay';overlay.innerHTML=`<section class="bookDialog" role="dialog" aria-modal="true" aria-label="${kind==='book'?'世界书条目编辑':'开场白编辑'}"><header><b>${kind==='book'?'整本世界书 · '+entryRows().length+' 个条目':'全部开场白'}</b><button type="button" class="pwButton" data-action="close">关闭</button></header><main><label>资料名称<input id="bookDocumentTitle" value="${esc(item.title)}"></label>${kind==='book'?`<p class="pwHint">所有条目属于同一本世界书。逐条编辑后保存整本；只有点击“另存到资料库”才会增加独立资料。</p><div class="bookLayout"><aside><label>搜索条目<input id="bookSearch" placeholder="名称或正文关键词"></label><button type="button" class="pwButton" data-action="add">新增条目</button><nav id="bookEntries" aria-label="世界书条目目录"></nav></aside><section id="bookEntryEditor"></section></div>${session.fields?'<details><summary>角色卡原有人设字段</summary>'+Object.entries({description:'角色描述',personality:'性格',scenario:'场景',mes_example:'示例对话'}).map(([key,name])=>`<label>${name}<textarea data-card-field="${key}">${esc(session.fields[key])}</textarea></label>`).join('')+'</details>':''}`:`<div id="bookGreetingEditor">${greetingHtml()}</div>`}</main><footer><p id="bookStatus" role="status">修改只影响工坊中的副本，保存后才会生效。</p><button type="button" class="pwButton primary" data-action="save">${kind==='book'?'保存整本世界书':'保存全部开场白'}</button></footer></section>`;
    overlay.addEventListener('input',event=>{if(event.target.id==='bookSearch'){entryList();return}if(event.target.id==='bookEntryRaw')session.rawDirty=true;session.dirty=true;status('有未保存的修改。')});
    overlay.addEventListener('toggle',event=>{if(event.target instanceof HTMLDetailsElement&&event.target.open&&event.target.querySelector('#bookEntryRaw')){try{captureEntry();document.getElementById('bookEntryRaw').value=JSON.stringify(session.draft.entries[session.key],null,2)}catch(error){status(error.message)}}},true);
    overlay.addEventListener('click',async event=>{
      const button=event.target.closest('[data-action]');if(!button)return;const action=button.dataset.action;
      try{
        if(action==='close'){close();return}
        if(action==='select'){captureEntry();session.key=button.dataset.entry;entryList();entryEditor();return}
        if(action==='save'||action==='copy'){overlay.querySelectorAll('button,input,textarea,select').forEach(node=>node.disabled=true);try{await(action==='save'?save():saveCopy())}finally{overlay.querySelectorAll('button,input,textarea,select').forEach(node=>node.disabled=false)}return}
        if(action==='applyRaw'){const value=JSON.parse(document.getElementById('bookEntryRaw').value);if(!value||typeof value!=='object'||typeof value.content!=='string')throw Error('条目必须含有正文 content');session.draft.entries[session.key]=value;entryList();entryEditor()}
        if(action==='add'){captureEntry();const keys=entryRows().map(([key])=>Number(key)).filter(Number.isFinite),key=text(keys.length?Math.max(...keys)+1:0);session.draft.entries[key]={id:Number(key),comment:'新条目',content:'',keys:[],enabled:true,constant:false,extensions:{}};session.key=key;entryList();entryEditor()}
        if(action==='remove'){if(!confirm('将此条目移出本次编辑的世界书？保存整本后生效。'))return;captureEntry();if(Array.isArray(session.draft.entries))session.draft.entries.splice(Number(session.key),1);else delete session.draft.entries[session.key];session.key=Object.keys(session.draft.entries)[0];entryList();entryEditor()}
        if(action==='addGreeting'||action==='removeGreeting'){capture();if(action==='addGreeting')session.draft.alternate_greetings.push('');else session.draft.alternate_greetings.splice(Number(button.dataset.index),1);document.getElementById('bookGreetingEditor').innerHTML=greetingHtml()}
        session.dirty=true;status('有未保存的修改。');
      }catch(error){status('操作未完成：'+error.message)}
    });
    document.body.appendChild(overlay);if(kind==='book'){entryList();entryEditor()}return true;
  }
  const baseWait=window.qingliWaitForState;
  let ready;window.qingliWaitForState=()=>ready;
  window.qingliCardLibrary={open,close,persist,migrate,resolveId};
  ready=(async()=>{await baseWait();try{return await migrate()}catch(error){window.toast?.('资料整理未完成：'+error.message+'，请重新打开重试');return window.state}})();
})();
