(function(){
  'use strict';
  const originalWait=window.qingliWaitForState,originalSave=window.saveState;
  let database,chain=null,dirty=false,hydrated=false,lastError=null;
  function open(){return database||=new Promise((resolve,reject)=>{const request=indexedDB.open('qingli_workshop_project_runtime_v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('state');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
  function transact(mode,fn){return open().then(db=>new Promise((resolve,reject)=>{const tx=db.transaction('state',mode);let value;const request=fn(tx.objectStore('state'));if(request)request.onsuccess=()=>{value=request.result};tx.oncomplete=()=>resolve(value);tx.onabort=tx.onerror=()=>reject(tx.error||Error('项目状态存储失败'))}))}
  const ready=(async()=>{
    await originalWait?.();const stored=await transact('readonly',store=>store.get('current'));
    if(stored){if(!window.state.workshopProjects)window.state.workshopProjects=stored.projects;if(!window.state.generatorSessions)window.state.generatorSessions=stored.sessions}
    if(stored?.style)Object.assign(window.state,stored.style);
    if(stored?.contentOptions&&!window.state.generatorContentOptions)window.state.generatorContentOptions=stored.contentOptions;
    hydrated=true;
  })();
  function enqueue(){
    dirty=true;
    if(chain)return chain;
    // At most one write in flight and one pending latest state. Do not retain a full
    // cloned project for every streamed token while IndexedDB is busy on phones.
    chain=(async()=>{
      await ready;
      while(dirty){
        dirty=false;
        const snapshot={projects:structuredClone(window.state.workshopProjects||null),sessions:structuredClone(window.state.generatorSessions||null),contentOptions:structuredClone(window.state.generatorContentOptions||null),style:structuredClone(Object.fromEntries((window.qingliStyleWorkspace?.keys||[]).filter(key=>key in window.state).map(key=>[key,window.state[key]]))),savedAt:new Date().toISOString()};
        await transact('readwrite',store=>store.put(snapshot,'current'));
      }
      lastError=null;
    })().catch(error=>{lastError=error;console.error('项目状态未能保存',error);throw error}).finally(()=>{chain=null});
    chain.catch(()=>{});return chain;
  }
  window.saveState=function(){const result=originalSave.apply(this,arguments);enqueue().catch(error=>window.toast?.('项目状态保存失败：'+error.message));return result};
  window.qingliWaitForState=async function(){await ready;return window.state};
  window.qingliProjectStore={ready,enqueue,get hydrated(){return hydrated},async flush(){await ready;await enqueue();if(lastError)throw lastError}};
})();
