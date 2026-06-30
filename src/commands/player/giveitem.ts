import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const giveItemCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('giveitem')
        .setDescription('Give an item to a player')
        .addStringOption(opt => opt.setName('player').setDescription('Player name or citizen ID').setRequired(true))
        .addStringOption(opt => opt.setName('item').setDescription('Item name (e.g. bread, water, weapon_pistol)').setRequired(true))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount (default: 1)').setRequired(false).setMinValue(1).setMaxValue(1000)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const playerQuery = interaction.options.getString('player', true);
        const item = interaction.options.getString('item', true);
        const amount = interaction.options.getInteger('amount') ?? 1;

        try {
            const citizenId = await resolvePlayer(playerQuery);
            if (!citizenId) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.playerNotFoundTitle')).setColor(0xff5050).setDescription(t('common.playerNotFound', { query: playerQuery })).setTimestamp()] });
                return;
            }

            const info = await fetchPlayerInfo(citizenId);
            await bridge.call('user.actions:player.inventory.give', { citizenId, item, amount });

            const embed = new EmbedBuilder()
                .setTitle(t('giveitem.successTitle'))
                .setColor(0x3ddc84)
                .setTimestamp()
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields(
                { name: t('giveitem.fieldItem'), value: item, inline: true },
                { name: t('common.amount'), value: String(amount), inline: true },
            );

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('giveitem.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
