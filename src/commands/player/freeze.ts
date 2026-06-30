import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

function buildToggleCommand(name: string, titleKey: string, state: boolean, color: number): BotCommand {
    return {
        data: new SlashCommandBuilder()
            .setName(name)
            .setDescription(state ? 'Freeze a player' : 'Unfreeze a player')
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
                await bridge.call('user.actions:player.toggle', { citizenId, kind: 'freeze', state });

                const embed = new EmbedBuilder()
                    .setTitle(t(titleKey))
                    .setColor(color)
                    .setTimestamp()
                    .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

                if (info) embed.setDescription(playerSummaryLine(info));

                await interaction.editReply({ embeds: [embed] });
            } catch (e: any) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.failed')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
            }
        },
    };
}

export const freezeCommand = buildToggleCommand('freeze', 'freeze.frozenTitle', true, 0x4189e5);
export const unfreezeCommand = buildToggleCommand('unfreeze', 'freeze.unfrozenTitle', false, 0x3ddc84);
