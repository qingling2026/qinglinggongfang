import { GenerationQueue } from './generation.js';
import { collectTavernContext, prepareMessages, contextPreview } from './tavern-context.js';
import { TavernService } from './tavern-service.js';

const CHANNEL = 'qingli-workshop-v1';
const MODULE = 'qingli_workshop';
const base = new URL('./', import.meta.url);
const ctx = () => globalThis.SillyTavern?.getContext?.();
const listeners = [];
const pending = new Map();
let dialog, frame, token, ready, resolveReady, rejectReady, readyTimer;
let externalGeneration = false;
let ownGenerationActive = false;
let initialized = false;
let tavernService;
let floatingBall;
let externalGenerationStartedAt = 0;
const queue = new GenerationQueue(
    async (prompt, signal) => {
        const context = ctx();
        if (typeof context?.generateRaw !== 'function') throw new Error('当前酒馆不支持 generateRaw，请升级到 SillyTavern 1.16 或以上');
        if (context.onlineStatus === 'no_connection') throw new Error('请先连接酒馆的文本模型');
        const snapshot = await readContext();
        signal.throwIfAborted();
        ownGenerationActive = true;
        try { return await context.generateRaw({ prompt: prepareMessages(prompt, snapshot, context), quietToLoud: false, trimNames: false }); }
        finally { ownGenerationActive = false; }
    },
    () => { if (ownGenerationActive) ctx()?.stopGeneration?.(); },
    isExternalGenerationBusy,
);

function isExternalGenerationBusy() {
    if (!externalGeneration) return false;
    const context = ctx();
    for (const key of ['isGenerating', 'is_generating', 'is_send_press']) {
        if (typeof context?.[key] === 'boolean') return context[key];
    }
    const stopControl = document.querySelector('#send_but .fa-stop, #send_but.fa-stop, #mes_stop, #stop_but');
    if (stopControl && stopControl.getClientRects().length) return true;
    if (Date.now() - externalGenerationStartedAt > 90000) {
        externalGeneration = false;
        return false;
    }
    return true;
}

function persistFloatingPosition() {
    if (!floatingBall) return;
    const rect = floatingBall.getBoundingClientRect();
    settings().floatingBallPosition = { left: Math.round(rect.left), top: Math.round(rect.top) };
    storeSettings();
}

function renderFloatingBall() {
    if (!settings().floatingBallEnabled) {
        floatingBall?.remove();
        floatingBall = null;
        return;
    }
    if (!floatingBall) {
        floatingBall = document.createElement('button');
        floatingBall.type = 'button';
        floatingBall.id = 'qingli-workshop-floating-ball';
        floatingBall.className = 'qw-floating-ball';
        floatingBall.setAttribute('aria-label', '打开清皊角色工坊并进入皊咪聊天');
        floatingBall.title = '皊咪 · 打开角色工坊';
        floatingBall.innerHTML = `<img src="${new URL('app/icons/qingmi-avatar.jpg', base).href}" alt="">`;
        let pointerOrigin = null;
        let dragged = false;
        floatingBall.addEventListener('pointerdown', event => {
            if (event.button !== 0) return;
            const rect = floatingBall.getBoundingClientRect();
            pointerOrigin = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
            dragged = false;
            floatingBall.setPointerCapture(event.pointerId);
        });
        floatingBall.addEventListener('pointermove', event => {
            if (!pointerOrigin) return;
            const dx = event.clientX - pointerOrigin.x, dy = event.clientY - pointerOrigin.y;
            if (Math.abs(dx) + Math.abs(dy) > 5) dragged = true;
            if (!dragged) return;
            const maxLeft = Math.max(0, innerWidth - floatingBall.offsetWidth);
            const maxTop = Math.max(0, innerHeight - floatingBall.offsetHeight);
            floatingBall.style.left = Math.max(0, Math.min(maxLeft, pointerOrigin.left + dx)) + 'px';
            floatingBall.style.top = Math.max(0, Math.min(maxTop, pointerOrigin.top + dy)) + 'px';
        });
        const endDrag = () => {
            if (!pointerOrigin) return;
            pointerOrigin = null;
            if (dragged) {
                persistFloatingPosition();
                floatingBall.dataset.dragged = 'true';
                setTimeout(() => { if (floatingBall) delete floatingBall.dataset.dragged; }, 0);
            }
        };
        floatingBall.addEventListener('pointerup', endDrag);
        floatingBall.addEventListener('pointercancel', endDrag);
        floatingBall.addEventListener('click', event => {
            if (event.detail && floatingBall.dataset.dragged === 'true') { event.preventDefault(); return; }
            open({ assistant: true });
        });
        document.body.appendChild(floatingBall);
    }
    const saved = settings().floatingBallPosition;
    const left = Number.isFinite(saved?.left) ? saved.left : Math.max(10, innerWidth - 74);
    const top = Number.isFinite(saved?.top) ? saved.top : Math.round(innerHeight * .62);
    floatingBall.style.left = Math.max(0, Math.min(Math.max(0, innerWidth - 60), left)) + 'px';
    floatingBall.style.top = Math.max(0, Math.min(Math.max(0, innerHeight - 60), top)) + 'px';
}

