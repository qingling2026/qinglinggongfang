(function(){
  'use strict';
  const q=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg',text=value=>String(value??'');
  let observer,observed,lastRaw='',current=null,zoom=100;
  function validate(value){
    if(!value||value.schema!=='qingli.map/v1'||!Array.isArray(value.nodes)||!value.nodes.length)throw Error('地图数据需要 qingli.map/v1 和非空地点列表 nodes');
    if(value.nodes.length>200)throw Error('单张预览最多显示 200 个地点，请分区绘制');
    const ids=new Set(),coordinate=(v,name)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>100)throw Error(name+' 必须为 0–100 的数字')};
    for(const node of value.nodes){if(!node||typeof node.id!=='string'||!node.id.trim()||ids.has(node.id)||typeof node.label!=='string'||!node.label.trim())throw Error('地点必须有唯一 id 和名称 label');ids.add(node.id);coordinate(node.x,node.label+' x');coordinate(node.y,node.label+' y')}
    if(value.edges!==undefined&&!Array.isArray(value.edges)||value.regions!==undefined&&!Array.isArray(value.regions))throw Error('路线与区域必须是数组');
    for(const edge of value.edges||[])if(!edge||!ids.has(edge.from)||!ids.has(edge.to))throw Error('路线引用了不存在的地点');
    for(const region of value.regions||[]){for(const key of ['x','y','width','height'])coordinate(region[key],'区域 '+key);if(region.width<=0||region.height<=0||region.x+region.width>100||region.y+region.height>100)throw Error('区域范围超出地图边界')}
    return value;
  }
  function parse(raw){
    const match=text(raw).match(/\[MAP_DATA\]([\s\S]*?)\[\/MAP_DATA\]/);
    if(match)return {data:validate(JSON.parse(match[1].trim())),narrative:text(raw).replace(match[0],'').trim()};
    if(text(raw).trim().startsWith('{')){const value=JSON.parse(raw);return {data:validate(value),narrative:''}}
    if(text(raw).includes('[MAP_DATA]'))throw Error('地图展示数据尚未接收完整，保留已有预览');
    return null;
  }
  const element=(tag,attributes={},content)=>{const node=document.createElementNS(NS,tag);for(const [key,value]of Object.entries(attributes))node.setAttribute(key,String(value));if(content!==undefined)node.textContent=content;return node};
  function svg(data){
    const W=1100,H=700,pad=70,x=v=>pad+v/100*(W-pad*2),y=v=>pad+v/100*(H-pad*2),root=element('svg',{xmlns:NS,viewBox:'0 0 '+W+' '+H,role:'img','aria-label':data.title||'地图示意'});
    root.append(element('title',{},data.title||'地图示意'),element('rect',{width:W,height:H,fill:'#f7f5ed'}));
    const defs=element('defs'),pattern=element('pattern',{id:'map-grid',width:48,height:28,patternUnits:'userSpaceOnUse'});pattern.append(element('path',{d:'M 48 0 L 0 0 0 28',fill:'none',stroke:'#e5e7df','stroke-width':.6}));defs.append(pattern);root.append(defs,element('rect',{x:pad,y:pad,width:W-pad*2,height:H-pad*2,fill:'url(#map-grid)'}));
    for(const region of data.regions||[]){const color=/^#[\da-f]{6}$/i.test(region.color||'')?region.color:'#dcebdc';root.append(element('rect',{x:x(region.x),y:y(region.y),width:region.width/100*(W-pad*2),height:region.height/100*(H-pad*2),rx:20,fill:color,'fill-opacity':.55,stroke:'#91a89a','stroke-dasharray':'6 5'}),element('text',{x:x(region.x)+12,y:y(region.y)+22,fill:'#657a6d','font-size':14},region.label||'区域'))}
    const nodes=new Map(data.nodes.map(node=>[node.id,node]));
    for(const edge of data.edges||[]){const a=nodes.get(edge.from),b=nodes.get(edge.to),group=element('g');group.append(element('line',{x1:x(a.x),y1:y(a.y),x2:x(b.x),y2:y(b.y),stroke:edge.danger?'#c67a5b':'#8ca4a3','stroke-width':3,'stroke-dasharray':edge.danger?'8 6':'none'}),element('title',{},edge.label||''));if(edge.label)group.append(element('text',{x:(x(a.x)+x(b.x))/2,y:(y(a.y)+y(b.y))/2-9,'text-anchor':'middle',fill:'#5e706f','font-size':12,stroke:'#f7f5ed','stroke-width':4,'paint-order':'stroke'},text(edge.label).slice(0,26)));root.append(group)}
    const colors={settlement:'#6b9b9a',site:'#8b83a5',resource:'#baa15d',danger:'#bb7866',energy:'#779bba',landmark:'#8c9c64'};
    for(const node of data.nodes){const group=element('g',{'data-map-node':node.id});group.append(element('circle',{cx:x(node.x),cy:y(node.y),r:9,fill:colors[node.kind]||colors.site,stroke:'#fff','stroke-width':3}),element('text',{x:x(node.x),y:y(node.y)+28,'text-anchor':'middle','font-family':'sans-serif','font-size':15,fill:'#304a49',stroke:'#f7f5ed','stroke-width':4,'paint-order':'stroke'},node.label),element('title',{},node.label+'\n'+text(node.summary)));root.append(group)}
    root.append(element('text',{x:28,y:32,'font-size':22,fill:'#385956'},data.title||'地图示意'),element('path',{d:'M 1044 62 L 1036 82 L 1044 77 L 1052 82 Z',fill:'#385956'}),element('text',{x:1044,y:53,'text-anchor':'middle','font-size':14,fill:'#385956'},'北'),element('text',{x:28,y:H-20,'font-size':12,fill:'#697b75'},'相对方位示意图 · 距离与耗时以正文设定为准'));
    return root;
  }
  function paint(value){
    current=value;const host=q('mapPreviewCanvas'),list=q('mapLocationList');if(!host||!list)return;
    host.textContent='';host.append(svg(value.data));host.firstChild.style.width=zoom+'%';
    list.textContent='';for(const node of value.data.nodes){const item=document.createElement('details'),title=document.createElement('summary'),description=document.createElement('p');title.textContent=node.label;description.textContent=node.summary||'未补充用途说明';item.append(title,description);list.append(item)}
    q('mapPreviewStatus').textContent=value.data.nodes.length+' 个地点 · '+(value.data.edges||[]).length+' 条路线 · '+(value.data.regions||[]).length+' 个区域';
    q('mapDataEditor').value=JSON.stringify(value.data,null,2);
  }
  function refresh(){
    if(window.state.currentApp!=='map'||!q('mapPreviewCanvas'))return;
    const raw=window.state.currentOutput||'';
    if(!raw){current=null;lastRaw='';q('mapPreviewCanvas').textContent='';q('mapLocationList').textContent='';q('mapDataEditor').value='';q('mapPreviewStatus').textContent='生成后可查看地图；也可在下方粘贴地图展示数据';return}
    if(raw===lastRaw){if(current?.narrative&&q('out')?.textContent.includes('[MAP_DATA]'))q('out').textContent=current.narrative;return}lastRaw=raw;
    try{const value=parse(raw);if(!value){q('mapPreviewStatus').textContent='生成后可查看地图；也可在下方粘贴地图展示数据';return}paint(value);const out=q('out');if(value.narrative&&out.textContent!==value.narrative)out.textContent=value.narrative}catch(error){q('mapPreviewStatus').textContent=error.message}
  }
  async function apply(){
    if(window.qingliGeneratorRuntime.busy)return window.toast('请等待当前地图生成结束再应用修改');
    try{const data=validate(JSON.parse(q('mapDataEditor').value)),rawBefore=text(window.state.currentOutput),narrative=rawBefore.includes('[MAP_DATA]')?rawBefore.split('[MAP_DATA]')[0].trim():rawBefore.trim().startsWith('{')?'':rawBefore;
      const raw=narrative+'\n\n[MAP_DATA]\n'+JSON.stringify(data,null,2)+'\n[/MAP_DATA]';window.state.currentOutput=raw;
      const session=window.state.generatorSessions?.map;if(session)session.parts=[raw];window.saveState();await window.qingliProjectStore.flush();lastRaw='';refresh();window.toast('地图数据与当前结果已更新，可保存到资料库')
    }catch(error){q('mapPreviewStatus').textContent='未应用修改：'+error.message}
  }
  async function download(){
    if(!current)return window.toast('请先生成或应用有效的地图数据');
    const content='<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(svg(current.data)),blob=new Blob([content],{type:'image/svg+xml;charset=utf-8'}),name=(current.data.title||'地图').replace(/[\\/:*?"<>|]/g,'_')+'.svg';
    if(window.qingliSaveBlob)return window.qingliSaveBlob(name,'image/svg+xml',blob);
    const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
  }
  function saved(item){
    const panel=q('mapPreviewPanel');if(!panel)return;
    let receipt=q('mapSavedReceipt');if(!receipt){receipt=document.createElement('p');receipt.id='mapSavedReceipt';receipt.setAttribute('role','status');panel.prepend(receipt)}
    receipt.textContent='已保存到资料库 · 地图：'+item.title+' ';
    const open=document.createElement('button');open.type='button';open.className='action';open.textContent='查看已保存地图';
    open.onclick=()=>{window.openApp('library');window.qingliOpenLibraryDocument(item.id)};receipt.append(open);
    window.toast('已保存到资料库 · 地图：'+item.title);
  }
  function render(app){
    if(app!=='map')return;const out=q('out');if(!out)return;
    if(!q('mapPreviewPanel')){current=null;lastRaw='';const panel=document.createElement('section');panel.id='mapPreviewPanel';panel.className='mapPreviewPanel';panel.innerHTML='<header><h3>地图预览</h3><span>地点与路线的相对布局，可编辑后保存</span></header><div class="btns"><button type="button" class="action" data-map-refresh>更新预览</button><button type="button" class="action green" data-map-download>下载 SVG 地图</button><label>缩放<input type="range" min="70" max="200" step="10" value="100" aria-label="地图缩放"></label></div><p id="mapPreviewStatus" role="status">等待生成地图</p><div id="mapPreviewCanvas" class="mapPreviewCanvas"></div><details><summary>地点用途与条件</summary><div id="mapLocationList"></div></details><details><summary>编辑地图数据</summary><p class="small">调整地点名称、相对坐标和连线。应用后更新当前结果；保存到资料库后保留。</p><textarea id="mapDataEditor" spellcheck="false" aria-label="地图展示数据"></textarea><button type="button" class="action" data-map-apply>应用修改并预览</button></details>';
      out.after(panel);panel.querySelector('[data-map-refresh]').onclick=()=>{lastRaw='';refresh()};panel.querySelector('[data-map-download]').onclick=download;panel.querySelector('[data-map-apply]').onclick=apply;panel.querySelector('input').oninput=event=>{zoom=Number(event.target.value);const drawing=q('mapPreviewCanvas')?.firstElementChild;if(drawing)drawing.style.width=zoom+'%'};
    }
    if(observed!==out){observer?.disconnect();observed=out;let frame=0;observer=new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;refresh()})});observer.observe(out,{childList:true,characterData:true,subtree:true})}refresh();
  }
  window.qingliMapWorkspace={parse,validate,svg,render,refresh,apply,download,saved};
})();
