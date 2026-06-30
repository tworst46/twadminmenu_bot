import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const wipeCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('wipe')
        .setDescription('Delete a player character (IRREVERSIBLE)')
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
            await bridge.call('user.actions:player.delete_character', { citizenId });

            const embed = new EmbedBuilder()
                .setTitle(t('wipe.successTitle'))
                .setColor(0xff5050)
                .setDescription(info ? t('wipe.successDescWithPlayer', { summary: playerSummaryLine(info) }) : t('wipe.successDesc'))
                .setTimestamp()
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('wipe.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
