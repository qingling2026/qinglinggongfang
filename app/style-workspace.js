(function(){
  'use strict';
  const keys=['styleWorkspaceDraft','stylePersonaDrafts','styleSourceFullText','worldviewSourceFullText','styleWorkspaceOutput','extractedWorldview','extractedCharacterProfile','extractedPlotline','focusedExtractSessions','styleMultiExtract'];
  const q=id=>document.getElementById(id),state=()=>window.state;
  let timer,lastPersona='',restoring=false;
  function capture(){
    if(!q('styleSourceText')||state().currentApp!=='stylegen'||restoring)return;
    const draft=state().styleWorkspaceDraft||={form:{},tags:{}};
    for(const el of document.querySelectorAll('.styleWorkshop input[id],.styleWorkshop textarea[id],.styleWorkshop select[id]'))if(el.type!=='file')draft.form[el.id]=el.type==='checkbox'?el.checked:el.value;
    for(const el of document.querySelectorAll('.styleWorkshop .tags[id]'))draft.tags[el.id]=[...el.querySelectorAll('.tag.on')].map(node=>node.textContent.trim());
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(()=>{capture();window.saveState()},250)}
  function restore(){
    const draft=state().styleWorkspaceDraft;restoring=true;
    try{if(draft){for(const [id,value]of Object.entries(draft.form||{})){const el=q(id);if(el&&el.type!=='file'){if(el.type==='checkbox')el.checked=!!value;else el.value=value}}for(const [id,values]of Object.entries(draft.tags||{}))q(id)?.querySelectorAll('.tag').forEach(node=>node.classList.toggle('on',values.includes(node.textContent.trim())))}lastPersona=q('characterExtractName')?.value.trim()||''}finally{restoring=false}
  }
  function changePersona(name){
    if(name===lastPersona)return;
    const s=state();s.stylePersonaDrafts||={};
    if(lastPersona)s.stylePersonaDrafts[lastPersona]={output:s.extractedCharacterProfile||'',session:structuredClone(s.focusedExtractSessions?.persona||null)};
    const previous=s.stylePersonaDrafts[name];s.extractedCharacterProfile=previous?.output||'';s.focusedExtractSessions||={};
    if(previous?.session)s.focusedExtractSessions.persona=structuredClone(previous.session);else delete s.focusedExtractSessions.persona;
    const output=q('characterExtractOutput');if(output){output.textContent=s.extractedCharacterProfile||'输入角色名字后开始提取，结果会显示在这里。';output.classList.toggle('placeholder',!s.extractedCharacterProfile)}lastPersona=name;
  }
  document.addEventListener('input',event=>{
    const el=event.target;if(!el.closest?.('.styleWorkshop'))return;
    if(el.id==='styleSourceText')state().styleSourceFullText=el.value;
    if(el.id==='worldviewSourceText')state().worldviewSourceFullText=el.value;
    if(el.id==='characterExtractName')changePersona(el.value.trim());capture();schedule();
  });
  document.addEventListener('change',event=>{if(event.target.closest?.('.styleWorkshop')&&event.target.type!=='file'){capture();schedule()}});
  document.addEventListener('click',()=>{capture();if(state().currentApp==='stylegen')schedule()},true);
  window.addEventListener('pagehide',()=>{capture();window.saveState()});
  for(const name of ['handleStyleFileUpload','handleWorldviewFileUpload','clearStyleSourceTextOnly','clearWorldviewSourceTextOnly']){const original=window[name];if(typeof original==='function')window[name]=async function(){const result=await original.apply(this,arguments);capture();window.saveState();return result}}
  window.qingliStyleWorkspace={keys,capture,restore};
})();
