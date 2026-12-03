export function extractChatMemory(chat) {
    const records=Array.isArray(chat)?chat:[];
    const header=records.find(record=>record?.chat_metadata)?.chat_metadata||{};
    const summaries=[];
    for(let i=records.length-1;i>=0;i--){
        const memory=records[i]?.extra?.memory;
        if(typeof memory==='string'&&memory.trim()){summaries.push({source:'SillyTavern Summarize',messageIndex:i,content:memory});break;}
    }
    for(const key of ['summary','memory','chat_summary','long_term_memory']){
        if(typeof header[key]==='string'&&header[key].trim())summaries.push({source:'chat_metadata.'+key,content:header[key]});
    }
    return {summaries,metadata:header,messageCount:records.filter(record=>typeof record?.mes==='string').length};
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
        return {id:'st-character-'+encodeURIComponent(selected.avatar),type:'character',title:selected.name,fullContent:JSON.stringify({spec:'chara_card_v2',spec_version:'2.0',data:structuredClone(person.data||person)},null,2),sourceApp:'SillyTavern',stSource:{kind:'character',avatar:selected.avatar}};
    }
    async listChats(args){
        const {selected}=await this.character(args);
        const result=await this.post('/api/characters/chats',{avatar_url:selected.avatar,metadata:true});
        if(result?.error)return [];
        const rows=Array.isArray(result)?result:Object.values(result||{});
        return rows.filter(row=>row?.file_name).map(row=>({avatar:selected.avatar,character:selected.name,chatId:String(row.file_name).replace(/\.jsonl$/i,''),messages:row.chat_items,updatedAt:row.last_mes,metadata:row.chat_metadata||{}}));
    }
    async readMemory(args){
        const {selected}=await this.character(args),context=this.context();
        let chatId=args.chatId,chat;
        const current=(context.characters?.[context.characterId]?.avatar===selected.avatar);
        if(!chatId&&current){chatId=context.getCurrentChatId?.()||context.chatId;chat=[{chat_metadata:context.chatMetadata||{}},...(context.chat||[])];}
        if(!chat){
            const sessions=await this.listChats({avatar:selected.avatar});
            if(!chatId&&sessions.length===1)chatId=sessions[0].chatId;
            if(!chatId)throw new Error(sessions.length?'该角色有多个聊天存档，请先列出存档并指定 chatId':'该角色没有聊天存档');
            if(!sessions.some(session=>session.chatId===chatId))throw new Error('没有找到指定聊天存档');
            chat=await this.post('/api/chats/get',{avatar_url:selected.avatar,ch_name:selected.name,file_name:chatId});
        }
        if(!Array.isArray(chat))throw new Error('酒馆聊天存档读取失败');
        const memory=extractChatMemory(chat);
        for(const [name,provider] of this.memoryProviders){const value=await provider({avatar:selected.avatar,chatId,chat,metadata:memory.metadata,character:selected});if(typeof value==='string'&&value.trim())memory.summaries.push({source:name,content:value});}
        return {character:selected,chatId,...memory};
    }
    async save(items){return this.app('import',{items,refreshSource:true});}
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
        if(name==='tavern.worldbook.import'){const item=await this.readBook(args.name);await this.save([item]);return {libraryId:item.id,title:item.title,content:item.fullContent,status:'saved'};}
        if(name==='tavern.characters')return this.listCharacters();
        if(name==='tavern.character.read')return this.readCharacter(args);
        if(name==='tavern.character.import'){const item=await this.readCharacter(args);await this.save([item]);return {libraryId:item.id,title:item.title,status:'saved'};}
        if(name==='tavern.chats')return this.listChats(args);
        if(name==='tavern.memory.read'||name==='tavern.memory.import'){
            const memory=await this.readMemory(args);
            if(name.endsWith('.read'))return memory;
            if(!memory.summaries.length)throw new Error('该存档没有可读取的标准聊天总结；可以指定已有记忆世界书，或先在酒馆中生成总结');
            const item={id:'st-memory-'+encodeURIComponent(memory.character.avatar+'|'+memory.chatId),title:memory.character.name+' · '+memory.chatId+' · 记忆',type:'integrated',fullContent:memory.summaries.map(summary=>'【'+summary.source+'】\n'+summary.content).join('\n\n'),sourceApp:'SillyTavern',stSource:{kind:'memory',avatar:memory.character.avatar,chatId:memory.chatId}};
            await this.save([item]);return {libraryId:item.id,title:item.title,content:item.fullContent,status:'saved'};
        }
        if(name==='tavern.character.create'){const data=await this.app('export',{id:args.libraryId,kind:'character'});return this.importCharacterCard(data);}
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
        if(name==='tavern.assistant.sync'){
            const generated=await this.app('assistantCard');
            return this.importCharacterCard(generated.card,generated.png);
        }
        throw new Error('不支持的酒馆工具：'+name);
    }
}
