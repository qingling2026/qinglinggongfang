const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export async function renderConsole({ execute, launcher }) {
    document.querySelector('.qingli-tavern-console')?.remove();
    const root=document.createElement('section');root.className='qingli-tavern-console';
    root.innerHTML=`<header class="qtc-head"><div><b>酒馆操作台</b><small>把酒馆资料带入工坊，或把生成结果送回酒馆</small></div><button type="button" data-close aria-label="关闭">×</button></header>
      <nav class="qtc-tabs" role="tablist"><button type="button" data-tab="read" class="active" role="tab">读取酒馆</button><button type="button" data-tab="export" role="tab">导出到酒馆</button><button type="button" data-tab="settings" role="tab">生成器设置</button></nav>
      <main class="qtc-body">
        <section data-panel="read" class="qtc-panel active" role="tabpanel"><div class="qtc-panel-heading"><div><h3>读取酒馆资料</h3><p>多选世界书和角色卡后保存到资料库。角色记忆可逐人勾选，并指定柏宝书或数据库记忆对应的聊天存档。</p></div><button type="button" class="qtc-secondary" data-refresh-host>刷新列表</button></div><div class="qtc-read-grid"><section class="qtc-list-section"><header><h4>世界书</h4><span data-book-count>0 本</span></header><div class="qtc-check-list" data-books-list></div></section><section class="qtc-list-section"><header><h4>角色卡</h4><span data-character-count>0 张</span></header><div class="qtc-check-list" data-characters-list></div></section></div><footer class="qtc-bottom-bar"><span data-read-summary>勾选后可批量保存。</span><button type="button" class="qtc-primary" data-save-selected>保存所选到资料库</button></footer><pre data-read-output aria-live="polite">尚未读取酒馆资料。</pre></section>
        <section data-panel="export" class="qtc-panel" role="tabpanel"><div class="qtc-panel-heading"><div><h3>导出资料库内容</h3><p>选择资料并直接写入酒馆。每份资料独立导出，不会覆盖现有角色卡或世界书。</p></div><button type="button" class="qtc-secondary" data-refresh-library>刷新资料库</button></div><div class="qtc-check-list qtc-library-list" data-library-list></div><footer class="qtc-bottom-bar"><span data-export-summary>尚未选择资料。</span><div class="qtc-actions"><button type="button" class="qtc-secondary" data-export-worldbooks>导出为世界书</button><button type="button" class="qtc-primary" data-export-characters>导出为角色卡</button></div></footer><pre data-export-output aria-live="polite">导出结果会显示在这里。</pre></section>
        <section data-panel="settings" class="qtc-panel" role="tabpanel"><div class="qtc-panel-heading"><div><h3>生成器设置</h3><p>控制酒馆当前预设是否用于工坊生成，以及皊咪快捷入口。</p></div></div><section class="qtc-setting-row"><div><b>酒馆当前预设</b><p data-preset-name>正在读取当前预设…</p><small>开启后，使用酒馆当前连接运行生成器时会带入启用的预设提示段。</small></div><label class="qtc-toggle"><input type="checkbox" data-use-preset><span>挂载为生成器预设</span></label></section><section class="qtc-setting-row"><div><b>皊咪悬浮球</b><p>显示可拖动的皊咪头像；点击后直接打开皊咪聊天。</p></div><label class="qtc-toggle"><input type="checkbox" data-floating-enabled><span>开启悬浮球</span></label></section><pre data-settings-output aria-live="polite">设置与酒馆同步。</pre></section>
      </main>`;
    document.body.append(root);
    root.querySelector('[data-panel="read"] .qtc-panel-heading p').textContent='角色卡会建立创作项目并拆分素材；同批选择的世界书会挂载到这些项目。可为每位角色勾选并指定聊天记忆存档。重复导入保留工坊中的编辑。';
    root.querySelector('[data-save-selected]').textContent='导入所选资料 / 创建项目';
    root.querySelector('[data-panel="export"] .qtc-panel-heading p').textContent='角色卡只能选择项目组合包，并为每张上传封面；开场白、世界书与正则分别写入正确字段。导出世界书会保留条目设置。';
    const out=selector=>root.querySelector(selector),status=(selector,value)=>{const node=out(selector);if(node)node.textContent=typeof value==='string'?value:JSON.stringify(value,null,2);};
    const run=async(button,callback,output)=>{button.disabled=true;const previous=output?out(output)?.textContent:null;try{const result=await callback();if(output&&out(output)?.textContent===previous)status(output,'操作已完成。');return result;}catch(error){if(output)status(output,'操作失败：'+error.message);throw error;}finally{button.disabled=false;}};
    const checked=selector=>[...root.querySelectorAll(selector+':checked')].map(input=>input.value);
    const readSummary=()=>status('[data-read-summary]',`已选择 ${checked('[data-book]').length} 本世界书、${checked('[data-character]').length} 张角色卡`);
    const librarySummary=()=>status('[data-export-summary]',`已选择 ${checked('[data-library-item]').length} 项资料`);
    async function loadChatOptions(row){
        const select=row.querySelector('[data-chat]'),avatar=row.dataset.avatar;
        const chats=await execute('tavern.chats',{avatar});select.replaceChildren();
        chats.forEach(chat=>select.add(new Option(`${chat.current?'当前聊天 · ':''}${chat.chatId} · ${chat.messages||0} 条消息`,chat.chatId)));
        select.hidden=false;if(chats.length===1)select.value=chats[0].chatId;
        row.querySelector('[data-memory-hint]').textContent=chats.length?'选择需要一并保存记忆的聊天存档。':'没有找到该角色的聊天存档。';
        return chats;
    }
    async function refreshHostLists(){
        const [books,characters]=await Promise.all([execute('tavern.worldbooks'),execute('tavern.characters')]);
        const bookList=out('[data-books-list]'),characterList=out('[data-characters-list]');bookList.replaceChildren();characterList.replaceChildren();
        for(const book of books){
            const label=document.createElement('label');label.className='qtc-check-row';
            const input=document.createElement('input');input.type='checkbox';input.value=book.name;input.dataset.book='true';
            const title=document.createElement('span');title.className='qtc-row-title';title.textContent=book.name;
            const badge=document.createElement('small');badge.className='qtc-badge';badge.textContent=book.global?'全局':'世界书';
            label.append(input,title,badge);bookList.append(label);
        }
        for(const person of characters){
            const row=document.createElement('article');row.className='qtc-person-row';row.dataset.avatar=person.avatar;
            const head=document.createElement('label');head.className='qtc-check-row';
            const input=document.createElement('input');input.type='checkbox';input.value=person.avatar;input.dataset.character='true';
            const title=document.createElement('span');title.className='qtc-row-title';title.textContent=person.name;
            const avatar=document.createElement('small');avatar.className='qtc-row-meta';avatar.textContent=person.avatar;
            head.append(input,title,avatar);
            const tools=document.createElement('div');tools.className='qtc-memory-tools';
            const memoryLabel=document.createElement('label');memoryLabel.className='qtc-memory-check';
            const memory=document.createElement('input');memory.type='checkbox';memory.dataset.memory='true';memory.disabled=true;
            const memoryText=document.createElement('span');memoryText.textContent='同时保存角色记忆';memoryLabel.append(memory,memoryText);
            const choose=document.createElement('button');choose.type='button';choose.className='qtc-text-button';choose.textContent='选聊天存档';choose.disabled=true;
            const chat=document.createElement('select');chat.dataset.chat='true';chat.hidden=true;chat.setAttribute('aria-label',person.name+'的记忆存档');
            const hint=document.createElement('small');hint.dataset.memoryHint='true';hint.className='qtc-memory-hint';hint.textContent='';
            tools.append(memoryLabel,choose,chat,hint);row.append(head,tools);characterList.append(row);
            input.onchange=()=>{memory.disabled=!input.checked;choose.disabled=!input.checked||!memory.checked;if(!input.checked){memory.checked=false;chat.hidden=true;hint.textContent='';}readSummary();};
            memory.onchange=async()=>{choose.disabled=!memory.checked;if(memory.checked){hint.textContent='正在读取聊天存档…';try{const chats=await loadChatOptions(row);if(!chats.length)status('[data-read-output]',person.name+'：没有可读取的聊天存档记忆。');}catch(error){hint.textContent='聊天存档读取失败：'+error.message;}}else{chat.hidden=true;hint.textContent='';}readSummary();};
            choose.onclick=async()=>{choose.disabled=true;hint.textContent='正在读取聊天存档…';try{const chats=await loadChatOptions(row);if(!chats.length)hint.textContent='没有找到聊天存档。';}catch(error){hint.textContent='聊天存档读取失败：'+error.message;}finally{choose.disabled=false;}};
        }
        out('[data-book-count]').textContent=books.length+' 本';out('[data-character-count]').textContent=characters.length+' 张';readSummary();
        return {books:books.length,characters:characters.length};
    }
    async function refreshLibrary(){
        const items=await execute('library.list'),list=out('[data-library-list]');list.replaceChildren();
        for(const item of items){const label=document.createElement('div');label.className='qtc-check-row';label.dataset.libraryType=item.type;const input=document.createElement('input');input.type='checkbox';input.value=item.id;input.dataset.libraryItem='true';const title=document.createElement('span');title.className='qtc-row-title';title.textContent=item.title;const badge=document.createElement('small');badge.className='qtc-badge';badge.textContent=item.type==='projectpack'?'项目组合包':item.type||'资料';label.append(input,title,badge);
            if(item.type==='projectpack'){const cover=document.createElement('input');cover.type='file';cover.accept='image/*';cover.dataset.coverFor=item.id;cover.setAttribute('aria-label',item.title+'的封面图片');cover.onchange=async()=>{try{const file=cover.files[0];if(!file)return;const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});await execute('project.cover',{libraryId:item.id,dataUrl});status('[data-export-output]','《'+item.title+'》的封面已上传，可导出角色卡。');}catch(error){status('[data-export-output]',error.message)}};label.append(cover)}list.append(label);}
        librarySummary();return items;
    }
    async function saveSelected(){
        const bookNames=checked('[data-book]'),rows=[...root.querySelectorAll('[data-character]:checked')].map(input=>input.closest('.qtc-person-row')).filter(Boolean);
        if(!bookNames.length&&!rows.length)throw new Error('请先勾选世界书或角色卡。');
        const results=[];
        const books=[];
        for(const name of bookNames){try{const result=await execute('tavern.worldbook.import',{name});books.push(result.libraryId);results.push({title:name,result});}catch(error){results.push({title:name,error:error.message});}}
        for(const row of rows){
            const avatar=row.querySelector('[data-character]').value,name=row.querySelector('.qtc-row-title').textContent;
            try{const result=await execute('tavern.character.import',{avatar});results.push({title:name+' · 创作项目',result});if(books.length)await execute('project.mount',{projectId:result.projectId,libraryIds:books});}catch(error){results.push({title:name+' · 创作项目',error:error.message});continue;}
            if(!row.querySelector('[data-memory]').checked)continue;
            let chatId=row.querySelector('[data-chat]').value;
            if(!chatId){try{const chats=await loadChatOptions(row);if(chats.length===1)chatId=chats[0].chatId;}catch(error){results.push({title:name+' · 记忆',error:error.message});continue;}}
            if(!chatId){results.push({title:name+' · 记忆',error:'请选择要一起保存记忆的聊天存档'});continue;}
            try{results.push({title:name+' · 记忆',result:await execute('tavern.character.memory.import',{avatar,chatId})});}catch(error){results.push({title:name+' · 记忆',error:error.message});}
        }
        const succeeded=results.filter(item=>item.result).length,failed=results.length-succeeded;
        await refreshLibrary();
        status('[data-read-output]',results.map(item=>item.result?'已保存：'+item.title+(item.result.sources?'（记忆来源：'+item.result.sources.join('、')+'）':''):'未保存：'+item.title+'；'+item.error).join('\n')+`\n\n完成 ${succeeded} 项，未完成 ${failed} 项。已保存内容可由皊咪读取并用于生成。`);
        return {succeeded,failed};
    }
    async function exportSelected(kind){
        const ids=checked('[data-library-item]');if(!ids.length)throw new Error('请先选择资料库内容。');
        if(kind==='character'&&ids.some(id=>root.querySelector('[data-library-item][value="'+CSS.escape(id)+'"]')?.parentElement.dataset.libraryType!=='projectpack'))throw new Error('角色卡只能选择项目组合包；请先在创作中心融合普通素材。');
        const results=[];
        for(const id of ids){
            const input=[...root.querySelectorAll('[data-library-item]')].find(node=>node.value===id),title=input?.parentElement.querySelector('.qtc-row-title')?.textContent||'工坊资料';
            try{const result=await execute(kind==='worldbook'?'tavern.worldbook.create':'tavern.character.create',{libraryId:id,name:title});results.push({title,result});}catch(error){results.push({title,error:error.message});}
        }
        const succeeded=results.filter(item=>item.result).length;
        status('[data-export-output]',results.map(item=>item.result?'已导出《'+item.title+'》：'+(item.result.name||item.result.avatar||'酒馆已确认'):'导出《'+item.title+'》失败：'+item.error).join('\n')+`\n\n完成 ${succeeded} 项，失败 ${results.length-succeeded} 项。`);
        return {succeeded,failed:results.length-succeeded};
    }
    root.querySelector('[data-close]').onclick=()=>root.remove();
    root.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{root.querySelectorAll('[data-tab],[data-panel]').forEach(node=>node.classList.remove('active'));button.classList.add('active');out('[data-panel="'+button.dataset.tab+'"]').classList.add('active');if(button.dataset.tab==='export')refreshLibrary();});
    out('[data-refresh-host]').onclick=event=>run(event.currentTarget,refreshHostLists,'[data-read-output]').catch(()=>{});
    out('[data-save-selected]').onclick=event=>run(event.currentTarget,saveSelected,'[data-read-output]').catch(()=>{});
    out('[data-refresh-library]').onclick=event=>run(event.currentTarget,refreshLibrary,'[data-export-output]').catch(()=>{});
    out('[data-export-worldbooks]').onclick=event=>run(event.currentTarget,()=>exportSelected('worldbook'),'[data-export-output]').catch(()=>{});
    out('[data-export-characters]').onclick=event=>run(event.currentTarget,()=>exportSelected('character'),'[data-export-output]').catch(()=>{});
    root.addEventListener('change',event=>{if(event.target.matches('[data-book],[data-character]'))readSummary();if(event.target.matches('[data-library-item]'))librarySummary();});
    const preset=out('[data-use-preset]'),floating=out('[data-floating-enabled]');
    try{const config=await launcher?.get?.();preset.checked=!!config?.usePreset;floating.checked=!!config?.enabled;out('[data-preset-name]').textContent=config?.presetName?'当前预设：'+config.presetName:'未获取到酒馆当前预设名称';status('[data-settings-output]','酒馆设置已同步。');}catch(error){status('[data-settings-output]','读取酒馆设置失败：'+error.message);}
    const saveSettings=async()=>{preset.disabled=true;floating.disabled=true;try{const config=await launcher?.set?.({usePreset:preset.checked,enabled:floating.checked});status('[data-settings-output]',`已保存：预设${config?.usePreset?'已挂载':'未挂载'}；皊咪悬浮球${config?.enabled?'已开启':'已关闭'}。`);}catch(error){status('[data-settings-output]','设置保存失败：'+error.message);}finally{preset.disabled=false;floating.disabled=false;}};
    preset.onchange=saveSettings;floating.onchange=saveSettings;
    await refreshHostLists();
    return root;
}
