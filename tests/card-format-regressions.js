(async()=>{
  const P=qingliProjects,V=qingliRegexPreview,q=id=>document.getElementById(id),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const check=(value,label)=>{if(!value)throw Error(label)},until=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await wait(30)}throw Error('format preview timeout: '+q('pwRegexPreviewStatus')?.textContent)};
  await qingliWaitForState();closeAnnouncement();await P.initialize();
  const api=qingliV86.robustCallApi,settings=structuredClone(state.settings),results=[];
  const source='{{char}}打开书店的门。\n\n<div class="notice" style="padding:16px;background:#f4e5c2;color:#392d16;border-radius:12px"><strong>借阅公告</strong><p>新读者请到柜台登记。</p></div>\n\n“{{user}}，你在找什么书？”';
  const alternative='{{char}}在山路上捡起一张书签。\n“这张是你的吗？”\n标价 $12，原样符号 $& 和 $`。';
  const escape=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const page='<!doctype html><html><head><style>body{background:#162832;color:#ecf2f3;font:16px sans-serif;margin:0}.menu{padding:18px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.card{min-width:0;padding:16px;border:1px solid #617c89;border-radius:14px}button{min-height:44px;padding:10px;white-space:normal}h1{font-size:clamp(22px,4vw,34px)}[hidden]{display:none!important}@media(max-width:600px){.grid{grid-template-columns:1fr}}</style></head><body><main class="menu"><h1>山间书店 · 开场选择</h1><section id="directory"><div class="grid"><article class="card"><h2>雨夜来客</h2><button id="next">查看完整开场</button><div class="legacy"><pre>'+escape('<div class="legacy-panel" style="background:#e9d7af;color:#302714;padding:12px">旧版内嵌面板</div>')+'</pre></div></article><article class="card"><h2>山路相遇</h2><div data-ql-greeting="1"></div></article></div></section><section id="detail" hidden><div data-ql-greeting="0"></div><button id="back">上一层</button><button data-ql-copy-greeting="0" id="copy">复制原文</button><button data-ql-select-greeting="0" id="use">使用这个开场</button><button data-ql-fill="我想借书" id="fill">填入选择</button></section></main><script>const preserved="```html\\n示例中的围栏\\n```";document.getElementById("next").onclick=()=>{document.getElementById("directory").hidden=true;document.getElementById("detail").hidden=false};document.getElementById("back").onclick=()=>{document.getElementById("directory").hidden=false;document.getElementById("detail").hidden=true};addEventListener("message",event=>{if(event.data?.fixture!=="format")return;const action=event.data.action;if(action==="probe"){const root=document.querySelector("[data-ql-greeting=\\\"0\\\"] .ql-original-greeting"),shadow=root?.shadowRoot;parent.postMessage({fixture:"format-report",panel:!!shadow?.querySelector(".notice"),original:window.qingliCardGreetings?.[0]?.text,legacy:!!document.querySelector(".legacy-panel"),escaped:!!document.querySelector(".legacy pre"),text:document.body.innerText,columns:getComputedStyle(document.querySelector(".grid")).gridTemplateColumns,swipe:window.qingliCardGreetings?.[0]?.swipe},"*")}else document.getElementById(action)?.click()});</script></body></html>';
  const contaminated='这是基于资料生成的页面，不属于角色卡。\n```html\n'+page+'\n```\n### 卡片档案与检索交互\n说明文字不应进入页面。';
  check(V.htmlSource(contaminated)===page,'nested fence in script chopped document or retained commentary');
  check(V.htmlSource(V.exportHtml(page)).includes('const preserved="```html'),'second format pass consumed inner script fence');
  const normalized=V.documentHtml(contaminated),again=V.documentHtml(normalized),doc=new DOMParser().parseFromString(again,'text/html');
  check(doc.querySelector('script:not([id])')?.textContent.includes('const preserved="```html'),'formatting changed source script');
  check(!doc.body.textContent.includes('这是基于资料')&&!doc.body.textContent.includes('说明文字不应'),'response explanation entered body');
  check(doc.querySelector('.legacy-panel')&&!doc.querySelector('.legacy pre'),'escaped source HTML remains a code box');
  const codeDoc=new DOMParser().parseFromString(V.documentHtml('<main><pre data-ql-code-example>'+escape('<div>需要展示的代码例子</div>')+'</pre></main>'),'text/html');
  check(codeDoc.querySelector('pre[data-ql-code-example]'),'intentional code sample silently rendered');
  results.push('nested fences survive repeated formatting; explanation excluded; escaped panel rendered; explicit code sample kept');
  try{
    const layers=[];
    for(const [app,expected]of [['greeting',15],['regex',18]]){
      openApp(app);const sections=[...document.querySelectorAll('#pwSpecial [data-tag-layer]')];check(sections.length===expected,app+' expanded layers missing');
      layers.push({app,layers:sections.length,tags:document.querySelectorAll('#pwSpecial .tag').length});
      const section=sections.find(row=>row.dataset.tagLayer===(app==='regex'?'层级与导航':'互动入口')),note=section.querySelector('[data-special-note]');
      note.value='用户具体要求：路线第二层返回后保留已经选中的角色';
      section.querySelector('[aria-label="自定义标签"]').value='我的分层标签';P.changeSpecialTag(app,section.querySelector('button[onclick*="changeSpecialTag"]'),false);
      const reopened=[...document.querySelectorAll('[data-tag-layer]')].find(row=>row.dataset.tagLayer===section.dataset.tagLayer);
      check(reopened.querySelector('[data-special-note]').value===note.value&&[...reopened.querySelectorAll('.tag')].some(node=>node.dataset.value==='我的分层标签'),'custom tag edit lost layer note');
      q('pwGenNeed').value='书店目录支持详情、返回与角色选择，保持原文';
      qingliGeneratorRuntime.setPolicy(app,'tagMax',3);qingliGeneratorRuntime.setPolicy(app,'tagMin',2);
      let calls=0;
      qingliV86.robustCallApi=async(prompt,options)=>{
        calls++;options.requestBudget.used++;
        const candidates=JSON.parse(prompt.split('【候选】')[1]),tags={},notes={};
        for(const [key,values]of Object.entries(candidates)){tags[key]=values.slice(0,1);notes[key]='书店目录在此层显示可选择的人物，打开详情后保留选择并可返回目录。'}
        return JSON.stringify({tags,notes,trigger:'书店',format:'<book>当前书店</book>',greeting_count:2});
      };
      await P.matchSpecialTags(app);
      check(calls===2&&q('pwMatchStatus').textContent.includes('2/3'),'expanded layers increased configured matching budget');
      check(reopened.querySelector('[data-special-note]').value===note.value,'AI replaced handwritten layer requirement');
      check([...document.querySelectorAll('[data-special-note]')].some(node=>node.value.startsWith('书店目录在此层')),'AI did not populate per-layer requirements');
    }
    results.push('expanded tag inventories and preserved per-layer requirements: '+JSON.stringify(layers));
    const p=P.makeProject('案例结构与格式回归');
    const item={id:crypto.randomUUID(),type:'greeting',title:'书店原始开场',fullContent:JSON.stringify({schema:'qingli.greetings/v1',first_mes:source,alternate_greetings:[alternative]}),createdAt:new Date().toISOString()};state.library.push(item);p.materialIds.push(item.id);
    openApp('regex');P.switchRegexMode('opening');q('pwGenNeed').value='保留原文与内嵌公告面板，生成两层开场菜单，能切换到备用开场';q('pwRef0').value=item.id;
    state.settings.generatorCalls={...state.settings.generatorCalls,regex:{genMin:1,genMax:1}};state.generatorContentOptions.regex??={};state.generatorContentOptions.regex.minWords='0';state.generatorContentOptions.regex.maxWords='10000';if(q('generationMinWords'))q('generationMinWords').value='0';if(q('generationMaxWords'))q('generationMaxWords').value='10000';
    qingliV86.robustCallApi=async prompt=>{check(prompt.includes('data-ql-greeting')&&prompt.includes('alternate_greetings')&&prompt.includes('不要转义原文 HTML'),'missing real Tavern structure contract');check(prompt.includes('用户具体要求：路线第二层'),'generation dropped per-layer note');return contaminated+' [[QL_DONE]]'};
    const originalWordRange=window.qingliGenerationOptions.wordRange,originalApply=window.qingliGenerationOptions.apply;window.qingliGenerationOptions.wordRange=()=>({min:0,max:10000});window.qingliGenerationOptions.apply=(_,prompt)=>prompt;
    await P.generateSpecial('regex');
    window.qingliGenerationOptions.wordRange=originalWordRange;window.qingliGenerationOptions.apply=originalApply;
    const raw=q('pwGenOutput').value;let bundle;try{bundle=JSON.parse(raw)}catch{throw Error('opening compilation failed: '+q('pwGenStatus').textContent)}
    check(bundle.opening_menu&&bundle.opening_greetings.length===2,'source openings not retained separately');
    check(bundle.opening_greetings[0].text===source,'source original changed during display formatting');
    await until(()=>q('pwRegexPreviewStatus').dataset.ready==='true');
    let report;const listener=event=>{if(event.source===q('pwRegexPreview')?.contentWindow&&event.data?.fixture==='format-report')report=event.data};window.addEventListener('message',listener);
    async function probe(){report=null;q('pwRegexPreview').contentWindow.postMessage({fixture:'format',action:'probe'},'*');await until(()=>report);return report}
    try{
      const state=await probe();check(state.panel&&state.legacy&&!state.escaped&&state.original===source,'preview HTML source displayed as escaped code or source data lost');
      q('pwRegexPreview').contentWindow.postMessage({fixture:'format',action:'next'},'*');await wait(40);
      q('pwRegexPreview').contentWindow.postMessage({fixture:'format',action:'use'},'*');await until(()=>q('pwPreviewActionStatus').textContent.includes('切换'));check(q('pwPreviewComposer').value===source,'select-opening action sent a rewritten user message');
      q('pwRegexPreview').contentWindow.postMessage({fixture:'format',action:'copy'},'*');
      window.__cardFormatFixture=V.bindGreetings(contaminated,bundle.opening_greetings);
      results.push('embedded styled greeting renders while original placeholders/paragraphs remain exact; selection previews a greeting switch');
      const saved=await P.saveSpecial(),world={id:crypto.randomUUID(),type:'worldbook',title:'书店世界',fullContent:'# 世界规则\n山间书店只在夜间开门。'};
      const payload=P.composePackage(p,[world,item,saved],[{},{},{},{},{},{fields:{}},{fields:{}}]);
      check(payload.card.data.first_mes===bundle.opening_marker,'default greeting is not the menu marker like sample cards');
      check(payload.card.data.alternate_greetings.includes(source)&&payload.card.data.alternate_greetings.includes(alternative),'original openings missing from alternate_greetings');
      const script=payload.card.data.extensions.regex_scripts.find(row=>row.id===bundle.regex_scripts[0].id),parts=script.findRegex.match(/^\/(.*)\/([a-z]*)$/s),re=new RegExp(parts[1],parts[2]);
      check(re.test(bundle.opening_marker)&&!re.test('正文\n'+bundle.opening_marker),'opening menu regex consumes narrative');
      check(bundle.opening_marker.replace(re,script.replaceString)===script.replaceString,'literal source dollars corrupted regex replacement');
      const bindings=new DOMParser().parseFromString(V.htmlSource(script.replaceString),'text/html').getElementById('qingli-card-greetings').textContent;
      check(bindings.includes('"swipe":1')&&bindings.includes('"swipe":2'),'menu choices not bound to real alternate greeting indices');
      const pack={id:crypto.randomUUID(),type:'projectpack',title:'书店组合包',fullContent:JSON.stringify(payload)};
      const exported=qingliTavern.buildCard(pack,[],{});check(exported.data.first_mes===bundle.opening_marker&&exported.data.alternate_greetings[0]===source,'export changes greeting format');
      window.__cardFormatExport=script.replaceString;
      results.push('project/export match sample layout: menu marker + alternate raw greetings + full HTML regex + exact swipe indices');
      const host=document.createElement('iframe');host.style.display='none';document.body.append(host);
      await new Promise(resolve=>{host.onload=resolve;host.srcdoc='<script>window.switches=[];window.setChatMessages=async rows=>switches.push(rows)</script>'});
      const child=host.contentDocument.createElement('iframe');host.contentDocument.body.append(child);
      await new Promise(resolve=>{child.onload=resolve;child.srcdoc=V.htmlSource(script.replaceString)});
      child.contentDocument.getElementById('next').click();child.contentDocument.getElementById('use').click();
      await until(()=>host.contentWindow.switches.length===1);
      check(host.contentWindow.switches[0][0].message_id===0&&host.contentWindow.switches[0][0].swipe_id===1,'exported menu did not switch the correct greeting');
      check(child.contentWindow.qingliCardGreetings[0].text===source,'exported original source changed');host.remove();
      results.push('exported menu calls Tavern Helper message 0 / swipe 1, not user-message send');
    }finally{window.removeEventListener('message',listener)}
    return {results};
  }finally{qingliV86.robustCallApi=api;state.settings=settings;saveState();await qingliProjectStore.flush()}
})()
