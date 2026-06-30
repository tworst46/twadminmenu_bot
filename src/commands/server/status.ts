import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const statusCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('status')
        .setDescription('Show FiveM server status') as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setTitle(t('status.offlineTitle'))
                    .setColor(0xff5050)
                    .setDescription(t('status.offline'))
                    .setTimestamp(),
            ] });
            return;
        }

        try {
            const bundle = await bridge.call('user.non-actions:admin.dashboard.bundle', {});
            const players = bundle?.players || { current: 0, max: 0 };
            const status = bundle?.status || 'unknown';
            const uptimeSec = bundle?.server?.uptimeSec || 0;

            const uptimeStr = uptimeSec > 0
                ? `${Math.floor(uptimeSec / 3600)}h ${Math.floor((uptimeSec % 3600) / 60)}m`
                : '—';

            const statusColor = status === 'healthy' ? 0x3ddc84
                : status === 'warning' ? 0xffce66
                : status === 'critical' ? 0xff5050
                : 0x4189e5;

            const statusEmoji = status === 'healthy' ? '🟢'
                : status === 'warning' ? '🟡'
                : status === 'critical' ? '🔴'
                : '⚪';

            const embed = new EmbedBuilder()
                .setTitle(t('status.title', { emoji: statusEmoji }))
                .setColor(statusColor)
                .addFields(
                    { name: t('status.field.status'),  value: status.charAt(0).toUpperCase() + status.slice(1), inline: true },
                    { name: t('status.field.players'), value: `${players.current}/${players.max}`, inline: true },
                    { name: t('status.field.uptime'),  value: uptimeStr, inline: true },
                )
                .setFooter({ text: 'tw-adminmenu' })
                .setTimestamp();

            await interaction.editReply({ embeds: [embed] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setTitle(t('common.error'))
                    .setColor(0xff5050)
                    .setDescription(e?.message || t('status.fetchFailed'))
                    .setTimestamp(),
            ] });
        }
    },
};
