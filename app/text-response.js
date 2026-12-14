(function(){
  'use strict';
  // Consume streamed text, never expose a model's reasoning as story content.
  async function read(response,{onActivity=()=>{},onPartial=()=>{},onResponse=()=>{}}={}){
    const jsonResult=data=>{if(data.error)throw Error(data.error.message||'接口返回错误');const content=data.choices?.[0]?.message?.content??data.choices?.[0]?.text??data.output_text??data.text??'';onResponse({finishReason:data.choices?.[0]?.finish_reason||'',usage:data.usage||null});return String(content)};
    if(!/text\/event-stream/i.test(response.headers.get('content-type')||''))return jsonResult(JSON.parse(await response.text()));
    const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',content='',finish='',done=false;
    const event=block=>{
      const payload=block.split('\n').filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');if(!payload)return;
      if(payload.trim()==='[DONE]'){done=true;return}
      let data;try{data=JSON.parse(payload)}catch{throw Error('流式响应数据不完整，已保留收到的正文')}
      if(data.error)throw Error(data.error.message||'接口返回错误');
      const choice=data.choices?.[0];if(choice?.finish_reason){finish=choice.finish_reason;onResponse({finishReason:finish,usage:data.usage||null})}
      const piece=choice?.delta?.content??choice?.text??'';
      if(typeof piece==='string'&&piece){content+=piece;onPartial(content)}
    };
    try{
      while(true){const chunk=await reader.read();if(chunk.done)break;onActivity();buffer=(buffer+decoder.decode(chunk.value,{stream:true})).replace(/\r\n/g,'\n');let end;while((end=buffer.indexOf('\n\n'))>=0){event(buffer.slice(0,end));buffer=buffer.slice(end+2)}if(done)break}
      buffer+=decoder.decode();if(buffer.trim())event(buffer.replace(/\r/g,''));
      if(!done&&!finish)throw Error('接口连接提前结束，已保留收到的正文');
      if(!content.trim())throw Error('接口未返回正文，可能仍在推理或响应格式不兼容');
      onResponse({finishReason:finish});return content;
    }catch(error){error.partialText=content;throw error}finally{reader.cancel().catch(()=>{});reader.releaseLock();response.qingliFinish?.()}
  }
  // Assemble one assistant response without discarding a truncated or streamed
  // prefix. Only continue when the provider or an open response tag requires it.
  async function complete(prompt,{request,maxCalls=3,onPartial=()=>{},...options}={}){
    if(typeof request!=='function')throw Error('回复服务尚未加载');
    const limit=Math.max(1,Math.min(20,Math.floor(Number(maxCalls)||3)));
    let content='',calls=0,finishReason='',lastError='';
    const unwrap=value=>typeof value==='string'?value:String(value?.choices?.[0]?.message?.content??value?.content??value?.text??'');
    const markers=value=>value.replace(/\[\[QL_(?:MORE|DONE)\]\]/g,'');
    const openTags=value=>['CHAT','FILE'].some(tag=>{
      const opening=new RegExp('\\['+tag+'(?:\\s[^\\]]*)?\\]','gi'),closing=new RegExp('\\[\\/'+tag+'\\]','gi');
      return [...value.matchAll(opening)].length>[...value.matchAll(closing)].length;
    });
    for(let index=0;index<limit;index++){
      const before=content;let partial='',finish='',raw='';calls++;
      try{
        const input=before?[prompt,'【继续未完成的回复】\n以下是已经收到并完整保留的原文。只从最后一个字符后接着写，不重写、不总结、不复述已有内容，不重新打开未闭合的 CHAT/FILE 标签，补全原有结束标签。若全文已完成且没有新增内容，只返回 [[QL_DONE]]。','【已收到原文】\n'+before].join('\n\n'):prompt;
        raw=unwrap(await request(input,{...options,timeout:options.timeout||120000,retries:0,singleRequest:true,stream:true,onPartial:value=>{partial=String(value??'');onPartial(before+markers(partial))},onResponse:meta=>{finish=meta.finishReason||''}}));
      }catch(error){
        if(typeof error.partialText==='string')partial=error.partialText;
        content=before+markers(partial);onPartial(content);lastError=error.message||String(error);
        if(index+1<limit&&/timeout|超时|未返回|连接|流式|network|fetch|terminated|429|50[0234]/i.test(lastError))continue;
        if(!content.trim())throw error;
        return {text:content,complete:false,calls,finishReason:finish,error:lastError};
      }
      // Some providers send the final chunk only through onPartial.
      if(!raw.trim()&&partial.trim())raw=partial;
      content=before+markers(raw);finishReason=finish;onPartial(content);
      if(!content.trim()){lastError='没有收到有效回复';if(index+1<limit)continue;throw Error(lastError)}
      const more=/\[\[QL_MORE\]\]\s*$/.test(raw)||['length','max_tokens'].includes(finish)||openTags(content);
      if(!more&&raw.trim())return {text:content,complete:true,calls,finishReason:finish};
      lastError=more?'回复仍未完成':'本次没有返回新增内容';
    }
    return {text:content,complete:false,calls,finishReason,error:lastError};
  }
  window.qingliTextResponse={read,complete};
})();
