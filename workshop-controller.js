export const GENERATORS={world:'世界观',user:'User 人设',character:'角色',npc:'NPC',ensemble:'群像',integrated:'综合',story:'剧情',novel:'小说',stylegen:'文风',greeting:'开场白',regex:'正则',beauty:'美化',htmlgen:'HTML',illustration:'插图'};
export const TOOL_CATALOG=[
 ['tavern.worldbooks','列出酒馆所有世界书，包含是否为全局启用书籍',{}],
 ['tavern.worldbook.read','读取指定世界书全文',{name:'准确书名'}],
 ['tavern.worldbook.import','读取世界书并完整保存到工坊资料库',{name:'准确书名'}],
 ['tavern.characters','列出酒馆所有角色卡',{}],
 ['tavern.character.import','读取角色卡，导入为创作项目并拆分角色、世界书、开场白与正则',{avatar:'列表中的 avatar'}],
 ['tavern.chats','列出任意角色的聊天存档',{avatar:'角色 avatar'}],
 ['tavern.memory.read','读取角色指定存档的标准总结和接入的记忆提供器',{avatar:'角色 avatar',chatId:'明确的存档 ID；当前角色可留空'}],
 ['tavern.memory.import','读取聊天总结并保存到工坊资料库',{avatar:'角色 avatar',chatId:'存档 ID'}],
 ['tavern.character.memory.import','读取指定角色存档里的柏宝书/酒馆总结/数据库状态并与角色卡分开保存',{avatar:'角色 avatar',chatId:'角色对应的记忆存档 ID'}],
 ['library.list','列出工坊资料库所有资料',{}],
 ['library.read','读取任意工坊资料全文',{id:'资料 ID'}],
 ['library.save','新建一份工坊资料',{title:'内容标题',type:'worldbook|character|user|npc|story|integrated|skill',content:'完整正文'}],
 ['assistant.mount','将任意资料挂载到当前助理',{libraryIds:['资料 ID']}],
 ['generator.prepare','将任意资料挂载到任意生成器并填写目标',{target:'生成器 ID',libraryIds:['资料 ID'],goal:'生成目标'}],
 ['generator.run','实际运行任意生成器，挂载指定资料并保存生成结果',{target:'生成器 ID',libraryIds:['资料 ID'],goal:'完整生成目标'}],
 ['project.list','列出创作项目和项目组合包 ID',{}],
 ['project.create','新建创作项目',{name:'项目名称',goal:'创作需求'}],
 ['project.mount','将资料库材料关联到指定创作项目',{projectId:'真实项目 ID',libraryIds:['真实资料 ID']}],
 ['project.fuse','分七步融合项目，保存结构化角色卡组合包',{projectId:'真实项目 ID'}],
 ['tavern.character.create','把项目组合包新建为酒馆角色卡；须先在操作台上传该组合包的封面',{libraryId:'项目组合包 ID'}],
 ['tavern.worldbook.create','将生成资料新建为酒馆世界书',{libraryId:'资料 ID',name:'新世界书名称'}],
 ['tavern.worldbook.append','把生成内容作为新增条目追加到指定世界书，保留原条目',{name:'目标世界书准确名称',libraryIds:['资料 ID']}],
];
const HOST_TOOLS=new Set(TOOL_CATALOG.filter(tool=>tool[0].startsWith('tavern.')).map(tool=>tool[0]));
let adapter,legacySend,busy=false;
const q=id=>document.getElementById(id);
const data=()=>window.state.assistantData;
const library=()=>window.state.library||[];
const id=prefix=>prefix+'_'+crypto.randomUUID();
const text=value=>String(value??'').trim();
const body=item=>text(item?.fullContent||item?.content||item?.summary);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const person=()=>data().activeId==='default'?data().defaultPersona||{}:(data().custom||[]).find(p=>p.id===data().activeId)||{};
const history=()=>data().messages[data().activeId||'default']||=[];
const render=()=>window.qingliV92AssistantChatStudio?.render?.();
function save(){window.saveState?.();}
async function persist(item){await window.qingliLibraryPersistenceV26?.persistLibrary?.(item?.id);save();}
function selectedItems(ids){
    if(!Array.isArray(ids))throw new Error('libraryIds 必须为资料 ID 数组');
    return ids.map(value=>{const item=library().find(item=>item.id===value);if(!item)throw new Error('资料不存在：'+value);return item;});
}
function referenceText(items){return items.map(item=>'【挂载资料｜'+item.title+'｜'+item.id+'】\n'+body(item)).join('\n\n');}
function attachReferences(items){
    if(typeof currentRefs!=='undefined')currentRefs=items.length?[{id:'qingli-mounted-bundle',type:'integrated',title:items.map(item=>item.title).join('、'),mode:'强制遵守',fullContent:referenceText(items),summary:'本次选择 '+items.length+' 份资料'}]:[null,null,null,null,null];
    window.renderRefViews?.();
}
function fillGenerator(target,goal){
    const fields={world:['world_goal'],user:['goal','extra'],character:['goal','coreHook','extra'],npc:['npcNeed','npcProject','npcCustom'],ensemble:['goal','groupHook'],integrated:['integratedGoal','mergeNote'],story:['storyGoal','storyExisting'],novel:['novelNote'],stylegen:['styleSourceText','styleExtra'],greeting:['pwGenNeed'],regex:['pwGenNeed'],beauty:['beautyNeed'],htmlgen:['htmlGenNeed'],illustration:['illustrationNeed']}[target]||[];
    const field=fields.map(q).find(node=>node?.matches('textarea,input'))||document.querySelector('#appContent textarea:not([data-tag-custom])');
    if(!field)throw new Error('生成器主要信息框未找到：'+target);
    field.value=goal;field.dispatchEvent(new Event('input',{bubbles:true}));
    return field.id;
}
export async function execute(tool,args={}){
    if(HOST_TOOLS.has(tool))return adapter.request('tool',{tool,args});
    if(tool==='library.list')return library().map(item=>({id:item.id,title:item.title,type:item.type,summary:item.summary||''}));
    if(tool==='library.read'){const item=selectedItems([args.id])[0];return {id:item.id,title:item.title,type:item.type,fullContent:body(item)};}
    if(tool==='project.cover'){const {setCover}=await import('./tavern-projects.js');return setCover(args.libraryId,args.dataUrl);}
    if(tool.startsWith('project.')){
        const api=window.qingliProjects;await api.initialize();
        if(tool==='project.list')return api.store().projects.map(p=>({id:p.id,name:p.name,packageId:p.packageId,materialIds:p.materialIds}));
        if(tool==='project.create'){if(!text(args.name))throw Error('项目名称不能为空');const p=api.makeProject(args.name);p.need=text(args.goal);save();await window.qingliProjectStore.flush();return {projectId:p.id,name:p.name};}
        const p=api.project(args.projectId);if(!p)throw Error('创作项目不存在');
        if(tool==='project.mount'){const items=selectedItems(args.libraryIds);p.materialIds=[...new Set([...p.materialIds,...items.map(i=>i.id)])];save();await window.qingliProjectStore.flush();return {projectId:p.id,mounted:items.map(i=>({id:i.id,title:i.title}))};}
        if(tool==='project.fuse'){api.store().activeId=p.id;const result=await api.fuse({onProgress:message=>{const pending=history().findLast(m=>m.pending&&m.toolOrchestrator);if(pending){pending.text=message;render();}}});if(!result?.ok)throw Error(result?.error||'项目融合未完成');return result;}
    }
    if(tool==='library.save'){
        if(!text(args.title)||!text(args.content))throw new Error('新资料缺少标题或正文');
        const item={id:id('library'),title:args.title,type:args.type||'integrated',fullContent:args.content,summary:text(args.content).slice(0,200),sourceApp:'皊咪酒馆工具',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
        library().unshift(item);await persist(item);return {libraryId:item.id,title:item.title,status:'saved'};
    }
    if(tool==='assistant.mount'){
        const items=selectedItems(args.libraryIds);person().knowledgeIds=[...new Set([...(person().knowledgeIds||[]),...items.map(item=>item.id)])];save();return {mounted:items.map(item=>({id:item.id,title:item.title}))};
    }
    if(tool==='generator.prepare'||tool==='generator.run'){
        if(!Object.hasOwn(GENERATORS,args.target))throw new Error('未知生成器：'+args.target);
        const items=selectedItems(args.libraryIds||[]),goal=text(args.goal);
        if(!goal)throw new Error('请填写生成目标');
        if(tool.endsWith('.prepare')){
            window.openApp(args.target);await new Promise(resolve=>setTimeout(resolve,300));
            attachReferences(items);const field=fillGenerator(args.target,goal+'\n\n'+referenceText(items));
            data().generatorMounts ||= {};data().generatorMounts[args.target]=items.map(item=>item.id);save();return {target:args.target,field,mounted:items.map(item=>item.id),status:'prepared'};
        }
        const runner=window.qingliV87;
        if(typeof runner?.runGeneratorFromAssistant!=='function')throw new Error('生成器执行器未加载');
        if(window.state.currentApp!=='assistant')window.qx2OpenChat(data().activeId||'default');
        data().generatorMounts ||= {};data().generatorMounts[args.target]=items.map(item=>item.id);
        await runner.runGeneratorFromAssistant(args.target,goal+'\n\n'+referenceText(items),message=>{const pending=history().findLast(message=>message.pending&&message.toolOrchestrator);if(pending){pending.text=message;render();}});
        const receipt=runner.getLastGeneratorRun?.();
        if(!receipt?.ok||!receipt.saved||!receipt.libraryIds?.length)throw new Error('生成器没有返回成功保存回执');
        return {...receipt,library:receipt.libraryIds.map(value=>{const item=library().find(item=>item.id===value);return {id:value,title:item?.title,type:item?.type};})};
    }
    if(tool==='app.console'){await openConsole();return true;}
    throw new Error('未知工坊工具：'+tool);
}

function planJSON(raw){
    const source=text(raw).replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');
    for(let start=source.indexOf('{');start>=0;start=source.indexOf('{',start+1)){
        let depth=0,inString=false,escaped=false;
        for(let index=start;index<source.length;index++){
            const char=source[index];
            if(inString){if(escaped)escaped=false;else if(char==='\\')escaped=true;else if(char==='"')inString=false;continue;}
            if(char==='"'){inString=true;continue;}
            if(char==='{')depth++;
            else if(char==='}'&&--depth===0){
                try{const value=JSON.parse(source.slice(start,index+1));if(value&&typeof value.tool==='string')return value;}catch{}
                break;
            }
        }
    }
    throw new Error('没有解析出可执行的工具计划');
}
function worldbookFallback(request,steps){
    const inventory=steps.find(step=>step.tool==='tavern.worldbooks')?.result;
    if(!Array.isArray(inventory))return null;
    const selected=inventory.find(book=>book.name&&request.includes(book.name));
    if(selected&&/(读取|查看|导入|保存|读一下)/.test(request)&&!/(生成|创建|追加|挂载)/.test(request))return {tool:'tavern.worldbook.import',args:{name:selected.name}};
    const names=inventory.map(book=>(book.global?'全局':'')+'《'+book.name+'》').join('、');
    if(/(?:能不能|能否|可以|帮我|请|读取|查看|列出|有哪些|什么)/.test(request))return {tool:'done',args:{},reply:inventory.length?'可以，本咪已经读取酒馆书目。找到 '+inventory.length+' 本：'+names+'。告诉本咪要读哪一本，或直接说要依据它生成什么。':'本咪已读取酒馆书目，但当前没有找到可用世界书。请确认酒馆世界书已保存后刷新列表。'};
    return null;
}
function compact(value){
    const copy=structuredClone(value);
    function walk(node){if(!node||typeof node!=='object')return;for(const key of Object.keys(node)){if(typeof node[key]==='string'&&node[key].length>30000)node[key]=node[key].slice(0,30000)+'\n[正文较长，可继续调用 library.read 读取或直接使用已保存资料 ID]';else walk(node[key]);}}
    walk(copy);return copy;
}
async function orchestrate(request){
    const log=history(),user={id:id('message'),role:'user',text:request,createdAt:new Date().toISOString()},pending={id:id('message'),role:'assistant',text:'正在读取和处理资料…',pending:true,toolOrchestrator:true,createdAt:new Date().toISOString()};
    log.push(user,pending);save();render();const steps=[],seen=new Set();
    try{
        if(/(?:酒馆|SillyTavern).{0,16}(?:全局)?世界书|(?:全局)?世界书.{0,16}(?:酒馆|SillyTavern)/i.test(request)){
            pending.text='正在读取酒馆世界书列表…';render();
            const result=await execute('tavern.worldbooks');
            const args={};seen.add(JSON.stringify(['tavern.worldbooks',args]));
            steps.push({tool:'tavern.worldbooks',args,ok:true,result});
        }
        for(let turn=0;turn<12;turn++){
            const p=person(),prompt=['你是皊咪的真实工具执行规划器。只能选择给出的工具；每次执行一个步骤，再根据真实回执继续。','目标是完整完成用户要求的读取、保存、挂载、生成和导入链路，不得把“我会做”当作已完成。没有必要工具时返回 chat。完成后返回 done 和自然中文 reply。','只返回 JSON：{"tool":"工具名|done|chat","args":{},"reply":"最终回复"}。工具参数中的资料 ID、角色 avatar、chatId、世界书名都必须来自实际回执或用户明确指定。','酒馆世界书请求优先使用 tavern.worldbooks 和 tavern.worldbook.read/import；不要把酒馆书名拿去 library.list/library.read 搜索。已有世界书列表回执时，准确使用其中的 name/global 字段。角色卡记忆请求先列出 tavern.chats，再使用 tavern.character.memory.import；记忆读取包含柏宝书的 chat_metadata.baibai_book 总结森林、message.extra.bbs_leaf 单楼摘要和当前聊天可用的柏宝书/数据库公开 API。','生成前先把所需世界书、角色卡和记忆保存到工坊资料库，再把回执中的 libraryId 显式交给 generator.run。世界书不是每轮强制规则，只有本轮任务要求时才读取。使用生成器回执中的新资料 ID 导出角色卡或追加世界书。','tavern.worldbook.append 只新增条目。没有明确目标世界书或角色/存档重名时，以 done 提出准确的澄清问题，不要随意选择。','可用生成器：'+JSON.stringify(GENERATORS),'工具：'+JSON.stringify(TOOL_CATALOG),'人格：'+text(p.persona),'长期记忆：'+text(p.memory)+'\n'+text(p.memorySummary),'近期聊天：'+log.filter(message=>!message.pending&&!message.stickerId).slice(-16).map(message=>message.role+'：'+text(message.text)).join('\n'),'工坊已挂载资料：'+referenceText(selectedItems(p.knowledgeIds||[])),'当前用户任务：'+request,'本次已执行的步骤与真实回执：'+JSON.stringify(compact(steps))].join('\n\n');
            let plan;
            try{plan=planJSON(await window.qingliV86.robustCallApi(prompt+'\n角色卡仅允许从项目组合包导出。普通生成结果需通过 project.create、project.mount、project.fuse 建立组合包后，使用组合包回执的 libraryId 导出。导出前必须由用户在操作台上传封面；缺少封面时明确提示上传，不能编造或跳过。',{singleRequest:true,timeout:60000,temperature:.1}));}
            catch(error){
                plan=worldbookFallback(request,steps);
                if(!plan){
                    if(steps.length){pending.text='本咪已完成酒馆资料读取，但这一轮计划格式异常，尚未执行后续操作。你可以直接说出要读取的书名或要生成的内容。';delete pending.pending;pending.toolExecution={target:'tavern_workshop',status:'needs_clarification',steps,plannerError:error.message};return {messages:log.slice(log.indexOf(user)+1)};}
                    log.splice(log.indexOf(user),2);return {fallback:true};
                }
            }
            if(plan.tool==='chat'&&!steps.length){log.splice(log.indexOf(user),2);return {fallback:true};}
            if(plan.tool==='done'||plan.tool==='chat'){
                pending.text=text(plan.reply)||(steps.length?'任务已执行，结果已保存。':'请补充具体的世界书或角色名称。');
                const failed=steps.filter(step=>step.ok===false);if(failed.length)pending.text+='\n尚未完成：'+failed.map(step=>step.error).join('；');
                delete pending.pending;pending.toolExecution={target:'tavern_workshop',status:failed.length?'partial':steps.length?'succeeded':'needs_clarification',steps};return {messages:log.slice(log.indexOf(user)+1)};
            }
            if(!TOOL_CATALOG.some(tool=>tool[0]===plan.tool))throw new Error('模型选择了不可用工具：'+plan.tool);
            const signature=JSON.stringify([plan.tool,plan.args||{}]);
            if(seen.has(signature))throw new Error('同一个工具步骤重复执行，已停止以避免重复保存');
            seen.add(signature);pending.text='正在'+TOOL_CATALOG.find(tool=>tool[0]===plan.tool)[1]+'…';render();
            let result;
            try{result=await execute(plan.tool,plan.args||{});steps.push({tool:plan.tool,args:plan.args||{},ok:true,result});}
            catch(error){steps.push({tool:plan.tool,args:plan.args||{},ok:false,error:error.message});}
            if(result){const ids=result.libraryIds||[result.libraryId].filter(Boolean);if(ids.length)pending.libraryRefs=[...new Map([...(pending.libraryRefs||[]),...ids.map(value=>{const item=library().find(row=>row.id===value);return item?{id:value,title:item.title,type:item.type}:null}).filter(Boolean)].map(row=>[row.id,row])).values()];}
        }
        throw new Error('已达到本次工具步骤上限，请根据已完成回执继续');
    }catch(error){pending.text='本次处理未完成：'+error.message;delete pending.pending;pending.toolExecution={target:'tavern_workshop',status:'failed',steps};return {messages:[pending]};}
    finally{save();render();}
}
function needTools(request){return /酒馆|全局世界书|聊天总结|记忆|柏宝书|黑神话数据库|角色卡|挂载|新增条目|追加条目|(?:资料库|资料).{0,30}(?:生成器|生成)|(?:生成器|生成).{0,30}(?:资料库|资料)/i.test(request);}
async function send(){
    if(busy)return;
    const input=q('assistantInput'),request=text(input?.value);
    if(!request||!needTools(request))return legacySend();
    busy=true;input.value='';
    try{const result=await orchestrate(request);if(result.fallback){q('assistantInput').value=request;return await legacySend();}return result;}
    finally{busy=false;}
}
function mediaMessage(message){
    const sticker=(data().stickers||[]).find(sticker=>sticker.id===message.stickerId);
    return {...structuredClone(message),stickerSrc:sticker?new URL(sticker.src,document.baseURI).href:undefined};
}
export async function sendNative({text:request,chatId}){
    if(busy||data().nativeSendBusy)throw new Error('皊咪正在处理另一项任务，请稍后再发送');
    data().nativeSendBusy=true;
    try{
        window.qx2OpenChat('default');
        data().nativeConversations ||= {};
        const key=String(chatId||'default'),existing=data().nativeConversations[key];
        if(existing)window.qx2RestoreConversation?.(existing);else{window.qx2NewConversation?.();data().nativeConversations[key]=data().conversations?.default?.activeId;}
        const log=history(),before=new Set(log.map(message=>message.id));
        q('assistantInput').value=request;await window.qx2Send();
        return {messages:history().filter(message=>message.role==='assistant'&&!message.pending&&!before.has(message.id)).map(mediaMessage)};
    }finally{delete data().nativeSendBusy;save();}
}
function fixAssets(){
    const d=data();
    if(d.defaultPersona&&/^\/?(?:\.\/)?icons\/qingmi-avatar\.jpg$/.test(d.defaultPersona.avatar||''))d.defaultPersona.avatar=new URL('icons/qingmi-avatar.jpg',document.baseURI).href;
    const files=['00EEDE9A2D4B0B00B6A951326C81866C.jpg','14C03343F0A0D19E6A5478C2DD6D77B9.jpg','17A90B686BB61A5C06A69DE9E42509DB.jpg','1B294C456213FD9D5E9630B4AA6E1040.jpg','25F95623A62CC055939B6C84E1BE255F.jpg','294FD574B2649409CA015608C27C6AD0.jpg','33C42E67388E006B811A447691FBC247.jpg','3427E3E58A70E5DBDC5B9267C0B3F6D2.jpg','4DFBEF2479B552C1715D54BD36C4001C.jpg','61AEC154DABC41C9CF5A6AD9914D6634.jpg'];
    const external=new Map();let sequence=0;
    for(const sticker of d.stickers||[]){
        if(/^qingmi_word_sticker_/.test(sticker.id)&&/^https?:/.test(sticker.src||'')){
            if(!external.has(sticker.src))external.set(sticker.src,new URL('icons/qingmi-stickers/'+files[sequence++%files.length],document.baseURI).href);
            sticker.src=external.get(sticker.src);
        }else if(/^\/?(?:\.\/)?icons\//.test(sticker.src||''))sticker.src=new URL(sticker.src.replace(/^\//,''),document.baseURI).href;
    }
    save();
}

export async function install(connection){
    adapter=connection;
    const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./workshop.css',import.meta.url).href;document.head.appendChild(css);
    fixAssets();legacySend=window.qx2Send;window.qx2Send=send;window.qx2ReliableSend=send;
    const previousContext=window.qingliGetActiveSendContext;window.qingliGetActiveSendContext=()=>busy?{toolOrchestrator:true}:previousContext?.();
    function launcher(){
        const grid=q('appGrid');if(!grid)return;
        let button=q('qingliTavernConsoleApp');
        if(!button){button=document.createElement('button');button.id='qingliTavernConsoleApp';button.className='appCard';button.dataset.app='tavern-console';button.innerHTML='<div class="appIcon blueIcon">酒</div><div class="appName">酒馆操作台</div><div class="appDesc">读取、保存、挂载与生成</div>';button.onclick=()=>openConsole();}
        const tutorial=grid.querySelector('[data-app="tutorial"]'),next=tutorial?tutorial.nextElementSibling:grid.firstElementChild;
        if(next!==button)grid.insertBefore(button,next);
    }
    launcher();const grid=q('appGrid');if(grid)new MutationObserver(()=>{launcher();}).observe(grid,{childList:true});
    const home=window.goHome;window.goHome=function(){const result=home.apply(this,arguments);launcher();return result;};
    window.qingliWorkshopController={execute,sendNative,openConsole};
}

async function openConsole(){
    const {renderConsole}=await import('./workshop-ui.js');
    return renderConsole({adapter,execute,library,person,escape,GENERATORS,save,launcher:{get:()=>adapter.request('launcher.get'),preset:()=>adapter.request('launcher.preset'),set:payload=>adapter.request('launcher.set',payload)}});
}
