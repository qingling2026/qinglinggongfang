(function () {
    'use strict';
    try {
    const scope = new URLSearchParams(location.search).get('qingliScope');
    if (!scope || !/^[a-zA-Z0-9-]{10,80}$/.test(scope) || parent === window) {
        throw new Error('请从酒馆的清皊角色工坊入口打开');
    }
    const prefix = 'qingli-st:' + scope + ':';
    function scopedStorage(native) {
        const keys = () => Array.from({ length: native.length }, (_, i) => native.key(i)).filter(key => key?.startsWith(prefix));
        const api = {
            getItem: key => native.getItem(prefix + key),
            setItem: (key, value) => native.setItem(prefix + key, String(value)),
            removeItem: key => native.removeItem(prefix + key),
            clear: () => keys().forEach(key => native.removeItem(key)),
            key: index => keys()[index]?.slice(prefix.length) ?? null,
        };
        Object.defineProperty(api, 'length', { get: () => keys().length });
        return new Proxy(api, {
            get: (target, key) => typeof key === 'symbol' || key in target ? Reflect.get(target, key) : api.getItem(key) ?? undefined,
            set: (_target, key, value) => { api.setItem(key, value); return true; },
            deleteProperty: (_target, key) => { api.removeItem(key); return true; },
        });
    }
    Object.defineProperty(window, 'localStorage', { value: scopedStorage(window.localStorage), configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: scopedStorage(window.sessionStorage), configurable: true });
    const nativeDB = window.indexedDB;
    Object.defineProperty(window, 'indexedDB', { configurable: true, value: new Proxy(nativeDB, {
        get(target, key) {
            if (key === 'open' || key === 'deleteDatabase') return (name, ...args) => target[key](prefix + name, ...args);
            if (key === 'databases') return async () => (await target.databases()).filter(db => db.name.startsWith(prefix)).map(db => ({ ...db, name: db.name.slice(prefix.length) }));
            const value = Reflect.get(target, key, target);
            return typeof value === 'function' ? value.bind(target) : value;
        },
    }) });
    window.__qingliExtensionScope = scope;
    } catch (error) {
        window.stop();
        document.documentElement.innerHTML = '<head><meta charset="utf-8"></head><body><p>请从酒馆扩展菜单打开清皊角色工坊。</p></body>';
        throw error;
    }
})();
