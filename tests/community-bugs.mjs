import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
const root=fs.existsSync('app/index.html')?path.resolve('app'):process.cwd(),delay=ms=>new Promise(r=>setTimeout(r,ms));
const calls=[];
const event=(text,finish)=>'data: '+JSON.stringify({choices:[{delta:{content:text},finish_reason:finish||null}]})+'\r\n\r\n';
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname.endsWith('/chat/completions')){let body='';req.on('data',d=>body+=d);req.on('end',async()=>{
  const data=JSON.parse(body);calls.push(data);res.setHeader('Content-Type',data.model==='json'?'application/json':'text/event-stream');res.flushHeaders();
  if(data.model==='json'){res.end(JSON.stringify({choices:[{message:{content:'JSON兼容'},finish_reason:'stop'}]}));return;}
  if(data.model==='idle')return;
  if(data.model==='retry'){const n=calls.filter(c=>c.model==='retry').length;res.end(event(n===1?'保留前半。':'接上后半。 [[QL_DONE]]',n===1?null:'stop'));return;}
  if(data.model==='always-cut'){res.end(event('已收到一段。'));return;}
  if(data.model==='cancel'){res.write(event('取消前收到的正文。'));setTimeout(()=>res.end(event('不应收到','stop')),1500);return;}
  // Reasoning and heartbeats count as activity, but must never become prose.
  res.write('data: '+JSON.stringify({choices:[{delta:{reasoning_content:'私有思考'}}]})+'\r\n\r\n');
  for(let i=0;i<6;i++){await delay(60);if(res.destroyed)return;res.write(i<3?': heartbeat\r\n\r\n':event(i===3?'你好':'。'));}
  res.end(event(' [[QL_DONE]]','stop')+'data: [DONE]\r\n\r\n');
 });return;}
 const file=path.resolve(root,'.'+decodeURIComponent(pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 try{res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'qingli-community-')),chrome=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket;const jobs=new Map();let serial=0;
try{
 for(let i=0;i<100&&!fs.existsSync(path.join(profile,'DevToolsActivePort'));i++)await delay(100);
 const port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0],pages=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 socket.addEventListener('message',e=>{const d=JSON.parse(e.data),j=jobs.get(d.id);if(j){jobs.delete(d.id);clearTimeout(j.timer);d.error?j.reject(d.error):j.resolve(d.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>reject(Error('CDP timeout '+method)),30000);jobs.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const d=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(d.exceptionDetails)throw Error(JSON.stringify(d.exceptionDetails));return d.result.value;};
 await send('Network.enable');await send('Network.setBypassServiceWorker',{bypass:true});
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/index.html'});await delay(1000);
 const saved=await evaluate(`(async()=>{
  await qingliWaitForState();closeAnnouncement();const check=(v,s)=>{if(!v)throw Error(s)},P=qingliProjects;
  const p=P.makeProject('社区HTML回归');p.tasks.push({id:'html-task',target:'htmlgen',prompt:'生成HTML卡片',label:'HTML',status:'pending'});saveState();
  await P.openTask('html-task');document.getElementById('htmlGenCode').value='<div>完整卡片</div>';state.currentOutput='<div>完整卡片</div>';
  const item=await saveHtmlGenArchive();check(item?.id&&P.project().tasks[0].status==='done','HTML保存后任务完成');
  check(P.project().materialIds.includes(item.id),'HTML挂载到项目');await saveHtmlGenArchive();check(P.project().materialIds.length===1,'同任务重复保存不重复');
  check((await qingliLibraryPersistenceV26.getAll()).some(i=>i.id===item.id&&i.fullContent.includes('完整卡片')),'HTML确实持久化');
  const deleted=P.makeProject('待删除项目');deleted.materialIds=[item.id];deleted.packageId=item.id;
  window.confirm=()=>false;await P.deleteProject();check(P.store().projects.some(i=>i.id===deleted.id),'取消删除保留项目');
  window.confirm=()=>true;await P.deleteProject();check(!P.store().projects.some(i=>i.id===deleted.id),'项目删除');check(state.library.some(i=>i.id===item.id),'共享资料保留');
  openApp('stylegen');await new Promise(r=>setTimeout(r,600));
  const fill=(id,value)=>{const el=document.getElementById(id);check(el,id+'存在');el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));};
  const original='长篇原文'.repeat(9000)+'小说末尾锚点';fill('styleSourceText',original);fill('styleExtra','保留叙事节奏');fill('characterExtractExtra','只提取原文事实');fill('plotlineExtractExtra','保留伏笔');fill('characterExtractName','角色甲');
  state.extractedCharacterProfile='角色甲独有设定';document.getElementById('characterExtractOutput').className='output';document.getElementById('characterExtractOutput').textContent=state.extractedCharacterProfile;
  const a=saveExtractedCharacterProfileToLibrary();fill('characterExtractName','角色乙');check(!state.extractedCharacterProfile,'更换角色不继续旧输出');
  state.extractedCharacterProfile='角色乙独有设定';document.getElementById('characterExtractOutput').className='output';document.getElementById('characterExtractOutput').textContent=state.extractedCharacterProfile;
  const b=saveExtractedCharacterProfileToLibrary();check(a.id!==b.id,'两个人物分别保存');
  state.extractedCharacterProfile='角色乙补充';document.getElementById('characterExtractOutput').textContent=state.extractedCharacterProfile;const again=saveExtractedCharacterProfileToLibrary();check(again.id===b.id,'同人物更新原文件');check(state.library.find(i=>i.id===a.id).fullContent==='角色甲独有设定','未覆盖角色甲');
  document.getElementById('tabLibrary').click();await new Promise(r=>setTimeout(r,80));openApp('stylegen');await new Promise(r=>setTimeout(r,600));
  check(document.getElementById('styleSourceText').value===original,'切换资料库原文保留');check(document.getElementById('styleExtra').value==='保留叙事节奏','要求保留');check(document.getElementById('plotlineExtractExtra').value==='保留伏笔','剧情要求保留');
  await qingliProjectStore.flush();return {project:p.id,deleted:deleted.id,html:item.id,a:a.id,b:b.id,source:original.length};
 })()`);console.log('Save/delete/style navigation:',saved);
 await send('Page.reload',{ignoreCache:true});await delay(1000);
 assert(await evaluate(`(async()=>{await qingliWaitForState();closeAnnouncement();openApp('stylegen');await new Promise(r=>setTimeout(r,600));return document.getElementById('styleSourceText').value.length===${saved.source}&&document.getElementById('characterExtractName').value==='角色乙'&&document.getElementById('characterExtractExtra').value==='只提取原文事实'&&state.library.find(i=>i.id===${JSON.stringify(saved.a)}).fullContent==='角色甲独有设定'&&!qingliProjects.store().projects.some(i=>i.id===${JSON.stringify(saved.deleted)})&&qingliProjects.store().projects.find(i=>i.id===${JSON.stringify(saved.project)}).tasks[0].status==='done'})()`),'reload preserves drafts, separate characters, HTML status and deletion');
 console.log('Reload persistence passed');
 const stream=await evaluate(`(async()=>{
  const check=(v,s)=>{if(!v)throw Error(s)},api=qingliV86.robustCallApi,R=qingliGeneratorRuntime;
  Object.assign(state.settings,{apiBase:location.origin+'/v1',apiKey:'test',model:'slow'});let partial='';const start=Date.now();
  const text=await api('慢速推理',{stream:true,singleRequest:true,timeout:250,onPartial:v=>partial=v});check(Date.now()-start>250&&text.includes('你好')&&!text.includes('私有思考')&&partial===text,'持续流量不按总时长中断');
  state.settings.model='json';check(await api('JSON兼容',{stream:true,singleRequest:true})==='JSON兼容','非流式JSON兼容');
  state.settings.model='idle';let timeout='';try{await api('空闲超时',{stream:true,singleRequest:true,timeout:150})}catch(e){timeout=e.name+e.message}check(timeout.includes('TimeoutError')&&timeout.includes('未返回数据'),'超时错误明确');
  state.settings.model='retry';R.setPolicy('character','genMin',1);R.setPolicy('character','genMax',3);const resumed=await R.run('character','中断后继续');check(resumed.calls===2&&resumed.text==='保留前半。接上后半。 '&&resumed.complete,'断流保留并续写');
  state.settings.model='always-cut';let failed=false;try{await R.run('character','一直断流')}catch(e){failed=true}check(failed&&state.generatorSessions.character.parts.join('').includes('已收到一段。'),'达到调用上限保留正文');
  state.settings.model='cancel';const controller=new AbortController();let stopped=false;try{await R.run('character','取消生成',{signal:controller.signal,onPartial:()=>controller.abort()})}catch(e){stopped=e.name==='AbortError'}check(stopped,'用户取消不重试');
  await qingliProjectStore.flush();return {slow:text,timeout,resumed,retained:state.generatorSessions.character.parts.join('')};
 })()`);console.log('Streaming/timeout/continuation/cancellation:',stream);
 assert.equal(calls.filter(c=>c.model==='retry').length,2);assert.equal(calls.filter(c=>c.model==='always-cut').length,3);assert.equal(calls.filter(c=>c.model==='cancel').length,1);
 assert(calls.filter(c=>c.model==='retry')[1].messages[0].content.includes('保留前半。'),'continuation request includes partial prose');
 assert(calls.every(c=>c.stream),'all generation calls stream without hidden extra requests');
 console.log('All community bug regressions passed.');
}finally{socket?.close();chrome.kill();server.closeAllConnections();server.close();}
