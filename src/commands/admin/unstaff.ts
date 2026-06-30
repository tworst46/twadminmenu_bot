import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { ChatInputCommandInteraction } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

function discordIdOfStaff(s: any, userId: string): boolean {
    const fromId = String(s?.identifiers?.discord || '').replace('discord:', '');
    if (fromId && fromId === userId) return true;
    const av = String(s?.avatar || s?.avatarUrl || '');
    return av.includes(userId);
}

export const unstaffCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('unstaff')
        .setDescription('Remove a Discord user from in-game staff')
        .addUserOption(o => o.setName('user').setDescription('Discord user').setRequired(true)) as SlashCommandBuilder,

    async execute(interaction: ChatInputCommandInteraction) {
        await interaction.deferReply({ ephemeral: true });

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        const user = interaction.options.getUser('user', true);

        try {
            const listRes = await bridge.call('user.non-actions:staff.list', { page: 1, limit: 999 });
            const staffArr: any[] = listRes?.staff ?? (Array.isArray(listRes) ? listRes : []);
            const existing = staffArr.find(s => discordIdOfStaff(s, user.id));

            if (!existing) {
                await interaction.editReply(t('unstaff.notStaff', { user: user.toString() }));
                return;
            }

            const res = await bridge.call('user.actions:staff.remove', { identifier: existing.identifier });

            if (res && res.success === false) {
                await interaction.editReply(t('unstaff.failed', { error: res.error || 'unknown' }));
                return;
            }

            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setColor(0xef4444)
                    .setTitle(t('unstaff.successTitle'))
                    .setDescription(t('unstaff.removed', { user: user.toString(), role: existing.role }))
                    .addFields(
                        { name: t('setrole.fieldUser'), value: user.toString(), inline: true },
                        { name: t('setrole.fieldRole'), value: String(existing.role), inline: true },
                    ),
            ] });
        } catch (e: any) {
            await interaction.editReply(t('unstaff.failed', { error: e?.message || String(e) }));
        }
    },
};
