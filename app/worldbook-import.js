(function () {
  'use strict';
  const cache = new WeakMap();
  function parse(value) {
    if (typeof value === 'string') { try { value = JSON.parse(value.replace(/^\uFEFF/, '')); } catch { return null; } }
    if (!value || typeof value !== 'object' || Array.isArray(value) || !value.entries || typeof value.entries !== 'object') return null;
    const rows = Object.values(value.entries);
    return rows.every(row => row && typeof row === 'object' && typeof row.content === 'string') ? value : null;
  }
  function describe(value) {
    const book = parse(value); if (!book) return null;
    const rows = Object.entries(book.entries), plain = text => String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return {book, title: String(book.name || book.title || '').trim(), summary: rows.length + ' 个条目' + (rows.length ? ' · ' + rows.slice(0, 4).map(([key, row]) => plain(row.comment || row.name || row.content || '条目 ' + key).slice(0, 60)).join(' / ') : ''),
      text: rows.filter(([, row]) => row.disable !== true && row.enabled !== false).map(([key, row]) => '【' + (row.comment || row.name || '条目 ' + key) + '】\n' + row.content).join('\n\n')};
  }
  function repair(items) {
    for (const item of items || []) {
      if (!item || typeof item !== 'object') continue;
      const body = item.fullContent || item.content;
      if (cache.get(item) === body) continue;
      cache.set(item, body);
      if (typeof body !== 'string' || !/^\s*\{/.test(body)) continue;
      const info = describe(body); if (!info) continue;
      item.type = 'worldbook'; item.summary = info.summary;
      if (!item.title || /^(?:[\s{"']*(?:entries|name|world_info)["'\s:{]*|\{)$/i.test(item.title)) item.title = info.title || '酒馆世界书';
    }
  }
  window.qingliWorldBookImport = {parse, describe, repair};
})();
