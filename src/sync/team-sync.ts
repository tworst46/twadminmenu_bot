
import { Guild, Role } from 'discord.js';
import * as bridge from '../bridge/agent-client.js';
import { config } from '../config.js';
import { t } from '../i18n/index.js';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', '..', 'data');
const MAPPING_FILE = join(DATA_DIR, 'team-mapping.json');
const TEAM_ROLE_PREFIX = config.botRolePrefix.replace(/\s*$/, ' Team | ');

let _guild: Guild | null = null;

let mapping: Record<string, string> = {};

function loadMapping() {
    try {
        mapping = JSON.parse(readFileSync(MAPPING_FILE, 'utf-8'));
    } catch {
        mapping = {};
    }
}

function saveMapping() {
    try {
        mkdirSync(DATA_DIR, { recursive: true });
        writeFileSync(MAPPING_FILE, JSON.stringify(mapping, null, 2));
    } catch (e) {
        console.error('[team-sync] Failed to save mapping:', e);
    }
}

let _autoSyncTimer: ReturnType<typeof setTimeout> | null = null;
let _autoSyncRunning = false;

export function initTeamSync(guild: Guild) {
    _guild = guild;
    loadMapping();
    console.log(`[team-sync] Ready for guild: ${guild.name}`);

    bridge.on('state.dataChanged', (payload: any) => {
        const domain = payload?.domain;
        if (domain !== 'team.list' && domain !== 'team.detail') return;
        console.log(`[team-sync] Real-time trigger: ${domain} (${payload?.action ?? '?'})`);
        scheduleAutoSync();
    });
}

function scheduleAutoSync() {
    if (_autoSyncTimer) clearTimeout(_autoSyncTimer);
    _autoSyncTimer = setTimeout(async () => {
        _autoSyncTimer = null;
        if (_autoSyncRunning) return;
        _autoSyncRunning = true;
        try {
            const report = await runFullTeamSync();
            if (report.membersUpdated.length || report.rolesCreated.length || report.rolesDeleted.length) {
                console.log(`[team-sync] Auto-sync done: ${report.membersUpdated.length} role change(s), ${report.rolesCreated.length} created, ${report.rolesDeleted.length} deleted`);
            }
        } catch (e: any) {
            console.error('[team-sync] Auto-sync failed:', e?.message);
        } finally {
            _autoSyncRunning = false;
        }
    }, 2000);
}

export interface TeamSyncReport {
    teamsFound: number;
    rolesCreated: string[];
    rolesDeleted: string[];
    membersUpdated: string[];
    membersSkipped: string[];
    errors: string[];
}

