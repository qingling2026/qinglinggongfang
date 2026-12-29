import http from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {pathToFileURL} from 'node:url';

export function localAddress(value){
  const url=new URL(value);
  if(!/^https?:$/.test(url.protocol)||url.username||url.password||url.search||url.hash||! /^(localhost|127(?:\.\d{1,3}){3}|\[::1\]|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/i.test(url.hostname))throw Error('模型地址必须是本机或局域网 HTTP(S) 地址');
  return url;
}
function allowedOrigin(origin){
  if(origin==='null'||origin==='https://gongfang.yunzhidot.com'||origin==='https://juesegf.netlify.app')return true;
  try{localAddress(origin);return true}catch{return false}
}
export function createBridge({target='http://127.0.0.1:11434/v1',token=randomBytes(24).toString('base64url')}={}){
  const model=localAddress(target);model.pathname=model.pathname.replace(/\/+$/,'');
  const secret=Buffer.from(token);
  const server=http.createServer(async(request,response)=>{
    const origin=request.headers.origin||'';
    if(origin&&!allowedOrigin(origin)){response.writeHead(403).end('This origin is not enabled');return}
    if(origin){response.setHeader('Access-Control-Allow-Origin',origin);response.setHeader('Vary','Origin')}
    response.setHeader('Cache-Control','no-store');response.setHeader('X-Content-Type-Options','nosniff');
    if(request.method==='OPTIONS'){
      response.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');response.setHeader('Access-Control-Allow-Headers','Content-Type, X-Qingli-Token');response.setHeader('Access-Control-Allow-Private-Network','true');response.writeHead(204).end();return;
    }
    if(request.url!=='/proxy'||request.method!=='POST'){response.writeHead(404).end();return}
    const provided=Buffer.from(String(request.headers['x-qingli-token']||''));
    if(provided.length!==secret.length||!timingSafeEqual(provided,secret)){response.writeHead(401).end('Invalid local connection code');return}
    const controller=new AbortController();response.on('close',()=>{if(!response.writableEnded)controller.abort()});
    let timer=setTimeout(()=>controller.abort(),180000);const activity=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),180000)};
    try{
      const buffers=[];let size=0;
      for await(const chunk of request){size+=chunk.length;if(size>12*1024*1024)throw Error('请求过大，请缩小本次原文范围');buffers.push(chunk)}
      const payload=JSON.parse(Buffer.concat(buffers).toString('utf8')),url=localAddress(payload.url),method=String(payload.method||'GET');
      if(url.origin!==model.origin||!((method==='GET'&&url.pathname===model.pathname+'/models')||(method==='POST'&&url.pathname===model.pathname+'/chat/completions')))throw Error('模型地址与本地连接助手的 --target 不一致，或接口路径不支持');
      const headers={'Content-Type':'application/json'};
      for(const [name,value]of Object.entries(payload.headers||{}))if(name.toLowerCase()==='authorization'&&typeof value==='string')headers.Authorization=value;
      const upstream=await fetch(url,{method,headers,body:method==='POST'?payload.body:undefined,signal:controller.signal,redirect:'error'});activity();
      response.writeHead(upstream.status,{'Content-Type':upstream.headers.get('content-type')||'application/json','X-Accel-Buffering':'no'});
      if(!upstream.body){response.end();return}
      const stream=Readable.fromWeb(upstream.body);stream.on('data',activity);await pipeline(stream,response);
    }catch(error){if(!response.headersSent)response.writeHead(502,{'Content-Type':'application/json'});if(!response.destroyed)response.end(JSON.stringify({error:{message:controller.signal.aborted?'本地模型响应超时或请求已取消':error.message}}))}
    finally{clearTimeout(timer)}
  });
  server.requestTimeout=180000;server.headersTimeout=15000;
  return {server,token,target:model.href};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const option=name=>{const at=process.argv.indexOf(name);return at<0?undefined:process.argv[at+1]},port=Number(option('--port')||17896);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('端口应为 1024–65535');
  const bridge=createBridge({target:option('--target')||'http://127.0.0.1:11434/v1'});
  bridge.server.listen(port,'127.0.0.1',()=>{console.log('清皊工坊本地模型连接助手\n地址：http://127.0.0.1:'+port+'\n连接码：'+bridge.token+'\n模型服务：'+bridge.target+'\n把地址与连接码填入工坊设置。窗口关闭后中转停止；不开放公网。')});
  bridge.server.on('error',error=>{console.error('连接助手未启动：'+error.message);process.exitCode=1});
}
