(async()=>{
  const q=id=>document.getElementById(id),check=(v,m)=>{if(!v)throw Error(m)},api=qingliV86.robustCallApi,settings=structuredClone(state.settings),results=[];
  await qingliWaitForState();closeAnnouncement();openApp('assistant');qx2OpenChat('default');
  Object.assign(state.settings,{apiBase:'https://assistant-output.invalid/v1',apiKey:'test',model:'test'});
  state.assistantData.qx2Permission.api=true;const previousMax=state.assistantData.qx2Permission.maxAiCalls;state.assistantData.qx2Permission.maxAiCalls=3;
  const history=()=>state.assistantData.messages[state.assistantData.activeId||'default'],normalize=value=>value.replace(/\s/g,'');
  const text=Array.from({length:18},(_,i)=>'第'+(i+1)+'段：叙事节奏要让人物的目的和阻力自然衔接。每段都安排具体行动、当下反应和变化，给读者留出理解人物动机的空间。').join('\n\n')+'\n长回复最后一行必须显示并保存。';
  async function chat(response){let calls=0;const start=history().length;qingliV86.robustCallApi=async(prompt,options={})=>{if(prompt.includes('工具规划器'))return JSON.stringify({tool:'chat',reason:'正常讨论'});calls++;return response(calls,options,prompt)};q('assistantInput').value='请详细聊聊叙事节奏与人物动机，只讨论，不操作工具。';await qx2Send();return {calls,messages:history().slice(start).filter(m=>m.role==='assistant'&&!m.isAction&&!m.stickerId&&!m.pendingProgress)}}
  try{
    const half=Math.floor(text.length/2),full=await chat((call,options)=>{options.onResponse?.({finishReason:'stop'});return '[CHAT]'+text.slice(0,half)+'[/CHAT]\n[CHAT]'+text.slice(half)+'[/CHAT]'});
    check(full.calls===1&&normalize(full.messages.map(m=>m.text).join(''))===normalize(text),'long assistant reply or multiple CHAT blocks truncated at bubble limit');
    check(full.messages.length<=8,'long response creates excessive short bubbles');saveState();
    const stored=JSON.parse(localStorage.getItem(ASSISTANT_STORAGE_KEY));
    check(JSON.stringify(stored.messages).includes('长回复最后一行必须显示并保存'),'saved assistant history lost final line');
    results.push('long response and multiple CHAT blocks preserve every paragraph through bubbles and stored history');
    const continued=await chat((call,options,prompt)=>{options.onResponse?.({finishReason:call===1?'length':'stop'});return call===1?'[CHAT]'+text.slice(0,half):text.slice(half)+'[/CHAT]'});
    check(continued.calls===2&&normalize(continued.messages.map(m=>m.text).join(''))===normalize(text),'assistant provider length cutoff not continued or prefix discarded');
    results.push('provider length cutoff continues within assistant call budget and preserves both halves');
    state.assistantData.qx2Permission.maxAiCalls=2;
    const partial=await chat((call,options)=>{const error=new Error('接口连接提前结束');error.partialText=call===1?'[CHAT]已收到的有效内容不可丢失。':'';throw error});
    check(partial.calls===2&&partial.messages.some(m=>m.text.includes('有效内容不可丢失'))&&partial.messages.some(m=>m.incomplete),'assistant disconnect loses partial reply or falsely reports completion');
    results.push('disconnect retains partial text, obeys two-request ceiling and visibly marks unfinished reply');
    return {results};
  }finally{qingliV86.robustCallApi=api;state.settings=settings;state.assistantData.qx2Permission.maxAiCalls=previousMax;saveState()}
})()