export async function runFullTeamSync(): Promise<TeamSyncReport> {
    const report: TeamSyncReport = {
        teamsFound: 0,
        rolesCreated: [],
        rolesDeleted: [],
        membersUpdated: [],
        membersSkipped: [],
        errors: [],
    };

    if (!_guild) {
        report.errors.push(t('sync.guildNotInitialized'));
        return report;
    }

    loadMapping();

    console.log('[team-sync] Fetching teams...');
    let teams: any[] = [];
    try {
        const res = await bridge.call('user.non-actions:teams.list', {
            filters: { status: 'active' },
            sort: 'nameAsc',
            page: 1,
            perPage: 100,
        });
        console.log('[team-sync] Teams response keys:', Object.keys(res || {}));
        teams = res?.rows ?? res?.teams ?? [];
        console.log(`[team-sync] Found ${teams.length} teams:`, teams.map((t: any) => t.name));
    } catch (e: any) {
        console.log('[team-sync] Teams fetch error:', e?.message);
        report.errors.push(`Failed to fetch teams: ${e?.message}`);
        return report;
    }

    report.teamsFound = teams.length;
    if (!teams.length) {
        report.errors.push(t('sync.noTeamsFound'));
        return report;
    }

    await _guild.roles.fetch();
    const teamNames = new Set(teams.map((t: any) => t.name as string));

    for (const team of teams) {
        const roleName = `${TEAM_ROLE_PREFIX}${team.name}`;
        const existingRoleId = mapping[team.name];
        let role: Role | undefined;

        if (existingRoleId) {
            role = _guild.roles.cache.get(existingRoleId);
        }

        if (!role) {
            try {
                const color = team.color ? parseInt(team.color.replace('#', ''), 16) : undefined;
                role = await _guild.roles.create({
                    name: roleName,
                    color,
                    reason: `Team sync: ${team.name}`,
                });
                mapping[team.name] = role.id;
                report.rolesCreated.push(team.name);
            } catch (e: any) {
                report.errors.push(`Role create failed for ${team.name}: ${e?.message}`);
                continue;
            }
        }
    }

    for (const [teamName, roleId] of Object.entries(mapping)) {
        if (!teamNames.has(teamName)) {
            const role = _guild.roles.cache.get(roleId);
            if (role) {
                try {
                    await role.delete('Team sync: team removed');
                    report.rolesDeleted.push(teamName);
                } catch (e: any) {
                    report.errors.push(`Role delete failed for ${teamName}: ${e?.message}`);
                }
            }
            delete mapping[teamName];
        }
    }

    saveMapping();

    for (const team of teams) {
        const roleId = mapping[team.name];
        if (!roleId) continue;

        const role = _guild.roles.cache.get(roleId);
        if (!role) continue;

        try {
            console.log(`[team-sync] Fetching members for team: ${team.name} (id=${team.id})`);
            let members: any[] = [];
            try {
                const membersRes = await bridge.call('user.non-actions:teams.members', {
                    id: Number(team.id),
                }, 15000);
                console.log(`[team-sync] Members response keys:`, Object.keys(membersRes || {}));
                members = membersRes?.rows ?? membersRes?.members ?? [];
                console.log(`[team-sync] ${members.length} members, first:`, members[0] ? JSON.stringify(members[0]).slice(0, 300) : 'none');
            } catch (e: any) {
                console.log(`[team-sync] Members fetch FAILED for ${team.name}:`, e?.message);
                report.errors.push(`Members fetch failed for ${team.name}: ${e?.message}`);
                continue;
            }

            const teamDiscordIds = new Set<string>();
            for (const m of members) {
                let discordId = m.discord || m.identifiers?.discord;

                if (discordId) {
                    discordId = discordId.replace('discord:', '');
                    teamDiscordIds.add(discordId);
                    console.log(`[team-sync] ${m.name} → discord:${discordId}`);
                } else {
                    report.membersSkipped.push(t('sync.skippedNoDiscordId', { name: m.name }));
                }
            }

            console.log(`[team-sync] ${team.name}: ${teamDiscordIds.size} discord IDs to assign role`);
            for (const discordId of teamDiscordIds) {
                try {
                    const member = await _guild.members.fetch(discordId).catch((err) => {
                        console.log(`[team-sync] fetch member ${discordId} failed:`, err?.message);
                        return null;
                    });
                    if (!member) {
                        console.log(`[team-sync] ${discordId} not in guild — skipped`);
                        report.membersSkipped.push(t('sync.skippedNotInServer', { name: discordId }));
                        continue;
                    }
                    if (!member.roles.cache.has(roleId)) {
                        await member.roles.add(role, `Team sync: ${team.name}`);
                        console.log(`[team-sync] ✓ Added role ${team.name} to ${member.displayName}`);
                        report.membersUpdated.push(`${member.displayName} → ${team.name}`);
                    } else {
                        console.log(`[team-sync] ${member.displayName} already has role ${team.name}`);
                    }
                } catch (e: any) {
                    console.log(`[team-sync] Assign error ${discordId}:`, e?.message);
                    report.errors.push(`Assign failed: ${discordId} → ${team.name}: ${e?.message}`);
                }
            }

            for (const [, guildMember] of role.members) {
                if (!teamDiscordIds.has(guildMember.id)) {
                    try {
                        await guildMember.roles.remove(role, `Team sync: no longer in ${team.name}`);
                        report.membersUpdated.push(`${guildMember.displayName} ✕ ${team.name}`);
                    } catch (e: any) {
                        report.errors.push(`Remove failed: ${guildMember.displayName} ✕ ${team.name}: ${e?.message}`);
                    }
                }
            }
        } catch (e: any) {
            report.errors.push(`Member sync failed for ${team.name}: ${e?.message}`);
        }
    }

    return report;
}
