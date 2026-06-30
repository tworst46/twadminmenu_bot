import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const whitelistModeCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('whitelistmode')
        .setDescription('Enable or disable whitelist mode')
        .addBooleanOption(o => o.setName('enabled').setDescription('true = enable, false = disable').setRequired(true)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();

        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [
                new EmbedBuilder().setColor(0xfbbf24).setTitle(t('common.notConnectedTitle')).setDescription(t('common.notConnected')),
            ] });
            return;
        }

        const enabled = interaction.options.getBoolean('enabled', true);

        try {
            const res = await bridge.call('user.actions:whitelist.set_mode', { enabled });
            if (!res?.success) {
                await interaction.editReply({ embeds: [
                    new EmbedBuilder().setColor(0xef4444).setTitle(t('common.failed')).setDescription(res?.error || t('whitelist.unknownError')),
                ] });
                return;
            }

            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setColor(enabled ? 0x22c55e : 0x6b7280)
                    .setTitle(enabled ? t('whitelist.modeEnabledTitle') : t('whitelist.modeDisabledTitle'))
                    .setDescription(enabled
                        ? t('whitelist.modeEnabledDesc')
                        : t('whitelist.modeDisabledDesc'))
                    .setFooter({ text: t('common.by', { user: interaction.user.tag }) })
                    .setTimestamp(),
            ] });
        } catch (e: any) {
            await interaction.editReply(t('whitelist.failed', { error: e?.message || e }));
        }
    },
};
