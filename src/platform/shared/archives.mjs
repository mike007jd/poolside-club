// Generated from @h5games/modules/storage. Run tools/sync-archives.mjs in H5GameModules from the game root.
export class ArchivePolicyError extends Error {
    issue;
    constructor(issue) {
        super('archive:' + issue);
        this.issue = issue;
    }
}
const text = (s) => typeof s === 'string' && s.trim() !== '';
export function validArchiveRef(value) {
    const r = value;
    return text(r?.uuid) && text(r?.fileId);
}
export function sameArchive(a, b) {
    if (a == null || b == null)
        return a == null && b == null;
    return validArchiveRef(a) && a.uuid === b.uuid && a.fileId === b.fileId;
}
// TapTap timestamps are seconds. Older game-specific fallbacks are milliseconds.
export function archiveTimeMs(row, fallback = 0) {
    for (const value of [row.modifiedTime, row.createdTime]) {
        const ms = Number(value) * 1000;
        if (Number.isFinite(ms) && ms > 0)
            return ms;
    }
    return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
}
// History pointers are hints only. Never construct a cross-slot download or
// present a pointer as playable until the game has decoded the returned file.
export function historyFileIds(owner, refs) {
    if (!validArchiveRef(owner))
        return [];
    const ids = new Set();
    for (const ref of refs) {
        if (validArchiveRef(ref) && ref.uuid === owner.uuid && ref.fileId !== owner.fileId)
            ids.add(ref.fileId);
        if (ids.size === 16)
            break;
    }
    return [...ids];
}
export function createArchivePolicy(layout) {
    const { manual } = layout;
    const automatic = [...layout.automatic];
    const legacy = new Set(layout.legacy);
    if (automatic.length !== 2 || ![manual, ...automatic, ...legacy].every(text) ||
        automatic.includes(manual) || [manual, ...automatic].some(name => legacy.has(name))) {
        throw new Error('Invalid archive layout');
    }
    function kind(name) {
        if (name === manual)
            return 'manual';
        if (automatic.includes(name))
            return 'auto';
        if (legacy.has(name))
            return 'legacy';
        return undefined;
    }
    // A healthy file can still be rescued from a partial list. Writes always
    // require the complete list so missing metadata cannot create duplicate slots.
    function list(raw, strict = false) {
        if (!Array.isArray(raw))
            throw new ArchivePolicyError('incomplete');
        const rows = [];
        let incomplete = false;
        for (const item of raw) {
            if (!text(item?.name)) {
                incomplete = true;
                continue;
            }
            if (!kind(item.name))
                continue;
            if (!validArchiveRef(item)) {
                incomplete = true;
                continue;
            }
            rows.push({ ...item });
        }
        if (incomplete && (strict || !rows.length))
            throw new ArchivePolicyError('incomplete');
        if (strict && new Set(rows.map(row => row.uuid)).size !== rows.length)
            throw new ArchivePolicyError('ambiguous');
        return rows;
    }
    // Ordering of the SDK array is not a revision. Freeze primitive values
    // rather than holding the SDK's mutable objects across asynchronous calls.
    function signature(rows) {
        return JSON.stringify(rows.map(r => JSON.stringify([r.name, r.uuid, r.fileId, archiveTimeMs(r), r.extra])).sort());
    }
    function plan(raw, intent) {
        const rows = list(raw, true);
        const names = intent.kind === 'manual' ? [manual] : automatic;
        const candidates = rows.filter(r => names.includes(r.name));
        const remaining = [...names];
        for (const candidate of candidates) {
            const i = remaining.indexOf(candidate.name);
            if (i < 0)
                throw new ArchivePolicyError('ambiguous');
            remaining.splice(i, 1);
        }
        let target;
        if (intent.kind === 'manual') {
            target = candidates[0];
            if (!sameArchive(target, intent.expected))
                throw new ArchivePolicyError('changed');
        }
        else {
            // Games with a revision graph or progress ordering can nominate the
            // verified head to keep. Otherwise rotate the older file by server time.
            const keep = intent.keep;
            if (keep && !candidates.some(r => sameArchive(r, keep)))
                throw new ArchivePolicyError('changed');
            if (!remaining.length) {
                if (keep)
                    target = candidates.find(r => !sameArchive(r, keep));
                else {
                    const [a, b] = candidates;
                    if (!a || !b || archiveTimeMs(a) === archiveTimeMs(b))
                        throw new ArchivePolicyError('ambiguous');
                    target = archiveTimeMs(a) > archiveTimeMs(b) ? b : a;
                }
            }
        }
        const name = target?.name ?? remaining[0];
        if (!name)
            throw new ArchivePolicyError('ambiguous');
        const before = signature(rows);
        const uuid = target?.uuid;
        const oldFileId = target?.fileId;
        const occupied = new Set(rows.map(r => r.uuid));
        return {
            name,
            target,
            verify(current) {
                if (signature(list(current, true)) !== before)
                    throw new ArchivePolicyError('changed');
            },
            confirm(receipt, current) {
                if (!validArchiveRef(receipt) || (uuid ? receipt.uuid !== uuid || receipt.fileId === oldFileId
                    : occupied.has(receipt.uuid)))
                    throw new ArchivePolicyError('receipt');
                const saved = list(current, true).find(r => r.name === name && sameArchive(r, receipt));
                if (!saved)
                    throw new ArchivePolicyError('receipt');
                return saved;
            },
        };
    }
    return { kind, list, plan };
}
