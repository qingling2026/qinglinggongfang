import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const window={};
vm.runInNewContext(fs.readFileSync(new URL('../app/text-response.js',import.meta.url),'utf8'),{window,TextDecoder});
const read=window.qingliTextResponse.read;
const event=data=>'data: '+JSON.stringify(data)+'\r\n\r\n';
function response(text){const bytes=new TextEncoder().encode(text);return new Response(new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close();}}),{headers:{'Content-Type':'text/event-stream'}});}
test('SSE fragmented UTF-8 and CRLF preserve prose and ignore reasoning',async()=>{
 const r=response(': heartbeat\r\n\r\n'+event({choices:[{delta:{reasoning_content:'不应显示'}}]})+event({choices:[{delta:{content:'中文🙂'}}]})+event({choices:[{delta:{content:'正文'},finish_reason:'stop'}]})+'data: [DONE]\r\n\r\n');
 let partial='',finished=0;r.qingliFinish=()=>finished++;
 assert.equal(await read(r,{onPartial:v=>partial=v}),'中文🙂正文');assert.equal(partial,'中文🙂正文');assert.equal(finished,1);
});
test('SSE premature EOF exposes partial prose and closes bridge bookkeeping',async()=>{
 const r=response(event({choices:[{delta:{content:'保留正文'}}]}));let finished=false;r.qingliFinish=()=>finished=true;
 await assert.rejects(read(r),e=>e.partialText==='保留正文'&&/连接提前结束/.test(e.message));assert(finished);
});
test('SSE finish_reason length is reported for continuation',async()=>{
 let finish='';assert.equal(await read(response(event({choices:[{delta:{content:'未完'},finish_reason:'length'}]})),{onResponse:r=>finish=r.finishReason}),'未完');assert.equal(finish,'length');
});
test('Provider JSON fallback and streaming errors remain meaningful',async()=>{
 assert.equal(await read(Response.json({choices:[{message:{content:'兼容正文'}}]})),'兼容正文');
 await assert.rejects(read(response(event({error:{message:'额度不足'}}))),/额度不足/);
});

test('assistant completion appends length-limited content and closes existing tags',async()=>{
 let calls=0;
 const result=await window.qingliTextResponse.complete('写完整回复',{maxCalls:3,request:async(prompt,options)=>{
  calls++;assert(options.stream);assert.equal(options.retries,0);assert(options.singleRequest);
  if(calls===2)assert(prompt.includes('[CHAT]第一段'));
  options.onResponse({finishReason:calls===1?'length':'stop'});
  return calls===1?'[CHAT]第一段':'第二段[/CHAT]';
 }});
 assert.equal(calls,2);assert.equal(result.text,'[CHAT]第一段第二段[/CHAT]');assert(result.complete);
});

test('assistant keeps a disconnected stream within the configured request limit',async()=>{
 let calls=0;
 const result=await window.qingliTextResponse.complete('完整回复',{maxCalls:2,request:async()=>{
  calls++;const error=new Error('连接提前结束');error.partialText=calls===1?'已收到的正文':'';throw error;
 }});
 assert.equal(calls,2);assert.equal(result.text,'已收到的正文');assert.equal(result.complete,false);
});

test('assistant completion-only continuation retains prior prose',async()=>{
 let calls=0;
 const result=await window.qingliTextResponse.complete('回复',{request:async(prompt,options)=>{
  calls++;options.onResponse({finishReason:calls===1?'length':'stop'});return calls===1?'完整正文':'[[QL_DONE]]';
 }});
 assert.equal(calls,2);assert.equal(result.text,'完整正文');assert(result.complete);
});
