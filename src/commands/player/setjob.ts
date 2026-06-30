import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const setJobCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('setjob')
        .setDescription('Set a player\'s job')
        .addStringOption(opt => opt.setName('player').setDescription('Player name or citizen ID').setRequired(true))
        .addStringOption(opt => opt.setName('job').setDescription('Job name (e.g. police, ambulance, mechanic)').setRequired(true))
        .addIntegerOption(opt => opt.setName('grade').setDescription('Job grade/rank (default: 0)').setRequired(false).setMinValue(0)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const playerQuery = interaction.options.getString('player', true);
        const jobName = interaction.options.getString('job', true);
        const grade = interaction.options.getInteger('grade') ?? 0;

        try {
            const citizenId = await resolvePlayer(playerQuery);
            if (!citizenId) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.playerNotFoundTitle')).setColor(0xff5050).setDescription(t('common.playerNotFound', { query: playerQuery })).setTimestamp()] });
                return;
            }

            const info = await fetchPlayerInfo(citizenId);
            await bridge.call('user.actions:player.set_job', { citizenId, jobName, grade });

            const embed = new EmbedBuilder()
                .setTitle(t('setjob.successTitle'))
                .setColor(0x4189e5)
                .setTimestamp()
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields(
                { name: t('setjob.fieldNewJob'), value: jobName, inline: true },
                { name: t('setjob.fieldGrade'), value: String(grade), inline: true },
            );

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('setjob.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
