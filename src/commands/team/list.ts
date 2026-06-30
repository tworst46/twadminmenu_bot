import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const teamListCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('teamlist')
        .setDescription('List all teams with stats') as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        try {
            const [statsRes, listRes] = await Promise.all([
                bridge.call('user.non-actions:teams.stats', {}).catch(() => null),
                bridge.call('user.non-actions:teams.list', {
                    filters: { status: 'active' },
                    sort: 'membersDesc',
                    page: 1,
                    perPage: 25,
                }),
            ]);

            const teams = listRes?.rows ?? listRes?.teams ?? [];
            if (!teams.length) {
                await interaction.editReply(t('team.noneActive'));
                return;
            }

            const embed = new EmbedBuilder()
                .setTitle(t('team.listTitle'))
                .setColor(0x4189e5);

            if (statsRes) {
                embed.setDescription(t('team.listStats', {
                    total: statsRes.total ?? 0,
                    active: statsRes.active ?? 0,
                    archived: statsRes.archived ?? 0,
                    members: statsRes.totalMembers ?? 0,
                }));
            }

            for (const team of teams.slice(0, 25)) {
                const onlineCount = (team.memberPreview ?? []).filter((m: any) => m.online).length;
                const parts = [t('team.membersCount', { count: team.memberCount ?? 0 })];
                if (onlineCount > 0) parts.push(t('team.onlineCount', { count: onlineCount }));
                if (team.createdBy) parts.push(t('team.byLine', { user: team.createdBy }));
                if (team.createdAt) parts.push(`📅 ${team.createdAt.split(' ')[0]}`);

                const dot = team.color ? '🔹' : '▫️';
                embed.addFields({
                    name: `${dot} ${team.name}${team.displayId ? ` · #${team.displayId}` : ''}`,
                    value: parts.join(' · '),
                    inline: false,
                });
            }

            embed.setFooter({ text: t('team.listFooter', { count: teams.length }) });

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply(t('team.failed', { error: e?.message || e }));
        }
    },
};
