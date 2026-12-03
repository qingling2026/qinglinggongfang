function content(value) { return typeof value === 'string' ? value : ''; }

export function readPreset(context) {
    const manager = context.getPresetManager?.();
    const name = manager?.getSelectedPresetName?.() || context.powerUserSettings?.sysprompt?.name || '当前预设';
    const settings = context.chatCompletionSettings;
    let parts = [];
    if (context.mainApi === 'openai' || (!context.mainApi && Array.isArray(settings?.prompts))) {
        const rows = settings?.prompt_order || [];
        const order = rows.find(row => String(row.character_id) === '100001')?.order
            || rows.find(row => String(row.character_id) === String(context.characterId))?.order
            || rows[0]?.order || [];
        const prompts = new Map((settings?.prompts || []).map(prompt => [prompt.identifier, prompt]));
        parts = order.filter(entry => entry.enabled === true).map(entry => prompts.get(entry.identifier))
            .filter(prompt => prompt && !prompt.marker && content(prompt.content).trim())
            .map(prompt => ({ name: prompt.name || prompt.identifier, role: ['system','user','assistant'].includes(prompt.role) ? prompt.role : 'system', content: prompt.content }));
    } else {
        const system = context.powerUserSettings?.sysprompt;
        if (system?.enabled !== false && content(system?.content).trim()) parts.push({ name: system.name || '系统提示词', role: 'system', content: system.content });
        if (system?.enabled !== false && content(system?.post_history).trim()) parts.push({ name: '历史后提示词', role: 'system', content: system.post_history });
    }
    return { name, parts };
}

export async function collectTavernContext(context, options, getWorldModule) {
    const preset = options.usePreset !== false ? readPreset(context) : { name: '', parts: [] };
    const books = [];
    if (options.useWorldbooks !== false) {
        const source = await getWorldModule();
        const names = source.selected_world_info ?? source.getWorldInfoSettings?.().world_info?.globalSelect;
        if (!Array.isArray(names)) throw new Error('当前酒馆无法读取启用的全局世界书，请刷新或升级酒馆');
        for (const name of [...new Set(names)]) {
            const book = await source.loadWorldInfo(name);
            if (!book?.entries) throw new Error('无法读取全局世界书：' + name);
            const entries = Object.values(book.entries).filter(entry => entry && entry.disable !== true && entry.enabled !== false && content(entry.content).trim())
                .sort((a, b) => Number(a.order ?? a.insertion_order ?? 100) - Number(b.order ?? b.insertion_order ?? 100));
            books.push({ name, entries });
        }
    }
    return { preset, books };
}

export function prepareMessages(messages, snapshot, context) {
    const replaceNames = value => String(value).replace(/\{\{user\}\}/gi, context.name1 || 'User').replace(/\{\{char\}\}/gi, context.name2 || 'Character');
    const preset = snapshot.preset.parts.map(part => ({ role: part.role, content: replaceNames(part.content) }));
    const lore = snapshot.books.map(book => '【全局世界书：' + book.name + '】\n' + book.entries.map(entry => '【' + (entry.comment || entry.name || '条目') + '】\n' + entry.content).join('\n\n')).join('\n\n');
    return [...preset, ...(lore ? [{ role: 'system', content: '以下是酒馆已启用的全局世界书中未禁用的条目。当前正在工坊中创作或生成资料，请遵循其世界设定、人物约束与规则。\n\n' + replaceNames(lore) }] : []),
        { role: 'system', content: '当前任务来自角色工坊。请执行随后给出的生成、抽取或工具规划任务，并遵守其具体输出格式；不要把角色设定、NPC 生成、JSON 规划等任务改写成与当前酒馆角色的聊天续写。预设用于创作风格，世界书用于设定约束。' },
        ...messages];
}

export function contextPreview(snapshot) {
    return [snapshot.preset.name ? '【当前预设】' + snapshot.preset.name : '【当前预设】未读取',
        ...snapshot.preset.parts.map(part => '【' + part.role + ' · ' + part.name + '】\n' + part.content),
        ...snapshot.books.map(book => '【全局世界书：' + book.name + '】\n' + book.entries.map(entry => '【' + (entry.comment || entry.name || '条目') + '】\n' + entry.content).join('\n\n'))].join('\n\n');
}
