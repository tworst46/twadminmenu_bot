import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { resolvePlayer, fetchPlayerInfo, playerSummaryLine } from '../_resolve.js';
import { t } from '../../i18n/index.js';

export const giveMoneyCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('givemoney')
        .setDescription('Give money to a player')
        .addStringOption(opt => opt.setName('player').setDescription('Player name or citizen ID').setRequired(true))
        .addStringOption(opt =>
            opt.setName('account').setDescription('Account type').setRequired(true)
                .addChoices(
                    { name: 'Cash', value: 'cash' },
                    { name: 'Bank', value: 'bank' },
                    { name: 'Crypto', value: 'crypto' },
                ))
        .addIntegerOption(opt => opt.setName('amount').setDescription('Amount to give').setRequired(true).setMinValue(1)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const playerQuery = interaction.options.getString('player', true);
        const account = interaction.options.getString('account', true);
        const amount = interaction.options.getInteger('amount', true);

        try {
            const citizenId = await resolvePlayer(playerQuery);
            if (!citizenId) {
                await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.playerNotFoundTitle')).setColor(0xff5050).setDescription(t('common.playerNotFound', { query: playerQuery })).setTimestamp()] });
                return;
            }

            const info = await fetchPlayerInfo(citizenId);
            await bridge.call('user.actions:player.money.modify', { citizenId, account, action: 'add', amount, reason: 'Given via Discord bot' });

            const embed = new EmbedBuilder()
                .setTitle(t('givemoney.successTitle'))
                .setColor(0x3ddc84)
                .setTimestamp()
                .setFooter({ text: t('common.by', { user: interaction.user.tag }) });

            if (info) embed.setDescription(playerSummaryLine(info));
            embed.addFields(
                { name: t('givemoney.fieldAccount'), value: account.charAt(0).toUpperCase() + account.slice(1), inline: true },
                { name: t('common.amount'), value: `$${amount.toLocaleString()}`, inline: true },
            );

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('givemoney.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
