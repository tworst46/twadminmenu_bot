import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const playersCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('players')
        .setDescription('List online players') as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setTitle(t('common.notConnectedTitle'))
                    .setColor(0xff5050)
                    .setDescription(t('players.notConnected'))
                    .setTimestamp(),
            ] });
            return;
        }

        try {
            const snap = await bridge.call('user.non-actions:monitor.snapshot', {});
            const players = Array.isArray(snap?.players) ? snap.players : [];

            if (players.length === 0) {
                await interaction.editReply({ embeds: [
                    new EmbedBuilder()
                        .setTitle(t('players.title', { count: 0 }))
                        .setColor(0x4189e5)
                        .setDescription(t('players.empty'))
                        .setTimestamp(),
                ] });
                return;
            }

            const lines = players.slice(0, 25).map((p: any, i: number) =>
                t('players.line', {
                    n: i + 1,
                    name: p.name || t('players.unknownName'),
                    id: p.id || p.citizenid || '?',
                    ping: p.ping || 0,
                })
            );

            if (players.length > 25) {
                lines.push(`\n${t('players.more', { count: players.length - 25 })}`);
            }

            const embed = new EmbedBuilder()
                .setTitle(t('players.title', { count: players.length }))
                .setColor(0x4189e5)
                .setDescription(lines.join('\n'))
                .setFooter({ text: 'tw-adminmenu' })
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setTitle(t('common.error'))
                    .setColor(0xff5050)
                    .setDescription(e?.message || t('players.fetchFailed'))
                    .setTimestamp(),
            ] });
        }
    },
};
