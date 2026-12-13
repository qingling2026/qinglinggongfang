(async()=>{
  const P=qingliProjects,q=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms)),check=(value,label)=>{if(!value)throw Error(label)},until=async fn=>{for(let i=0;i<80;i++){if(fn())return;await wait(30)}const frame=q('pwRegexPreview');throw Error('preview condition timed out '+JSON.stringify({data:q('pwRegexPreviewStatus')?.dataset,style:frame?.style.cssText,computed:frame&&getComputedStyle(frame).width,rect:frame?.getBoundingClientRect().width,status:q('pwRegexPreviewStatus')?.textContent}))};
  await qingliWaitForState();closeAnnouncement();await P.initialize();
  const api=qingliV86.robustCallApi,settings=structuredClone(state.settings),results=[];
  try{
    openApp('regex');P.switchRegexMode('recurring');q('pwGenNeed').value='把已有开场白做成宽屏多层卡片，保留全部原文';
    const ref=state.library.find(row=>row.type==='greeting');q('pwRef0').value=ref?.id||'';
    const tag=q('pwSpecial').querySelector('.tag');tag.classList.add('on');
    q('pwGenOutput').value='每轮面板原始草稿';
    P.switchRegexMode('opening');check(q('pwGenNeed').value.includes('宽屏多层')&&q('pwRef0').value===(ref?.id||''),'mode switch lost need/reference');
    check(q('pwSpecial').querySelector('.tag.on')?.dataset.value===tag.dataset.value,'mode switch lost tags');
    q('pwGenOutput').value='开场页面原始草稿';q('pwGenNeed').value+='，按钮可返回上一层';
    P.switchRegexMode('recurring');check(q('pwGenOutput').value==='每轮面板原始草稿'&&q('pwGenNeed').value.includes('上一层'),'recurring result or shared brief lost');
    P.switchRegexMode('opening');check(q('pwGenOutput').value==='开场页面原始草稿','opening result overwritten by recurring code');
    results.push('mode switches preserve shared brief, references, tags and separate results');

    const p=P.makeProject('卡片任务路由测试');p.need='把已写开场白做成酒馆开场卡片，可以选路线并发送';P.render();
    qingliV86.robustCallApi=async prompt=>{check(prompt.includes('artifact=opening-card')&&prompt.includes('artifact=greeting-text'),'planner does not distinguish deliverables');return JSON.stringify({tasks:[
      {label:'开场选项页',target:'htmlgen',artifact:'opening-card',reason:'展示已有开场',prompt:'读取各段开场全文，做成有下一层和返回的酒馆开场卡片'},
      {label:'故事正文',target:'regex',artifact:'greeting-text',prompt:'写一段书店初遇的开场白正文'},
      {label:'每轮行程面板',target:'greeting',artifact:'regex-panel',prompt:'每轮显示时间与地点'},
      {label:'独立网页',target:'htmlgen',artifact:'html-page',prompt:'做独立的HTML网页'}]})};
    await P.analyze();check(p.tasks.map(t=>t.target).join(',')==='regex,greeting,regex,htmlgen','planner route ignores actual artifact');
    const t=p.tasks[0];await P.openTask(t.id);check(q('pwSpecial').textContent.includes('开场白卡片')&&P.store().drafts.regex.mode==='opening','opening task not opened in opening mode');check(q('pwGenNeed').value.includes(t.prompt),'task prompt not prefilled');
    P.returnProject();await wait(80);
    P.editTask(t.id,'target','htmlgen');check(document.querySelector('[data-pw-task="'+t.id+'"] [data-task-status]').textContent.includes('HTML'),'edited target badge still says regex');check(t.prompt.includes('开场卡片'),'target edit erased prompt');
    P.editTask(t.id,'target','regex');P.editTask(t.id,'regexMode','opening');await P.openTask(t.id);check(state.currentApp==='regex'&&P.store().drafts.regex.mode==='opening','manual route ignored');P.returnProject();await wait(80);
    results.push('AI artifact routing, mode handoff and edited task badges agree');

    const fixture=`<!doctype html><html><head><style>body{background:#10232d;color:#eef6fa;font:16px sans-serif}.page{max-width:320px;margin:auto;padding:20px;box-sizing:border-box}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px}.card{padding:20px;background:#1f3a47;border-radius:12px}button,input{padding:12px;font:inherit}section[hidden]{display:none}</style></head><body><main class="page"><h1>书店开场选项页</h1><p id="counter"></p><input id="search" placeholder="查找路线"><section id="first"><div class="grid"><article class="card">雨夜书店<p>完整开场正文：雨停之前，掌柜仍守着窗边的灯。</p><button id="next">查看详情 / 下一层</button></article><article class="card">山路相遇<p>完整开场正文：一张书签落在通往书店的小径上。</p></article></div></section><section id="second" hidden><h2>路线详情</h2><label>称呼<input id="choice" value="旅人"></label><p>这段完整正文保留在第二层，返回后仍可继续选择。</p><button id="back">返回上一层</button><button id="fill" data-ql-fill="我选择雨夜书店，先看看窗边的书。">填入输入框</button><button id="send">确认选择并发送</button></section></main><script>
      const cards=[...document.querySelectorAll('.card')],first=document.getElementById('first'),second=document.getElementById('second');
      function filter(){const term=document.getElementById('search').value;cards.forEach(card=>card.hidden=!card.textContent.includes(term));document.getElementById('counter').textContent=cards.filter(card=>!card.hidden).length+' / '+cards.length}filter();
      document.getElementById('search').oninput=filter;document.getElementById('next').onclick=()=>{first.hidden=true;second.hidden=false};document.getElementById('back').onclick=()=>{second.hidden=true;first.hidden=false};document.getElementById('send').onclick=()=>qingliCardSend('我叫'+document.getElementById('choice').value+'，选择雨夜书店。','send');
      addEventListener('message',event=>{if(event.data?.fixture!=='step')return;const action=event.data.action;if(action==='search'){document.getElementById('search').value='雨夜';filter()}else if(action==='name')document.getElementById('choice').value='阿宁';else document.getElementById(action)?.click();let isolated=false;try{parent.document.body}catch{isolated=true}parent.postMessage({fixture:'report',action,counter:document.getElementById('counter').textContent,second:!second.hidden,name:document.getElementById('choice').value,isolated},'*')});
      </script></body></html>`;
    window.__cardPreviewFixture=fixture;
    window.__setupCardPreview=async()=>{openApp('regex');if(P.store().drafts.regex?.mode!=='opening')P.switchRegexMode('opening');q('pwGenOutput').value='这是为你制作的说明，不能混入页面。\n\x60\x60\x60html\n'+fixture+'\n\x60\x60\x60\n以上是页面。';await P.previewRegex();await until(()=>q('pwRegexPreviewStatus').dataset.ready==='true');};
    await window.__setupCardPreview();
    check(!q('pwRegexPreview').srcdoc.includes('这是为你制作的说明')&&!q('pwRegexPreview').srcdoc.includes('以上是页面。'),'preview contains model commentary');
    check(q('pwRegexPreview').clientHeight>=360,'preview still cropped to 280px');
    const status=q('pwRegexPreviewStatus');check(Number(status.dataset.rootWidth)>=Number(status.dataset.width)*.95,'card still constrained to phone width');
    const report=event=>{if(event.source===q('pwRegexPreview')?.contentWindow&&event.data?.fixture==='report')window.__cardFixtureReport=event.data};window.addEventListener('message',report);
    async function step(action){window.__cardFixtureReport=null;q('pwRegexPreview').contentWindow.postMessage({fixture:'step',action},'*');await until(()=>window.__cardFixtureReport?.action===action);return window.__cardFixtureReport}
    try{
      check((await step('search')).counter==='1 / 2','local search/count scripts did not run');
      check((await step('next')).second,'next button did not enter second layer');check(!q('pwPreviewComposer').value,'navigation accidentally sends a message');
      await step('name');check(!(await step('back')).second,'back button did not return');check((await step('next')).name==='阿宁','back navigation lost form state');
      await step('fill');await until(()=>q('pwPreviewComposer').value.includes('先看看'));check(q('pwPreviewActionStatus').textContent.includes('未发送'),'fill button sent instead of filling');
      await step('send');await until(()=>q('pwPreviewComposer').value.includes('阿宁'));check(q('pwPreviewActionStatus').textContent.includes('模拟发送'),'final send not demonstrated');
      check(window.__cardFixtureReport.isolated,'preview can access host storage or document');
    }finally{window.removeEventListener('message',report)}
    qingliRegexPreview.expand(q('pwRegexPreview'));await until(()=>document.querySelector('#pwPreviewDialog p')?.dataset.ready==='true');check(q('pwPreviewDialog').open&&q('pwPreviewDialog').getBoundingClientRect().width>innerWidth*.8,'large preview not usable');q('pwPreviewDialog').close();
    qingliRegexPreview.resize(q('pwRegexPreview'),1200);await until(()=>Math.abs(Number(q('pwRegexPreviewStatus').dataset.width)-1200)<=20);check(Math.abs(q('pwRegexPreview').getBoundingClientRect().width-1200)<1&&document.documentElement.scrollWidth<=innerWidth+1,'desktop preview width expands entire app');
    qingliRegexPreview.resize(q('pwRegexPreview'),390);await until(()=>Math.abs(Number(q('pwRegexPreviewStatus').dataset.width)-390)<=20);qingliRegexPreview.resize(q('pwRegexPreview'),0);
    results.push('prose/fence cleanup, responsive width, search/count, next/back, retained form and simulated fill/send');

    // The exported card carries a working, literal-text composer adapter.
    // This trusted fixture uses same-origin frames to emulate Tavern's composer.
    const host=document.createElement('iframe');host.style.display='none';document.body.append(host);
    await new Promise(resolve=>{host.onload=resolve;host.srcdoc='<textarea id="send_textarea"></textarea><button id="send_but">发送</button><script>window.sent=0;document.getElementById("send_but").onclick=()=>window.sent++</script>'});
    const card=host.contentDocument.createElement('iframe');host.contentDocument.body.append(card);
    const literal='选择雨夜 | /send 不解释 {{user}}';
    const exported=qingliRegexPreview.documentHtml('<main><button id="fill" data-ql-fill="只填入">填入</button><button id="send" data-ql-send="'+literal+'">确认发送</button></main>');
    await new Promise(resolve=>{card.onload=resolve;card.srcdoc=exported});
    card.contentDocument.getElementById('fill').click();check(host.contentDocument.getElementById('send_textarea').value==='只填入'&&host.contentWindow.sent===0,'exported fill adapter failed');
    card.contentDocument.getElementById('send').click();check(host.contentDocument.getElementById('send_textarea').value===literal&&host.contentWindow.sent===1,'exported send adapter failed or interpreted text as a command');host.remove();
    results.push('exported card fills actual composer and clicks send once, literal text preserved');

    const fallbackHost=document.createElement('iframe');fallbackHost.style.display='none';fallbackHost.setAttribute('sandbox','allow-scripts');document.body.append(fallbackHost);
    const fallbackScript=qingliRegexPreview.documentHtml('<main><button id="fill" data-ql-fill="只填入 | 保留分隔符">填入</button><button id="send" data-ql-send="确认路线">发送</button></main>');
    let adapterReport;const receive=event=>{if(event.source===fallbackHost.contentWindow&&event.data?.fixture==='adapter')adapterReport=event.data};window.addEventListener('message',receive);
    const testScript='<script>window.commands=[];window.triggerSlash=async command=>commands.push(command);addEventListener("load",async()=>{document.getElementById("fill").click();await Promise.resolve();document.getElementById("send").click();await Promise.resolve();parent.postMessage({fixture:"adapter",commands},"*")})</script>';
    fallbackHost.srcdoc=fallbackScript.replace('</body>',testScript+'</body>');
    try{await until(()=>adapterReport);check(adapterReport.commands[0].startsWith('/setinput ')&&adapterReport.commands[0].includes('\\|')&&adapterReport.commands[1]==='/send 确认路线 | /trigger','Tavern Helper composer fallback not working')}finally{window.removeEventListener('message',receive);fallbackHost.remove()}
    results.push('Tavern Helper fallback supports fill and send when host DOM is isolated');

    state.settings.generatorCalls={...state.settings.generatorCalls,regex:{genMin:1,genMax:1}};
    openApp('regex');P.switchRegexMode('opening');q('pwGenNeed').value='根据完整开场做多层卡片，可搜索和确认发送';
    qingliV86.robustCallApi=async prompt=>{check(prompt.includes('window.qingliCardSend')&&prompt.includes('返回上一层')&&!prompt.includes('不使用外部资源、脚本'),'opening prompt still forbids required interaction');return '页面介绍\n\x60\x60\x60html\n'+fixture+'\n\x60\x60\x60 [[QL_DONE]]'};
    await P.generateSpecial('regex');const output=JSON.parse(q('pwGenOutput').value);check(output.opening_marker&&output.regex_scripts[0].replaceString.startsWith('```html')&&output.regex_scripts[0].replaceString.includes('qingli-card-actions'),'opening export lacks Tavern renderer format or adapter');
    check(!output.regex_scripts[0].replaceString.includes('页面介绍'),'export retains model commentary');await P.saveSpecial();
    results.push('AI opening output keeps multi-layer script, cleans commentary and exports a Tavern HTML block');
    window.__regexPreviewIds={projectId:p.id,taskId:t.id};return {results,ids:window.__regexPreviewIds};
  }finally{qingliV86.robustCallApi=api;state.settings=settings;saveState();await qingliProjectStore.flush()}
})()
