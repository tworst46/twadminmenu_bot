import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const reviveCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('revive')
        .setDescription('Revive a downed player')
        .addStringOption(opt => opt.setName('player').setDescription('Player name or citizen ID').setRequired(true)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const playerQuery = interaction.options.getString('player', true);

        try {
            const citizenId = await resolvePlayer(playerQuery);
            if (!citizenId) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.playerNotFoundTitle')).setColor(0xff5050).setDescription(t('common.playerNotFound', { query: playerQuery })).setTimestamp()] });
                return;
            }

            const info = await fetchPlayerInfo(citizenId);
            await bridge.call('user.actions:player.revive', { citizenId });

            const embed = new EmbedBuilder()
                .setTitle(t('revive.successTitle'))
                .setColor(0x3ddc84)
                .setTimestamp()
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

            if (info) embed.setDescription(playerSummaryLine(info));

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('revive.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
