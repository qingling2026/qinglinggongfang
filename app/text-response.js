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
  window.qingliTextResponse={read};
})();
