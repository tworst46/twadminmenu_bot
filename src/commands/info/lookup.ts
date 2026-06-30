import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, buildPlayerEmbed, buildPlayerActions } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const lookupCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('player')
        .setDescription('Look up a player\'s full details')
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
            if (!info) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('lookup.noDataTitle')).setColor(0xff5050).setDescription(t('lookup.noData')).setTimestamp()] });
                return;
            }

            const embed = buildPlayerEmbed(info);
            const rows = buildPlayerActions(citizenId);

            await interaction.editReply({ embeds: [embed], components: rows });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('lookup.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
