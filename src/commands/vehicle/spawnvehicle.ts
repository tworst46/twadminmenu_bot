import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const spawnVehicleCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('spawnvehicle')
        .setDescription('Spawn a vehicle for a player')
        .addStringOption(opt => opt.setName('player').setDescription('Player name or citizen ID').setRequired(true))
        .addStringOption(opt => opt.setName('model').setDescription('Vehicle model (e.g. adder, zentorno, sultan)').setRequired(true)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const playerQuery = interaction.options.getString('player', true);
        const model = interaction.options.getString('model', true);

        try {
            const citizenId = await resolvePlayer(playerQuery);
            if (!citizenId) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.playerNotFoundTitle')).setColor(0xff5050).setDescription(t('common.playerNotFound', { query: playerQuery })).setTimestamp()] });
                return;
            }

            const info = await fetchPlayerInfo(citizenId);
            await bridge.call('user.actions:vehicle.spawn', { citizenId, model, fuel: 100, persist: false });

            const embed = new EmbedBuilder()
                .setTitle(t('spawnvehicle.title'))
                .setColor(0x3ddc84)
                .setTimestamp()
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields({ name: t('spawnvehicle.field.model'), value: `\`${model}\``, inline: true });

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('spawnvehicle.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
