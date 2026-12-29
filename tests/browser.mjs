import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GenerationQueue } from '../generation.js';
import { collectTavernContext, prepareMessages, readPreset } from '../tavern-context.js';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
fs.mkdirSync(path.join(root,'.test-output'),{recursive:true});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const running=[];let stops=0,resolveFirst;
const queue=new GenerationQueue(async prompt=>{running.push(prompt);if(prompt==='first')await new Promise(r=>resolveFirst=r);return prompt;},()=>{stops++;resolveFirst?.();});
const first=queue.run('a','first').catch(e=>e.name),second=queue.run('b','second');
await delay(0);assert.deepEqual(running,['first']);queue.cancel('a');assert.equal(await first,'AbortError');assert.equal(await second,'second');assert.equal(stops,1);
const busy=new GenerationQueue(()=>{throw Error('must not run');},()=>{},()=>true);
await assert.rejects(busy.run('busy','prompt'),/正在进行其他生成/);
console.log('Generation queue: serial execution, cancellation, external generation protection passed');
const presetContext={mainApi:'openai',name1:'UserName',name2:'CharacterName',getPresetManager:()=>({getSelectedPresetName:()=> 'Current preset'}),chatCompletionSettings:{prompts:[{identifier:'main',name:'Main',role:'system',content:'Rule {{user}}'},{identifier:'off',content:'DISABLED'},{identifier:'marker',marker:true,content:'MARKER'}],prompt_order:[{character_id:100001,order:[{identifier:'main',enabled:true},{identifier:'off',enabled:false},{identifier:'marker',enabled:true}]}]}};
assert.deepEqual(readPreset(presetContext).parts.map(p=>p.content),['Rule {{user}}']);
const snapshot=await collectTavernContext(presetContext,{},async()=>({selected_world_info:['World'],loadWorldInfo:async()=>({entries:{0:{content:'Lore'},1:{content:'DISABLED LORE',disable:true}}})}));
const messages=prepareMessages([{role:'user',content:'Create an NPC'}],snapshot,presetContext);
assert.equal(messages[0].content,'Rule UserName');assert(messages.some(m=>m.content.includes('Lore')));assert(!JSON.stringify(messages).includes('DISABLED'));
console.log('Preset prompt order and global-worldbook disabled-entry filtering passed');

