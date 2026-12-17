(async()=>{
  const check=(value,message)=>{if(!value)throw Error(message)},pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),results=[];
  await qingliWaitForState();closeAnnouncement();
  const sample={name:'星港设定集',entries:{0:{uid:0,key:['星港'],comment:'港口规则',content:'中文规则：<b>保持此 HTML</b>，禁止擅自闯入。',constant:true,position:4,depth:3,unknown:{preserve:true}},8:{uid:8,key:['守卫'],comment:'守卫角色',content:'守卫住在东塔。',disable:true,probability:72}}};
  const raw=JSON.stringify(sample),decoded=decodeTextSmart(new TextEncoder().encode(raw).buffer);
  check(decoded===raw,'valid UTF-8 JSON was decoded using another encoding');
  const utf16=new Uint8Array(2+raw.length*2);utf16.set([255,254]);for(let i=0;i<raw.length;i++){utf16[2+i*2]=raw.charCodeAt(i)&255;utf16[3+i*2]=raw.charCodeAt(i)>>8}
  check(JSON.parse(decodeTextSmart(utf16.buffer)).name===sample.name,'UTF-16 worldbook import failed');
  openApp('library');await pause(200);document.getElementById('localImportType').value='character';
  await importTypedFiles({target:{files:[new File(['\uFEFF'+raw],'世界书示例.json',{type:'application/json'})],value:'fixture'}});await pause(150);
  const item=state.library.find(row=>row.title===sample.name);
  check(item&&item.type==='worldbook'&&item.summary.includes('2 个条目')&&item.summary.includes('港口规则'),'worldbook imported as a generic JSON document');
  check(JSON.stringify(JSON.parse(item.fullContent))===raw,'import altered trigger metadata or HTML');
  const previous={id:'legacy_book_'+crypto.randomUUID(),type:'character',title:'entries {',summary:raw,fullContent:raw};state.library.push(previous);renderLibrary();await pause(150);
  const repaired=state.library.find(row=>row.id===previous.id);
  check(repaired?.type==='worldbook'&&repaired.title===sample.name&&!repaired.summary.includes('"uid"'),'existing raw import not repaired');
  check(qingliCardLibrary.open(item.id),'worldbook did not open entry editor');
  check(document.querySelector('#bookEntries').children.length===2,'worldbook lost entries');
  check(document.getElementById('bookEntryContent').value===sample.entries[0].content,'entry editor does not show intact Chinese and HTML');
  document.querySelector('#cardLibraryEditor [data-action="close"]').click();
  openApp('settings');await pause(150);
  await importWorldBookFiles({target:{files:[new File([raw],'全局世界书.json')],value:'fixture'}});await pause(100);
  const global=state.settings.worldBooks.find(row=>row.title===sample.name);
  check(global&&global.sourceJson===raw&&global.content.includes('<b>保持此 HTML</b>')&&!global.content.includes('守卫住在东塔'),'global import stripped HTML, included disabled entries, or lost source');
  await saveImportedWorldBookToLibrary(global.id);
  check(state.library.some(row=>row.sourceApp==='本地世界书'&&row.fullContent===raw),'global worldbook library copy lost original metadata');
  results.push('UTF-8/UTF-16 and BOM import, automatic book classification, legacy readable cards, entry editor, original trigger/HTML preservation');
  openApp('assistant');qx2OpenChat('default');qx2NewConversation();
  const data=state.assistantData;data.messages.default=[{id:'selection_fixture',role:'user',text:'多选恢复测试',createdAt:new Date().toISOString()}];data.selectedMessageIds=['selection_fixture'];
  saveState();qingliV92AssistantChatStudio.render();await pause(350);
  let mutations=0;const observer=new MutationObserver(records=>{mutations+=records.length});observer.observe(document.getElementById('appContent'),{childList:true,subtree:true});
  const bar=document.querySelector('.qx2SelectBar');check(bar&&bar.textContent.includes('已选 1 条消息'),'persisted selection bar missing');
  for(let i=0;i<4;i++){const probe=document.createElement('i');document.getElementById('assistantChat').appendChild(probe);await pause(30);probe.remove()}
  await pause(650);observer.disconnect();
  check(document.querySelector('.qx2SelectBar')===bar,'selection bar recreated on unrelated mutations');
  check(mutations<25,'selection decorator keeps mutating its own observed DOM: '+mutations);
  qx2CancelMessageSelection();await pause(150);check(!document.querySelector('.qx2SelectBar'),'cancel did not remove selection bar');
  qx2ToggleMessageSelection('selection_fixture');await pause(100);window.confirm=()=>true;qx2DeleteSelectedMessages();await pause(150);
  check(!data.messages.default.length&&!data.selectedMessageIds.length&&!document.querySelector('.qx2SelectBar'),'selected message deletion failed');
  data.messages.default=[{id:'selection_fixture',role:'user',text:'多选恢复测试',createdAt:new Date().toISOString()}];data.selectedMessageIds=['selection_fixture'];saveState();
  await qingliLibraryPersistenceV26.persistLibrary();await qingliProjectStore.flush();await pause(250);
  results.push('selection bar identity stable, finite DOM mutations ('+mutations+'), cancellation and deletion work');
  return {results,bookId:item.id};
})()
