(function () {
    'use strict';
    if (!window.__qingliExtensionScope || parent === window) return;
    const CHANNEL = 'qingli-workshop-v1';
    const token = new URLSearchParams(location.search).get('bridgeToken');
    const requests = new Map();
    const nativeFetch = window.fetch.bind(window);
    const endpoint = 'https://qingli-sillytavern.invalid/v1';
    const configKey = 'qingli-st-connection';
    let mode = 'independent';
    let independent = null;
    let connected = false;
    const activeFetches=new Set();
    const projectTools=import('./tavern-projects.js');
    function post(data) { parent.postMessage({ channel: CHANNEL, token, ...data }, location.origin); }
    function request(method, payload, signal) {
        if (signal?.aborted) return Promise.reject(new DOMException('已取消', 'AbortError'));
        const id = crypto.randomUUID();
        return new Promise((resolve, reject) => {
            const cancel = () => {
                post({ kind: 'cancel', id });
                finish(false, { name: 'AbortError', message: '已取消生成' });
            };
            const timer = setTimeout(() => { post({ kind: 'cancel', id }); finish(false, { message: '酒馆生成超时，请检查连接后重试' }); }, 125000);
            function finish(ok, value) {
                if (!requests.has(id)) return;
                clearTimeout(timer); signal?.removeEventListener('abort', cancel); requests.delete(id);
                if (ok) resolve(value);
                else { const error = new Error(value?.message || '酒馆请求失败'); error.name = value?.name || 'Error'; reject(error); }
            }
            requests.set(id, finish); signal?.addEventListener('abort', cancel, { once: true });
            post({ kind: 'request', id, method, payload });
        });
    }
    function apiSettings(settings) {
        return { apiBase: settings.apiBase || '', apiKey: settings.apiKey || '', model: settings.model || '', models: settings.models || [] };
    }
    function applyMode() {
        const settings = window.state?.settings;
        if (!settings) throw new Error('工坊尚未加载完成');
        if (independent) Object.assign(settings, independent);
        else if(settings.apiBase?.startsWith(endpoint))Object.assign(settings,{apiBase:'',apiKey:'',model:'',models:[]});
        mode = 'independent';
        localStorage.setItem(configKey, JSON.stringify({ mode, independent }));
        window.saveState?.();
        window.updateHome?.();
        window.qingliStBridge = { mode, connected, request };
        return { mode };
    }
    window.fetch = async function (input, options = {}) {
        const url = typeof input === 'string' || input instanceof URL ? String(input) : input.url;
        if (!url.startsWith(endpoint + '/')) {
            if (connected && mode === 'independent' && /\/chat\/completions(?:\?.*)?$/.test(url) && options.body) {
                const body=JSON.parse(options.body),controller=new AbortController(),signal=options.signal||input?.signal;
                const abort=()=>controller.abort(signal?.reason||new DOMException('已取消生成','AbortError'));if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});activeFetches.add(controller);
                const finish=()=>{activeFetches.delete(controller);signal?.removeEventListener('abort',abort)};
                try{
                    const messages=Array.isArray(body.messages)?await request('prepare',{messages:body.messages,usePreset:!window.state.settings.tavernWritingPreset},controller.signal):body.messages;
                    const response=await nativeFetch(input,{...options,signal:controller.signal,body:JSON.stringify({...body,messages})});
                    response.qingliFinish=finish;
                    for(const name of ['text','json','arrayBuffer','blob']){const read=response[name].bind(response);response[name]=async(...args)=>{try{return await read(...args)}finally{finish()}}}
                    return response;
                }catch(error){finish();throw error}
            }
            return nativeFetch(input, options);
        }
        throw new Error('请在设置中填写自定义 API 地址、Key 和模型');
    };
    const record = item => ({ id: item.id, title: item.title || item.name || '未命名资料', type: item.type || 'integrated' });
    const methods = {
        initialize(payload) {
            connected = true;
            try { const saved = JSON.parse(localStorage.getItem(configKey) || 'null'); if (saved) independent = saved.independent; } catch {}
            const current=apiSettings(window.state.settings);
            if(current.apiBase&&!current.apiBase.startsWith(endpoint)&&current.apiKey&&current.model)independent=current;
            else if(payload.independent?.apiBase&&payload.independent?.apiKey)independent=apiSettings(payload.independent);
            else if(!independent&&current.apiBase&&!current.apiBase.startsWith(endpoint))independent=current;
            if(independent?.apiBase?.startsWith(endpoint))independent=null;
            return applyMode();
        },
        mode: () => applyMode(),
        connectionSettings(){return apiSettings(window.state.settings);},
        cancelRequests(){for(const controller of activeFetches)controller.abort(new DOMException('用户已停止生成','AbortError'));activeFetches.clear();return {cancelled:true};},
        independent(payload) {
            independent = apiSettings(payload || {});
            localStorage.setItem(configKey, JSON.stringify({ mode, independent }));
            if (mode === 'independent') applyMode('independent');
            return { saved: true, mode };
        },
        async testIndependent() {
            if (!independent?.apiBase || !independent?.apiKey || !independent?.model) throw new Error('请先填写独立 API 地址、Key 和模型');
            const response = await nativeFetch(independent.apiBase.replace(/\/$/, '') + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + independent.apiKey }, body: JSON.stringify({ model: independent.model, messages: [{ role: 'user', content: '只回复：连接成功' }], max_tokens: 8 }) });
            if (!response.ok) throw new Error('独立 API 测试失败：' + response.status);
            return { ok: true };
        },
        list() { return (window.state?.library || []).map(record); },
        async prefillGenerator(payload) {
            if (!['character','npc'].includes(payload.app)) throw new Error('不支持的生成器');
            window.openApp(payload.app);
            await new Promise(resolve => setTimeout(resolve,350));
            const ids = payload.app === 'npc' ? ['npcNeed','npcCustom','npcRequirement','npcGoal','goal','extra'] : ['goal','coreHook','extra'];
            const field = ids.map(id=>document.getElementById(id)).find(node=>node?.matches('textarea,input')) || document.querySelector('#appContent textarea:not([data-tag-custom])');
            if (!field) throw new Error('生成器主要信息输入框未找到');
            field.value = payload.goal || (payload.app === 'npc' ? '依据挂载的酒馆全局世界书，生成一名符合世界设定、具有生活细节和剧情作用的 NPC。' : '依据挂载的酒馆全局世界书，生成一名设定完整、符合世界规则的新角色。');
            field.dispatchEvent(new Event('input',{bubbles:true}));
            if (typeof currentRefs !== 'undefined') currentRefs = [{ id:'st-global-worlds-current',type:'worldbook',title:'酒馆当前全局世界书',mode:'强制遵守',fullContent:payload.worldText,summary:'已读取酒馆当前启用的全局世界书',customNote:'遵守世界规则，人物身份与世界背景保持一致。' },null,null,null,null];
            window.renderRefViews?.();window.saveState?.();
            return { app: payload.app, field: field.id };
        },
        async import(payload) {
            if (!Array.isArray(payload.items)) throw new Error('资料格式不正确');
            const library = window.state.library;
            let added = 0;
            for (const entry of payload.items) {
                if (!entry || !entry.id || !entry.title || typeof entry.fullContent !== 'string') continue;
                if (library.some(item => item.id === entry.id)) continue;
                library.unshift({ ...entry,type:entry.stSource?.kind==='memory'?'memory':entry.type,createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); added++;
            }
            await window.qingliLibraryPersistenceV26?.putAll?.(library);
            for(const entry of payload.items){const current=library.find(item=>item.id===entry.id);if(current)await(await projectTools).linkMemory(current);}
            window.saveState?.();
            if (document.getElementById('libraryScreen')?.classList.contains('active')) window.renderLibrary?.();
            return { added };
        },
        async importCharacterProject(payload){return (await projectTools).importCharacterProject(payload.item);},
        async importWorldbook(payload){return (await projectTools).importWorldbook(payload.item);},
        async setCharacterCover(payload){return (await projectTools).setCover(payload.id,payload.dataUrl);},
        async libraryRead(payload) {
            const item = (window.state?.library || []).find(entry => entry.id === payload.id);
            if (!item) throw new Error('没有找到指定资料');
            return { id: item.id, title: item.title, type: item.type, fullContent: String(item.fullContent || item.content || item.summary || '') };
        },
        openAssistant() { window.qx2OpenChat?.('default'); return { opened: true }; },
        async export(payload) {
            const item = (window.state.library || []).find(entry => entry.id === payload.id);
            if (!item) throw new Error('未找到所选资料');
            if (payload.kind === 'character') return (await projectTools).exportCharacter(item.id,{bookName:payload.bookName});
            return window.qingliTavern.buildBook([item], item.title);
        },
    };
    window.addEventListener('message', async event => {
        const data = event.data;
        if (event.source !== parent || event.origin !== location.origin || data?.channel !== CHANNEL || data.token !== token) return;
        if (data.kind === 'response') { requests.get(data.id)?.(data.ok, data.ok ? data.value : data.error); return; }
        if (data.kind !== 'request' || typeof data.id !== 'string') return;
        try {
            if (!Object.hasOwn(methods, data.method)) throw new Error('不支持的工坊操作');
            const value = await methods[data.method](data.payload || {});
            post({ kind: 'response', id: data.id, ok: true, value });
        } catch (error) { post({ kind: 'response', id: data.id, ok: false, error: { message: error.message } }); }
    });
    const ready = async () => {
        if (window.qingliWaitForState) await window.qingliWaitForState();
        window.showAnnouncementOnce?.();
        document.body.classList.add('qingliSillyTavern');
        const controller = await import('./workshop-controller.js');
        await controller.install({ request: (method, payload) => request(method, payload) });
        post({ kind: 'ready' });
    };
    ready().catch(error => { console.error('[清皊工坊] iframe 初始化失败', error); post({ kind: 'failed', error: { message: error.message } }); });
})();
