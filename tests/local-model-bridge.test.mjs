import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createBridge} from '../tools/local-model-bridge.mjs';
const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server.address().port)));
test('local model bridge preserves model list and streamed UTF-8, requires code and pins the configured target',async()=>{
 const calls=[];const model=http.createServer(async(req,res)=>{calls.push({url:req.url,authorization:req.headers.authorization});if(req.url==='/v1/models'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:[{id:'本地模型'}]}))}else{res.setHeader('Content-Type','text/event-stream');res.write('data: {"choices":[{"delta":{"content":"本地"}}]}\n\n');setTimeout(()=>res.end('data: [DONE]\n\n'),20)}});
 const modelPort=await listen(model),bridge=createBridge({target:'http://127.0.0.1:'+modelPort+'/v1',token:'verification-code'}),bridgePort=await listen(bridge.server),address='http://127.0.0.1:'+bridgePort+'/proxy';
 const post=(url,options={})=>fetch(address,{method:'POST',headers:{Origin:'https://gongfang.yunzhidot.com','Content-Type':'application/json','X-Qingli-Token':'verification-code',...options.headers},body:JSON.stringify({url,...options.payload})});
 try{
  const url='http://127.0.0.1:'+modelPort+'/v1/models';const response=await post(url);assert.equal(response.status,200);assert.equal(response.headers.get('access-control-allow-origin'),'https://gongfang.yunzhidot.com');assert.equal((await response.json()).data[0].id,'本地模型');assert.equal(calls[0].authorization,undefined);
  assert.equal((await post(url,{headers:{'X-Qingli-Token':'wrong'}})).status,401);assert.equal((await post(url,{headers:{Origin:'https://unrelated.example'}})).status,403);
  assert.equal((await post('http://127.0.0.1:'+modelPort+'/private')).status,502);assert.equal((await post('https://example.com/v1/models')).status,502);assert.equal(calls.length,1);
  const stream=await post('http://127.0.0.1:'+modelPort+'/v1/chat/completions',{payload:{method:'POST',body:'{"messages":[]}'}});const output=await stream.text();assert(output.includes('本地')&&output.includes('[DONE]'));
 }finally{bridge.server.closeAllConnections();model.closeAllConnections();await Promise.all([new Promise(r=>bridge.server.close(r)),new Promise(r=>model.close(r))])}
});
