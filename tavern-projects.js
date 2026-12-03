const text=value=>String(value??'');
const library=()=>window.state.library||=[];
const id=prefix=>prefix+'_'+crypto.randomUUID();
const covers=new Map();
async function persist(item){window.saveState();await window.qingliLibraryPersistenceV26.persistLibrary(item?.id);await window.qingliProjectStore.flush();}
function receipt(project,added){return {added,projectId:project.id,projectName:project.name,libraryId:project.packageId,packageId:project.packageId,materialIds:[...project.materialIds],status:added?'created':'existing'};}
export async function importCharacterProject(item){
    await window.qingliProjects.initialize();
    const projects=window.qingliProjects.store().projects;
    const existing=projects.find(project=>project.sourceLibraryId===item.id||item.stSource?.avatar&&project.stSource?.avatar===item.stSource.avatar);
    if(existing){if(!library().some(row=>row.id===existing.packageId))throw Error('原项目组合包已删除；原素材仍保留，请在创作中心重新融合。');return receipt(existing,0);}
    const file=new File([item.fullContent],(item.title||'角色')+'.json',{type:'application/json'});
    const previous=window.qingliProjects.store().activeId;
    const project=await window.qingliProjects.importCard(file);
    project.sourceLibraryId=item.id;project.stSource=structuredClone(item.stSource||{});
    if(previous)window.qingliProjects.store().activeId=previous;
    // Migration preserves an older raw character record and its existing reference IDs.
    await persist();return receipt(project,1);
}
export async function importWorldbook(item){
    let book=library().find(row=>row.id===item.id)||library().find(row=>row.stSource?.kind==='worldbook'&&row.stSource.name===item.stSource?.name),added=0;
    if(!book){book={...structuredClone(item),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};library().unshift(book);added++;}
    let parsed;try{parsed=JSON.parse(book.fullContent);}catch{await persist(book);return {added,libraryId:book.id,entryIds:[],status:added?'saved':'existing',note:'保留已有工坊正文，未用酒馆内容覆盖'};}
    if(!parsed.entries||typeof parsed.entries!=='object')throw Error('世界书缺少 entries，原始资料已保留');
    const entryIds=[];
    for(const [key,entry]of Object.entries(parsed.entries)){
        if(!entry||typeof entry.content!=='string')continue;
        const entryId=book.id+'::entry::'+key;entryIds.push(entryId);if(library().some(row=>row.id===entryId))continue;
        library().push({id:entryId,type:'worldbook',title:book.title+'-'+(entry.comment||entry.name||'条目 '+key),fullContent:entry.content,summary:entry.content.slice(0,160),worldbookEntry:structuredClone(entry),sourceBookId:book.id,stSource:{kind:'worldbook-entry',name:item.stSource?.name||parsed.name,entryKey:key},sourceApp:'SillyTavern 世界书条目',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});added++;
    }
    await persist(book);return {added,libraryId:book.id,title:book.title,entryIds,entries:entryIds.length,status:added?'saved':'existing'};
}
export async function linkMemory(item){
    if(item.stSource?.kind!=='memory'||!item.stSource.avatar)return [];
    await window.qingliProjects.initialize();const linked=[];
    for(const project of window.qingliProjects.store().projects.filter(p=>p.stSource?.avatar===item.stSource.avatar)){
        if(!project.materialIds.includes(item.id))project.materialIds.push(item.id);
        const pack=library().find(row=>row.id===project.packageId);if(!pack)continue;
        const payload=window.qingliCardData.packageData(pack),data=payload.card.data;
        const entry={keys:[data.name],comment:item.title,content:item.fullContent,enabled:true,constant:false,selective:true,insertion_order:150,position:'after_char',extensions:{qingli_memory_library_id:item.id,qingli_chat_id:item.stSource.chatId}};
        data.character_book||={name:project.name+'-世界书',entries:[]};
        const entries=Object.values(data.character_book.entries||{}),at=entries.findIndex(row=>row.extensions?.qingli_memory_library_id===item.id);
        if(at>=0)entries[at]={...entries[at],content:item.fullContent};else entries.push({...entry,id:entries.length});
        data.character_book.entries=entries;payload.materialIds=[...project.materialIds];pack.fullContent=JSON.stringify(payload,null,2);pack.updatedAt=new Date().toISOString();await persist(pack);linked.push(project.id);
    }
    return linked;
}
export function setCover(libraryId,dataUrl){
    if(!library().some(item=>item.id===libraryId&&item.type==='projectpack'))throw Error('请先选择项目组合包');
    if(!/^data:image\/(png|jpeg|webp|gif);base64,/i.test(dataUrl||''))throw Error('请选择 PNG、JPEG、WebP 或 GIF 图片');
    covers.set(libraryId,dataUrl);return {libraryId,uploaded:true};
}
export async function exportCharacter(libraryId){
    const item=library().find(row=>row.id===libraryId);if(!item)throw Error('资料不存在');
    const card=window.qingliTavern.buildCard(item,[]);
    if(!text(card.data.first_mes).trim())throw Error('项目组合包尚无开场白，请先在创作中心补充');
    const cover=covers.get(libraryId);if(!cover)throw Error('请先为这个项目组合包上传角色卡封面图片');
    const blob=await(await fetch(cover)).blob(),bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=600;canvas.height=900;
    const ratio=Math.max(600/bitmap.width,900/bitmap.height);canvas.getContext('2d').drawImage(bitmap,(600-bitmap.width*ratio)/2,(900-bitmap.height*ratio)/2,bitmap.width*ratio,bitmap.height*ratio);bitmap.close();
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!png)throw Error('封面转换失败');
    const result=window.qingliTavern.encodePng(await png.arrayBuffer(),card);
    const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(result);});
    return {card,png:dataUrl};
}
