// Generated from @h5games/modules/storage. Run tools/sync-archives.mjs in H5GameModules from the game root.
export class ArchivePolicyError extends Error {
    constructor(issue) {
        super('archive:' + issue);
        this.issue = issue;
    }
}
const text = (s) => typeof s === 'string' && s.trim() !== '';
export function validArchiveRef(value) {
    const r = value;
    return text(r === null || r === void 0 ? void 0 : r.uuid) && text(r === null || r === void 0 ? void 0 : r.fileId);
}
export function sameArchive(a, b) {
    if (a == null || b == null)
        return a == null && b == null;
    return validArchiveRef(a) && a.uuid === b.uuid && a.fileId === b.fileId;
}
// TapTap timestamps are normally seconds, though legacy aliases may arrive in milliseconds.
export function archiveTimeMs(row, fallback = 0) {
    for (const value of [
        row.modifiedTime,
        row.updatedAt,
        row.updateTime,
        row.createdTime,
        row.createdAt,
        row.createTime,
    ]) {
        const num = Number(value);
        if (Number.isFinite(num) && num > 0) {
            return num > 1e11 ? Math.floor(num) : Math.floor(num * 1000);
        }
    }
    return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
}
/**
 * Deduplicates archive rows sharing the same UUID by keeping the entry with the
 * newest timestamp while preserving first-seen ordering across distinct UUIDs.
 */
export function dedupeArchiveEntries(rows) {
    const order = [];
    const byUuid = new Map();
    for (const row of rows) {
        if (!validArchiveRef(row))
            continue;
        const prev = byUuid.get(row.uuid);
        if (!prev) {
            order.push(row.uuid);
            byUuid.set(row.uuid, { ...row });
        }
        else if (archiveTimeMs(row) >= archiveTimeMs(prev)) {
            byUuid.set(row.uuid, { ...row });
        }
    }
    return order.map((id) => byUuid.get(id));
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
            if (!text(item === null || item === void 0 ? void 0 : item.name)) {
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
    // A device may switch accounts or get a new revision while files are in flight.
    // Only known corrupt bodies are skippable. Transport and schema errors propagate.
    async function recover(rows, read, damaged, refresh) {
        const before = signature(rows);
        const good = [];
        let bad;
        for (const row of rows) {
            try {
                good.push({ row, data: await read(row) });
            }
            catch (e) {
                if (!damaged(e))
                    throw e;
                bad = e;
            }
        }
        if (rows.length && signature(await refresh()) !== before)
            throw new ArchivePolicyError('changed');
        return { good, bad };
    }
    function plan(raw, intent) {
        var _a;
        const rows = list(raw, true);
        if (intent.seenUuids && intent.seenUuids.size > 0) {
            const present = new Set(rows.map((r) => r.uuid));
            for (const uuid of intent.seenUuids) {
                if (!present.has(uuid))
                    throw new ArchivePolicyError('incomplete');
            }
        }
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
            // Reuse an explicitly decoded broken automatic slot even when creation
            // would exceed quota. Never infer damage from a failed download.
            if (intent.repair) {
                target = candidates.find(r => sameArchive(r, intent.repair));
                if (!target || sameArchive(target, keep))
                    throw new ArchivePolicyError('changed');
            }
            else if (!remaining.length) {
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
        const name = (_a = target === null || target === void 0 ? void 0 : target.name) !== null && _a !== void 0 ? _a : remaining[0];
        if (!name)
            throw new ArchivePolicyError('ambiguous');
        const before = signature(rows);
        const uuid = target === null || target === void 0 ? void 0 : target.uuid;
        const oldFileId = target === null || target === void 0 ? void 0 : target.fileId;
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
    return { kind, list, plan, recover };
}
