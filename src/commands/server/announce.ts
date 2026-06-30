import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const announceCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('announce')
        .setDescription('Send an announcement to the server')
        .addStringOption(opt => opt.setName('message').setDescription('Announcement text').setRequired(true))
        .addStringOption(opt =>
            opt.setName('type').setDescription('Announcement type (default: banner)').setRequired(false)
                .addChoices(
                    { name: 'Banner — fixed bar on top', value: 'banner' },
                    { name: 'Popup — large popup, shown once', value: 'popup' },
                    { name: 'Toast — brief notification', value: 'toast' },
                )) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const message = interaction.options.getString('message', true);
        const type = interaction.options.getString('type') || 'banner';

        const durationMap: Record<string, string> = { banner: 'permanent', popup: '', toast: '5s' };

        try {
            await bridge.call('user.actions:server.announcement', {
                type,
                message,
                targetType: 'all',
                duration: durationMap[type] || '',
            });

            const colorMap: Record<string, number> = {
                banner: 0xffa600,
                popup: 0xa882ff,
                toast: 0x4189e5,
            };

            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setTitle(t('announce.sentTitle'))
                    .setColor(colorMap[type] ?? 0x4189e5)
                    .addFields(
                        { name: t('announce.field.type'), value: type.charAt(0).toUpperCase() + type.slice(1), inline: true },
                        { name: t('announce.field.message'), value: message },
                    )
                    .setFooter({ text: t('common.by', { user: interaction.user.tag }) })
                    .setTimestamp(),
            ] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('announce.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
