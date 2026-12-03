const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export async function renderConsole({ execute, library, GENERATORS, save, launcher }) {
    document.querySelector('.qingli-tavern-console')?.remove();
    const root = document.createElement('section');
    root.className = 'qingli-tavern-console';
    root.innerHTML = `<div class="qtc-head"><div><b>酒馆操作台</b><small>读取酒馆资料，保存到工坊，再挂载到任意生成器</small></div><button type="button" data-close aria-label="关闭">×</button></div>
      <div class="qtc-tabs"><button type="button" data-tab="read" class="active">酒馆资料</button><button type="button" data-tab="generate">生成与挂载</button><button type="button" data-tab="floating">悬浮球</button></div>
      <div class="qtc-body">
        <section data-panel="read" class="qtc-panel active"><div class="qtc-actions"><button type="button" data-list-books>刷新世界书</button><button type="button" data-list-characters>刷新角色卡</button></div><div class="qtc-columns"><div><h4>世界书</h4><select data-books size="7"></select><div class="qtc-actions"><button type="button" data-read-book>读取并保存</button><button type="button" data-append-book>追加生成资料</button></div></div><div><h4>角色卡</h4><select data-characters size="7"></select><div class="qtc-actions"><button type="button" data-read-character>读取并保存</button><button type="button" data-list-chats>查看聊天存档</button></div><select data-chats size="4" hidden></select><button type="button" data-read-memory hidden>读取并保存聊天记忆</button></div></div><pre data-read-output>选择一项后执行操作，结果会显示在这里。</pre></section>
        <section data-panel="generate" class="qtc-panel"><label>生成器<select data-generator>${Object.entries(GENERATORS).map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('')}</select></label><label>挂载资料<select data-library size="8" multiple></select></label><label>生成目标<textarea data-goal rows="5" placeholder="例如：读取已挂载世界书和角色记忆，生成一名与港口旧案有关的 NPC"></textarea></label><div class="qtc-actions"><button type="button" data-refresh-library>刷新资料库</button><button type="button" data-prepare>只挂载并打开生成器</button><button type="button" data-run>运行生成并保存</button></div><pre data-generate-output>尚未执行生成任务。</pre></section>
        <section data-panel="floating" class="qtc-panel"><h4>皊咪悬浮球</h4><label class="qtc-toggle"><input type="checkbox" data-floating-enabled><span>在酒馆页面显示皊咪悬浮球</span></label><p>开启后会在酒馆页面显示可拖动的皊咪头像。点击悬浮球会打开角色工坊并进入皊咪聊天。</p><pre data-floating-status>正在读取悬浮球设置…</pre></section>
      </div>`;
    document.body.append(root);
    const out = selector => root.querySelector(selector);
    const status = (selector, value) => { out(selector).textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2); };
    const run = async (button, callback, output = '[data-read-output]') => { button.disabled = true; try { const result = await callback(); status(output, result); } catch (error) { status(output, '操作失败：' + error.message); } finally { button.disabled = false; } };
    const fillSelect = (selector, rows, label = row => row.name || row.title) => { const select = out(selector); select.replaceChildren(); rows.forEach(row => select.add(new Option(label(row), row.name || row.id || row.avatar || ''))); if (!rows.length) select.add(new Option('暂无资料', '')); return rows; };
    const selected = selector => [...out(selector).selectedOptions].map(option => option.value).filter(Boolean);
    const refreshBooks = async () => fillSelect('[data-books]', await execute('tavern.worldbooks'), row => (row.global ? '★ ' : '') + row.name);
    const refreshCharacters = async () => fillSelect('[data-characters]', await execute('tavern.characters'), row => row.name + ' · ' + row.avatar);
    const refreshLibrary = async () => fillSelect('[data-library]', await execute('library.list'), row => row.title + ' · ' + row.type);
    const bookName = () => out('[data-books]').value;
    const character = () => { const value = out('[data-characters]').value; return value ? { avatar: value } : {}; };
    out('[data-close]').onclick = () => root.remove();
    root.querySelectorAll('[data-tab]').forEach(button => button.onclick = () => { root.querySelectorAll('[data-tab], [data-panel]').forEach(node => node.classList.remove('active')); button.classList.add('active'); out('[data-panel="' + button.dataset.tab + '"]').classList.add('active'); if (button.dataset.tab === 'generate') refreshLibrary(); });
    out('[data-list-books]').onclick = event => run(event.currentTarget, refreshBooks);
    out('[data-list-characters]').onclick = event => run(event.currentTarget, refreshCharacters);
    out('[data-read-book]').onclick = event => run(event.currentTarget, () => execute('tavern.worldbook.import', { name: bookName() }));
    out('[data-read-character]').onclick = event => run(event.currentTarget, () => execute('tavern.character.import', character()));
    out('[data-list-chats]').onclick = event => run(event.currentTarget, async () => { const rows = await execute('tavern.chats', character()); const select = out('[data-chats]'); select.hidden = false; out('[data-read-memory]').hidden = false; fillSelect('[data-chats]', rows, row => row.chatId + ' · ' + (row.messages || 0) + ' 条'); return rows; });
    out('[data-read-memory]').onclick = event => run(event.currentTarget, () => execute('tavern.memory.import', { ...character(), chatId: out('[data-chats]').value }));
    out('[data-append-book]').onclick = event => run(event.currentTarget, () => execute('tavern.worldbook.append', { name: bookName(), libraryIds: selected('[data-library]'), content: out('[data-goal]').value.trim(), title: '皊咪新增条目' }));
    out('[data-refresh-library]').onclick = event => run(event.currentTarget, refreshLibrary, '[data-generate-output]');
    out('[data-prepare]').onclick = event => run(event.currentTarget, () => execute('generator.prepare', { target: out('[data-generator]').value, libraryIds: selected('[data-library]'), goal: out('[data-goal]').value.trim() }), '[data-generate-output]');
    out('[data-run]').onclick = event => run(event.currentTarget, () => execute('generator.run', { target: out('[data-generator]').value, libraryIds: selected('[data-library]'), goal: out('[data-goal]').value.trim() }), '[data-generate-output]');
    const floating = out('[data-floating-enabled]');
    try {
        const current = await launcher?.get?.();
        floating.checked = !!current?.enabled;
        status('[data-floating-status]', current?.enabled ? '皊咪悬浮球已开启。可在酒馆页面拖动头像调整位置。' : '皊咪悬浮球当前已关闭。');
    }
    catch (error) { status('[data-floating-status]', '读取悬浮球设置失败：' + error.message); }
    floating.onchange = async () => {
        floating.disabled = true;
        try {
            const result = await launcher?.set?.(floating.checked);
            status('[data-floating-status]', result?.enabled ? '皊咪悬浮球已开启。可在酒馆页面拖动头像调整位置。' : '皊咪悬浮球已关闭。');
        } catch (error) {
            floating.checked = !floating.checked;
            status('[data-floating-status]', '设置失败：' + error.message);
        } finally { floating.disabled = false; }
    };
    await Promise.allSettled([refreshBooks(), refreshCharacters(), refreshLibrary()]);
    return root;
}
