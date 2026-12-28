'use strict';
// CommonJS copy of @h5games/modules/platform/intro.
const tap = () => window.tap;
const defaults = [
    { getItem: k => window.localStorage.getItem(k), setItem: (k, v) => window.localStorage.setItem(k, v) },
    { getItem: k => { var _a; return (_a = tap()) === null || _a === void 0 ? void 0 : _a.getStorageSync(k); }, setItem: (k, v) => { var _a; return (_a = tap()) === null || _a === void 0 ? void 0 : _a.setStorageSync(k, v); } },
];
const minute = 60000;
function read(store, key) {
    try {
        const raw = store.getItem(key);
        if (typeof raw !== 'number' && !(typeof raw === 'string' && /^\d{1,5}$/.test(raw)))
            return 0;
        const ms = Number(raw);
        return Number.isInteger(ms) && ms >= 0 && ms <= minute ? ms : 0;
    }
    catch {
        return 0;
    }
}
/** Start on first playable frame. Update at least once per second and on pause/resume.
 * Callers also check their current save's introductory milestone before offering ads. */
function createIntroClock({ key, now = () => performance.now(), stores = defaults }) {
    const maximum = () => stores.reduce((best, store) => Math.max(best, read(store, key)), 0);
    let spent = maximum();
    let checkpoint = spent;
    let last;
    const ready = () => spent >= minute;
    const ms = () => Math.floor(spent);
    function update(playing) {
        if (ready())
            return false;
        const stamp = now();
        if (!Number.isFinite(stamp)) {
            last = undefined;
            return false;
        }
        // Cap a missed lifecycle notification instead of counting a suspended WebView.
        if (last !== undefined)
            spent = Math.min(minute, spent + Math.min(4000, Math.max(0, stamp - last)));
        last = playing ? stamp : undefined;
        if (ms() > checkpoint && (!playing || ready() || ms() - checkpoint >= 5000)) {
            // Read every backend. A stale first copy must not hide a newer fallback.
            spent = Math.max(spent, maximum());
            checkpoint = ms();
            for (const store of stores) {
                try {
                    if (read(store, key) < checkpoint)
                        store.setItem(key, String(checkpoint));
                }
                catch { /* Never block the current session or touch the game save. */ }
            }
        }
        return ready();
    }
    return { update, ready, ms };
}
module.exports = {createIntroClock};
