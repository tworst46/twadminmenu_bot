import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../index.js';
import * as bridge from '../../bridge/agent-client.js';
import { t } from '../../i18n/index.js';

export const unbanCommand: BotCommand = {
    data: new SlashCommandBuilder()
        .setName('unban')
        .setDescription('Revoke a player ban')
        .addStringOption(opt => opt.setName('banid').setDescription('Ban ID to revoke').setRequired(true)) as SlashCommandBuilder,

    async execute(interaction) {
        await interaction.deferReply();
        if (!bridge.isReady()) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('common.notConnectedTitle')).setColor(0xff5050).setDescription(t('common.notConnected')).setTimestamp()] });
            return;
        }

        const banId = interaction.options.getString('banid', true);

        try {
            await bridge.call('user.actions:ban.revoke', { banId });
            await interaction.editReply({ embeds: [
                new EmbedBuilder()
                    .setTitle(t('unban.successTitle'))
                    .setColor(0x3ddc84)
                    .addFields({ name: t('unban.fieldBanId'), value: `\`${banId}\``, inline: true })
                    .setFooter({ text: t('common.by', { user: interaction.user.tag }) })
                    .setTimestamp(),
            ] });
        } catch (e: any) {
            await interaction.editReply({ embeds: [new EmbedBuilder().setTitle(t('unban.failedTitle')).setColor(0xff5050).setDescription(e?.message || String(e)).setTimestamp()] });
        }
    },
};
