import type { Guild, GuildMember, Role } from 'discord.js';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config.js';
import * as bridge from '../bridge/agent-client.js';
import { t } from '../i18n/index.js';

interface CatalogRole {
    name: string;
    label: string;
    color?: string | null;
    permissions: Record<string, string[]>;
    isProtected?: boolean;
}

interface StaffMember {
    identifier: string;
    name: string;
    role: string;
    identifiers?: Record<string, string>;
    avatar?: string;
    avatarUrl?: string;
    status?: string;
}

function staffDiscordId(s: StaffMember): string | null {
    const fromId = s.identifiers?.discord;
    if (fromId) {
        const d = fromId.replace('discord:', '').match(/\d{5,}/);
        if (d) return d[0];
    }
    const av = s.avatar || s.avatarUrl;
    if (av) {
        const m = String(av).match(/avatars\/(\d{17,20})\//);
        if (m) return m[1];
    }
    return null;
}

interface SyncReport {
    rolesCreated: string[];
    rolesDeleted: string[];
    membersUpdated: string[];
    membersSkipped: string[];
    errors: string[];
}

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../data');
const MAPPING_FILE = join(DATA_DIR, 'role-mapping.json');

function loadMapping(): Map<string, string> {
    try {
        const raw = readFileSync(MAPPING_FILE, 'utf-8');
        const obj = JSON.parse(raw) as Record<string, string>;
        return new Map(Object.entries(obj));
    } catch {
        return new Map();
    }
}

function saveMapping(map: Map<string, string>) {
    try {
        mkdirSync(DATA_DIR, { recursive: true });
        writeFileSync(MAPPING_FILE, JSON.stringify(Object.fromEntries(map), null, 2));
    } catch (e: any) {
        console.error('[role-sync] Failed to save mapping:', e?.message);
    }
}

let guild: Guild | null = null;
const roleMapping = loadMapping();
let catalogRoles: CatalogRole[] = [];
let cachedStaff: StaffMember[] = [];

const suppressions = new Map<string, number>();

function suppress(key: string, ttlMs = 10_000) {
    suppressions.set(key, Date.now() + ttlMs);
}

function isSuppressed(key: string): boolean {
    const exp = suppressions.get(key);
    if (!exp) return false;
    if (Date.now() > exp) { suppressions.delete(key); return false; }
    return true;
}

const PREFIX = () => config.botRolePrefix;

function defaultRoleName(role: CatalogRole): string {
    return (PREFIX() + (role.label || role.name)).slice(0, 100);
}

function isSyncedRole(role: Role): boolean {
    const syncedIds = new Set(roleMapping.values());
    return syncedIds.has(role.id);
}

function gameRoleNameByDiscordId(discordRoleId: string): string | null {
    for (const [gameName, dId] of roleMapping) {
        if (dId === discordRoleId) return gameName;
    }
    return null;
}

function findStaffByDiscordId(discordId: string): StaffMember | null {
    return cachedStaff.find(s => staffDiscordId(s) === discordId) ?? null;
}

function getSyncedRoles(member: GuildMember): Role[] {
    return [...member.roles.cache.values()].filter(r => isSyncedRole(r));
}

async function fetchCatalog(): Promise<CatalogRole[]> {
    const res = await bridge.call('user.non-actions:staff.roles', {});
    return Array.isArray(res?.roles) ? res.roles : Array.isArray(res) ? res : [];
}

async function fetchStaffList(): Promise<StaffMember[]> {
    const res = await bridge.call('user.non-actions:staff.list', { page: 1, limit: 999 });
    return Array.isArray(res?.staff) ? res.staff : Array.isArray(res) ? res : [];
}

export function init(g: Guild) {
    guild = g;
    console.log(`[role-sync] Ready for guild: ${g.name} (${g.id})`);

    const me = g.members.me;
    if (me && !me.permissions.has('ManageRoles')) {
        console.error('[role-sync] Bot lacks MANAGE_ROLES permission!');
    }
}

export async function runFullSync(): Promise<SyncReport> {
    if (!guild) throw new Error('Guild not initialized');
    if (!bridge.isReady()) throw new Error('Not connected to game server');

    const report: SyncReport = {
        rolesCreated: [],
        rolesDeleted: [],
        membersUpdated: [],
        membersSkipped: [],
        errors: [],
    };

    catalogRoles = await fetchCatalog();
    cachedStaff = await fetchStaffList();

    if (!catalogRoles.length) {
        report.errors.push('Empty role catalog — skipping sync (refusing to delete all synced roles)');
        return report;
    }

    await guild.roles.fetch();

    const desiredGameNames = new Set(catalogRoles.map(r => r.name));

    for (const [gameName, discordRoleId] of roleMapping) {
        if (desiredGameNames.has(gameName)) continue;

        const discordRole = guild.roles.cache.get(discordRoleId);
        if (discordRole) {
            try {
                await discordRole.delete('Sync — role removed from game');
                report.rolesDeleted.push(gameName);
            } catch (e: any) {
                report.errors.push(`Delete ${gameName}: ${e?.message}`);
            }
        }
        roleMapping.delete(gameName);
    }

    for (const cr of catalogRoles) {
        const existingId = roleMapping.get(cr.name);

        if (existingId) {
            const exists = guild.roles.cache.get(existingId);
            if (exists) continue;
            roleMapping.delete(cr.name);
        }

        if (guild.roles.cache.size >= 245) {
            report.errors.push(t('sync.roleLimitReached'));
            break;
        }

        try {
            const created = await guild.roles.create({
                name: defaultRoleName(cr),
                reason: 'Sync — new game role',
            });
            roleMapping.set(cr.name, created.id);
            report.rolesCreated.push(`${cr.name} → ${created.name}`);
        } catch (e: any) {
            report.errors.push(`Create ${cr.name}: ${e?.message}`);
        }
    }

    saveMapping(roleMapping);

    const staffDiscordIds = new Set<string>();

    for (const staff of cachedStaff) {
        const discordId = staffDiscordId(staff);
        if (!discordId) {
            report.membersSkipped.push(t('sync.skippedNoDiscordId', { name: staff.name }));
            continue;
        }
        staffDiscordIds.add(discordId);

        const targetRoleId = roleMapping.get(staff.role);
        if (!targetRoleId) {
            report.membersSkipped.push(t('sync.skippedRoleNotMapped', { name: staff.name, role: staff.role }));
            continue;
        }

        try {
            const member = await guild.members.fetch(discordId).catch(() => null);
            if (!member) {
                report.membersSkipped.push(t('sync.skippedNotInServer', { name: staff.name }));
                continue;
            }

            const currentSynced = getSyncedRoles(member);
            const hasCorrectRole = currentSynced.some(r => r.id === targetRoleId);
            const extraRoles = currentSynced.filter(r => r.id !== targetRoleId);
            let changed = false;

            if (!hasCorrectRole) {
                suppress(`member:role:${discordId}:${staff.role}`);
                await member.roles.add(targetRoleId, 'Sync — game staff role');
                changed = true;
            }

            for (const extra of extraRoles) {
                const gameName = gameRoleNameByDiscordId(extra.id);
                if (gameName) suppress(`member:role:${discordId}:${gameName}`);
                await member.roles.remove(extra.id, 'Sync — wrong synced role');
                changed = true;
            }

            if (changed) {
                report.membersUpdated.push(`${member.user.tag} → ${staff.role}`);
            }
        } catch (e: any) {
            report.errors.push(`Member ${staff.name}: ${e?.message}`);
        }
    }

    try {
        const members = await guild.members.fetch();
        for (const [, member] of members) {
            if (member.user.bot) continue;
            if (staffDiscordIds.has(member.id)) continue;

            const orphaned = getSyncedRoles(member);
            for (const role of orphaned) {
                const gameName = gameRoleNameByDiscordId(role.id);
                if (gameName) suppress(`member:role:${member.id}:${gameName}`);
                await member.roles.remove(role.id, 'Sync — no longer staff');
                report.membersUpdated.push(`${member.user.tag} → ${t('sync.removedNotStaff')}`);
            }
        }
    } catch (e: any) {
        report.errors.push(`Orphan cleanup: ${e?.message}`);
    }

    return report;
}

export async function handleDiscordMemberUpdate(oldMember: GuildMember, newMember: GuildMember) {
    if (!guild) return;
    if (newMember.user.bot) return;
    if (!bridge.isReady()) return;

    const oldSynced = getSyncedRoles(oldMember);
    const newSynced = getSyncedRoles(newMember);

    const oldIds = new Set(oldSynced.map(r => r.id));
    const newIds = new Set(newSynced.map(r => r.id));

    const added = newSynced.filter(r => !oldIds.has(r.id));
    const removed = oldSynced.filter(r => !newIds.has(r.id));

    if (added.length === 0 && removed.length === 0) return;

    const discordId = newMember.id;

    try { cachedStaff = await fetchStaffList(); } catch { if (cachedStaff.length === 0) return; }

    for (const role of added) {
        const gameName = gameRoleNameByDiscordId(role.id);
        if (!gameName) continue;
        if (isSuppressed(`member:role:${discordId}:${gameName}`)) continue;
        suppress(`member:role:${discordId}:${gameName}`);

        const staff = findStaffByDiscordId(discordId);

        if (!staff) {
            console.log(`[role-sync] Discord→Game: ${newMember.user.tag} not staff yet → adding as '${gameName}'`);
            try {
                await bridge.call('user.actions:staff.add', {
                    identifier: `discord:${discordId}`,
                    name: newMember.user.username,
                    role: gameName,
                });
            } catch (e: any) {
                console.error(`[role-sync] Discord→Game staff.add failed:`, e?.message);
            }
            continue;
        }

        if (staff.role === gameName) continue;

        console.log(`[role-sync] Discord→Game: ${newMember.user.tag} → role '${gameName}'`);
        try {
            await bridge.call('user.actions:roles.assign', {
                identifier: staff.identifier,
                role: gameName,
            });
        } catch (e: any) {
            console.error(`[role-sync] Discord→Game assign failed:`, e?.message);
        }
    }

    if (removed.length > 0 && added.length === 0) {
        const staff = findStaffByDiscordId(discordId);
        if (!staff) return;

        const remaining = newSynced[0];
        if (remaining) {
            const gameName = gameRoleNameByDiscordId(remaining.id);
            if (gameName && !isSuppressed(`member:role:${discordId}:${gameName}`)) {
                console.log(`[role-sync] Discord→Game: ${newMember.user.tag} → role ${gameName}`);
                suppress(`member:role:${discordId}:${gameName}`);
                try {
                    await bridge.call('user.actions:roles.assign', {
                        identifier: staff.identifier,
                        role: gameName,
                    });
                } catch (e: any) {
                    console.error(`[role-sync] Discord→Game assign failed:`, e?.message);
                }
            }
        }
    }
}

export function getRoleMapping(): Map<string, string> {
    return new Map(roleMapping);
}

export function getCachedCatalog(): CatalogRole[] {
    return catalogRoles;
}

let _autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let _autoSyncRunning = false;

export function scheduleAutoSync(delayMs = 2000): void {
    if (_autoSyncTimer) clearTimeout(_autoSyncTimer);
    _autoSyncTimer = setTimeout(async () => {
        _autoSyncTimer = null;
        if (_autoSyncRunning) return;
        if (!guild || !bridge.isReady()) return;
        _autoSyncRunning = true;
        try {
            const report = await runFullSync();
            if (report.rolesCreated.length || report.rolesDeleted.length || report.membersUpdated.length) {
                console.log(`[role-sync] Auto-sync: ${report.membersUpdated.length} member change(s), ${report.rolesCreated.length} role(s) created, ${report.rolesDeleted.length} deleted`);
            }
        } catch (e: any) {
            console.error('[role-sync] Auto-sync failed:', e?.message);
        } finally {
            _autoSyncRunning = false;
        }
    }, delayMs);
}

export function registerGameSubscriptions(): void {
    bridge.on('staff.changed', (p: any) => {
        void handleGameStaffChange(p);
    });
    bridge.on('staff.catalog', () => scheduleAutoSync());
    console.log('[role-sync] Subscribed to staff.changed + staff.catalog notifications');

    scheduleAutoSync(3000);
}

async function handleGameStaffChange(payload: any): Promise<void> {
    if (!guild) return;
    const kind = String(payload?.kind || '').toLowerCase();
    const discordId = String(payload?.discordId || '').trim();
    const role = payload?.role ? String(payload.role) : null;
    const name = payload?.name || payload?.identifier || '?';

    if (!discordId || !/^\d{5,}$/.test(discordId)) {
        console.log(`[role-sync] staff.changed (${kind}) ${name}: no Discord ID — skipped`);
        return;
    }

    let member: GuildMember | null = null;
    try {
        member = await guild.members.fetch(discordId);
    } catch {
        console.log(`[role-sync] staff.changed (${kind}) ${name}: ${discordId} not in guild — skipped`);
        return;
    }

    try {
        const currentSynced = getSyncedRoles(member);
        for (const r of currentSynced) {
            const gameName = gameRoleNameByDiscordId(r.id);
            if (gameName) suppress(`member:role:${discordId}:${gameName}`);
            try {
                await member.roles.remove(r.id, `staff.changed (${kind})`);
            } catch (e: any) {
                console.warn(`[role-sync] strip ${r.name} from ${member.user.tag}: ${e?.message}`);
            }
        }

        if (kind !== 'remove' && role) {
            const targetRoleId = roleMapping.get(role);
            if (targetRoleId) {
                suppress(`member:role:${discordId}:${role}`);
                await member.roles.add(targetRoleId, `staff.changed (${kind})`);
            } else {
                console.log(`[role-sync] staff.changed ${name}: role "${role}" not mapped yet — scheduling auto-sync to create it`);
                scheduleAutoSync();
            }
        }

        console.log(`[role-sync] Game→Discord: ${member.user.tag} ${kind} → ${role || '(stripped)'}`);
    } catch (e: any) {
        console.error('[role-sync] staff.changed handler:', e?.message || e);
    }
}
