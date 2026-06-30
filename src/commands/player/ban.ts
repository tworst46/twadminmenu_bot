import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const banCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('ban')
        .setDescription('Ban a player')
        .addStringOption(opt => opt.setName('player').setDescription('Player name or citizen ID').setRequired(true))
        .addStringOption(opt => opt.setName('reason').setDescription('Ban reason').setRequired(true))
        .addStringOption(opt => opt.setName('duration').setDescription('Duration (e.g. 1d, 7d, 30d, perm)').setRequired(false)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const playerQuery = interaction.options.getString('player', true);
        const reason = interaction.options.getString('reason', true);
        const duration = interaction.options.getString('duration') || 'perm';

        try {
            const citizenId = await resolvePlayer(playerQuery);
            if (!citizenId) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.playerNotFoundTitle')).setColor(0xff5050).setDescription(t('common.playerNotFound', { query: playerQuery })).setTimestamp()] });
                return;
            }

            const info = await fetchPlayerInfo(citizenId);
            await bridge.call('user.actions:player.ban', { citizenId, reason, duration, category: 'other', type: duration === 'perm' ? 'permanent' : 'temp' });

            const embed = new EmbedBuilder()
                .setTitle(t('ban.successTitle'))
                .setColor(0xff5050)
                .setTimestamp()
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields(
                { name: t('common.duration'), value: duration, inline: true },
                { name: t('common.reason'), value: reason },
            );

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('ban.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
