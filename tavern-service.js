export function extractChatMemory(chat) {
    const records=Array.isArray(chat)?chat.filter(row=>row?.deleted!==true&&row?.is_deleted!==true):[];
    const header=records.find(record=>record?.chat_metadata)?.chat_metadata||{};
    const summaries=[];
    for(let i=records.length-1;i>=0;i--){
        const memory=records[i]?.extra?.memory;
        if(typeof memory==='string'&&memory.trim()){summaries.push({source:'SillyTavern Summarize',messageIndex:i,content:memory});break;}
    }
    for(const key of ['summary','memory','chat_summary','long_term_memory']){
        if(typeof header[key]==='string'&&header[key].trim())summaries.push({source:'chat_metadata.'+key,content:header[key]});
    }
    const baibai=header.baibai_book;
    if(baibai&&typeof baibai==='object'){
        const nodes=Array.isArray(baibai.summaries)?baibai.summaries.filter(node=>node&&typeof node.text==='string'&&node.text.trim()):[];
        const children=new Set(nodes.flatMap(node=>Array.isArray(node.childIds)?node.childIds:[]));
        const roots=nodes.filter(node=>!children.has(node.id));
        const selected=roots.length?roots:nodes;
        selected.sort((a,b)=>(Number(a.floorStart)||0)-(Number(b.floorStart)||0)||(Number(a.createdAt)||0)-(Number(b.createdAt)||0));
        for(const node of selected)summaries.push({source:'柏宝书 总结 L'+(Number(node.level)||1),content:node.text});
        const summarizedIds=new Set(nodes.flatMap(node=>Array.isArray(node.childIds)?node.childIds:[]));
        for(let i=0;i<records.length;i++){
            const message=records[i],leaf=message?.extra?.bbs_leaf;
            if(!leaf||message?.extra?.bbs_omit||typeof leaf.text!=='string'||!leaf.text.trim())continue;
            if((Number(leaf.swipe)||0)!==(Number(message.swipe_id)||0)||summarizedIds.has(leaf.id))continue;
            summaries.push({source:'柏宝书 单楼摘要',messageIndex:i,content:leaf.text});
        }
    }
    const tableSnapshots=new Map();
    for(let i=0;i<records.length;i++){
        const message=records[i];
        let value=message?.TavernDB_ACU_SummaryData;
        if(typeof value==='string'){try{value=JSON.parse(value)}catch{value=null}}
        if(value&&typeof value==='object'&&!Array.isArray(value))tableSnapshots.set('TavernDB_ACU_SummaryData',{label:'龙血玄黄数据库 摘要/大纲表',value,index:i});
    }
    for(const snapshot of tableSnapshots.values())summaries.push({source:snapshot.label+'（最近楼层 '+snapshot.index+'）',content:JSON.stringify(snapshot.value,null,2)});
    const memoryRows=records.filter(record=>record?.is_system===true&&!record?.extra?.bbs_omit);
    const missingBaiBai=memoryRows.filter(record=>!record?.extra?.bbs_leaf||((Number(record.extra.bbs_leaf.swipe)||0)!==(Number(record.swipe_id)||0)));
    const coverage=baibai?{complete:memoryRows.length===0||missingBaiBai.length===0,missingFloors:missingBaiBai.length}:null;
    return {summaries,metadata:header,messageCount:records.filter(record=>typeof record?.mes==='string').length,baibai:{present:!!baibai,version:baibai?.version||null,summaryNodes:Array.isArray(baibai?.summaries)?baibai.summaries.length:0,coverage}};
}

export function appendBookEntries(book, items, source) {
    const next=structuredClone(book);
    next.entries ||= {};
    const added=[];
    for(const item of items){
        let uid=Math.max(-1,...Object.keys(next.entries).filter(key=>/^\d+$/.test(key)).map(Number))+1;
        while(Object.hasOwn(next.entries,String(uid)))uid++;
        const entry={uid,key:[item.title||'工坊资料'],keysecondary:[],comment:item.title||'工坊资料',content:String(item.fullContent||item.content||''),constant:false,selective:true,disable:false,order:100,position:0,probability:100,useProbability:true,depth:4,displayIndex:Object.keys(next.entries).length,extensions:{qingli_workshop:{libraryId:item.id||'',source}}};
        if(!entry.content.trim())throw new Error('所选资料没有正文');
        next.entries[uid]=entry;added.push({uid,title:entry.comment});
    }
    return {book:next,added};
}