function settings() {
    const context = ctx();
    if (!context?.extensionSettings) throw new Error('酒馆扩展设置尚未加载');
    const value = context.extensionSettings[MODULE] ||= { scope: crypto.randomUUID(), mode: 'host', independent: { apiBase: '', apiKey: '', model: '' } };
    value.scope ||= crypto.randomUUID();
    value.independent ||= { apiBase: '', apiKey: '', model: '' };
    value.usePreset ??= true; value.useWorldbooks ??= true;
    return value;
}
function storeSettings() { ctx()?.saveSettingsDebounced?.(); }
function notify(message, error = false) {
    const output = dialog?.querySelector('[data-status]');
    if (output) { output.textContent = message; output.classList.toggle('qw-error', error); }
    if (error) globalThis.toastr?.error?.(message, '清皊角色工坊');
}
function post(data) {
    frame?.contentWindow?.postMessage({ channel: CHANNEL, token, ...data }, location.origin);
}
function call(method, payload = {}) {
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new Error('工坊响应超时，请关闭后重新打开')); }, 20000);
        pending.set(id, { resolve, reject, timer });
        post({ kind: 'request', id, method, payload });
    });
}
function options(select, entries) {
    select.replaceChildren();
    for (const [value, label] of entries) select.add(new Option(label, value));
    if (!entries.length) select.add(new Option('暂无资料', ''));
}
function headers(json = true) {
    const result = { ...ctx().getRequestHeaders() };
    if (!json) for (const key of Object.keys(result)) if (key.toLowerCase() === 'content-type') delete result[key];
    return result;
}
async function worldModule() {
    if (ctx().getWorldInfoNames) return ctx();
    return import(new URL('../../../../scripts/world-info.js', base).href);
}
async function worldNames() {
    const source = await worldModule();
    return typeof source.getWorldInfoNames === 'function' ? source.getWorldInfoNames() : Array.from(source.world_names || []);
}
async function globalWorldModule() {
    return import(new URL('../../../../scripts/world-info.js', base).href);
}
async function readContext() {
    const snapshot = await collectTavernContext(ctx(), settings(), globalWorldModule);
    const output = dialog?.querySelector('[data-context-summary]');
    if (output) output.textContent = '预设：' + (snapshot.preset.name || '未读取') + ' · ' + snapshot.preset.parts.length + ' 个提示段；全局世界书：' + snapshot.books.length + ' 本';
    return snapshot;
}
async function previewContext() {
    const snapshot = await readContext();
    const details = dialog.querySelector('[data-context-preview]');
    details.hidden = false; details.open = true;
    details.querySelector('pre').textContent = contextPreview(snapshot);
    notify('已读取当前预设和已启用的全局世界书');
}
async function generateFromWorld(app) {
    const snapshot = await readContext();
    if (!snapshot.books.some(book => book.entries.length)) throw new Error('请先在酒馆启用全局世界书，或在“酒馆资料”中复制所需世界书');
    const items = snapshot.books.map(book => ({ id: sourceId('worldbook', book.name), type: 'worldbook', title: book.name, sourceApp: 'SillyTavern',
        fullContent: JSON.stringify({ name: book.name, entries: Object.fromEntries(book.entries.map((entry,i) => [i,entry])) }, null, 2), summary: '来自酒馆已启用的全局世界书' }));
    await call('import', { items });
    const goal = dialog.querySelector('[data-generation-goal]').value.trim();
    await call('prefillGenerator', { app, worldIds: items.map(item => item.id), worldText: contextPreview({ preset: { name: '', parts: [] }, books: snapshot.books }), goal });
    dialog.querySelector('.qw-assets').hidden = true;
    dialog.querySelector('.qw-assets-toggle').setAttribute('aria-expanded', 'false');
    notify('已读取世界书并打开' + (app === 'npc' ? 'NPC' : '角色') + '生成器，请确认要求后点击生成');
}
async function refreshAssets() {
    const context = ctx();
    options(dialog.querySelector('[data-characters]'), (context.characters || []).map((person, i) => [String(i), person.name || person.data?.name || '未命名角色']));
    dialog.querySelector('[data-character-count]').textContent = String(context.characters?.length || 0);
    const names = await worldNames();
    options(dialog.querySelector('[data-worlds]'), names.map(name => [name, name]));
    const items = await call('list');
    options(dialog.querySelector('[data-library]'), items.map(item => [item.id, item.title + ' · ' + item.type]));
}
function sourceId(kind, id) { return 'st-' + kind + '-' + encodeURIComponent(id); }
async function importCharacter() {
    const id = dialog.querySelector('[data-characters]').value;
    const context = ctx();
    let person = context.characters?.[Number(id)];
    if (id === '' || !person) throw new Error('请选择一个酒馆角色');
    if (typeof context.unshallowCharacter === 'function') { await context.unshallowCharacter(id); person = ctx().characters[Number(id)]; }
    const data = structuredClone(person.data || person);
    const title = data.name || person.name || '酒馆角色';
    const item = { id: sourceId('character', person.avatar || title), type: 'character', title,
        sourceApp: 'SillyTavern', fullContent: JSON.stringify({ spec: 'chara_card_v2', spec_version: '2.0', data }, null, 2),
        summary: data.description || person.description || '', stSource: { kind: 'character', avatar: person.avatar } };
    const result = await call('importCharacterProject', { item });
    notify(result.added ? '已导入为创作项目：' + title : '该角色已有创作项目，已保留工坊中的编辑');
    await refreshAssets();
}
async function importWorld() {
    const name = dialog.querySelector('[data-worlds]').value;
    if (!name) throw new Error('请选择一本酒馆世界书');
    const source = await worldModule();
    const book = await source.loadWorldInfo(name);
    if (!book?.entries) throw new Error('未读取到世界书内容');
    const result = await call('importWorldbook', { item: { id: sourceId('worldbook', name), type: 'worldbook', title: name,
        sourceApp: 'SillyTavern', fullContent: JSON.stringify({ ...structuredClone(book), name }, null, 2), summary: '来自酒馆的世界书', stSource: { kind: 'worldbook', name } } });
    notify(result.added ? '已复制到工坊资料库：' + name : '这本世界书已导入，未覆盖工坊中的编辑');
    await refreshAssets();
}
async function importChat() {
    const context = ctx();
    if (!context.chat?.length) throw new Error('当前酒馆会话没有消息');
    const text = context.chat.filter(message => !message.is_system).slice(-40).map(message => (message.name || (message.is_user ? '用户' : '角色')) + '：' + (message.mes || '')).join('\n\n');
    const title = (context.name2 || '当前会话') + ' · 近期聊天';
    const result = await call('import', { items: [{ id: sourceId('chat', (context.chatId || title) + '-' + crypto.randomUUID()), type: 'integrated', title, fullContent: text, sourceApp: 'SillyTavern' }] });
    notify('已复制最近 40 条非系统消息到工坊资料库');
    await refreshAssets();
    return result;
}
async function exportAsset(kind) {
    if (queue.active || externalGeneration) throw new Error('请先等待当前生成完成');
    const id = dialog.querySelector('[data-library]').value;
    if (!id) throw new Error('请先选择工坊资料');
    if (!globalThis.confirm('将这份工坊资料新建为酒馆' + (kind === 'character' ? '角色卡' : '世界书') + '？现有资料会保留。')) return;
    if(kind==='character'){
        const file=dialog.querySelector('[data-character-cover]').files[0];if(!file)throw new Error('请先上传角色卡封面图片');
        const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
        await call('setCharacterCover',{id,dataUrl});
    }
    const exported = await call('export', { id, kind });
    const data=kind==='character'?exported.card:exported;
    if (kind === 'character') {
        const form = new FormData();
        form.append('avatar', new File([await(await fetch(exported.png)).blob()], 'qingli-character.png', { type: 'image/png' }));
        form.append('file_type', 'png'); form.append('user_name', ctx().name1 || 'User');
        const response = await fetch('/api/characters/import', { method: 'POST', headers: headers(false), body: form });
        if (!response.ok) throw new Error('酒馆角色卡导入失败：' + response.status);
        const result = await response.json();
        if (result.error || result.file_name === undefined) throw new Error('酒馆未确认角色卡导入成功');
        await ctx().getCharacters?.();
        notify('已新建酒馆角色卡：' + (data.data?.name || result.file_name));
    } else {
        const names = new Set((await worldNames()).map(name => name.toLocaleLowerCase()));
        const desired = String(data.name || '工坊世界书').replace(/[\\/:*?"<>|]/g, '_').slice(0,100);
        let name = desired, count = 1;
        while (names.has(name.toLocaleLowerCase())) name = desired + '（工坊 ' + count++ + '）';
        const response = await fetch('/api/worldinfo/edit', { method: 'POST', headers: headers(), body: JSON.stringify({ name, data }) });
        if (!response.ok) throw new Error('酒馆世界书保存失败：' + response.status);
        await (await worldModule()).updateWorldInfoList?.();
        notify('已新建酒馆世界书：' + name);
    }
    await refreshAssets();
}

async function onMessage(event) {
    const data = event.data;
    if (event.source !== frame?.contentWindow || event.origin !== location.origin || data?.channel !== CHANNEL || data.token !== token) return;
    if (data.kind === 'response') {
        const task = pending.get(data.id);
        if (task) { clearTimeout(task.timer); pending.delete(data.id); data.ok ? task.resolve(data.value) : task.reject(new Error(data.error?.message || '工坊操作失败')); }
        return;
    }
    if (data.kind === 'ready') {
        try {
            await call('initialize', { mode: settings().mode, independent: settings().independent }); clearTimeout(readyTimer); resolveReady();
            notify('工坊已就绪');
        } catch (error) { rejectReady(error); notify(error.message, true); }
        return;
    }
    if (data.kind === 'failed') { const error = new Error(data.error?.message || '工坊初始化失败'); rejectReady?.(error); notify(error.message, true); return; }
    if (data.kind === 'cancel') { queue.cancel(data.id); return; }
    if (data.kind !== 'request' || typeof data.id !== 'string') return;
    try {
        if (data.method === 'launcher.get') {
            const presetName=ctx().getPresetManager?.().getSelectedPresetName?.()||ctx().presetName||'';
            post({ kind: 'response', id: data.id, ok: true, value: { enabled: !!settings().floatingBallEnabled, usePreset: settings().usePreset, presetName } });
            return;
        }
        if (data.method === 'launcher.set') {
            if (typeof data.payload?.enabled === 'boolean') settings().floatingBallEnabled = data.payload.enabled;
            if (typeof data.payload?.usePreset === 'boolean') settings().usePreset = data.payload.usePreset;
            storeSettings();
            renderFloatingBall();
            const presetToggle=dialog?.querySelector('[data-use-preset]');if(presetToggle)presetToggle.checked=settings().usePreset;
            post({ kind: 'response', id: data.id, ok: true, value: { enabled: !!settings().floatingBallEnabled, usePreset: settings().usePreset } });
            return;
        }
        if (data.method === 'tool') {
            if (!tavernService) throw new Error('酒馆工具服务尚未初始化');
            const value = await tavernService.execute(data.payload?.tool, data.payload?.args || {});
            post({ kind: 'response', id: data.id, ok: true, value });
            return;
        }
        if (!['generate', 'prepare'].includes(data.method)) throw new Error('不支持的酒馆操作');
        if (!Array.isArray(data.payload?.messages) || !data.payload.messages.length) throw new Error('生成提示词为空');
        const messages = data.payload.messages.map(message => ({ role: ['system','user','assistant'].includes(message.role) ? message.role : 'user', content: String(message.content || '') }));
        const value = data.method === 'prepare' ? prepareMessages(messages, await readContext(), ctx()) : await queue.run(data.id, messages);
        post({ kind: 'response', id: data.id, ok: true, value });
    } catch (error) { post({ kind: 'response', id: data.id, ok: false, error: { name: error.name, message: error.message } }); }
}
async function action(callback, button) {
    if (button) button.disabled = true;
    try { await ready; await callback(); } catch (error) { notify(error.message, true); }
    finally { if (button) button.disabled = false; }
}
function buildDialog() {
    token = crypto.randomUUID();
    ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
    ready.catch(() => {});
    readyTimer = setTimeout(() => { rejectReady(new Error('工坊加载超时，请检查扩展文件是否完整')); notify('工坊加载超时，请关闭后重新打开', true); }, 30000);
    dialog = document.createElement('dialog');
    dialog.id = 'qingli-workshop-dialog';
    dialog.innerHTML = `<section class="qw-shell">
      <header class="qw-header"><strong>清皊角色工坊</strong><select data-mode aria-label="文本模型连接"><option value="host">酒馆当前连接</option><option value="independent">工坊独立 API</option></select><button type="button" class="menu_button qw-assets-toggle" title="酒馆资料" aria-expanded="false"><i class="fa-solid fa-book"></i><span>酒馆资料</span></button><button type="button" class="menu_button" data-stop title="停止工坊生成" aria-label="停止工坊生成"><i class="fa-solid fa-stop"></i></button><button type="button" class="menu_button" data-close title="关闭工坊" aria-label="关闭工坊"><i class="fa-solid fa-xmark"></i></button></header>
      <section class="qw-assets" hidden>
        <details class="qw-connection-settings"><summary>独立 API 设置</summary><div class="qw-connection-grid"><label>API 地址<input data-independent-base type="url" placeholder="https://api.openai.com/v1"></label><label>API Key<input data-independent-key type="password" placeholder="sk-..."></label><label>模型<input data-independent-model placeholder="模型名称"></label></div><div class="qw-buttons"><button type="button" class="menu_button" data-save-independent>保存独立 API</button><button type="button" class="menu_button" data-test-independent>测试独立 API</button></div><small>选择“工坊独立 API”后使用这里的连接；酒馆当前连接模式不会覆盖这些设置。</small></details>
        <div class="qw-context-options"><label><input type="checkbox" data-use-worldbooks>读取已启用的全局世界书</label><button type="button" class="menu_button" data-preview-context>查看读取内容</button></div>
        <p data-context-summary class="qw-context-summary"></p>
        <details data-context-preview hidden><summary>预设与全局世界书正文</summary><pre></pre></details>
        <label class="qw-goal">角色 / NPC 生成要求<textarea data-generation-goal rows="2" placeholder="例如：生成这个世界的港口守卫，性格谨慎，有一段秘密"></textarea></label>
        <div class="qw-buttons qw-generator-buttons"><button type="button" class="menu_button" data-generate-character>填入角色生成器</button><button type="button" class="menu_button" data-generate-npc>填入 NPC 生成器</button></div>
        <div class="qw-asset-row"><label>酒馆角色卡 <small data-character-count></small><select data-characters aria-label="酒馆角色卡"></select></label><button type="button" class="menu_button" data-import-character>导入为创作项目</button></div>
        <div class="qw-asset-row"><label>酒馆世界书<select data-worlds aria-label="酒馆世界书"></select></label><button type="button" class="menu_button" data-import-world>复制到工坊</button></div>
        <div class="qw-asset-row"><label>工坊资料<select data-library aria-label="工坊资料"></select></label><div class="qw-buttons"><button type="button" class="menu_button" data-export-character>新建酒馆角色卡</button><button type="button" class="menu_button" data-export-world>新建酒馆世界书</button></div></div>
        <label>导出角色卡的封面图片（必填）<input type="file" accept="image/*" data-character-cover></label><small>只有项目组合包可导出角色卡，开场白、世界书和正则会按各自字段写入。</small>
        <div class="qw-buttons"><button type="button" class="menu_button" data-refresh><i class="fa-solid fa-rotate"></i> 刷新资料</button><button type="button" class="menu_button" data-import-chat>复制近期聊天</button></div>
      </section>
      <iframe class="qw-frame" title="清皊角色工坊" allow="clipboard-read; clipboard-write"></iframe>
      <footer class="qw-status" data-status role="status">正在加载工坊…</footer>
    </section>`;
    frame = dialog.querySelector('iframe');
    const url = new URL('app/index.html', base); url.searchParams.set('qingliScope', settings().scope); url.searchParams.set('bridgeToken', token);
    frame.src = url.href;
    dialog.querySelector('[data-mode]').value = settings().mode;
    const independentFields = { apiBase: dialog.querySelector('[data-independent-base]'), apiKey: dialog.querySelector('[data-independent-key]'), model: dialog.querySelector('[data-independent-model]') };
    const paintIndependent = () => { const saved = settings().independent || {}; independentFields.apiBase.value = saved.apiBase || ''; independentFields.apiKey.value = saved.apiKey || ''; independentFields.model.value = saved.model || ''; };
    const saveIndependent = async () => { settings().independent = { apiBase: independentFields.apiBase.value.trim(), apiKey: independentFields.apiKey.value.trim(), model: independentFields.model.value.trim() }; storeSettings(); await call('independent', settings().independent); notify('独立 API 已保存'); };
    paintIndependent();
    dialog.querySelector('[data-save-independent]').onclick = event => action(saveIndependent, event.currentTarget);
    dialog.querySelector('[data-test-independent]').onclick = event => action(async () => { await saveIndependent(); await call('testIndependent'); notify('独立 API 连接测试成功'); }, event.currentTarget);
    dialog.querySelector('[data-mode]').onchange = event => action(async () => { const mode = event.target.value; await call('mode', { mode }); settings().mode = mode; storeSettings(); notify(mode === 'host' ? '文本生成使用酒馆当前连接' : '文本生成使用工坊设置中的独立 API'); }, event.target);
    dialog.querySelector('[data-close]').onclick = close;
    dialog.querySelector('[data-stop]').onclick = () => { queue.cancelAll(); notify('已停止工坊生成'); };
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    for (const [selector,key] of [['data-use-worldbooks','useWorldbooks']]) {
        const input = dialog.querySelector('[' + selector + ']'); input.checked = settings()[key];
        input.onchange = () => { settings()[key] = input.checked; storeSettings(); action(readContext); };
    }
    const actions = { 'import-character': importCharacter, 'import-world': importWorld, 'import-chat': importChat, refresh: refreshAssets, 'export-character': () => exportAsset('character'), 'export-world': () => exportAsset('worldbook'), 'preview-context': previewContext, 'generate-character': () => generateFromWorld('character'), 'generate-npc': () => generateFromWorld('npc') };
    for (const [name, callback] of Object.entries(actions)) dialog.querySelector('[data-' + name + ']').onclick = event => action(callback, event.currentTarget);
    dialog.querySelector('.qw-assets-toggle').onclick = event => {
        const panel = dialog.querySelector('.qw-assets'); panel.hidden = !panel.hidden;
        event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
        if (!panel.hidden) action(async () => { paintIndependent(); await refreshAssets(); await readContext(); });
    };
    document.body.appendChild(dialog);
}
export function open(options = {}) {
    try {
        if (!dialog) buildDialog();
        if (!dialog.open) dialog.showModal();
        document.documentElement.classList.add('qingli-workshop-open');
        if (options.assistant) action(() => call('openAssistant'));
    } catch (error) { notify(error.message, true); }
}
export function close() {
    queue.cancelAll(); dialog?.close();
    document.documentElement.classList.remove('qingli-workshop-open');
}
export function onEnable() {
    if (initialized || !ctx()) return;
    initialized = true;
    settings(); storeSettings();
    tavernService = new TavernService({
        context: ctx,
        worldModule,
        app: async (operation, payload = {}) => {
            if (operation === 'importCharacterProject' || operation === 'importWorldbook') return call(operation,payload);
            if (operation === 'import') return call('import', payload);
            if (operation === 'export') return call('export', payload);
            if (operation === 'library.read') return call('libraryRead', payload);
            throw new Error('工坊端不支持的协作操作：' + operation);
        },
    });
    window.addEventListener('message', onMessage);
    const context = ctx();
    function listen(type, callback) { if (!type || !context.eventSource?.on) return; context.eventSource.on(type, callback); listeners.push(() => context.eventSource.removeListener(type, callback)); }
    listen(context.eventTypes?.GENERATION_STARTED, () => { if (!queue.active) { externalGeneration = true; externalGenerationStartedAt = Date.now(); } });
    for (const type of [context.eventTypes?.GENERATION_ENDED, context.eventTypes?.GENERATION_STOPPED]) listen(type, () => { externalGeneration = false; externalGenerationStartedAt = 0; });
    renderFloatingBall();
    window.addEventListener('resize', renderFloatingBall, { passive: true });
    const settingsContainer = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (settingsContainer && !document.getElementById('qingli-workshop-settings')) {
        const node = document.createElement('div'); node.id = 'qingli-workshop-settings'; node.className = 'extension_container';
        node.innerHTML = '<div class="inline-drawer"><div class="inline-drawer-toggle inline-drawer-header"><b>清皊角色工坊</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content"><button type="button" class="menu_button qw-open-button"><i class="fa-solid fa-book-open"></i> 打开角色工坊</button><small>扩展 0.2.0 · 工坊 8.9.1</small></div></div>';
        node.querySelector('button').onclick = open; settingsContainer.appendChild(node);
    }
    const menu = document.getElementById('extensionsMenu');
    if (menu && !document.getElementById('qingli-workshop-menu')) {
        const button = document.createElement('button'); button.id = 'qingli-workshop-menu'; button.type = 'button'; button.className = 'list-group-item flex-container';
        button.innerHTML = '<i class="fa-solid fa-book-open"></i><span>清皊角色工坊</span>'; button.onclick = open; menu.appendChild(button);
    }
    globalThis.qingliWorkshopExtension = { open, close };
}
export function onDisable() {
    close(); clearTimeout(readyTimer); rejectReady?.(new Error('扩展已停用'));
    for (const task of pending.values()) { clearTimeout(task.timer); task.reject(new Error('扩展已停用')); } pending.clear();
    window.removeEventListener('message', onMessage); listeners.splice(0).forEach(dispose => dispose());
    window.removeEventListener('resize', renderFloatingBall);
    floatingBall?.remove(); floatingBall = null;
    dialog?.remove(); dialog = frame = null;
    document.getElementById('qingli-workshop-settings')?.remove(); document.getElementById('qingli-workshop-menu')?.remove();
    delete globalThis.qingliWorkshopExtension; initialized = false;
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onEnable, { once: true });
else onEnable();
