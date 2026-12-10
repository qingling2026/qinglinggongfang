import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
const root=fs.existsSync('app/index.html')?path.resolve('app'):process.cwd(),delay=ms=>new Promise(r=>setTimeout(r,ms));
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qingli-tutorials-'));
const chrome=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket,serial=0;const jobs=new Map(),errors=[];
try{
 for(let i=0;i<100&&!fs.existsSync(path.join(profile,'DevToolsActivePort'));i++)await delay(100);
 const port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0],pages=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 socket.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.method==='Runtime.exceptionThrown')errors.push(d.params.exceptionDetails);const j=jobs.get(d.id);if(j){jobs.delete(d.id);clearTimeout(j.timer);d.error?j.reject(d.error):j.resolve(d.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>reject(Error('CDP timeout '+method)),30000);jobs.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const d=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(d.exceptionDetails)throw Error(JSON.stringify(d.exceptionDetails));return d.result.value;};
 await send('Runtime.enable');await send('Network.enable');await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/index.html'});await delay(1200);
 const selection=await evaluate(`(async()=>{
  await qingliWaitForState();closeAnnouncement();const check=(v,s)=>{if(!v)throw Error(s)},pause=()=>new Promise(r=>setTimeout(r,90));
  const rows=[{id:'a',type:'character',title:'甲',fullContent:'校园角色'},{id:'b',type:'character',title:'乙',fullContent:'校园角色'},{id:'c',type:'user',title:'丙',fullContent:'用户资料'},{id:'d',type:'novel',title:'测试小说第1章',fullContent:'小说正文'},{id:'e',type:'novel',title:'测试小说第2章',fullContent:'小说正文'}];state.library.push(...rows);saveState();await qingliLibraryPersistenceV26.persistLibrary();
  const contents=()=>JSON.stringify(state.library.map(i=>[i.id,i.title,i.fullContent]));const original=contents();openApp('library');state.libraryFilter='all';state.libraryQuery='';renderLibrary();await pause();
  document.getElementById('librarySelectAll').click();await pause();check(rows.every(i=>state.librarySelectedIds.includes(i.id)),'全库全选');check([...document.querySelectorAll('.libraryAsset input[type=checkbox]')].every(i=>i.checked),'卡片选择状态同步');
  setLibraryFilter('character');await pause();check(document.querySelector('.librarySelectionBar').textContent.includes('其他筛选下'),'提示隐藏选择');document.getElementById('librarySelectAll').click();await pause();check(state.librarySelectedIds.length===2&&!state.librarySelectedIds.includes('c'),'分类全选仅当前结果');
  setLibraryQuery('甲');await pause();document.getElementById('librarySelectAll').click();await pause();check(state.librarySelectedIds.join()==='a','分类与搜索共同生效');
  setLibraryQuery('无匹配结果');await pause();check(document.getElementById('librarySelectAll').disabled,'空列表全选禁用');document.getElementById('libraryClearSelection').click();await pause();check(!state.librarySelectedIds.length&&document.getElementById('libraryClearSelection').disabled,'取消选择清除全局选择');
  setLibraryQuery('');setLibraryFilter('novel');await pause();document.getElementById('librarySelectAll').click();await pause();check(state.librarySelectedIds.length===2&&document.querySelectorAll('.novelChapterItem input:checked').length===2,'小说章节全选同步');
  const chapter=document.querySelector('.novelChapterItem input');chapter.checked=false;chapter.dispatchEvent(new Event('change',{bubbles:true}));await pause();check(state.librarySelectedIds.length===1,'小说可单独取消选择');document.getElementById('libraryClearSelection').click();await pause();
  check(contents()===original,'选择操作不更改资料正文');
  goHome();const card=document.querySelector('#appGrid [data-app="tutorial"]');check(card&&card.textContent.includes('教程索引'),'主页教程入口');card.click();check(state.currentApp==='tutorial'&&document.querySelector('.tutorialWorkspace'),'教程可打开');check(document.querySelectorAll('#tutorialIndex button').length===11,'11步完整且有序');
  check(document.querySelector('[data-tutorial-prev]').disabled,'第一步无上一步');document.querySelector('[data-tutorial-next]').click();check(state.tutorialStep===2,'下一步');
  qingliTutorials.select(11);check(document.querySelector('[data-tutorial-next]').disabled,'最后一步无下一步');
  const search=document.getElementById('tutorialSearch');search.value='封面';search.dispatchEvent(new Event('input',{bubbles:true}));check(document.querySelectorAll('#tutorialIndex button').length===1&&document.querySelector('#tutorialIndex button').dataset.tutorialStep==='11','目录搜索');search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));
  qingliTutorials.select(6);openApp('library');openApp('tutorial');check(state.tutorialStep===6&&document.getElementById('tutorialStepTitle').textContent.includes('匹配标签'),'返回保留阅读位置');
  const images=await Promise.all(qingliTutorials.steps.map(async step=>{const r=await fetch(step.image);check(r.ok,'教程文件'+step.id);const blob=await r.blob();const img=await createImageBitmap(blob);return {id:step.id,width:img.width,height:img.height};}));
  await qingliProjectStore.flush();return {selected:state.librarySelectedIds.length,images,library:state.library.length};
 })()`);console.log('Selection and tutorial workflow:',selection);
 for(const [width,height,apk] of [[360,800,false],[1280,900,false],[390,844,true]]){
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<800});
  await evaluate(`document.body.classList.toggle('qingliOfflineApk',${apk});qingliMeasureViewportShell?.();openApp('tutorial');`);await delay(300);
  const layout=await evaluate(`(()=>{const screen=document.querySelector('#appScreen'),root=document.querySelector('.tutorialWorkspace'),reader=document.querySelector('.tutorialReader');return {screenHeight:screen.clientHeight,screenScroll:screen.scrollHeight,documentScroll:document.scrollingElement.scrollHeight,documentHeight:document.scrollingElement.clientHeight,width:root.clientWidth,scrollWidth:root.scrollWidth,indexes:document.querySelectorAll('#tutorialIndex').length,reader:reader.getBoundingClientRect().toJSON()};})()`);console.log('Tutorial layout:',width,layout);
  assert((layout.screenScroll>layout.screenHeight||layout.documentScroll>layout.documentHeight)&&layout.scrollWidth<=layout.width+1&&layout.indexes===1,'tutorial scrolls with no horizontal overflow '+width);
  await evaluate(`document.querySelector('[data-tutorial-zoom]').click()`);await delay(100);
  const modal=await evaluate(`(()=>{const d=document.querySelector('.tutorialImageDialog'),r=d.getBoundingClientRect(),v=d.querySelector('.tutorialZoomViewport');return {open:d.open,top:r.top,bottom:r.bottom,width:r.width,view:v.clientHeight,scrolls:v.scrollHeight>v.clientHeight,zoomButton:d.querySelector('[data-in]').getBoundingClientRect().height};})()`);
  assert(modal.open&&modal.top>=-1&&modal.bottom<=height+1&&modal.width<=width&&modal.view>200&&modal.scrolls&&modal.zoomButton>=44,JSON.stringify(modal));
  await evaluate(`document.querySelector('.tutorialImageDialog [data-in]').click()`);
  assert(await evaluate(`(()=>{const d=document.querySelector('.tutorialImageDialog'),v=d.querySelector('.tutorialZoomViewport');return d.querySelector('[data-scale]').textContent==='150%'&&v.scrollWidth>v.clientWidth;})()`),'large image can scroll horizontally after zoom');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27,nativeVirtualKeyCode:27});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27,nativeVirtualKeyCode:27});await delay(70);
  assert.equal(await evaluate(`document.querySelectorAll('.tutorialImageDialog').length`),0,'escape closes viewer');
  if(width===360){fs.mkdirSync(path.join(root,'.test-output'),{recursive:true});await evaluate(`qingliTutorials.select(1);document.querySelector('#appScreen').scrollTop=0;`);await delay(100);const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(root,'.test-output/tutorials-mobile.png'),Buffer.from(shot.data,'base64'));}
  await evaluate(`openApp('library')`);await delay(100);
  assert(await evaluate(`(()=>{const e=document.querySelector('.librarySelectionBar');return e.scrollWidth<=e.clientWidth+1&&[...e.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44);})()`),'selection controls fit and are tappable '+width);
 }
 await evaluate(`document.body.classList.remove('qingliOfflineApk');openApp('tutorial');qingliTutorials.select(8);saveState();`);
 await send('Page.reload',{ignoreCache:true});await delay(1100);
 assert(await evaluate(`(async()=>{await qingliWaitForState();closeAnnouncement();openApp('tutorial');return state.tutorialStep===8&&document.getElementById('tutorialStepTitle').textContent.includes('保存结果')&&state.library.length===${selection.library};})()`),'reload preserves step and library');
 // Web build includes all tutorial images in its offline cache.
 if(fs.existsSync(path.join(root,'service-worker.js'))){
  assert(await evaluate(`(async()=>{await navigator.serviceWorker.ready;for(let i=0;i<60;i++){const keys=await caches.keys(),cache=await caches.open(keys.find(k=>k.includes('v215'))||'missing');if(await cache.match('/tutorials/step-11.jpg'))return true;await new Promise(r=>setTimeout(r,100));}return false;})()`),'offline cache contains tutorial images');
  // A hard reload deliberately bypasses the worker for that navigation; use a normal navigation for offline checks.
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/index.html'});await delay(900);
  assert(await evaluate(`(async()=>{await qingliWaitForState();closeAnnouncement();openApp('tutorial');return !!navigator.serviceWorker.controller;})()`),'normal navigation is controlled by offline worker');
  await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const offline=await evaluate(`(async()=>{qingliTutorials.select(11);const img=document.querySelector('.tutorialFigure img');try{await img.decode();return {width:img.naturalWidth}}catch(e){let response;try{const r=await fetch(img.src);response={status:r.status,type:r.headers.get('content-type'),size:(await r.blob()).size}}catch(err){response=err.message}return {error:e.message,src:img.src,response}}})()`);console.log('Offline image:',offline);assert(offline.width>0,'tutorial images remain readable offline');
  await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 }
 assert.equal(errors.length,0,JSON.stringify(errors));console.log('All tutorial/selection/mobile/offline regressions passed.');
}finally{socket?.close();for(const j of jobs.values())clearTimeout(j.timer);chrome.kill();server.closeAllConnections();server.close();}
