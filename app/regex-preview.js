(function(){
  'use strict';
  const text=value=>String(value??''),trim=value=>text(value).trim();
  function htmlSource(value){
    const source=trim(value);
    // Parse the document boundary, not every ```html anywhere in the response.
    // A page can contain literal fences in its scripts and source greetings.
    const tokens=/<!--[\s\S]*?-->|<(script|style|textarea|title)\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<!doctype\b[^>]*>|<\/?[a-z][\w:-]*\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
    let start=-1;
    for(const match of source.matchAll(tokens)){
      if(start<0&&/^<!doctype\s+html|^<html\b/i.test(match[0]))start=match.index;
      if(start>=0&&/^<\/html\s*>/i.test(match[0]))return source.slice(start,match.index+match[0].length).trim();
    }
    if(start>=0)return source.slice(start).replace(/\n\s*`{3,}\s*$/,'').trim();
    // Fragment-only answers have one outer fence; take its last closing line so
    // inner fenced examples do not cut off the rest of the interface.
    const opening=/(?:^|\n)[ \t]*(`{3,})(?:html|htm)?[ \t]*(?:\n|(?=<))/i.exec(source);
    if(opening){
      const contentStart=opening.index+opening[0].length,tail=source.slice(contentStart);
      const closes=[...tail.matchAll(/(?:^|\n)[ \t]*(`{3,})[ \t]*(?=\n|$)/g)].filter(match=>match[1].length>=opening[1].length);
      if(closes.length)return tail.slice(0,closes.at(-1).index).trim();
    }
    start=source.search(/<head\b|<style\b|<body\b|<(?:main|section|article|div|details)\b/i);
    if(start<0)throw Error('没有识别到 HTML 页面，请检查结果是否完整');
    return source.slice(start).replace(/```\s*$/,'').trim();
  }
  function isHtml(value){return !/^[\[{]/.test(trim(value))&&/<!doctype\s+html|<(?:html|style|body|main|section|article|div|details)\b/i.test(value)}
  function cardActions(){
    let active=false;
    document.addEventListener('click',()=>{active=true;setTimeout(()=>active=false,0)},true);
    window.qingliCardSend=async function(value,mode='send'){
      const message=String(value??'');if(!message.trim())return;
      if(window.__qingliPreviewAction)return window.__qingliPreviewAction(message,mode==='fill'?'fill':'send');
      if(!active&&!navigator.userActivation?.isActive)throw Error('请点击卡片选项后再发送');
      // Prefer the actual composer: text is literal, never a slash command.
      for(const host of [...new Set([window,window.parent,window.top])]){
        try{
          const input=host.document.querySelector('#send_textarea'),send=host.document.querySelector('#send_but');
          if(!input)continue;
          const stop=host.document.querySelector('#mes_stop');
          if(mode!=='fill'&&(!send||send.disabled||stop&&host.getComputedStyle(stop).display!=='none'&&host.getComputedStyle(stop).visibility!=='hidden'))throw Error('酒馆正在生成，请稍后点击发送');
          const setter=Object.getOwnPropertyDescriptor(host.HTMLTextAreaElement.prototype,'value').set;setter.call(input,message);
          input.dispatchEvent(new host.Event('input',{bubbles:true}));input.dispatchEvent(new host.Event('change',{bubbles:true}));input.focus();
          if(mode!=='fill')send.click();return {text:message,sent:mode!=='fill'};
        }catch(error){if(error.name!=='SecurityError')throw error}
      }
      // Tavern Helper exposes this when cards are rendered in its message iframe.
      if(typeof window.triggerSlash==='function'){
        const literal=message.replace(/[\\|{}]/g,part=>'\\'+part);
        await window.triggerSlash(mode==='fill'?'/setinput '+literal:'/send '+literal+' | /trigger');return {text:message,sent:mode!=='fill'};
      }
      throw Error('未连接到酒馆输入框，请在酒馆中启用角色卡的 HTML 渲染/酒馆助手后使用');
    };
    window.qingliCardSelectGreeting=async function(index){
      const greeting=window.qingliCardGreetings?.[Number(index)];if(!greeting)throw Error('开场条目不存在');
      if(window.__qingliPreviewAction)return window.__qingliPreviewAction(greeting.text,'greeting');
      if(!active&&!navigator.userActivation?.isActive)throw Error('请点击开场选项后再切换');
      if(!Number.isInteger(greeting.swipe))throw Error('这份卡片尚未绑定备用开场，请从项目组合包重新导出');
      for(const host of [...new Set([window,window.parent,window.top])])try{
        if(typeof host.setChatMessages==='function'){await host.setChatMessages([{message_id:0,swipe_id:greeting.swipe}]);return}
      }catch(error){if(error.name!=='SecurityError')throw error}
      throw Error('请启用与案例相同的酒馆助手，才能切换到备用开场；可使用填入或发送选项');
    };
    document.addEventListener('click',event=>{
      const target=event.target.closest('[data-ql-send],[data-ql-fill],[data-ql-select-greeting]');if(!target)return;
      if(target.hasAttribute('data-ql-select-greeting')){window.qingliCardSelectGreeting(target.getAttribute('data-ql-select-greeting')).catch(error=>window.alert(error.message));return}
      const mode=target.hasAttribute('data-ql-fill')?'fill':'send',message=target.getAttribute(mode==='fill'?'data-ql-fill':'data-ql-send');
      window.qingliCardSend(message,mode).catch(error=>{let status=document.getElementById('qingli-card-action-status');if(!status){status=document.createElement('p');status.id='qingli-card-action-status';status.setAttribute('role','status');target.after(status)}status.textContent=error.message});
    });
  }
  function sourceRuntime(rows){
    window.qingliCardGreetings=rows;
    const sanitize=doc=>{
      doc.querySelectorAll('script,iframe,object,embed,base,link,meta,form').forEach(node=>node.remove());
      for(const node of doc.querySelectorAll('*'))for(const attr of [...node.attributes])if(/^on/i.test(attr.name)||['srcdoc','formaction'].includes(attr.name)||/^(?:javascript|vbscript):/i.test(attr.value))node.removeAttribute(attr.name);
      return doc;
    };
    function display(target,source){
      // Original text remains untouched in rows for copy/send/card export.
      // Render the display separately so markup is not escaped into a code box.
      const content=source.trim().replace(/^```(?:html|htm)?[ \t]*\r?\n?/i,'').replace(/\r?\n?```[ \t]*$/,'');
      const fragment=sanitize(new DOMParser().parseFromString(content,'text/html'));
      const root=document.createElement('div');root.className='ql-original-greeting';
      const surface=root.attachShadow({mode:'open'}),base=document.createElement('style');
      base.textContent=':host{display:block;min-width:0;max-width:100%;overflow-wrap:anywhere;overflow-x:auto}*{box-sizing:border-box}div,section,article,details,img,video,svg{max-width:100%}pre,table{max-width:100%;overflow:auto}p{white-space:pre-wrap;line-height:1.8}';surface.append(base);
      for(const style of fragment.head.querySelectorAll('style'))surface.append(style.cloneNode(true));
      surface.append(...fragment.body.childNodes);target.textContent='';target.appendChild(root);
      if(!/<[a-z][\w-]*(?:\s|>)/i.test(source)){
        surface.textContent='';surface.appendChild(base);
        for(const paragraph of source.split(/\n\s*\n/)){const p=document.createElement('p');p.textContent=paragraph;surface.append(p)}
      }
    }
    function populate(){
      for(const target of document.querySelectorAll('[data-ql-greeting]')){
        const row=rows[Number(target.getAttribute('data-ql-greeting'))];if(!row)continue;
        display(target,row.text);
      }
      for(const target of document.querySelectorAll('[data-ql-copy-greeting],[data-ql-send-greeting],[data-ql-fill-greeting]')){
        const attribute=['data-ql-copy-greeting','data-ql-send-greeting','data-ql-fill-greeting'].find(key=>target.hasAttribute(key)),row=rows[Number(target.getAttribute(attribute))];if(!row)continue;
        if(attribute==='data-ql-send-greeting')target.setAttribute('data-ql-send',row.text);
        else if(attribute==='data-ql-fill-greeting')target.setAttribute('data-ql-fill',row.text);
      }
      document.dispatchEvent(new CustomEvent('qingli:greetings-ready',{detail:{count:rows.length}}));
    }
    document.addEventListener('click',event=>{
      const button=event.target.closest('[data-ql-copy-greeting]'),row=button&&rows[Number(button.getAttribute('data-ql-copy-greeting'))];
      if(row)navigator.clipboard?.writeText(row.text);
    });
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',populate,{once:true});else populate();
  }
  function bindGreetings(value,rows){
    const doc=new DOMParser().parseFromString(documentHtml(value),'text/html');doc.getElementById('qingli-card-greetings')?.remove();
    const script=doc.createElement('script');script.id='qingli-card-greetings';
    // Source text is data, not regex replacement syntax ($1, $& or $`).
    script.textContent='('+sourceRuntime.toString()+')('+JSON.stringify(rows).replace(/</g,'\\u003c').replace(/\$/g,'\\u0024').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+');';doc.head.prepend(script);
    return '<!doctype html>\n'+doc.documentElement.outerHTML;
  }
  function repairEscapedHtml(doc){
    for(const node of doc.querySelectorAll('pre,code,textarea')){
      if(node.closest('[data-ql-code-example]')||node.matches('[data-ql-code-example]'))continue;
      const source=node.tagName==='TEXTAREA'?node.value:node.textContent;
      if(!/^\s*(?:```(?:html)?\s*)?<(?:!doctype|html|style|div|section|article|details|table)\b/i.test(source))continue;
      const parsed=new DOMParser().parseFromString(htmlSource(source),'text/html');
      parsed.querySelectorAll('script,iframe,object,embed,base,meta,link').forEach(el=>el.remove());
      for(const child of parsed.querySelectorAll('*'))for(const attr of [...child.attributes])if(/^on/i.test(attr.name))child.removeAttribute(attr.name);
      const rendered=doc.createElement('div');rendered.className='ql-original-greeting';
      for(const style of parsed.head.querySelectorAll('style'))rendered.append(style.cloneNode(true));rendered.append(...parsed.body.childNodes);node.replaceWith(rendered);
    }
  }
  function documentHtml(value){
    const doc=new DOMParser().parseFromString(htmlSource(value),'text/html');
    repairEscapedHtml(doc);
    doc.querySelectorAll('base,meta[http-equiv="Content-Security-Policy"],meta[http-equiv="refresh"]').forEach(node=>node.remove());
    if(!doc.head.querySelector('meta[name=viewport]')){const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';doc.head.append(viewport)}
    // The exported page and preview use the same responsive root, without changing
    // inner card columns or stripping the author's colors/content/interaction.
    let style=doc.getElementById('qingli-card-responsive');
    if(!style){style=doc.createElement('style');style.id='qingli-card-responsive';doc.head.append(style)}
    const primary=doc.body.querySelector(':scope > main')||[...doc.body.children].find(node=>/^(SECTION|ARTICLE|DIV)$/.test(node.tagName));if(primary)primary.setAttribute('data-qingli-card-root','');
    style.textContent='html{box-sizing:border-box;width:100%;min-width:0}body{box-sizing:border-box;margin:0;width:100%;min-width:0;overflow-wrap:anywhere}body>[data-qingli-card-root]{box-sizing:border-box!important;width:100%!important;max-width:100%!important;min-width:0!important}img,video,svg{max-width:100%}';
    if(!doc.getElementById('qingli-card-actions')){const actions=doc.createElement('script');actions.id='qingli-card-actions';actions.textContent='('+cardActions.toString()+')();';doc.head.prepend(actions)}
    return '<!doctype html>\n'+doc.documentElement.outerHTML;
  }
  function exportHtml(value){return '```html\n'+documentHtml(value)+'\n```'}
  function previewSlash(){
    // Older Tavern cards use this helper directly. Interpret only its composer
    // operations in preview, without executing arbitrary host slash commands.
    if(typeof window.triggerSlash==='function')return;
    window.triggerSlash=async function(command){
      const match=String(command).match(/^\s*\/(send|setinput)\s+([\s\S]*)$/i);if(!match)return '';
      let value='';for(let i=0;i<match[2].length;i++){const c=match[2][i];if(c==='\\'&&i+1<match[2].length)value+=match[2][++i];else if(c==='|')break;else value+=c}
      await window.__qingliPreviewAction(value.trimEnd(),match[1].toLowerCase()==='setinput'?'fill':'send');return value;
    };
  }
  function previewBridge(token){
    const send=(type,payload)=>parent.postMessage({channel:'qingli-card-preview',token,type,...payload},'*');let timer;
    function measure(){
      clearTimeout(timer);timer=setTimeout(()=>{
        const root=[...document.body.children].find(node=>/^(MAIN|SECTION|ARTICLE|DIV)$/.test(node.tagName));
        send('size',{height:Math.max(document.documentElement.scrollHeight,document.body.scrollHeight),width:innerWidth,scrollWidth:document.documentElement.scrollWidth,rootWidth:root?.getBoundingClientRect().width||0});
      },60);
    }
    addEventListener('load',measure);addEventListener('resize',measure);
    addEventListener('message',event=>{if(event.source===parent&&event.data?.token===token&&event.data?.type==='measure')measure()});
    if(window.ResizeObserver)new ResizeObserver(measure).observe(document.documentElement);
    addEventListener('error',event=>send('error',{message:event.message}));
    window.__qingliPreviewAction=(text,mode)=>{send('action',{text:String(text),mode});return Promise.resolve({text,simulated:true})};
    const copy=value=>{send('copy',{text:String(value)});return Promise.resolve()};
    try{Object.defineProperty(navigator,'clipboard',{value:{writeText:copy},configurable:true})}catch{}
    const original=document.execCommand.bind(document);
    document.execCommand=function(command,...args){
      if(String(command).toLowerCase()==='copy'){const active=document.activeElement;copy(active&&typeof active.value==='string'?active.value.slice(active.selectionStart||0,active.selectionEnd||active.value.length):getSelection()?.toString()||'');return true}
      return original(command,...args);
    };
    measure();
  }
  const frames=new Map();let sequence=0;
  function show(frame,html,status){
    const token=crypto.randomUUID(),id=++sequence,doc=new DOMParser().parseFromString(documentHtml(html),'text/html');
    const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";doc.head.prepend(policy);
    // Scripts run only in an opaque sandbox. No same-origin access, network,
    // navigation, forms or host storage. Clipboard requests carry text only.
    const bridge=doc.createElement('script');
    bridge.textContent='('+previewBridge.toString()+')('+JSON.stringify(token)+');';
    bridge.textContent+='\n('+previewSlash.toString()+')();';
    doc.head.prepend(bridge);doc.head.prepend(policy);
    frames.set(frame,{token,id,status,html});
    frame.setAttribute('sandbox','allow-scripts');frame.srcdoc='<!doctype html>\n'+doc.documentElement.outerHTML;
    frame.style.height='600px';if(status){status.textContent='正在载入预览…';status.dataset.ready='false'}
  }
  window.addEventListener('message',async event=>{
    if(event.data?.channel!=='qingli-card-preview')return;
    for(const [frame,record]of frames){
      if(!frame.isConnected){frames.delete(frame);continue}
      if(event.source!==frame.contentWindow||event.data.token!==record.token)continue;
      const {type}=event.data;
      if(type==='size'){
        const height=Number(event.data.height);if(Number.isFinite(height))frame.style.height=Math.max(360,Math.min(1100,height))+'px';
        if(record.status){record.status.dataset.ready='true';record.status.dataset.width=String(event.data.width);record.status.dataset.scrollWidth=String(event.data.scrollWidth);record.status.dataset.rootWidth=String(event.data.rootWidth);record.status.textContent='预览已显示 · '+event.data.width+'px；搜索、筛选和展开可直接操作'}
      }else if(type==='error'&&record.status)record.status.textContent='页面脚本报错：'+text(event.data.message).slice(0,200);
      else if(type==='action'&&typeof event.data.text==='string'){
        const field=document.getElementById('pwPreviewComposer'),status=document.getElementById('pwPreviewActionStatus');
        if(field)field.value=event.data.text;
        if(status)status.textContent=event.data.mode==='greeting'?'已模拟切换到所选开场':event.data.mode==='fill'?'已模拟填入输入框，未发送':'已模拟发送：'+event.data.text;
      }else if(type==='copy'&&typeof event.data.text==='string'){
        try{await navigator.clipboard.writeText(event.data.text);window.toast?.('已复制卡片正文')}
        catch{const input=document.createElement('textarea');input.value=event.data.text;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();document.execCommand('copy');input.remove();window.toast?.('已复制卡片正文')}
      }
    }
  });
  function resize(frame,width){const size=Number(width);frame.style.width=size?Math.min(1600,Math.max(280,size))+'px':'100%';frame.style.maxWidth=size?'none':'100%';const record=frames.get(frame);if(record)frame.contentWindow.postMessage({channel:'qingli-card-preview',token:record.token,type:'measure'},'*')}
  function expand(frame){
    const record=frames.get(frame);if(!record)return;
    document.getElementById('pwPreviewDialog')?.remove();const dialog=document.createElement('dialog');dialog.id='pwPreviewDialog';dialog.className='pwPreviewDialog';
    const header=document.createElement('header'),title=document.createElement('b'),close=document.createElement('button'),main=document.createElement('main'),preview=document.createElement('iframe'),status=document.createElement('p');
    title.textContent='卡片完整预览';close.type='button';close.className='pwButton';close.textContent='关闭';close.onclick=()=>dialog.close();preview.title='卡片完整预览';header.append(title,close);main.append(preview,status);dialog.append(header,main);document.body.append(dialog);dialog.addEventListener('close',()=>{frames.delete(preview);dialog.remove()},{once:true});dialog.showModal();show(preview,record.html,status);
  }
  window.qingliRegexPreview={htmlSource,isHtml,documentHtml,exportHtml,show,resize,expand,bindGreetings};
})();
