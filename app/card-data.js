(function(){
  'use strict';
  const clone=value=>structuredClone(value),text=v=>String(v??'');
  function card(value){
    if(value?.schema==='qingli.project-package/v1')value=value.card;
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('文件不是角色卡对象');
    const data=value.data&&typeof value.data==='object'?value.data:value;
    if(!text(data.name).trim()||!('description' in data||'first_mes' in data||'character_book' in data))throw Error('没有识别到角色卡姓名与正文');
    return {...clone(value),spec:value.spec||'chara_card_v2',spec_version:value.spec_version||'2.0',data:{...clone(data),name:text(data.name),description:text(data.description),first_mes:text(data.first_mes),alternate_greetings:Array.isArray(data.alternate_greetings)?clone(data.alternate_greetings):[],extensions:clone(data.extensions||{})}};
  }
  const decode64=value=>new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(value.replace(/\s/g,'')),c=>c.charCodeAt(0)));
  const crc=bytes=>{let n=0xffffffff;for(const byte of bytes){n^=byte;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)}return (n^0xffffffff)>>>0};
  const zero=(bytes,start)=>{const end=bytes.indexOf(0,start);if(end<0)throw Error('PNG 文本字段不完整');return end};
  async function inflate(bytes){if(typeof DecompressionStream==='undefined')throw Error('当前系统不支持读取压缩 PNG 元数据，请从酒馆导出 JSON 后导入');return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())}
  async function readPng(input){
    const bytes=new Uint8Array(input),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(bytes.length<20||bytes.slice(0,8).join(',')!=='137,80,78,71,13,10,26,10')throw Error('不是有效的 PNG 角色卡');
    const values={};let at=8,ended=false;
    while(at+12<=bytes.length){
      const length=view.getUint32(at),end=at+12+length;if(end>bytes.length)throw Error('PNG 数据被截断');
      const kind=new TextDecoder().decode(bytes.subarray(at+4,at+8)),payload=bytes.subarray(at+8,at+8+length);
      if(crc(bytes.subarray(at+4,at+8+length))!==view.getUint32(at+8+length))throw Error('PNG 校验失败，文件可能损坏');
      if(['tEXt','iTXt','zTXt'].includes(kind)){
        const keyEnd=zero(payload,0),key=new TextDecoder().decode(payload.subarray(0,keyEnd));
        if(['chara','ccv3'].includes(key)){
          let data;
          if(kind==='tEXt')data=payload.subarray(keyEnd+1);
          else if(kind==='zTXt'){if(payload[keyEnd+1]!==0)throw Error('未知 PNG 压缩方式');data=await inflate(payload.subarray(keyEnd+2))}
          else {const compressed=payload[keyEnd+1],method=payload[keyEnd+2],languageEnd=zero(payload,keyEnd+3),translatedEnd=zero(payload,languageEnd+1);data=payload.subarray(translatedEnd+1);if(compressed){if(method!==0)throw Error('未知 PNG 压缩方式');data=await inflate(data)}}
          const value=new TextDecoder().decode(data);try{values[key]=JSON.parse(value.trim().startsWith('{')?value:decode64(value))}catch(error){values[key]={parseError:error.message}}
        }
      }
      if(kind==='IEND'){ended=true;break}at=end;
    }
    if(!ended)throw Error('PNG 缺少结束字段');
    const candidate=values.ccv3&&!values.ccv3.parseError?values.ccv3:values.chara;
    if(!candidate||candidate.parseError)throw Error('图片没有可读取的角色卡元数据');return card(candidate);
  }
  function parts(value){
    const original=card(value),d=original.data,rows=[];
    const add=(category,name,value,metadata={})=>rows.push({category,name,content:JSON.stringify(value,null,2),groupedCardMaterial:true,...metadata});
    add('worldbook',d.character_book?.name||'完整世界书',d.character_book||{name:d.name+'-世界书',entries:[]},{cardFields:Object.fromEntries(['description','personality','scenario','mes_example'].filter(key=>key in d).map(key=>[key,d[key]]))});
    add('greeting','全部开场白',{schema:'qingli.greetings/v1',first_mes:d.first_mes,alternate_greetings:d.alternate_greetings});
    add('regex','全部正则',Array.isArray(d.extensions.regex_scripts)?d.extensions.regex_scripts:[]);
    return rows;
  }
  function memory(source){
    let rows;try{const json=JSON.parse(source);rows=Array.isArray(json)?json:[json]}catch{try{rows=source.split(/\r?\n/).filter(s=>s.trim()).map(s=>JSON.parse(s))}catch{return {content:source,sources:['上传的记忆正文']}}}
    const summaries=[],seen=new Set();const add=(label,value)=>{if(typeof value!=='string'||!value.trim()||seen.has(value))return;seen.add(value);summaries.push({label,content:value})};
    function forest(nodes){for(const node of Array.isArray(nodes)?nodes:[]){add('柏宝书总结',node.text);forest(node.children)}}
    for(const row of rows){
      if(row.deleted===true||row.is_deleted===true)continue;
      const header=row.chat_metadata||row.metadata||row;
      for(const field of ['summary','memory','chat_summary','long_term_memory'])add('酒馆总结',header[field]);
      forest(header.baibai_book?.summaries);
      if(row.extra?.bbs_omit||row.deleted===true||row.is_deleted===true)continue;
      const leaf=row.extra?.bbs_leaf;if(leaf&&(Number(leaf.swipe)||0)===(Number(row.swipe_id)||0))add('柏宝书单楼摘要',leaf.text);
      add('酒馆消息总结',row.extra?.memory);
      if(row.TavernDB_ACU_SummaryData)add('数据库快照',JSON.stringify(row.TavernDB_ACU_SummaryData,null,2));
    }
    return {content:summaries.map(row=>'【'+row.label+'】\n'+row.content).join('\n\n'),sources:[...new Set(summaries.map(row=>row.label))],raw:source};
  }
  function packageData(item){
    const data=typeof item.fullContent==='string'?JSON.parse(item.fullContent):item;if(data.schema!=='qingli.project-package/v1')throw Error('请选择项目组合包');
    const result={...data,card:card(data.card)};
    if(data.imported&&data.materialGroups){
      const find=key=>(window.state?.library||[]).find(row=>row.id===data.materialGroups[key]);
      const book=find('worldbook'),greeting=find('greeting'),regex=find('regex');
      if(book){const parsed=JSON.parse(book.fullContent);if(!parsed.entries||typeof parsed.entries!=='object')throw Error('世界书条目格式不完整');result.card.data.character_book=parsed;if(book.cardFields)Object.assign(result.card.data,clone(book.cardFields))}
      if(greeting){const parsed=JSON.parse(greeting.fullContent);if(parsed.schema!=='qingli.greetings/v1'||!Array.isArray(parsed.alternate_greetings))throw Error('开场白格式不完整');result.card.data.first_mes=text(parsed.first_mes);result.card.data.alternate_greetings=clone(parsed.alternate_greetings)}
      if(regex){const parsed=JSON.parse(regex.fullContent);if(!Array.isArray(parsed))throw Error('正则应为数组');result.card.data.extensions.regex_scripts=parsed}
    }
    return result;
  }
  window.qingliCardData={card,readPng,parts,memory,packageData};
})();
