(function(){
  'use strict';
  const steps=[
    ['导入角色卡或世界书','在创作中心选择角色卡，解析并导入为新项目。卡内已有世界书时通常无需重复导入；外部世界书可另行选择。'],
    ['查看导入的项目素材','导入后在项目素材库查看完整世界书、开场白和正则，各部分均可继续编辑。'],
    ['填写需求，让 AI 拆分任务','写下本次想补充的内容，点击“AI 分析需求并补充任务”。需求可以反复补充，已有资料和任务会保留。'],
    ['进入对应生成器','点击任务上的“进入生成器”，自动带入任务需求和已挂载的项目资料。'],
    ['填写角色主要信息','在生成器里补充姓名、性别、外貌、目标等要求。'],
    ['AI 智能匹配标签','点击“AI 智能一键匹配标签”，根据你的需求与引用资料选择标签，再检查、调整匹配结果。'],
    ['生成内容','标签匹配好后，点击底部“生成”，等待正文完成。'],
    ['保存结果并返回项目','生成结束后回到上方，点击“保存结果并返回项目”，将资料归入当前项目。'],
    ['找到项目组合包','素材准备好后在创作中心融合生成项目组合包，再到资料库的“项目组合包”分类选择导出。'],
    ['选择酒馆角色卡格式','在导出格式里选择“酒馆角色卡”。'],
    ['上传封面并导出 PNG','检查项目组合包和角色卡名称，上传封面图片，再点击“导出 PNG 角色卡”。导出的图片可导入酒馆。']
  ].map(([title,description],index)=>({id:index+1,title,description,image:'tutorials/step-'+String(index+1).padStart(2,'0')+'.jpg',height:[2616,2616,2616,2940,4052,2616,2616,2616,2616,2175,2616][index]}));
  const q=id=>document.getElementById(id),esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let query='',zoomDialog,returnFocus,scale=1,scrollFrame=0,saveTimer,scrollCleanup=()=>{};
  const current=()=>Math.max(1,Math.min(steps.length,Math.floor(Number(window.state.tutorialStep)||1)));
  function index(){
    const root=q('tutorialIndex');if(!root)return;
    const results=steps.filter(step=>(step.id+' '+step.title+' '+step.description).toLowerCase().includes(query.toLowerCase().trim()));
    const scrollTop=root.scrollTop;
    root.innerHTML=results.map(step=>`<button type="button" data-tutorial-step="${step.id}" ${step.id===current()?'aria-current="step"':''}><b>${String(step.id).padStart(2,'0')}</b><span>${esc(step.title)}</span><i aria-hidden="true">›</i></button>`).join('')||'<p class="tutorialEmpty">没有找到相关步骤，试试“导入”“标签”或“导出”。</p>';
    root.scrollTop=scrollTop;
    root.querySelectorAll('button').forEach(button=>button.onclick=()=>select(Number(button.dataset.tutorialStep)));
  }
  function render(){
    scrollCleanup();cancelAnimationFrame(scrollFrame);scrollFrame=0;clearTimeout(saveTimer);
    const resume=current();
    q('appTitle').textContent='📖 教程索引';q('appDesc').textContent='从导入素材到导出酒馆角色卡，跟着图文一步步完成。';q('genBar').innerHTML='';q('genBar').style.display='none';
    q('appContent').innerHTML=`<div class="tutorialWorkspace"><section class="tutorialIntro"><span>工坊使用教程 · ${steps.length} 步</span><h3>跟着教程，完成你的角色卡</h3><p>向下滑动即可连续阅读全部步骤，点击目录可直接定位。保留作者的全部原图，图片可放大阅读；个别按钮位置以当前版本为准。</p></section><div class="tutorialLayout"><aside class="tutorialDirectory"><label for="tutorialSearch">步骤目录</label><input id="tutorialSearch" type="search" placeholder="搜索导入、标签、导出…" value="${esc(query)}"><nav id="tutorialIndex" aria-label="教程步骤"></nav></aside><div id="tutorialReader" class="tutorialReader" aria-label="教程正文"></div></div></div>`;
    q('tutorialSearch').oninput=event=>{query=event.target.value;index()};index();reader();
    const screen=q('appScreen'),root=q('tutorialReader');
    const track=()=>{if(scrollFrame||window.state.currentApp!=='tutorial'||zoomDialog)return;scrollFrame=requestAnimationFrame(()=>{
      scrollFrame=0;if(!root.isConnected||window.state.currentApp!=='tutorial')return;
      const head=screen.querySelector('.pageHead')?.getBoundingClientRect(),boundary=Math.max(0,head?.bottom||0)+Math.max(160,Math.min(220,innerHeight*.25));
      let id=1;for(const section of root.children){if(section.getBoundingClientRect().top<=boundary)id=Number(section.dataset.step);else break}
      if(current()!==id){window.state.tutorialStep=id;index();clearTimeout(saveTimer);saveTimer=setTimeout(()=>window.saveState(),400)}
    })};
    // Let the existing app navigation finish its scroll reset before restoring a reading position.
    requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!root.isConnected||window.state.currentApp!=='tutorial')return;if(resume>1)scrollToStep(resume);screen.addEventListener('scroll',track,{passive:true});window.addEventListener('scroll',track,{passive:true});scrollCleanup=()=>{screen.removeEventListener('scroll',track);window.removeEventListener('scroll',track)}})));
  }
  function reader(){
    const root=q('tutorialReader');if(!root)return;
    root.innerHTML=steps.map(step=>`<article id="tutorialStep${step.id}" class="tutorialStep" data-step="${step.id}" aria-labelledby="tutorialStepTitle${step.id}"><header><span>第 ${step.id} / ${steps.length} 步</span><h3 id="tutorialStepTitle${step.id}" tabindex="-1">${esc(step.title)}</h3><p>${esc(step.description)}</p></header><div class="tutorialStepTools"><button type="button" data-tutorial-zoom="${step.id}" data-tutorial-open="${step.id}">放大查看</button></div><button class="tutorialFigure" data-tutorial-open="${step.id}" type="button" aria-label="放大查看第 ${step.id} 步教程原图"><img src="${step.image}" width="1140" height="${step.height}" alt="作者教程：第 ${step.id} 步，${esc(step.title)}" loading="lazy" decoding="async"></button></article>`).join('');
    root.onclick=event=>{const button=event.target.closest('[data-tutorial-open]');if(button)openImage(steps[Number(button.dataset.tutorialOpen)-1])};
    root.querySelectorAll('img').forEach(img=>img.onerror=()=>{const p=document.createElement('p');p.className='tutorialEmpty';p.textContent='教程图片未能加载，请刷新后重试。';img.parentElement.replaceChildren(p)});
  }
  function scrollToStep(id){
    q('tutorialStep'+id)?.scrollIntoView({block:'start',behavior:'instant'});
  }
  function select(id){
    if(!Number.isInteger(id)||id<1||id>steps.length)return;
    window.state.tutorialStep=id;window.saveState();index();q('tutorialStepTitle'+id)?.focus({preventScroll:true});scrollToStep(id);
  }
  function openImage(step){
    closeImage();returnFocus=document.activeElement;scale=1;
    const dialog=document.createElement('dialog');dialog.className='tutorialImageDialog';dialog.setAttribute('aria-labelledby','tutorialImageTitle');
    dialog.innerHTML=`<div class="tutorialImageShell"><header><h3 id="tutorialImageTitle">第 ${step.id} 步 · ${esc(step.title)}</h3><button type="button" data-close aria-label="关闭大图">×</button></header><div class="tutorialZoomTools"><button type="button" data-out aria-label="缩小图片">−</button><button type="button" data-fit>适应宽度</button><button type="button" data-in aria-label="放大图片">＋</button><span role="status" data-scale>100%</span></div><div class="tutorialZoomViewport" tabindex="0" aria-label="可滚动查看教程大图"><img src="${step.image}" alt="第 ${step.id} 步教程原图"></div></div>`;
    document.body.appendChild(dialog);zoomDialog=dialog;
    const resize=value=>{scale=Math.max(1,Math.min(3,value));dialog.querySelector('img').style.width=scale*100+'%';dialog.querySelector('[data-scale]').textContent=Math.round(scale*100)+'%';dialog.querySelector('[data-out]').disabled=scale===1;dialog.querySelector('[data-in]').disabled=scale===3};
    dialog.querySelector('[data-close]').onclick=closeImage;dialog.querySelector('[data-in]').onclick=()=>resize(scale+.5);dialog.querySelector('[data-out]').onclick=()=>resize(scale-.5);dialog.querySelector('[data-fit]').onclick=()=>resize(1);
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeImage()});dialog.addEventListener('close',()=>{dialog.remove();if(zoomDialog===dialog)zoomDialog=null});dialog.addEventListener('click',event=>{if(event.target===dialog)closeImage()});
    resize(1);dialog.showModal();
  }
  function closeImage(){if(!zoomDialog)return;const dialog=zoomDialog;zoomDialog=null;dialog.close();dialog.remove();if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true})}
  window.qingliTutorials={steps,render,select,closeImage};
})();
