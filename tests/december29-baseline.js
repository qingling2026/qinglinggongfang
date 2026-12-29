(async()=>{
 await qingliWaitForState();closeAnnouncement();window.confirm=()=>true;
 const q=id=>document.getElementById(id),pause=ms=>new Promise(r=>setTimeout(r,ms)),results=[];
 openApp('settings');await pause(150);
 results.push({settings:[...q('settingsContent').children].map(node=>node.querySelector('.title,summary')?.textContent)});
 openApp('character');await pause(350);q('characterName').value='旧角色A';q('goal').value='旧角色A的身份和秘密';q('out').textContent=state.currentOutput='旧角色A结果';saveState();
 openApp('assistant');qx2OpenChat('default');const api=qingliV86.robustCallApi,matcher=window.autoPickTags;let observed;
 state.settings.apiBase='https://fixture.invalid/v1';state.settings.apiKey='test';state.settings.model='test';qingliGeneratorRuntime.setPolicy('character','genMax',1);qingliGeneratorRuntime.setPolicy('character','genMin',1);
 window.autoPickTags=async()=>{observed={oldName:q('characterName')?.value,currentApp:state.currentApp,visible:!!q('assistantRoot'),rect:q('assistantRoot')?.getBoundingClientRect().toJSON(),phone:document.querySelector('.phone').className};document.querySelector('#appContent .tags .tag')?.classList.add('on');};
 qingliV86.robustCallApi=async(prompt,options={})=>{if(prompt.includes('Prompt 规划器'))return JSON.stringify({prompt:'新角色B，24岁，个性独立，喜欢科幻。',title:'新角色B'});options.onResponse?.({finishReason:'stop'});return '资料名称：新角色B\n一个新角色的完整资料。[[QL_DONE]]'};
 try{await qingliV87.runGeneratorFromAssistant('character','生成新角色B，24岁，喜欢科幻',()=>qingliV92AssistantChatStudio.render());results.push(observed)}finally{qingliV86.robustCallApi=api;window.autoPickTags=matcher}
 return results;
})()