const hostHtml=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#292929;color:white;font:14px sans-serif}button,select{font:inherit}.menu_button{background:#444;color:white;border:1px solid #888;padding:5px;cursor:pointer}select{background:#333;color:white}.inline-drawer-content{display:block}</style><div id="extensions_settings2"></div><div id="extensionsMenu"></div><p id="host-chat">Host chat remains untouched</p><link rel="stylesheet" href="/scripts/extensions/third-party/qingli-workshop/style.css"><script>
const listeners=new Map();window.__scope='11111111-2222-3333-4444-555555555555';
localStorage.setItem('host-keep','keep');localStorage.setItem('qingli_universe_mobile_v8_full_original_tags','HOST ORIGINAL');
window.mockCalls=[];window.mockSaved=[];window.mockStops=0;window.mockBooks=['原世界书'];window.mockMemoryChat='memory-chat';
window.mockGenerate=async prompt=>{window.mockCalls.push(prompt);return '来自酒馆连接的测试回复';};
window.hostContext={extensionSettings:{qingli_workshop:{scope:window.__scope,mode:'host'}},saveSettingsDebounced(){},onlineStatus:'connected',isGenerating:false,name1:'用户',name2:'测试角色',chatId:'test-chat',chat:[{name:'角色',mes:'测试聊天',is_user:false}],characters:[{name:'角色甲',avatar:'test.png',data:{name:'角色甲',description:'一位图书馆管理员',first_mes:'你好',extensions:{sample:true}}}],getRequestHeaders:()=>({'Content-Type':'application/json','X-CSRF-Token':'test'}),generateRaw:options=>window.mockGenerate(options.prompt),stopGeneration(){window.mockStops++;window.resolveStopped?.('late stopped reply');},getCharacters:async()=>{},unshallowCharacter:async id=>{if(id!=='0')throw Error('wrong id');},getWorldInfoNames:()=>window.mockBooks,loadWorldInfo:async()=>({entries:{0:{uid:0,key:['星海'],content:'星海港口',comment:'港口',disable:false,extensions:{custom:true}}}}),updateWorldInfoList:async()=>{},eventTypes:{GENERATION_STARTED:'started',GENERATION_ENDED:'ended',GENERATION_STOPPED:'stopped'},eventSource:{on(name,callback){if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(callback);},removeListener(name,callback){listeners.get(name)?.delete(callback);}}};
window.hostContext.extensionSettings.qingli_workshop.independent={apiBase:location.origin+'/mock/v1',apiKey:'independent-test',model:'custom-model'};
window.SillyTavern={getContext:()=>window.hostContext};window.confirm=()=>true;
window.hostContext.mainApi='openai';window.hostContext.getPresetManager=()=>({getSelectedPresetName:()=> '测试预设'});window.hostContext.chatCompletionSettings={prompts:[{identifier:'main',name:'创作原则',role:'system',content:'预设规则：尊重 {{user}} 的创作要求'},{identifier:'disabled',content:'不得读取的禁用预设'}],prompt_order:[{character_id:100001,order:[{identifier:'main',enabled:true},{identifier:'disabled',enabled:false}]}]};
const nativeFetch=window.fetch;window.fetch=async(url,options)=>{if(url==='/api/worldinfo/edit'){window.mockSaved.push(JSON.parse(options.body));return Response.json({ok:true});}if(url==='/api/characters/import'){const file=options.body.get('avatar'),record={character:true,upload:{name:file.name,type:file.type,size:file.size}};if(file.type==='application/json')record.json=JSON.parse(await file.text());window.mockSaved.push(record);return Response.json({file_name:'new-character'});}if(url==='/api/characters/chats')return Response.json([{file_name:window.mockMemoryChat+'.jsonl',chat_items:2,last_mes:'now',chat_metadata:{}}]);if(url==='/api/chats/get')return Response.json([{chat_metadata:{baibai_book:{version:3,summaries:[{id:'bbs-root',text:'皊咪和User约好在雪山旧站汇合。',level:1,childIds:[]}]}}},{is_system:true,swipe_id:0,mes:'这条回复已被柏宝书摘要。',TavernDB_ACU_SummaryData:{mate:{type:'chatSheets'},character:{name:'记忆角色',content:[['名称'],['雪站守卫']] }},extra:{bbs_leaf:{id:'bbs-leaf',text:'User留下了雪山旧站的坐标。',delta:{},swipe:0}}}]);return nativeFetch(url,options);};
window.hostContext.characters[0].data.character_book={name:'角色内嵌书',entries:[{id:7,keys:['学院'],comment:'学院背景',content:'学院建在山坡上。',enabled:true,extensions:{customDepth:8}},{id:9,keys:['禁用条目'],comment:'禁用原条目',content:'仅归档',enabled:false}]};
window.hostContext.characters[0].data.extensions.regex_scripts=[{id:'regex-original',scriptName:'原始显示',findRegex:'/x/g',replaceString:'<b>$1</b>',placement:[2],disabled:true,unknown:{preserve:7}}];
window.mockChatReads=0;const importFetch=window.fetch;window.fetch=(url,options)=>{if(['/api/chats/get','/api/characters/chats'].includes(url))window.mockChatReads++;return importFetch(url,options);};
window.mockStoredBooks={};const exportFetch=window.fetch;window.fetch=async(url,options)=>{
 if(url==='/api/worldinfo/edit'){const row=JSON.parse(options.body);window.mockStoredBooks[row.name]=row.data;window.mockSaved.push(row);if(!window.mockBooks.includes(row.name))window.mockBooks.push(row.name);return Response.json({ok:true});}
 if(url==='/api/worldinfo/get')return Response.json(window.mockStoredBooks[JSON.parse(options.body).name]);
 if(url==='/api/characters/import'){const file=options.body.get('avatar'),bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);let card;for(let at=8;at+12<=bytes.length;){const n=view.getUint32(at),kind=new TextDecoder().decode(bytes.subarray(at+4,at+8)),payload=bytes.subarray(at+8,at+8+n),zero=payload.indexOf(0);if(kind==='tEXt'&&new TextDecoder().decode(payload.subarray(0,zero))==='ccv3')card=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(new TextDecoder().decode(payload.subarray(zero+1))),c=>c.charCodeAt(0))));at+=n+12;}window.mockSaved.push({character:true,json:card,upload:{name:file.name,type:file.type,size:file.size}});return Response.json({file_name:'new-character'});}
 return exportFetch(url,options);
};
</script><script type="module" src="/scripts/extensions/third-party/qingli-workshop/index.js"></script>`;
const prefix='/scripts/extensions/third-party/qingli-workshop/';
const distribution=root;
const independentCalls=[];
const server=http.createServer((request,response)=>{
    const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
    if(pathname==='/'){response.setHeader('Content-Type','text/html; charset=utf-8');response.end(hostHtml);return;}
    if(pathname==='/scripts/world-info.js'){response.setHeader('Content-Type','text/javascript');response.end("export const selected_world_info=['原世界书'];export const loadWorldInfo=name=>window.hostContext.loadWorldInfo(name);export const updateWorldInfoList=async()=>{};export const convertCharacterBook=book=>({originalData:book,entries:Object.fromEntries(book.entries.map(e=>[e.id,{uid:e.id,key:e.keys,comment:e.comment,content:e.content,disable:!e.enabled,position:e.extensions.position,depth:e.extensions.depth,extensions:e.extensions}]))});");return;}
    if(pathname==='/mock/v1/chat/completions'){let body='';request.on('data',data=>body+=data);request.on('end',()=>{const data=JSON.parse(body);independentCalls.push(data);const prompt=data.messages.map(m=>m.content).join('\n');if(prompt.includes('取消测试'))return;if(data.model==='sse-test'){response.setHeader('Content-Type','text/event-stream');response.end('data: '+JSON.stringify({choices:[{delta:{content:'插件流式正文'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');return;}const content=prompt.includes('本次固定七步')?JSON.stringify(prompt.includes('卡面字段')||prompt.includes('检查下面角色卡字段')?{fields:{name:'星海守卫项目',description:'港口守卫的故事',first_mes:'守卫向{{user}}抬手示意。'}}:{entries:[{comment:'星海安排',keys:['星海'],content:'星海港口守卫维护秩序。'}]}):'independent reply';response.setHeader('Content-Type','application/json');response.end(JSON.stringify({choices:[{message:{content}}]}));});return;}
    if(!pathname.startsWith(prefix)){response.writeHead(404).end();return;}
    const target=path.resolve(distribution,pathname.slice(prefix.length));
    if(!target.startsWith(distribution+path.sep)){response.writeHead(403).end();return;}
    try{response.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'})[path.extname(target)]||'application/octet-stream');response.end(fs.readFileSync(target));}catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qingli-st-test-'));
const chrome=spawn(process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket;const pending=new Map();
try{
    const active=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(active);i++)await delay(100);
    const port=fs.readFileSync(active,'utf8').split('\n')[0];
    const pages=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
    socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
    let id=0;
    socket.addEventListener('message',event=>{const data=JSON.parse(event.data),job=pending.get(data.id);if(!job)return;clearTimeout(job.timer);pending.delete(data.id);data.error?job.reject(Error(data.error.message)):job.resolve(data.result);});
    const send=(method,params={})=>new Promise((resolve,reject)=>{const serial=++id,timer=setTimeout(()=>{pending.delete(serial);reject(Error('CDP timeout: '+method));},25000);pending.set(serial,{resolve,reject,timer});socket.send(JSON.stringify({id:serial,method,params}));});
    const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
    const waitFor=async expression=>{for(let i=0;i<150;i++){if(await evaluate(expression))return;await delay(100);}throw Error('Condition timeout: '+expression+'; status: '+await evaluate(`document.querySelector('[data-status]')?.textContent`));};
    await send('Page.enable');await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    const url='http://127.0.0.1:'+server.address().port+'/';await send('Page.navigate',{url});
    await waitFor('!!window.qingliWorkshopExtension');
    await evaluate('qingliWorkshopExtension.open()');
    await waitFor(`document.querySelector('[data-status]').textContent==='工坊已就绪'`);
    for(const [width,height]of [[390,844],[1280,800],[1920,1080]]){
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
      assert(await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;w.showAnnouncement();const mask=w.document.getElementById('announcementMask'),panel=mask.querySelector('.announcementBox'),body=mask.querySelector('.releaseBody'),footer=mask.querySelector('.releaseFooter'),r=panel.getBoundingClientRect(),f=footer.getBoundingClientRect(),items=[...mask.querySelectorAll('.releaseAppGrid li')],columns=Math.abs(items[0].getBoundingClientRect().top-items[1].getBoundingClientRect().top)<1?2:1;body.scrollTop=body.scrollHeight;return r.left>=0&&r.right<=w.innerWidth+1&&r.top>=0&&r.bottom<=w.innerHeight+1&&body.scrollWidth<=body.clientWidth+1&&Math.abs(footer.getBoundingClientRect().y-f.y)<1&&f.bottom<=w.innerHeight+1&&columns===(w.innerWidth>640?2:1)&&(w.innerWidth<1000||r.width>=900);})()`),'plugin notice adapts to actual iframe size '+width);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    assert(await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow,mask=w.document.getElementById('announcementMask');const visible=w.getComputedStyle(mask).display==='flex'&&mask.textContent.includes('清皊工坊4.81更新')&&mask.querySelectorAll('.releaseAppGrid > li').length===21&&mask.querySelectorAll('.releaseFixes > ol > li').length===4;w.closeAnnouncement();w.showAnnouncementOnce();return visible&&w.getComputedStyle(mask).display==='none'})()`),'plugin shows complete 4.81 notice until user confirms it');
    for(const width of [360,1440]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<700});
      await evaluate(`document.querySelector('iframe').contentWindow.confirm=()=>true`);
      assert(await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow,d=w.document;for(const [app,layers]of [['regex',18],['greeting',15]]){w.openApp(app);await new Promise(r=>setTimeout(r,400));if(d.querySelectorAll('#pwSpecial [data-tag-layer]').length!==layers||d.getElementById('genBar').getBoundingClientRect().height!==0||d.documentElement.scrollWidth>w.innerWidth+1)return false;const input=d.getElementById('pwGenNeed'),output=d.getElementById('pwGenOutput');input.value='保留需求';input.dispatchEvent(new w.Event('input',{bubbles:true}));output.value='正文';w.state.currentOutput='正文';[...d.querySelectorAll('#pwSpecial button')].find(b=>b.textContent==='清空结果').click();if(input.value!=='保留需求'||w.state.currentOutput)return false;d.getElementById('pwClearGenerator').click();if(d.getElementById('pwGenNeed').value||w.state.currentOutput)return false;}w.openApp('stylegen');return !!d.getElementById('batchCharacterExtractCard');})()`),'plugin expanded layers, clear semantics, no empty footer and batch extraction at '+width);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await evaluate(`document.querySelector('iframe').contentWindow.goHome()`);
    assert.deepEqual(JSON.parse(await evaluate(`JSON.stringify((()=>{const w=document.querySelector('iframe').contentWindow;return {controller:!!w.qingliWorkshopController,firstApp:w.document.querySelector('#appGrid')?.firstElementChild?.dataset.app,apiFields:['[data-independent-base]','[data-independent-key]','[data-independent-model]'].every(selector=>document.querySelector(selector))};})())`)),{controller:true,firstApp:'tutorial',apiFields:true});
    assert(await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow,card=w.document.querySelector('#appGrid [data-app="tutorial"]');if(!card)return false;card.click();const image=w.document.querySelector('.tutorialFigure img');await image.decode();w.document.querySelector('[data-tutorial-zoom]').click();const open=w.document.querySelector('.tutorialImageDialog').open,continuous=w.document.querySelectorAll('.tutorialStep').length===11;w.document.querySelector('.tutorialImageDialog [data-close]').click();w.goHome();await new Promise(r=>setTimeout(r,150));const cards=[...w.document.querySelector('#appGrid').children];return open&&continuous&&image.naturalWidth===1140&&cards[0].dataset.app==='tutorial'&&cards[1].id==='qingliTavernConsoleApp'&&w.state.assistantData.defaultPersona.memory.includes('【清皊工坊内置使用记忆】');})()`),'plugin tutorial first, Tavern second, continuous reading, bundled pictures and assistant guide');
    const toolBooks=await evaluate(`document.querySelector('iframe').contentWindow.qingliWorkshopController.execute('tavern.worldbooks')`);
    assert.equal(toolBooks[0].name,'原世界书');
    await evaluate(`document.querySelector('iframe').contentWindow.document.querySelector('#qingliTavernConsoleApp').click()`);
    await waitFor(`!!document.querySelector('iframe').contentDocument.querySelector('.qingli-tavern-console')`);
    assert.equal(await evaluate(`document.querySelector('iframe').contentDocument.querySelector('.qingli-tavern-console [data-book]').value`),'原世界书');
    await delay(100);
    const readConsoleShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    fs.writeFileSync(path.join(root,'.test-output','console-read.png'),Buffer.from(readConsoleShot.data,'base64'));
    await evaluate(`document.querySelector('iframe').contentDocument.querySelector('.qingli-tavern-console [data-tab="settings"]').click()`);
    await waitFor(`document.querySelector('iframe').contentDocument.querySelector('[data-settings-output]').textContent==='酒馆设置已同步。'`);
    await delay(120);
    const consoleShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    fs.writeFileSync(path.join(root,'.test-output','console.png'),Buffer.from(consoleShot.data,'base64'));
    await evaluate(`document.querySelector('iframe').contentDocument.querySelector('.qingli-tavern-console [data-close]').click()`);
    await evaluate(`document.querySelector('iframe').contentWindow.qingliStBridge.request('launcher.set',{enabled:true})`);
    await waitFor(`!!document.getElementById('qingli-workshop-floating-ball')`);
    assert(await evaluate(`document.getElementById('qingli-workshop-floating-ball').querySelector('img').src.includes('qingmi-avatar.jpg')`));
    await evaluate(`document.querySelector('[data-close]').click()`);
    await evaluate(`document.getElementById('qingli-workshop-floating-ball').click()`);
    await waitFor(`document.querySelector('dialog').open&&document.querySelector('iframe').contentWindow.state.currentApp==='assistant'`);
    await evaluate(`document.querySelector('[data-close]').click()`);
    await evaluate(`document.querySelector('iframe').contentWindow.qingliStBridge.request('launcher.set',{enabled:false})`);
    await waitFor(`!document.getElementById('qingli-workshop-floating-ball')`);
    await evaluate('qingliWorkshopExtension.open()');
    const state=await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;return {hostKeep:localStorage.getItem('host-keep'),hostOriginal:localStorage.getItem('qingli_universe_mobile_v8_full_original_tags'),mode:w.qingliStBridge.mode,base:w.state.settings.apiBase,scope:w.__qingliExtensionScope,libraryCount:w.state.library.length};})()`);
    assert.equal(state.hostOriginal,'HOST ORIGINAL');assert.equal(state.hostKeep,'keep');assert.equal(state.mode,'independent');assert(state.base.endsWith('/mock/v1'));assert(await evaluate(`!document.querySelector('[data-mode]')`),'host model selector removed');
    const reply=await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow;return w.qingliV86.robustCallApi('工坊模型测试',{singleRequest:true});})()`);
    assert.equal(reply,'independent reply');assert.equal(await evaluate('window.mockCalls.length'),0);assert.equal(independentCalls.at(-1).model,'custom-model');
    await evaluate(`listeners.get('started').forEach(listener=>listener())`);
    assert.equal(await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow;return w.qingliV86.robustCallApi('自定义模型不依赖酒馆生成状态',{singleRequest:true});})()`),'independent reply');
    await evaluate(`listeners.get('ended').forEach(listener=>listener())`);
    const sent=JSON.stringify(independentCalls[0]);assert(sent.includes('预设规则：尊重 用户'));assert(sent.includes('星海港口'));assert(!sent.includes('不得读取的禁用预设'));
    await evaluate(`window.hostContext.chatCompletionSettings.prompts[0].content='动态更新的预设规则'`);
    await evaluate(`document.querySelector('iframe').contentWindow.qingliV86.robustCallApi('更新测试',{singleRequest:true})`);
    assert(JSON.stringify(independentCalls.at(-1)).includes('动态更新的预设规则'));
    await evaluate(`document.querySelector('iframe').contentWindow.qingliWorkshopController.openConsole()`);
    await evaluate(`(()=>{const d=document.querySelector('iframe').contentDocument;d.querySelector('.qingli-tavern-console [data-tab="settings"]').click();d.querySelector('[data-import-current-preset]').click()})()`);
    await waitFor(`document.querySelector('iframe').contentDocument.querySelectorAll('[data-preset-entry]').length===2`);
    assert(await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow,d=w.document,p=w.state.settings.tavernWritingPreset;return p.prompts.length===2&&p.prompts[1].enabled===false&&d.querySelector('[data-preset-entry="1"]')})()`),'console import retains disabled host entries');
    await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow,d=w.document,first=d.querySelector('[data-preset-entry="0"]'),second=d.querySelector('[data-preset-entry="1"]');const content=second.querySelector('textarea');content.value='LOCAL_EDITED_PRESET';content.dispatchEvent(new w.Event('input',{bubbles:true}));content.dispatchEvent(new w.Event('change',{bubbles:true}));const off=first.querySelector('input[type=checkbox]'),on=second.querySelector('input[type=checkbox]');off.click();on.click()})()`);
    await evaluate(`document.querySelector('iframe').contentWindow.qingliGeneratorRuntime.request('检查预设副本',{writingRules:true})`);
    const localPresetRequest=JSON.stringify(independentCalls.at(-1));
    assert(localPresetRequest.includes('LOCAL_EDITED_PRESET')&&!localPresetRequest.includes('动态更新的预设规则')&&!localPresetRequest.includes('不得读取的禁用预设'),'edited local preset takes effect without reinjecting disabled host rules');
    await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;w.document.getElementById('tavernPresetSettings').querySelector('[data-toggle]').click()})()`);
    await evaluate(`document.querySelector('iframe').contentWindow.qingliGeneratorRuntime.request('停用预设验证',{writingRules:true})`);
    assert(!JSON.stringify(independentCalls.at(-1)).includes('LOCAL_EDITED_PRESET')&&!JSON.stringify(independentCalls.at(-1)).includes('动态更新的预设规则'),'disabling local preset does not silently fall back to the host preset');
    await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;w.document.getElementById('tavernPresetSettings').querySelector('[data-toggle]').click()})()`);
    for(const width of [360,1440]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<700});
      assert(await evaluate(`(()=>{const d=document.querySelector('iframe').contentDocument,body=d.querySelector('.qtc-body'),panel=d.getElementById('tavernPresetSettings');body.scrollTop=body.scrollHeight;return panel.scrollWidth<=panel.clientWidth+1&&body.scrollHeight>body.clientHeight&&body.scrollWidth<=body.clientWidth+1})()`),'preset console scroll and width '+width);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await evaluate(`document.querySelector('iframe').contentDocument.querySelector('.qingli-tavern-console [data-close]').click()`);
    console.log('Console preset import retains all entries; edits/toggles change actual custom-model requests without host duplication; mobile/desktop scrolling passed');
    const plannerFallback=await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow,old=window.mockGenerate;window.mockGenerate=async prompt=>{window.mockCalls.push(prompt);return '这不是 JSON';};try{w.qx2OpenChat('default');w.document.getElementById('assistantInput').value='你能不能读取酒馆的全局世界书？';await w.qx2Send();const log=w.state.assistantData.messages.default;return log.at(-1).text;}finally{window.mockGenerate=old;}})()`);
    assert(plannerFallback.includes('可以，本咪已经读取酒馆书目。'));assert(plannerFallback.includes('原世界书'));assert(!plannerFallback.includes('工具规划未返回有效 JSON'));
    console.log('Custom model dispatch, preserved Tavern context and host storage isolation passed');
    const expectedOrder=['tutorial','tavern-console','creation','character','user','world','npc','ensemble','greeting','story','regex','stylegen','map','novel'];
    assert.deepEqual(await evaluate(`(()=>{const d=document.querySelector('iframe').contentDocument;return [...d.querySelectorAll('#appGrid>.appCard')].filter(el=>!el.hidden&&el.style.display!=='none'&&el.dataset.app!=='storyhub'&&!/^(storyHubCard|storyHubCardV7)$/.test(el.id)).map(el=>el.dataset.app||el.getAttribute('onclick')?.match(/openApp\\(['"]([^'"]+)/)?.[1]).slice(0,14)})()`),expectedOrder,'plugin launcher order');

    await evaluate(`document.querySelector('.qw-assets-toggle').click()`);
    await waitFor(`document.querySelector('[data-worlds]').options[0]?.value==='原世界书'`);
    await evaluate(`document.querySelector('[data-preview-context]').click()`);
    await waitFor(`document.querySelector('[data-context-preview] pre').textContent.includes('星海港口')`);
    await evaluate(`document.querySelector('[data-import-character]').click()`);
    await waitFor(`document.querySelector('[data-status]').textContent.includes('已导入为创作项目：角色甲')`);
    await evaluate(`document.querySelector('[data-import-world]').click()`);
    await waitFor(`document.querySelector('[data-status]').textContent.includes('已复制到工坊资料库：原世界书')`);
    const imported=await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow,items=w.state.library,p=w.qingliProjects.store().projects.find(p=>p.stSource?.avatar==='test.png'),pack=JSON.parse(items.find(i=>i.id===p.packageId).fullContent);return {count:items.length,character:pack.card.data.description,world:JSON.parse(items.find(i=>i.stSource?.kind==='worldbook').fullContent).entries[0].extensions.custom,parts:p.materialIds.map(id=>items.find(i=>i.id===id).type),regex:pack.card.data.extensions.regex_scripts[0].unknown.preserve};})()`);
    assert(imported.count>state.libraryCount+2);assert.equal(imported.character,'一位图书馆管理员');assert.equal(imported.world,true);assert(imported.parts.includes('greeting'));assert(imported.parts.includes('regex'));assert(imported.parts.includes('worldbook'));assert.equal(imported.regex,7);
    await evaluate(`document.querySelector('iframe').contentWindow.qingliWorkshopController.openConsole()`);
    await waitFor(`!!document.querySelector('iframe').contentDocument.querySelector('.qingli-tavern-console')`);
    assert.equal(await evaluate(`document.querySelector('iframe').contentDocument.querySelectorAll('.qtc-tabs [role="tab"]').length`),3);
    assert(await evaluate(`!document.querySelector('iframe').contentDocument.querySelector('[data-memory],[data-chat]')&&!document.querySelector('[data-import-chat]')`),'role import has no memory or chat import controls');
    await evaluate(`(()=>{const c=document.querySelector('iframe').contentDocument.querySelector('.qtc-person-row[data-avatar="test.png"] [data-character]');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await evaluate(`(()=>{const input=document.querySelector('iframe').contentDocument.querySelector('[data-book]');input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await evaluate(`document.querySelector('iframe').contentDocument.querySelector('[data-save-selected]').click()`);
    await waitFor(`document.querySelector('iframe').contentDocument.querySelector('[data-read-output]').textContent.includes('完成')`);
    console.log('Selected imports:',await evaluate(`document.querySelector('iframe').contentDocument.querySelector('[data-read-output]').textContent`));
    assert(await evaluate(`window.mockChatReads===0&&!document.querySelector('iframe').contentWindow.state.library.some(i=>i.stSource?.kind==='memory')`),'role import never requests chat archives or copies chat memory');
    assert(await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow,projects=w.qingliProjects.store().projects.filter(p=>p.stSource?.avatar==='test.png'),book=w.state.library.filter(i=>i.stSource?.kind==='worldbook'&&i.stSource.name==='原世界书');return projects.length===1&&book.length===1&&projects[0].materialIds.includes(book[0].id)})()`),'no duplicate projects/books; selected worldbook mounted to imported project');
    const repeated=await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow,p=w.qingliProjects.store().projects.find(p=>p.stSource?.avatar==='test.png'),part=w.state.library.find(i=>p.materialIds.includes(i.id)&&i.groupedCardMaterial&&i.type==='worldbook'),book=JSON.parse(part.fullContent);book.entries[0].content='工坊里修改的人设，必须保留';part.fullContent=JSON.stringify(book);await w.qingliCardLibrary.persist(part);const before=w.state.library.length;await w.qingliWorkshopController.execute('tavern.character.import',{avatar:'test.png'});return {sameCount:w.state.library.length===before,edited:JSON.parse(part.fullContent).entries[0].content==='工坊里修改的人设，必须保留'}})()`);assert(repeated.sameCount&&repeated.edited,'reimport preserves workshop edits');
    await evaluate(`document.querySelector('iframe').contentDocument.querySelector('.qtc-tabs [data-tab="export"]').click()`);
    await waitFor(`!!document.querySelector('iframe').contentDocument.querySelector('input[data-cover-for]')`);
    assert(await evaluate(`(()=>{const input=document.querySelector('iframe').contentDocument.querySelector('input[data-cover-for]'),row=input.closest('.qtc-check-row'),r=input.getBoundingClientRect(),p=row.getBoundingClientRect();return r.width>200&&r.height>=44&&r.left>=p.left&&r.right<=p.right+1&&row.scrollWidth<=row.clientWidth+1;})()`),'mobile project cover upload fits its row');
    await evaluate(`document.querySelector('iframe').contentDocument.querySelector('.qingli-tavern-console [data-close]').click()`);
    await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;document.querySelector('[data-library]').value=w.state.library.find(i=>i.type==='worldbook').id;document.querySelector('[data-export-world]').click();})()`);
    await waitFor('window.mockSaved.length===1');
    assert.equal(await evaluate('window.mockSaved[0].name'),'原世界书（工坊 1）');
    const coverBase64=fs.readFileSync(path.join(root,'app','icons','icon-192.png')).toString('base64');
    await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;document.querySelector('[data-library]').value=w.state.library.find(i=>i.type==='projectpack').id;const transfer=new DataTransfer();transfer.items.add(new File([Uint8Array.from(atob(${JSON.stringify(coverBase64)}),c=>c.charCodeAt(0))],'cover.png',{type:'image/png'}));document.querySelector('[data-character-cover]').files=transfer.files;document.querySelector('[data-export-character]').click();})()`);
    await waitFor('window.mockSaved.filter(row=>row.character).length===1');assert(await evaluate(`(()=>{const row=window.mockSaved.find(row=>row.character),c=row.json,b=window.mockStoredBooks[c.data.extensions.world];return b&&c.data.character_book.name===c.data.extensions.world&&c.data.first_mes==='你好'&&c.data.extensions.regex_scripts[0].unknown.preserve===7&&Object.values(b.entries).some(e=>e.disable)})()`),'imported PNG binds its saved worldbook, greeting and scoped regex');
    assert.equal(await evaluate('window.hostContext.characters.length'),1);
    console.log('Character/worldbook copies and explicit new host assets passed; originals preserved');
    await waitFor(`window.hostContext.extensionSettings.qingli_workshop.mode==='independent'`);
    assert.equal(await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow;Object.assign(w.state.settings,{apiBase:location.origin+'/mock/v1',apiKey:'independent-test',model:'test'});return w.qingliV86.robustCallApi('独立接口测试',{singleRequest:true,writingRules:true});})()`),'independent reply');
    assert(JSON.stringify(independentCalls.at(-1)).includes('星海港口'));assert(JSON.stringify(independentCalls.at(-1)).includes('LOCAL_EDITED_PRESET'));
    console.log('Independent API also receives edited local preset and global worldbook context');
    assert(await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow,c=new w.AbortController(),signal=c.signal;let added=0,removed=0;const add=signal.addEventListener.bind(signal),remove=signal.removeEventListener.bind(signal);signal.addEventListener=(...args)=>{added++;return add(...args)};signal.removeEventListener=(...args)=>{removed++;return remove(...args)};const r=await w.fetch(location.origin+'/mock/v1/chat/completions',{method:'POST',body:JSON.stringify({model:'sse-test',messages:[{role:'user',content:'流式测试'}],stream:true}),signal});return await w.qingliTextResponse.read(r)==='插件流式正文'&&added===removed;})()`),'plugin streaming finishes and removes cancellation listeners');

    for(const app of ['character','npc']){
        await evaluate(`(()=>{document.querySelector('[data-status]').textContent='正在准备';document.querySelector('[data-generation-goal]').value='生成星海港口的守卫';document.querySelector('[data-generate-${app}]').click();})()`);
        await waitFor(`document.querySelector('[data-status]').textContent.includes('已读取世界书并打开')`);
        const prefilled=await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;return {app:w.state.currentApp,world:w.buildPrompt().includes('星海港口')};})()`);
        assert.deepEqual(prefilled,{app,world:true},'generator receives full worldbook');
        await evaluate(`document.querySelector('.qw-assets-toggle').click()`);
    }
    await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;w.openApp('character');})()`);
    const generated=await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow;await w.generateCurrent();return w.state.currentOutput;})()`);
    assert(generated.includes('independent reply'),JSON.stringify({generated,diagnostic:await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;return {app:w.state.currentApp,session:w.state.generatorSessions?.character,status:w.document.getElementById('generatorRunStatus')?.textContent,out:w.document.getElementById('out')?.textContent}})()`)}));
    assert(JSON.stringify(independentCalls.at(-1)).includes('星海港口'));
    const savedId=await evaluate(`(async()=>{const w=document.querySelector('iframe').contentWindow;await w.saveCurrentToLibrary();return w.state.library[0].id;})()`);
    await evaluate(`document.querySelector('[data-refresh]').click()`);await waitFor(`Array.from(document.querySelector('[data-library]').options).some(o=>o.value===${JSON.stringify(savedId)})`);
    const generatedPackageId=await evaluate(`(async()=>{
      window.mockGenerate=async messages=>{window.mockCalls.push(messages);const prompt=messages.map(m=>m.content).join('\\n');if(prompt.includes('本次固定七步'))return JSON.stringify(prompt.includes('卡面字段')||prompt.includes('检查下面角色卡字段')?{fields:{name:'星海守卫项目',description:'港口守卫的故事',first_mes:'守卫向{{user}}抬手示意。'}}:{entries:[{comment:'星海安排',keys:['星海'],content:'星海港口守卫维护秩序。'}]});return '来自酒馆连接的测试回复';};
      const w=document.querySelector('iframe').contentWindow,c=w.qingliWorkshopController,p=await c.execute('project.create',{name:'星海守卫项目',goal:'依据星海港口背景创建角色卡'});await c.execute('project.mount',{projectId:p.projectId,libraryIds:[${JSON.stringify(savedId)}]});const result=await c.execute('project.fuse',{projectId:p.projectId});return result.libraryId;
    })()`);
    await evaluate(`document.querySelector('[data-refresh]').click()`);await waitFor(`Array.from(document.querySelector('[data-library]').options).some(o=>o.value===${JSON.stringify(generatedPackageId)})`);
    await evaluate(`document.querySelector('[data-library]').value=${JSON.stringify(generatedPackageId)};document.querySelector('[data-export-character]').click()`);
    await waitFor('window.mockSaved.filter(row=>row.character).length===2');assert.equal(await evaluate('window.mockSaved.filter(row=>row.character).at(-1).upload.type'),'image/png');
    console.log('Worldbook-based character/NPC prefill and real character-generator model dispatch passed');

    await evaluate(`(()=>{window.mockGenerate=()=>new Promise(resolve=>window.resolveStopped=resolve);const w=document.querySelector('iframe').contentWindow;window.__cancelledReply=w.qingliV86.robustCallApi('取消测试',{singleRequest:true}).then(()=>false,e=>e.name==='AbortError');})()`);
    for(let i=0;i<50&&!independentCalls.some(row=>row.messages.some(m=>m.content.includes('取消测试')));i++)await delay(50);await evaluate(`document.querySelector('[data-stop]').click()`);
    assert(await evaluate('window.__cancelledReply'));assert.equal(await evaluate('window.mockStops'),0);
    await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;w.localStorage.setItem('persistent-test','saved');document.querySelector('[data-close]').click();})()`);
    assert.equal(await evaluate(`document.querySelector('dialog').open`),false);
    assert.equal(await evaluate(`document.documentElement.classList.contains('qingli-workshop-open')`),false);
    await evaluate('qingliWorkshopExtension.open()');
    assert.equal(await evaluate(`document.querySelector('iframe').contentWindow.localStorage.getItem('persistent-test')`),'saved');
    for(const [width,height]of [[390,844],[1280,900]]){
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
        assert(await evaluate(`(()=>{const d=document.querySelector('dialog'),r=d.getBoundingClientRect();return d.scrollWidth<=d.clientWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;})()`));
    }
    await evaluate(`(()=>{window.layoutAssetsWereOpen=!document.querySelector('.qw-assets').hidden;if(window.layoutAssetsWereOpen)document.querySelector('.qw-assets-toggle').click();const style=document.createElement('style');style.id='host-layout-conflicts';style.textContent='dialog[open]{display:flex!important;flex-direction:row!important;padding:24px!important;transform:translateX(50px)!important} dialog>div{max-width:90px!important} header{position:absolute!important;width:24px!important} iframe{width:70%!important;margin-left:90px!important;position:absolute!important} .menu_button{width:20px!important;white-space:normal!important;writing-mode:vertical-rl!important}';document.head.appendChild(style);})()`);
    for(const [width,height]of [[390,844],[1280,900]]){
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});await delay(80);
        const geometry=await evaluate(`(()=>{const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom}},dialog=rect('dialog'),header=rect('.qw-header'),frame=rect('.qw-frame'),buttons=[...document.querySelectorAll('.qw-header button')].map(b=>({width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height,writing:getComputedStyle(b).writingMode}));return {dialog,header,frame,buttons};})()`);
        assert(geometry.frame.width>width-40&&geometry.frame.height>height/2,JSON.stringify(geometry));
        assert(geometry.frame.y>=geometry.header.bottom-1&&geometry.frame.bottom<=height+1,JSON.stringify(geometry));
        assert(geometry.header.height<110&&geometry.buttons.every(b=>b.width>=36&&b.height<60&&b.writing==='horizontal-tb'),JSON.stringify(geometry));
    }
    const desktopShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(root,'.test-output','desktop-layout.png'),Buffer.from(desktopShot.data,'base64'));
    console.log('Host CSS conflict: horizontal header controls and full iframe passed at phone/desktop widths');
    await evaluate(`if(window.layoutAssetsWereOpen)document.querySelector('.qw-assets-toggle').click()`);
    await evaluate(`document.querySelector('.qw-assets-toggle').click()`);
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await delay(200);
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(root,'.test-output','browser.png'),Buffer.from(shot.data,'base64'));
    const expectedLibraryCount=await evaluate(`document.querySelector('iframe').contentWindow.state.library.length`);
    await evaluate(`document.querySelector('[data-close]').click()`);await send('Page.reload',{ignoreCache:true});
    await waitFor('!!window.qingliWorkshopExtension');await evaluate('qingliWorkshopExtension.open()');await waitFor(`document.querySelector('[data-status]').textContent==='工坊已就绪'`);
    assert.equal(await evaluate(`document.querySelector('iframe').contentWindow.localStorage.getItem('persistent-test')`),'saved');
    assert.equal(await evaluate(`document.querySelector('iframe').contentWindow.state.library.length`),expectedLibraryCount);
    assert.equal(await evaluate(`document.querySelector('iframe').contentWindow.state.settings.model`),'test','custom model configured inside workshop survives reload');
    assert(await evaluate(`document.querySelector('iframe').contentWindow.state.settings.tavernWritingPreset.prompts.some(row=>row.content==='LOCAL_EDITED_PRESET'&&row.enabled)`),'console preset edits persist across reload');
    assert.equal(await evaluate(`window.mockCalls.length`),0,'never dispatches to Tavern current model');
    assert(await evaluate(`(()=>{const w=document.querySelector('iframe').contentWindow;return w.qingliProjects.store().projects.some(p=>p.stSource?.avatar==='test.png'&&p.materialIds.filter(id=>w.state.library.some(i=>i.id===id&&i.groupedCardMaterial)).length===3)})()`),'three grouped card materials persist across reload');
    const previousScope=await evaluate(`window.hostContext.extensionSettings.qingli_workshop.scope`);
    await evaluate(`(async()=>{const module=await import('/scripts/extensions/third-party/qingli-workshop/index.js');module.onDisable();window.hostContext.extensionSettings.qingli_workshop={scope:crypto.randomUUID(),mode:'host'};module.onEnable();module.open();})()`);
    await waitFor(`document.querySelector('[data-status]').textContent==='工坊已就绪'`);
    assert.equal(await evaluate(`document.querySelector('iframe').contentWindow.state.library.length`),state.libraryCount);
    assert.equal(await evaluate(`document.querySelector('iframe').contentWindow.qingliProjects.store().projects.length`),0,'project database is scoped per host user');
    assert.equal(await evaluate(`document.querySelector('iframe').contentWindow.localStorage.getItem('persistent-test')`),null);
    const fusionCases=fs.readFileSync(path.join(root,'tests/fusion-stream-regressions.js'),'utf8');
    console.log('Fusion stream regressions:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(fusionCases)})`));
    const fusionFormatCases=fs.readFileSync(path.join(root,'tests/fusion-format-regressions.js'),'utf8');
    console.log('Fusion format regressions:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(fusionFormatCases)})`));
    const presetCases=fs.readFileSync(path.join(root,'tests/writing-preset-regressions.js'),'utf8');
    console.log('Writing preset regressions:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(presetCases)})`));
    const outputCases=fs.readFileSync(path.join(root,'tests/generation-output-regressions.js'),'utf8');
    console.log('Output completeness regressions:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(outputCases)})`));
    for(const filename of ['assistant-output-regressions.js','all-output-regressions.js','startup-worldbook-selection.js']){
        const cases=fs.readFileSync(path.join(root,'tests',filename),'utf8');
        console.log(filename+':',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(cases)})`));
    }
    const regressionCases=fs.readFileSync(path.join(root,'tests/generation-regressions.js'),'utf8');
    console.log('Community generation regressions:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(regressionCases)})`));
    const previewCases=fs.readFileSync(path.join(root,'tests/regex-preview-regressions.js'),'utf8');
    console.log('Card preview regressions:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(previewCases)})`));
    const formatCases=fs.readFileSync(path.join(root,'tests/card-format-regressions.js'),'utf8');
    console.log('Card format regressions:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(formatCases)})`));
    const optimizationCases=fs.readFileSync(path.join(root,'tests/workshop-optimization.js'),'utf8');
    console.log('Workshop optimization:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(optimizationCases)})`));
    await evaluate(`document.querySelector('iframe').contentWindow.__optimizationResume=true`);
    console.log('Workshop extraction resume:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(optimizationCases)})`));
    const mapCases=fs.readFileSync(path.join(root,'tests/story-map-regressions.js'),'utf8');
    await evaluate(`document.querySelector('iframe').contentWindow.__optimizationResume=false`);
    console.log('Story and map workflows:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(mapCases)})`));
    await evaluate(`document.querySelector('iframe').contentWindow.__optimizationResume=true`);
    console.log('Map saved state:',await evaluate(`document.querySelector('iframe').contentWindow.eval(${JSON.stringify(mapCases)})`));
    await evaluate(`(async()=>{const module=await import('/scripts/extensions/third-party/qingli-workshop/index.js');module.onDisable();return true;})()`);
    assert.equal(await evaluate(`!!document.querySelector('dialog')`),false);
    assert.equal(await evaluate(`document.getElementById('host-chat').textContent`),'Host chat remains untouched');
    await evaluate(`(()=>{const probe=document.createElement('iframe');probe.id='direct-open-probe';probe.src='/scripts/extensions/third-party/qingli-workshop/app/index.html';document.body.appendChild(probe);})()`);
    await delay(500);
    assert(await evaluate(`(()=>{const w=document.getElementById('direct-open-probe').contentWindow;return !w.state&&w.document.body.textContent.includes('请从酒馆扩展菜单打开')&&localStorage.getItem('qingli_universe_mobile_v8_full_original_tags')==='HOST ORIGINAL';})()`));
    console.log('Stop, close/reopen, reload, per-user databases, responsive layout and disable cleanup passed');
}finally{
    socket?.close();for(const task of pending.values())clearTimeout(task.timer);chrome.kill();await new Promise(resolve=>server.close(resolve));
}
