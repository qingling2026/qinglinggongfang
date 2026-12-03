import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
const root=fs.existsSync(path.resolve('app','card-data.js'))?path.resolve('app'):process.cwd(),delay=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync('.test-output',{recursive:true});
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return}try{res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file))}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qingli-book-test-'));
const child=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket,serial=0;const pending=new Map(),errors=[];
try{
  for(let i=0;i<100&&!fs.existsSync(path.join(profile,'DevToolsActivePort'));i++)await delay(100);
  const port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0],pages=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
  socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
  socket.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.method==='Runtime.exceptionThrown')errors.push(d.params.exceptionDetails);const p=pending.get(d.id);if(p){clearTimeout(p.timer);pending.delete(d.id);d.error?p.reject(d.error):p.resolve(d.result)}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>reject(Error('CDP timeout '+method)),60000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}))});
  const evaluate=async expression=>{const d=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(d.exceptionDetails)throw Error(JSON.stringify(d.exceptionDetails));return d.result.value};
  await send('Runtime.enable');await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/index.html'});await delay(900);
  assert(await evaluate(`(()=>{localStorage.setItem('qingli_generator_notice_v30_tavern_persona_appearance','read');showAnnouncementOnce();const mask=document.getElementById('announcementMask'),box=mask.querySelector('.announcementBox');box.scrollTop=box.scrollHeight;const button=box.querySelector('.announcementBtn').getBoundingClientRect(),r=box.getBoundingClientRect(),correct=mask.textContent.includes('清皊工坊4.0更新')&&mask.textContent.includes('新增酒馆插件版本，可在社区下载')&&mask.querySelectorAll('.noticeGrid .noticeItem').length===6&&getComputedStyle(mask).display==='flex'&&button.bottom<=r.bottom+1;closeAnnouncement();showAnnouncementOnce();return correct&&getComputedStyle(mask).display==='none'&&localStorage.getItem('qingli_generator_notice_v30_tavern_persona_appearance')==='read'})()`),'4.0 notice shows once with community download note and reachable confirmation');
  const setup=await evaluate(`(async()=>{
    await qingliWaitForState();closeAnnouncement();window.confirm=()=>true;
    const check=(v,s)=>{if(!v)throw Error(s)};
    const card={spec:'chara_card_v3',spec_version:'3.0',extraTop:{keep:true},data:{name:'完整测试卡',description:'保留卡面描述',personality:'谨慎',first_mes:'默认开场',alternate_greetings:['备选一','备选二'],character_book:{name:'整本世界书',extensions:{customBook:{x:1}},entries:Array.from({length:42},(_,i)=>({id:i+100,comment:'人物与设定'+i,content:'原条目正文'+i,keys:['关键词'+i],enabled:i%2===0,constant:false,insertion_order:150+i,position:'after_char',extensions:{customDepth:i,unknown:{preserve:true}},customFlag:'保留'}))},extensions:{unknown:{keep:true},regex_scripts:[{id:'regex1',scriptName:'脚本一',findRegex:'/x/g',replaceString:'<b>$1</b>',placement:[2],disabled:true,unknown:{keep:7}},{id:'regex2',scriptName:'脚本二',findRegex:'/y/',replaceString:'y',placement:[1]}]}}};
    const p=await qingliProjects.importCard(new File([JSON.stringify(card)],'完整卡.json'));window.testProject=p.id;
    const items=p.materialIds.map(id=>state.library.find(row=>row.id===id));check(items.length===3&&items.map(row=>row.type).sort().join(',')==='greeting,regex,worldbook','exact three grouped parts');
    const pack=state.library.find(row=>row.id===p.packageId);check(JSON.stringify(qingliCardData.packageData(pack).card)===JSON.stringify(qingliCardData.card(card)),'grouping preserves complete normalized card');
    window.testBook=items.find(row=>row.type==='worldbook').id;window.testPack=pack.id;check(qingliTavern.buildBook([items.find(row=>row.type==='worldbook')],'导出整本').extensions.customBook.x===1,'whole-book export preserves book settings');
    qingliOpenLibraryDocument(testBook);check(document.querySelectorAll('#bookEntries button').length===42,'book directory contains all entries');
    return {project:p.id,parts:items.length,entries:42};
  })()`);console.log('Grouped import:',setup);
  const packageExport=await evaluate(`(async()=>{
    const check=(v,s)=>{if(!v)throw Error(s)},sources=[
      {id:'export-world',type:'worldbook',title:'世界观',fullContent:'# 世界观\\n## 地理\\n港口临海。\\n## 势力\\n议会守护港口。'},
      {id:'export-character',type:'character',title:'角色-阿青',fullContent:'阿青是钟表师。'},
      {id:'export-user',type:'user',title:'USER-旅行者',fullContent:'旅行者带着旧地图。'},
      {id:'export-npc',type:'npc',title:'NPC-守卫',fullContent:'守卫负责检查船票。'},
      {id:'export-story',type:'story',title:'剧情-相遇',fullContent:'旅行者先来到码头，再遇见钟表师。'},
      {id:'export-greeting',type:'greeting',title:'已选开场白',fullContent:JSON.stringify({schema:'qingli.greetings/v1',first_mes:'{{char}}在码头向{{user}}招手。',alternate_greetings:['另一个完整开场。']})},
      {id:'export-regex',type:'regex',title:'状态显示',fullContent:JSON.stringify({schema:'qingli.regex-bundle/v1',regex_scripts:[{id:'status-script',scriptName:'状态面板',findRegex:'<status>(.*?)</status>',replaceString:'<div>$1</div>',placement:[2],disabled:false,markdownOnly:true}],worldbook_entries:[{comment:'状态面板输出格式',script_ids:['status-script'],content:'回复末尾输出 <status>当前状态文字</status>，保持标签完整。',constant:true,enabled:true}],examples:[{script_id:'status-script',text:'<status>准备完成</status>'}]})}
    ];
    const results=Array.from({length:7},()=>({entries:[]}));results[5]={fields:{name:'港口故事',description:'完整设定见世界书。',first_mes:'不该覆盖用户已经保存的开场白'}};results[6]={fields:{}};
    const payload=qingliProjects.composePackage({id:'export-project',name:'港口故事',need:''},sources,results),pack={id:'export-check-pack',type:'projectpack',title:'港口故事组合包',fullContent:JSON.stringify(payload)};state.library.push(pack);
    const c=qingliTavern.buildCard(pack,[]),entries=c.data.character_book.entries;
    for(const fact of ['港口临海','议会守护港口','阿青是钟表师','旅行者带着旧地图','守卫负责检查船票','先来到码头'])check(entries.some(e=>e.content.includes(fact)),'worldbook includes '+fact);
    check(c.data.first_mes==='{{char}}在码头向{{user}}招手。'&&c.data.alternate_greetings.includes('另一个完整开场。'),'saved greetings retain their proper fields');
    const rule=entries.find(e=>e.comment==='状态面板输出格式');check(rule.extensions.qingli_regex_script_ids.includes('status-script'),'output-format entry linked to real script');
    const script=c.data.extensions.regex_scripts[0];check(script.replaceString==='<div>$1</div>'&&new RegExp(script.findRegex).test('<status>准备完成</status>'),'renderer and output format agree');
    qingliTavern.open(pack.id);check(!document.getElementById('tavern_first_mes')&&!document.querySelector('#tavernExportDialog textarea')&&!document.querySelector('#tavernExportDialog [name="tavernExtra"]'),'export only uses complete package');
    let saved,notice='';const oldSave=window.qingliSaveBlob,oldToast=window.toast;window.qingliSaveBlob=async(...args)=>{saved=args};window.toast=value=>notice=value;
    try{await qingliTavern.download('png');check(!saved&&notice.includes('上传'),'cover still mandatory');const canvas=document.createElement('canvas');canvas.width=20;canvas.height=30;const png=await new Promise(r=>canvas.toBlob(r,'image/png')),transfer=new DataTransfer();transfer.items.add(new File([png],'cover.png',{type:'image/png'}));document.getElementById('tavernCover').files=transfer.files;await qingliTavern.download('png');check(saved?.[2]?.type==='image/png','PNG download generated');const exported=await qingliCardData.readPng(await saved[2].arrayBuffer());check(exported.data.first_mes===c.data.first_mes&&exported.data.extensions.regex_scripts[0].id==='status-script'&&exported.data.extensions.world===exported.data.character_book.name,'downloaded PNG has correct connected fields')}finally{window.qingliSaveBlob=oldSave;window.toast=oldToast;qingliTavern.close()}
    return {entries:entries.length,opening:true,formatLinked:true,actualPNG:true};
  })()`);console.log('Complete package export:',packageExport);
  await evaluate(`(()=>{const input=document.getElementById('bookEntryContent');input.value='已经编辑的完整正文';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-action="select"][data-entry="1"]').click();document.querySelector('[data-action="select"][data-entry="0"]').click();if(document.getElementById('bookEntryContent').value!=='已经编辑的完整正文')throw Error('entry switching lost edit');document.getElementById('bookCopyTitle').value='独立NPC';document.getElementById('bookCopyType').value='npc';document.querySelector('[data-action="copy"]').click()})()`);
  for(let i=0;i<50&&!await evaluate(`document.getElementById('bookStatus').textContent.includes('已另存')`);i++)await delay(50);
  assert(await evaluate(`(()=>{const copy=state.library.find(row=>row.title==='独立NPC'),book=JSON.parse(state.library.find(row=>row.id===testBook).fullContent);return copy?.type==='npc'&&copy.fullContent==='已经编辑的完整正文'&&copy.worldbookEntry.extensions.unknown.preserve&&book.entries.length===42})()`),'copy keeps trigger settings and whole original book');
  await evaluate(`document.querySelector('[data-action="save"]').click()`);
  for(let i=0;i<50&&!await evaluate(`document.getElementById('bookStatus').textContent.includes('已保存')`);i++)await delay(50);
  assert(await evaluate(`(()=>{const pack=state.library.find(row=>row.id===testPack),card=qingliTavern.buildCard(pack,[]),stored=JSON.parse(pack.fullContent);return card.data.character_book.entries[0].content==='已经编辑的完整正文'&&card.data.character_book.entries[1].enabled===false&&card.data.character_book.entries[0].id===100&&card.data.character_book.extensions.customBook.x===1&&stored.card.data.character_book.entries[0].content==='已经编辑的完整正文'})()`),'editor save updates exported and stored package without losing entry settings');
  for(const [width,height]of [[360,640],[1280,900]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
    const layout=await evaluate(`(()=>{const d=document.querySelector('.bookDialog'),main=d.querySelector('main'),r=d.getBoundingClientRect();return {width:r.width,viewport:innerWidth,scrolls:main.scrollHeight>main.clientHeight,overflow:d.scrollWidth>d.clientWidth+1,footer:d.querySelector('footer').getBoundingClientRect().bottom<=innerHeight+1}})()`);
    assert(!layout.overflow&&layout.width<=width&&layout.footer&&layout.scrolls,'book editor layout '+width);console.log('Book layout:',layout);
    if(width===360){const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('.test-output/card-library-mobile.png',Buffer.from(shot.data,'base64'))}
  }
  await evaluate(`(()=>{qingliCardLibrary.close();const p=qingliProjects.project(testProject),g=state.library.find(row=>p.materialIds.includes(row.id)&&row.type==='greeting');qingliOpenLibraryDocument(g.id);document.getElementById('bookFirstGreeting').value='修改后的默认开场';document.querySelector('[data-alternate-greeting]').value='修改后的备选';document.querySelector('[data-action="save"]').click()})()`);
  for(let i=0;i<50&&!await evaluate(`document.getElementById('bookStatus').textContent.includes('已保存')`);i++)await delay(50);
  assert(await evaluate(`(()=>{const c=qingliTavern.buildCard(state.library.find(row=>row.id===testPack),[]);return c.data.first_mes==='修改后的默认开场'&&c.data.alternate_greetings[0]==='修改后的备选'&&c.data.alternate_greetings[1]==='备选二'})()`),'grouped greetings editable independently');
  const migration=await evaluate(`(async()=>{
    qingliCardLibrary.close();const p=qingliProjects.project(testProject),original=state.library.find(row=>row.id===testPack),payload=JSON.parse(original.fullContent),card=structuredClone(payload.card);
    const legacy={id:'legacy-card-project',name:'旧角色项目',tasks:[{id:'old-task',status:'done',resultIds:['old-entry-0']}],materialIds:[],packageId:'old-card-pack'};
    const rows=card.data.character_book.entries.map((entry,index)=>({id:'old-entry-'+index,type:index===1?'npc':'worldbook',title:entry.comment,fullContent:index===0?'旧文件手动修改的正文':entry.content,worldbookEntry:entry,entryIndex:index,sourceCardId:legacy.id,projectId:legacy.id}));
    rows.push({id:'old-greeting',type:'greeting',title:'旧开场',greetingIndex:0,fullContent:'旧开场已修改',sourceCardId:legacy.id},{id:'old-regex',type:'regex',title:'旧正则',fullContent:JSON.stringify(card.data.extensions.regex_scripts[0]),regexIndex:0,sourceCardId:legacy.id});
    legacy.materialIds=rows.map(row=>row.id);legacy.materialKinds={'old-entry-1':'npc'};qingliProjects.store().projects.push(legacy);
    state.library.push(...rows,{id:legacy.packageId,type:'projectpack',title:'旧组合包',fullContent:JSON.stringify({...payload,projectId:legacy.id,card,materialGroups:undefined,materialIds:legacy.materialIds})});
    state.assistantData.testBookMount={worldbookIds:['old-entry-0','old-entry-1'],messages:[{libraryRefs:[{id:'old-entry-1',title:'旧条目'}]}]};
    state.library.push({id:'external-book',type:'worldbook',title:'外部世界书',stSource:{kind:'worldbook',name:'外部世界书'},fullContent:JSON.stringify({name:'外部世界书',entries:{7:{uid:7,key:['旧城'],content:'原文',disable:true,extensions:{keep:9}}}})},{id:'external-child',type:'worldbook',sourceBookId:'external-book',stSource:{kind:'worldbook-entry',entryKey:'7'},worldbookEntry:{uid:7,key:['旧城'],content:'原文',disable:true,extensions:{keep:9}},fullContent:'旧条目修改后的外部正文'});
    await qingliLibraryPersistenceV26.persistLibrary();await qingliProjectStore.flush();await qingliCardLibrary.migrate();
    const check=(v,s)=>{if(!v)throw Error(s)},parts=legacy.materialIds.map(id=>state.library.find(row=>row.id===id)),book=parts.find(row=>row.type==='worldbook');
    check(parts.length===3,'legacy collapsed to three');check(JSON.parse(book.fullContent).entries.length===42&&JSON.parse(book.fullContent).entries[0].content==='旧文件手动修改的正文','legacy edits merged');check(book.groupedSourceMaterials.length===44,'original files archived');
    check(legacy.tasks[0].resultIds[0]===book.id&&state.assistantData.testBookMount.worldbookIds.length===1&&state.assistantData.testBookMount.messages[0].libraryRefs[0].id===book.id,'old references remapped');
    check(!state.library.some(row=>row.id==='old-entry-0'||row.id==='external-child'),'no individual remnants: '+state.library.filter(row=>row.id==='old-entry-0'||row.id==='external-child').map(row=>row.id).join(','));const external=JSON.parse(state.library.find(row=>row.id==='external-book').fullContent);check(external.entries[7].content==='旧条目修改后的外部正文'&&external.entries[7].extensions.keep===9,'external book merged with settings');
    const count=state.library.length;await qingliCardLibrary.migrate();check(state.library.length===count,'migration idempotent');qingliOpenLibraryDocument('old-entry-0');check(document.querySelectorAll('#bookEntries button').length===42,'old link opens whole book');qingliCardLibrary.close();return {parts:parts.length,archived:book.groupedSourceMaterials.length,entries:42,count};
  })()`);console.log('Legacy migration:',migration);
  await send('Page.reload',{ignoreCache:true});await delay(1000);
  assert(await evaluate(`(async()=>{await qingliWaitForState();const p=qingliProjects.project('legacy-card-project'),book=state.library.find(row=>row.id===p.materialIds[0]);return p.materialIds.length===3&&book.groupedSourceMaterials.length===44&&state.library.length===${migration.count}&&!state.library.some(row=>row.id==='external-child')})()`),'regrouped materials persist after reload without returning duplicates');
  assert.equal(errors.length,0,JSON.stringify(errors));console.log('All grouped card-library regressions passed.');
}finally{socket?.close();for(const p of pending.values())clearTimeout(p.timer);child.kill();server.close()}
