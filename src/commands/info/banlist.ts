import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const banListCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('banlist')
        .setDescription('Show recent bans')
        .addIntegerOption(opt => opt.setName('limit').setDescription('Number of bans to show (default: 10)').setRequired(false).setMinValue(1).setMaxValue(25)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const limit = interaction.options.getInteger('limit') ?? 10;

        try {
            const res = await bridge.call('user.non-actions:bans.list', { page: 1, perPage: limit });
            const bans = Array.isArray(res?.rows) ? res.rows : Array.isArray(res) ? res : [];

            if (bans.length === 0) {
                await interaction.editReply({ embeds: [
                    new EmbedBuilder()
                        .setTitle(t('banlist.title', { count: 0 }))
                        .setColor(0x4189e5)
                        .setDescription(t('banlist.empty'))
                        .setTimestamp(),
                ] });
                return;
            }

            const lines = bans.slice(0, limit).map((b: any, i: number) => {
                const name = b.playerName || b.name || b.citizenid || '?';
                const reason = b.reason || t('banlist.noReason');
                const status = b.revoked ? t('banlist.status.revoked') : b.permanent ? t('banlist.status.permanent') : t('banlist.status.temp');
                return t('banlist.line', { n: i + 1, name, status, reason });
            });

            const embed = new EmbedBuilder()
                .setTitle(t('banlist.title', { count: bans.length }))
                .setColor(0xff5050)
                .setDescription(lines.join('\n\n'))
                .setFooter({ text: 'tw-adminmenu' })
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.error')).setColor(0xff5050).setDescription(e?.message || t('banlist.fetchFailed')).setTimestamp()] });
        }
    },
};
