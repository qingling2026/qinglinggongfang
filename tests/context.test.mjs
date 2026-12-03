import test from 'node:test';
import assert from 'node:assert/strict';
import { readPreset,collectTavernContext,prepareMessages } from '../tavern-context.js';

function context(){
    return {mainApi:'openai',name1:'用户甲',name2:'角色乙',getPresetManager:()=>({getSelectedPresetName:()=> '当前预设'}),chatCompletionSettings:{
        prompts:[{identifier:'main',name:'主提示',role:'system',content:'风格要求 {{user}}'},{identifier:'off',content:'禁用段落'},{identifier:'marker',marker:true,content:'动态标记'},{identifier:'later',role:'user',content:'附加要求'}],
        prompt_order:[{character_id:100001,order:[{identifier:'later',enabled:true},{identifier:'main',enabled:true},{identifier:'off',enabled:false},{identifier:'marker',enabled:true}]}],
    }};
}
test('reads live enabled preset parts in active order without mutating settings',()=>{
    const source=context(),before=JSON.stringify(source.chatCompletionSettings);
    assert.deepEqual(readPreset(source).parts.map(p=>p.content),['附加要求','风格要求 {{user}}']);
    assert.equal(JSON.stringify(source.chatCompletionSettings),before);
    source.chatCompletionSettings.prompts[0].content='新规则';
    assert.equal(readPreset(source).parts[1].content,'新规则');
});
test('only loads enabled global books, skipping disabled entries',async()=>{
    const loaded=[];
    const snapshot=await collectTavernContext(context(),{},async()=>({selected_world_info:['世界甲','世界甲'],loadWorldInfo:async name=>{
        loaded.push(name);return {entries:{0:{comment:'世界规则',content:'星海港口'},1:{content:'禁用条目',disable:true},2:{content:'另一种禁用',enabled:false}}};
    }}));
    assert.deepEqual(loaded,['世界甲']);
    const result=prepareMessages([{role:'user',content:'生成守卫 NPC'}],snapshot,context());
    assert(result.some(p=>p.content.includes('星海港口')));
    assert(result.some(p=>p.content==='风格要求 用户甲'));
    for(const hidden of ['禁用段落','禁用条目','另一种禁用'])assert(!JSON.stringify(result).includes(hidden));
    assert.equal(result.at(-1).content,'生成守卫 NPC');
});
test('disabled context options do not read host books or prompts',async()=>{
    const snapshot=await collectTavernContext(context(),{usePreset:false,useWorldbooks:false},()=>{throw Error('must not read');});
    assert.equal(snapshot.preset.parts.length,0);assert.equal(snapshot.books.length,0);
});
test('text completion uses enabled system prompt',()=>{
    const source={mainApi:'textgenerationwebui',powerUserSettings:{sysprompt:{enabled:true,name:'系统预设',content:'系统规则',post_history:'结尾规则'}}};
    assert.deepEqual(readPreset(source).parts.map(p=>p.content),['系统规则','结尾规则']);
    source.powerUserSettings.sysprompt.enabled=false;
    assert.equal(readPreset(source).parts.length,0);
});
