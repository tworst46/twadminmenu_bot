import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { ChatInputCommandInteraction, AutocompleteInteraction } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

let roleCache: { at: number; roles: any[] } | null = null;
async function fetchRoles(): Promise<any[]> {
    if (roleCache && Date.now() - roleCache.at < 30_000) return roleCache.roles;
    const res = await bridge.call('user.non-actions:staff.roles', {});
    const roles: any[] = res?.roles ?? (Array.isArray(res) ? res : []);
    roleCache = { at: Date.now(), roles };
    return roles;
}

function discordIdOfStaff(s: any, userId: string): boolean {
    const fromId = String(s?.identifiers?.discord || '').replace('discord:', '');
    if (fromId && fromId === userId) return true;
    const av = String(s?.avatar || s?.avatarUrl || '');
    return av.includes(userId);
}

export const setRoleCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('setrole')
        .setDescription('Assign an in-game staff role to a Discord user')
        .addUserOption(o => o.setName('user').setDescription('Discord user').setRequired(true))
        .addStringOption(o => o.setName('role').setDescription('In-game staff role').setRequired(true).setAutocomplete(true)) as SlashCommandBuilder,

    async autocomplete(interaction: AutocompleteInteraction) {
        if (!bridge.isReady()) { await interaction.respond([]); return; }
        const focused = interaction.options.getFocused().toString().toLowerCase();
        try {
            const roles = await fetchRoles();
            const choices = roles
                .filter(r => !focused
                    || String(r.name || '').toLowerCase().includes(focused)
                    || String(r.label || '').toLowerCase().includes(focused))
                .slice(0, 25)
                .map(r => ({ name: String(r.label || r.name).slice(0, 100), value: String(r.name).slice(0, 100) }));
            await interaction.respond(choices);
        } catch (e: any) {
            console.error('[setrole] role autocomplete failed:', e?.message || e);
            await interaction.respond([]);
        }
    },

    async execute(interaction: ChatInputCommandInteraction) {
        await interaction.deferReply({ ephemeral: true });

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        const user = interaction.options.getUser('user', true);
        const roleInput = interaction.options.getString('role', true).trim();

        try {
            const roles = await fetchRoles();
            const match = roles.find(r =>
                String(r.name || '').toLowerCase() === roleInput.toLowerCase() ||
                String(r.label || '').toLowerCase() === roleInput.toLowerCase());

            if (!match) {
                const names = roles.map(r => `\`${r.name}\``).join(', ');
                await interaction.editReply(t('setrole.invalidRole', { roles: names || '—' }));
                return;
            }
            const roleName: string = match.name;

            const listRes = await bridge.call('user.non-actions:staff.list', { page: 1, limit: 999 });
            const staffArr: any[] = listRes?.staff ?? (Array.isArray(listRes) ? listRes : []);
            const existing = staffArr.find(s => discordIdOfStaff(s, user.id));

            let res: any;
            if (existing) {
                if (existing.role === roleName) {
                    await interaction.editReply(t('setrole.alreadyHasRole', { user: user.toString(), role: roleName }));
                    return;
                }
                res = await bridge.call('user.actions:roles.assign', {
                    identifier: existing.identifier,
                    role: roleName,
                });
            } else {
                res = await bridge.call('user.actions:staff.add', {
                    identifier: `discord:${user.id}`,
                    name: user.username,
                    role: roleName,
                });
            }

            if (res && res.success === false) {
                await interaction.editReply(t('setrole.failed', { error: res.error || 'unknown' }));
                return;
            }

            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setColor(0x22c55e)
                    .setTitle(t('setrole.successTitle'))
                    .setDescription(t(existing ? 'setrole.reassigned' : 'setrole.created', {
                        user: user.toString(), role: match.label || roleName,
                    }))
                    .addFields(
                        { name: t('setrole.fieldUser'), value: user.toString(), inline: true },
                        { name: t('setrole.fieldRole'), value: match.label || roleName, inline: true },
                    ),
            ] });
        } catch (e: any) {
            await interaction.editReply(t('setrole.failed', { error: e?.message || String(e) }));
        }
    },
};
