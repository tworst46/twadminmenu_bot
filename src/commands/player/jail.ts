import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const jailCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('jail')
        .setDescription('Send a player to jail')
        .addStringOption(opt => opt.setName('player').setDescription('Player name or citizen ID').setRequired(true))
        .addIntegerOption(opt => opt.setName('minutes').setDescription('Jail duration in minutes').setRequired(true).setMinValue(1))
        .addStringOption(opt => opt.setName('reason').setDescription('Jail reason').setRequired(false)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const playerQuery = interaction.options.getString('player', true);
        const minutes = interaction.options.getInteger('minutes', true);
        const reason = interaction.options.getString('reason') || t('jail.defaultReason');

        try {
            const citizenId = await resolvePlayer(playerQuery);
            if (!citizenId) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.playerNotFoundTitle')).setColor(0xff5050).setDescription(t('common.playerNotFound', { query: playerQuery })).setTimestamp()] });
                return;
            }

            const info = await fetchPlayerInfo(citizenId);
            await bridge.call('user.actions:player.jail', { citizenId, minutes, reason });

            const embed = new EmbedBuilder()
                .setTitle(t('jail.successTitle'))
                .setColor(0xa882ff)
                .setTimestamp()
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields(
                { name: t('common.duration'), value: t('jail.minutesValue', { minutes }), inline: true },
                { name: t('common.reason'), value: reason },
            );

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('jail.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