export class TavernService {
    constructor({context,worldModule,app,fetcher=(...args)=>fetch(...args)}){Object.assign(this,{context,worldModule,app,fetcher});this.memoryProviders=new Map();}
    headers(json=true){const headers={...this.context().getRequestHeaders()};if(!json)for(const key of Object.keys(headers))if(key.toLowerCase()==='content-type')delete headers[key];return headers;}
    async post(url,data){const response=await this.fetcher(url,{method:'POST',headers:this.headers(),body:JSON.stringify(data)});if(!response.ok)throw new Error('酒馆请求失败 '+response.status+'：'+url);return response.json();}
    async listBooks(){
        const context=this.context(),module=await this.worldModule();
        const names=context.getWorldInfoNames?.()||module.getWorldInfoNames?.()||module.world_names||[];
        const global=new Set(module.selected_world_info||module.getWorldInfoSettings?.().world_info?.globalSelect||[]);
        return names.map(name=>({name,global:global.has(name)}));
    }
    async readBook(name){
        const books=await this.listBooks();
        if(!books.some(book=>book.name===name))throw new Error('未找到酒馆世界书《'+name+'》，请先列出世界书确认名称');
        const source=this.context().loadWorldInfo?this.context():await this.worldModule();
        const book=await source.loadWorldInfo(name);
        if(!book?.entries)throw new Error('世界书正文读取失败：'+name);
        return {id:'st-worldbook-'+encodeURIComponent(name),type:'worldbook',title:name,fullContent:JSON.stringify({...structuredClone(book),name},null,2),sourceApp:'SillyTavern',stSource:{kind:'worldbook',name}};
    }
    async listCharacters(){return (this.context().characters||[]).map((person,id)=>({id:String(id),avatar:person.avatar,name:person.name||person.data?.name||'未命名角色'}));}
    async character(args){
        let people=await this.listCharacters();
        const found=people.filter(person=>args.avatar?person.avatar===args.avatar:args.id!==undefined?person.id===String(args.id):person.name===args.name);
        if(found.length!==1)throw new Error(found.length?'角色重名，请使用 avatar 或 id 指定':'没有找到指定角色，请先列出角色卡');
        const selected=found[0];await this.context().unshallowCharacter?.(selected.id);
        const person=this.context().characters[Number(selected.id)];
        return {selected,person};
    }
    async readCharacter(args){
        const {selected,person}=await this.character(args);
        const card=person.spec?structuredClone(person):{spec:'chara_card_v3',spec_version:'3.0',data:structuredClone(person.data||person)};
        return {id:'st-character-'+encodeURIComponent(selected.avatar),type:'character',title:selected.name,fullContent:JSON.stringify(card,null,2),sourceApp:'SillyTavern',stSource:{kind:'character',avatar:selected.avatar}};
    }
    async listChats(args){
        const {selected}=await this.character(args);
        const result=await this.post('/api/characters/chats',{avatar_url:selected.avatar,metadata:true});
        if(result?.error)return [];
        const rows=Array.isArray(result)?result:Object.values(result||{});
        const chats=rows.filter(row=>row?.file_name).map(row=>({avatar:selected.avatar,character:selected.name,chatId:String(row.file_name).replace(/\.jsonl$/i,''),messages:row.chat_items,updatedAt:row.last_mes,metadata:row.chat_metadata||{}}));
        const context=this.context(),activeAvatar=context.characters?.[context.characterId]?.avatar,activeChatId=String(context.getCurrentChatId?.()||context.chatId||'').replace(/\.jsonl$/i,'');
        if(activeAvatar===selected.avatar&&activeChatId&&!chats.some(chat=>chat.chatId===activeChatId))chats.unshift({avatar:selected.avatar,character:selected.name,chatId:activeChatId,messages:context.chat?.length||0,updatedAt:context.chat?.at?.(-1)?.send_date||'',metadata:context.chatMetadata||{},current:true});
        return chats;
    }
    async readMemory(args){
        const {selected}=await this.character(args),context=this.context();
        let chatId=args.chatId,chat;
        const activeChatId=String(context.getCurrentChatId?.()||context.chatId||'').replace(/\.jsonl$/i,'');
        if(chatId)chatId=String(chatId).replace(/\.jsonl$/i,'');
        const current=context.characters?.[context.characterId]?.avatar===selected.avatar&&(!chatId||chatId===activeChatId);
        if(current){chatId=chatId||activeChatId;chat=[{chat_metadata:context.chatMetadata||{}},...(context.chat||[])];}
        if(!chat){
            const sessions=await this.listChats({avatar:selected.avatar});
            if(!chatId&&sessions.length===1)chatId=sessions[0].chatId;
            if(!chatId)throw new Error(sessions.length?'该角色有多个聊天存档，请先列出存档并指定 chatId':'该角色没有聊天存档');
            if(!sessions.some(session=>session.chatId===chatId))throw new Error('没有找到指定聊天存档');
            const stored=await this.post('/api/chats/get',{avatar_url:selected.avatar,ch_name:selected.name,file_name:chatId});
            chat=Array.isArray(stored)?stored:Array.isArray(stored?.chat)?[{chat_metadata:stored.chat_metadata||stored.metadata||{}},...stored.chat]:Array.isArray(stored?.messages)?[{chat_metadata:stored.chat_metadata||stored.metadata||{}},...stored.messages]:null;
        }
        if(!Array.isArray(chat))throw new Error('酒馆聊天存档读取失败');
        const pluginSources=[];
        if(current){
            try{
                const history=globalThis.STBaiBaiBook?.getHistory?.();
                if(history?.text?.trim())pluginSources.push({source:'柏宝书公开 API · 剧情记忆',content:history.text});
                const snapshot=globalThis.STBaiBaiBook?.getSnapshot?.();
                if(snapshot)pluginSources.push({source:'柏宝书公开 API · 当前状态',content:JSON.stringify({coverage:snapshot.coverage,state:snapshot.state,protagonist:snapshot.protagonist,vars:snapshot.vars,items:snapshot.items,plans:snapshot.plans,scenes:snapshot.scenes,npcs:snapshot.npcs,lifeDetails:snapshot.lifeDetails},null,2)});
            }catch{}
            try{
                const database=globalThis.AutoCardUpdaterAPI;
                const story=database?.getStoryContext?.(24);
                if(typeof story==='string'&&story.trim())pluginSources.push({source:'龙血玄黄数据库 · 近期剧情',content:story});
                const tables=database?.exportTableAsJson?.();
                if(tables&&typeof tables==='object'&&Object.keys(tables).length)pluginSources.push({source:'龙血玄黄数据库 · 当前状态表',content:JSON.stringify(tables,null,2)});
            }catch{}
        }
        const memory=extractChatMemory(chat);
        for(const source of pluginSources){
            if(!memory.summaries.some(row=>row.source===source.source&&row.content===source.content))memory.summaries.push(source);
        }
        for(const [name,provider] of this.memoryProviders){const value=await provider({avatar:selected.avatar,chatId,chat,metadata:memory.metadata,character:selected});if(typeof value==='string'&&value.trim())memory.summaries.push({source:name,content:value});}
        return {character:selected,chatId,...memory};
    }
    async save(items){return this.app('import',{items,refreshSource:true});}
    async createCharacter(args){
        let exported=await this.app('export',{id:args.libraryId,kind:'character'});
        const embedded=exported.card?.data?.character_book;
        if(!Array.isArray(embedded?.entries)||!embedded.entries.length)throw Error('角色卡缺少可挂载的内嵌世界书');
        const names=new Set((await this.listBooks()).map(book=>book.name.toLowerCase()));
        const desired=String(embedded.name||exported.card.data.name+'-世界书').replace(/[\\/:*?"<>|]/g,'_').slice(0,100);let name=desired,count=1;
        while(names.has(name.toLowerCase()))name=desired+'（工坊 '+count+++'）';
        if(name!==embedded.name)exported=await this.app('export',{id:args.libraryId,kind:'character',bookName:name});
        const module=await this.worldModule();if(typeof module.convertCharacterBook!=='function')throw Error('当前酒馆不支持内嵌世界书转换，请升级酒馆');
        const book=module.convertCharacterBook(structuredClone(exported.card.data.character_book));
        await this.post('/api/worldinfo/edit',{name,data:book});
        const stored=await this.post('/api/worldinfo/get',{name});
        if(Object.keys(stored.entries||{}).length!==exported.card.data.character_book.entries.length||Object.values(book.entries).some(entry=>stored.entries?.[entry.uid]?.content!==entry.content))throw Error('内嵌世界书保存回读失败，未导入角色卡');
        await module.updateWorldInfoList?.();
        try{const receipt=await this.importCharacterCard(exported.card,exported.png);return {...receipt,worldbook:name,entries:embedded.entries.length,regexScripts:exported.card.data.extensions?.regex_scripts?.length||0};}
        catch(error){throw Error(error.message+'；配套世界书《'+name+'》已保存，可保留后重试')}
    }
    async importCharacterCard(data,png){
        const form=new FormData();
        const image=typeof png==='string'&&png.startsWith('data:')?await (await fetch(png)).blob():png;
        form.append('avatar',image?new File([image],'qingmi.png',{type:'image/png'}):new File([JSON.stringify(data)],'qingli-character.json',{type:'application/json'}));
        form.append('file_type',png?'png':'json');form.append('user_name',this.context().name1||'User');
        const response=await this.fetcher('/api/characters/import',{method:'POST',headers:this.headers(false),body:form});
        if(!response.ok)throw new Error('角色卡导入失败：'+response.status);
        const result=await response.json();if(result.error||result.file_name===undefined)throw new Error('酒馆未确认角色卡导入成功');
        await this.context().getCharacters?.();
        return {avatar:String(result.file_name).endsWith('.png')?result.file_name:result.file_name+'.png',name:data.data?.name||data.name,status:'succeeded'};
    }
    async execute(name,args={}){
        if(name==='tavern.worldbooks')return this.listBooks();
        if(name==='tavern.worldbook.read')return this.readBook(args.name);
        if(name==='tavern.worldbook.import'){const item=await this.readBook(args.name);return {...await this.app('importWorldbook',{item}),title:item.title};}
        if(name==='tavern.characters')return this.listCharacters();
        if(name==='tavern.character.read')return this.readCharacter(args);
        if(name==='tavern.character.import'){const item=await this.readCharacter(args);return {...await this.app('importCharacterProject',{item}),title:item.title};}
        if(name==='tavern.character.memory.import'){
            const memory=await this.readMemory(args);
            if(!memory.summaries.length)throw new Error('这个存档没有找到柏宝书、酒馆总结或数据库记忆。请检查角色对应的聊天存档和记忆插件数据。');
            const incomplete=memory.baibai?.present&&memory.baibai.coverage?.complete===false;
            const coverageNote=incomplete?'\n\n柏宝书记忆有 '+memory.baibai.coverage.missingFloors+' 条 AI 消息尚无有效摘要；本次已保存现有记忆。':'';
            const sources=[...new Set(memory.summaries.map(summary=>summary.source))];
            const item={id:'st-memory-'+encodeURIComponent(memory.character.avatar+'|'+memory.chatId),title:memory.character.name+' · '+memory.chatId+' · 记忆',type:'integrated',fullContent:memory.summaries.map(summary=>'【'+summary.source+'】\n'+summary.content).join('\n\n')+coverageNote,summary:'来源 '+sources.join('、'),sourceApp:'SillyTavern 记忆插件',stSource:{kind:'memory',avatar:memory.character.avatar,chatId:memory.chatId,baibai:memory.baibai}};
            await this.save([item]);return {libraryId:item.id,title:item.title,status:'saved',sources,baibai:memory.baibai};
        }
        if(name==='tavern.chats')return this.listChats(args);
        if(name==='tavern.memory.read'||name==='tavern.memory.import'){
            const memory=await this.readMemory(args);
            if(name.endsWith('.read'))return memory;
            if(!memory.summaries.length)throw new Error('该存档没有可读取的标准聊天总结；可以指定已有记忆世界书，或先在酒馆中生成总结');
            const item={id:'st-memory-'+encodeURIComponent(memory.character.avatar+'|'+memory.chatId),title:memory.character.name+' · '+memory.chatId+' · 记忆',type:'integrated',fullContent:memory.summaries.map(summary=>'【'+summary.source+'】\n'+summary.content).join('\n\n'),sourceApp:'SillyTavern',stSource:{kind:'memory',avatar:memory.character.avatar,chatId:memory.chatId}};
            await this.save([item]);return {libraryId:item.id,title:item.title,content:item.fullContent,status:'saved'};
        }
        if(name==='tavern.character.create')return this.createCharacter(args);
        if(name==='tavern.worldbook.append'){
            const names=await this.listBooks();if(!names.some(book=>book.name===args.name))throw new Error('目标世界书不存在：'+args.name);
            const original=JSON.parse((await this.readBook(args.name)).fullContent);
            const items=await Promise.all((args.libraryIds||[]).map(id=>this.app('library.read',{id})));
            if(!items.length&&args.content)items.push({title:args.title||'皊咪新增条目',fullContent:args.content});
            if(!items.length)throw new Error('请指定需要追加的资料或正文');
            const appended=appendBookEntries(original,items,'qingli-workshop');
            await this.post('/api/worldinfo/edit',{name:args.name,data:appended.book});
            let stored;
            try { stored=await this.post('/api/worldinfo/get',{name:args.name}); }
            catch { stored=await (await this.worldModule()).loadWorldInfo(args.name); }
            for(const added of appended.added)if(stored.entries?.[added.uid]?.content!==appended.book.entries[added.uid].content)throw new Error('世界书保存回读校验失败');
            await (await this.worldModule()).updateWorldInfoList?.();
            return {name:args.name,added:appended.added,status:'succeeded'};
        }
        if(name==='tavern.worldbook.create'){
            const data=await this.app('export',{id:args.libraryId,kind:'worldbook'}),names=new Set((await this.listBooks()).map(book=>book.name.toLowerCase()));
            const wanted=String(args.name||data.name||'工坊世界书').replace(/[\\/:*?"<>|]/g,'_');let name=wanted,i=1;while(names.has(name.toLowerCase()))name=wanted+'（工坊 '+i+++'）';
            await this.post('/api/worldinfo/edit',{name,data});await (await this.worldModule()).updateWorldInfoList?.();return {name,status:'succeeded'};
        }
        throw new Error('不支持的酒馆工具：'+name);
    }
}
